import { describe, expect, it, vi } from 'vitest';
import { BACKUP_KEY, createStorage, STORAGE_KEY } from '../src/model/storage';
import { createStore, windowStorageHook } from '../src/model/store';
import { MemoryStorage } from './helpers';

let tabs = 0; // distinct id prefix per extra "tab" sharing one storage
function setup(mem = new MemoryStorage(), prefix = 'id') {
  let n = 0;
  let t = Date.parse('2026-01-01T00:00:00Z') + tabs++ * 100_000;
  const store = createStore(createStorage(mem), {
    newId: () => `${prefix}-${++n}`,
    now: () => new Date((t += 1000)),
    watchExternal: () => () => {},
  });
  return { store, mem };
}

const add = (store: ReturnType<typeof setup>['store'], number: string, label?: string) =>
  store.add({ number, carrier: 'ups', carrierSource: 'detected', label });

describe('store', () => {
  it('adds, normalizes and lists newest first', () => {
    const { store } = setup();
    add(store, 'aaa-111', '  Headphones ');
    add(store, 'bbb 222');
    const list = store.list();
    expect(list.map((p) => p.number)).toEqual(['BBB222', 'AAA111']);
    expect(list[1]!.label).toBe('Headphones');
    expect(list[0]!.label).toBeUndefined();
    expect(list[0]!.id).toBe('id-2');
  });

  it('rejects empty input', () => {
    expect(add(setup().store, ' - ')).toEqual({ ok: false, reason: 'empty' });
  });

  it('rejects duplicates regardless of formatting', () => {
    const { store } = setup();
    add(store, 'AAA111');
    const r = add(store, 'aaa 111');
    expect(r).toMatchObject({ ok: false, reason: 'duplicate' });
    expect(store.list()).toHaveLength(1);
  });

  it('removes, and restore puts it back in its original place', () => {
    const { store } = setup();
    add(store, 'AAA');
    const b = add(store, 'BBB');
    add(store, 'CCC');
    const removed = store.remove(b.ok ? b.pkg.id : '')!;
    expect(store.list().map((p) => p.number)).toEqual(['CCC', 'AAA']);
    store.restore(removed);
    expect(store.list().map((p) => p.number)).toEqual(['CCC', 'BBB', 'AAA']);
    store.restore(removed); // second restore is a no-op
    expect(store.list()).toHaveLength(3);
  });

  it('remove of unknown id returns undefined', () => {
    expect(setup().store.remove('nope')).toBeUndefined();
  });

  it('updates with a partial and never changes the id', () => {
    const { store } = setup();
    const r = add(store, 'AAA');
    const id = r.ok ? r.pkg.id : '';
    const next = store.update(id, { carrier: 'dhl', carrierSource: 'manual', id: 'hacked' } as never);
    expect(next).toMatchObject({ id, carrier: 'dhl', carrierSource: 'manual', number: 'AAA' });
    expect(store.update('missing', { label: 'x' })).toBeUndefined();
  });

  it('persists and reloads', () => {
    const { store, mem } = setup();
    add(store, 'AAA', 'Thing');
    expect(setup(mem).store.list()).toEqual(store.list());
  });

  it('two tabs: a stale tab merges with the saved list instead of overwriting it', () => {
    const mem = new MemoryStorage();
    const tabA = setup(mem, 'a').store;
    const tabB = setup(mem, 'b').store; // opened before A adds anything
    add(tabA, 'AAA');
    add(tabB, 'BBB'); // B's in-memory snapshot is stale
    expect(tabB.list().map((p) => p.number).sort()).toEqual(['AAA', 'BBB']);
    expect(createStorage(mem).load().map((p) => p.number).sort()).toEqual(['AAA', 'BBB']);

    // removing / updating / restoring also work from the fresh list
    const c = add(tabA, 'CCC');
    const idC = c.ok ? c.pkg.id : '';
    expect(tabB.update(idC, { label: 'from B' })).toMatchObject({ label: 'from B' });
    expect(tabA.remove(idC)).toMatchObject({ number: 'CCC', label: 'from B' });
    expect(createStorage(mem).load().map((p) => p.number).sort()).toEqual(['AAA', 'BBB']);
    // B removes something A already removed: no-op, but B catches up and re-renders
    const seen = vi.fn();
    tabB.subscribe(seen);
    expect(tabB.remove(idC)).toBeUndefined();
    expect(tabB.list()).toHaveLength(2);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('a duplicate check sees numbers added by another tab', () => {
    const mem = new MemoryStorage();
    const tabA = setup(mem, 'a').store;
    const tabB = setup(mem, 'b').store;
    add(tabA, 'AAA');
    expect(add(tabB, 'aaa')).toMatchObject({ ok: false, reason: 'duplicate' });
    expect(tabB.list()).toHaveLength(1); // and it caught up
  });

  it('reloads and notifies when another tab changes the list (storage event hook)', () => {
    const mem = new MemoryStorage();
    let fire = () => {};
    const unsub = vi.fn();
    const watchExternal = (cb: () => void) => {
      fire = cb;
      return unsub;
    };
    const store = createStore(createStorage(mem), { watchExternal });
    const fn = vi.fn();
    store.subscribe(fn);
    add(setup(mem, 'other').store, 'OTHER'); // another tab writes
    expect(store.list()).toHaveLength(0); // not seen yet
    fire();
    expect(store.list().map((p) => p.number)).toEqual(['OTHER']);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('the default hook listens for the window storage event (key filter)', () => {
    const calls: string[] = [];
    const listeners: ((e: { key: string | null }) => void)[] = [];
    vi.stubGlobal('window', {
      addEventListener: (_: string, h: never) => listeners.push(h),
      removeEventListener: () => {},
    });
    try {
      windowStorageHook(() => calls.push('x'));
      listeners[0]!({ key: 'something-else' });
      listeners[0]!({ key: STORAGE_KEY });
      listeners[0]!({ key: null });
      expect(calls).toHaveLength(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('reports storage problems and lets the user reset unreadable data', () => {
    const mem = new MemoryStorage();
    mem.setItem(STORAGE_KEY, '{not json');
    const { store } = setup(mem);
    expect(store.problem()).toBe('unreadable');
    add(store, 'AAA');
    expect(mem.getItem(STORAGE_KEY)).toBe('{not json'); // original untouched
    store.resetStorage();
    expect(store.problem()).toBe('none');
    expect(store.list().map((p) => p.number)).toEqual(['AAA']); // this session's list is kept
    expect(createStorage(mem).load().map((p) => p.number)).toEqual(['AAA']);
    expect(mem.getItem(BACKUP_KEY)).toBe('{not json');
  });

  it('notifies subscribers on changes until unsubscribed', () => {
    const { store } = setup();
    const fn = vi.fn();
    const off = store.subscribe(fn);
    const r = add(store, 'AAA');
    store.update(r.ok ? r.pkg.id : '', { label: 'x' });
    store.remove(r.ok ? r.pkg.id : '');
    expect(fn).toHaveBeenCalledTimes(3);
    off();
    add(store, 'BBB');
    expect(fn).toHaveBeenCalledTimes(3);
  });
});
