import { normalizeNumber } from '../carriers/detect';
import { STORAGE_KEY } from './storage';
import type { PackageStorage, StorageProblem } from './storage';
import type { CarrierId, Package } from './types';

export type AddInput = {
  number: string;
  carrier: CarrierId;
  carrierSource: Package['carrierSource'];
  label?: string;
};

export type AddResult =
  | { ok: true; pkg: Package }
  | { ok: false; reason: 'empty' }
  | { ok: false; reason: 'duplicate'; existing: Package };

export interface PackageStore {
  /** Newest first. */
  list(): Package[];
  add(input: AddInput): AddResult;
  remove(id: string): Package | undefined;
  /** Put back a removed package (used by Undo). Keeps its original date/order. */
  restore(pkg: Package): void;
  update(id: string, partial: Partial<Omit<Package, 'id'>>): Package | undefined;
  /** Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Whether saving is currently working (drives the warning banner). */
  problem(): StorageProblem;
  /** Explicit user choice after "saved data could not be read": start a new list. */
  resetStorage(): void;
}

export function newId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  // Fallback for very old browsers / insecure contexts.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Calls `onChange` when another tab changed the saved list. Returns an unsubscribe function. */
export type ExternalChangeHook = (onChange: () => void) => () => void;

/** Default hook: the window 'storage' event (fires only for changes made by other tabs). */
export const windowStorageHook: ExternalChangeHook = (onChange) => {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return () => {};
  const handler = (e: StorageEvent) => {
    if (e.key === null || e.key === STORAGE_KEY) onChange(); // null => storage was cleared
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
};

export function createStore(
  storage: PackageStorage,
  deps: { newId?: () => string; now?: () => Date; watchExternal?: ExternalChangeHook } = {},
): PackageStore {
  const genId = deps.newId ?? newId;
  const now = deps.now ?? (() => new Date());
  let packages: Package[] = storage.load();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((fn) => fn());

  /** Adopt the freshly read list; tell listeners if it differs from what they last saw. */
  const sync = (fresh: Package[]) => {
    const changed = JSON.stringify(fresh) !== JSON.stringify(packages);
    packages = fresh;
    if (changed) notify();
  };

  /** Write `next` (derived from a fresh read) and tell listeners. */
  const commit = (next: Package[]) => {
    packages = next;
    storage.save(next);
    notify();
  };

  // Another tab changed the list: reload and re-render.
  (deps.watchExternal ?? windowStorageHook)(() => {
    packages = storage.load();
    notify();
  });

  return {
    list: () => packages.slice(),

    // Every mutation re-reads the saved list first, so a stale tab can't overwrite newer data.
    add(input) {
      const current = storage.load();
      const number = normalizeNumber(input.number);
      if (!number) {
        sync(current);
        return { ok: false, reason: 'empty' };
      }
      const existing = current.find((p) => p.number === number);
      if (existing) {
        sync(current);
        return { ok: false, reason: 'duplicate', existing };
      }
      const label = input.label?.trim();
      const pkg: Package = {
        id: genId(),
        number,
        carrier: input.carrier,
        carrierSource: input.carrierSource,
        ...(label ? { label } : {}),
        addedAt: now().toISOString(),
      };
      commit([pkg, ...current]);
      return { ok: true, pkg };
    },

    remove(id) {
      const current = storage.load();
      const pkg = current.find((p) => p.id === id);
      if (!pkg) {
        sync(current);
        return undefined;
      }
      commit(current.filter((p) => p.id !== id));
      return pkg;
    },

    restore(pkg) {
      const current = storage.load();
      if (current.some((p) => p.id === pkg.id || p.number === pkg.number)) {
        sync(current);
        return;
      }
      // Stable sort keeps the existing order for equal timestamps.
      commit([...current, pkg].sort((a, b) => b.addedAt.localeCompare(a.addedAt)));
    },

    update(id, partial) {
      const current = storage.load();
      const i = current.findIndex((p) => p.id === id);
      if (i < 0) {
        sync(current);
        return undefined;
      }
      const next: Package = { ...current[i]!, ...partial, id };
      commit(current.map((p, j) => (j === i ? next : p)));
      return next;
    },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    problem: () => storage.problem,

    resetStorage() {
      const keep = storage.load(); // the in-memory list, if any
      storage.reset();
      commit(keep);
    },
  };
}
