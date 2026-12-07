import { createClient, STOP_ALL_CODES } from '../api/client';
import type { Client, FetchLike } from '../api/client';
import { defaultSettingsBacking, loadSettings, saveSettings, validateWorkerUrl } from '../api/settings';
import type { Settings } from '../api/settings';
import { bestCarrier, detectCarriers, isAmbiguous } from '../carriers/detect';
import { extractTrackingNumber } from '../carriers/extract';
import { CARRIER_OPTIONS, carrierLabel, getCarrier, trackingLink } from '../carriers/registry';
import type { CarrierId } from '../carriers/types';
import type { StorageLike } from '../model/storage';
import type { PackageStore } from '../model/store';
import type { Package } from '../model/types';
import { detectActions } from '../status/needsAction';
import type { ActionKind, ActionRequired } from '../status/types';
import { STAGE_LABEL, STEPS, currentStep, etaText, eventTime, relativeTime } from './format';

type Attrs = Record<string, string>;

/** Tiny DOM helper. Text is always set via textContent, never innerHTML. */
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

const UNDO_MS = 8000;
/** Same figure as the Worker: a refresh inside this window would just return the cache. */
export const FRESH_MS = 10 * 60 * 1000;

const ACTION_ICON: Record<ActionKind, string> = {
  pay_duties: '💳',
  held_at_customs: '🛃',
  delivery_attempted: '🚪',
  address_issue: '📍',
  signature_or_id_required: '✍️',
  pickup_ready: '📦',
  delivery_exception: '⚠️',
};

export type AppDeps = {
  fetch?: FetchLike;
  /** Where the Worker address and passphrase are kept. Defaults to localStorage. */
  settingsStorage?: StorageLike | null;
  now?: () => Date;
  /** Defaults to navigator.clipboard. */
  clipboard?: { readText?: () => Promise<string> } | null;
};

export function mountApp(root: HTMLElement, store: PackageStore, deps: AppDeps = {}): void {
  const now = deps.now ?? (() => new Date());
  const settingsBacking = deps.settingsStorage === undefined ? defaultSettingsBacking() : deps.settingsStorage;
  let settings: Settings = loadSettings(settingsBacking);
  const doFetch: FetchLike = deps.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const client: Client = createClient({ fetch: doFetch, getSettings: () => settings });

  // ---- static structure (built once so typing never loses focus) ----
  const number = el('input', {
    id: 'number',
    type: 'text',
    inputmode: 'text',
    autocomplete: 'off',
    autocapitalize: 'characters',
    autocorrect: 'off',
    spellcheck: 'false',
    placeholder: 'Paste a tracking number',
    'aria-describedby': 'message paste-note',
  });
  const pasteBtn = el('button', { type: 'button', id: 'paste-btn', class: 'paste-btn' }, 'Paste');
  const pasteNote = el('p', { class: 'paste-note', id: 'paste-note', role: 'status', hidden: '' });
  const nickname = el('input', {
    id: 'nickname',
    type: 'text',
    maxlength: '60',
    autocomplete: 'off',
    placeholder: 'e.g. Headphones',
  });
  const chip = el('span', { class: 'chip', id: 'detected', hidden: '' });
  const select = el('select', { id: 'carrier' });
  for (const c of CARRIER_OPTIONS) select.append(el('option', { value: c.id }, c.name));
  select.value = 'unknown';
  const hint = el('p', { class: 'hint', hidden: '' });
  const message = el('p', { class: 'message', id: 'message', role: 'status' });
  const addButton = el('button', { type: 'submit', class: 'primary' }, 'Add package');

  const form = el(
    'form',
    { novalidate: '', 'aria-label': 'Add a package' },
    el('label', { for: 'number' }, 'Tracking number'),
    el('div', { class: 'paste-row' }, number, pasteBtn),
    pasteNote,
    el('label', { for: 'nickname' }, 'Nickname (optional)'),
    nickname,
    el('div', { class: 'carrier-row' }, el('label', { for: 'carrier' }, 'Carrier'), select, chip),
    hint,
    addButton,
    message,
  );

  const list = el('ul', { class: 'packages' });
  const empty = el(
    'p',
    { class: 'empty' },
    'No packages yet. Tap “Paste” (or paste into the box above) with a tracking number from an email or a text message. ' +
      'We’ll guess the carrier for you.',
  );
  const toast = el('div', { class: 'toast', role: 'status', hidden: '' });
  const banner = el('div', { class: 'banner', role: 'alert', hidden: '' });

  const settingsBtn = el(
    'button',
    { type: 'button', id: 'settings-btn', class: 'icon-btn', 'aria-label': 'Settings', 'aria-haspopup': 'dialog' },
    '⚙︎',
  );
  const needsStrip = el('button', { type: 'button', id: 'needs-strip', class: 'needs-strip', hidden: '' });
  const refreshAllBtn = el('button', { type: 'button', id: 'refresh-all', class: 'refresh-all' }, 'Refresh all');
  const refreshNote = el('p', { class: 'refresh-note', id: 'refresh-note', role: 'status' });

  const foundText = el('span', { class: 'found-text' });
  const foundAdd = el('button', { type: 'button', id: 'add-found', class: 'primary' }, 'Add');
  const foundBar = el(
    'div',
    { class: 'found-bar', id: 'found', role: 'group', 'aria-label': 'Tracking number found on your clipboard', hidden: '' },
    foundText,
    foundAdd,
  );

  // settings sheet
  const urlInput = el('input', {
    id: 'worker-url',
    type: 'text',
    inputmode: 'url',
    autocomplete: 'off',
    autocapitalize: 'none',
    autocorrect: 'off',
    spellcheck: 'false',
    placeholder: 'Leave empty if one website hosts both',
  });
  const passInput = el('input', {
    id: 'passphrase',
    type: 'password',
    autocomplete: 'off',
    autocapitalize: 'none',
    autocorrect: 'off',
    spellcheck: 'false',
  });
  const settingsMsg = el('p', { class: 'message', id: 'settings-msg', role: 'status' });
  const testBtn = el('button', { type: 'button', id: 'test-conn' }, 'Test connection');
  const saveBtn = el('button', { type: 'button', id: 'save-settings', class: 'primary' }, 'Save');
  const closeBtn = el('button', { type: 'button', id: 'close-settings' }, 'Close');
  // A native <dialog> opened with showModal(): focus trapping, Escape and the backdrop come from the browser.
  const sheet = el(
    'dialog',
    { class: 'sheet', id: 'settings-sheet', 'aria-labelledby': 'settings-title' },
    el(
      'div',
      { class: 'sheet-panel' },
      el('h2', { id: 'settings-title' }, 'Settings'),
      el(
        'p',
        { class: 'note' },
        'Live status comes from your own status service. The passphrase is a shared password that only keeps strangers from using it. ' +
          'It stays on this device and is sent only to that service.',
      ),
      el('label', { for: 'worker-url' }, 'Status service address'),
      urlInput,
      el('label', { for: 'passphrase' }, 'Passphrase'),
      passInput,
      settingsMsg,
      el('div', { class: 'sheet-actions' }, testBtn, saveBtn, closeBtn),
    ),
  );

  root.replaceChildren(
    el(
      'header',
      { class: 'app-header' },
      el('div', { class: 'title-block' }, el('h1', {}, 'Parcel Tracker'), el('p', { class: 'sub' }, 'Private and ad-free. Your list stays on this device.')),
      settingsBtn,
    ),
    el(
      'main',
      {},
      banner,
      needsStrip,
      form,
      el(
        'section',
        { 'aria-labelledby': 'list-title' },
        el('div', { class: 'list-head' }, el('h2', { id: 'list-title' }, 'Your packages'), refreshAllBtn),
        refreshNote,
        empty,
        list,
      ),
    ),
    el(
      'footer',
      {},
      el(
        'p',
        { class: 'note' },
        'Saving your list and detecting the carrier stay on this device. “Refresh status” sends the tracking number to your own status service, ' +
          'which asks the courier. “Open official tracking page” sends it to the carrier’s website.',
      ),
    ),
    foundBar,
    toast,
    sheet,
  );

  // ---- form behaviour ----
  let manualCarrier: CarrierId | null = null; // set once the user touches the select

  const refreshDetection = () => {
    const d = detectCarriers(number.value);
    if (!d.normalized) {
      chip.hidden = true;
      hint.hidden = true;
      select.classList.remove('needs-choice');
      if (!manualCarrier) select.value = 'unknown';
      return;
    }
    // Tied candidates (e.g. USPS vs FedEx): default to the first, but make the doubt visible.
    const ambiguous = manualCarrier === null && isAmbiguous(d);
    select.classList.toggle('needs-choice', ambiguous);
    if (!manualCarrier) select.value = bestCarrier(d);
    const current = select.value as CarrierId;
    const top = d.candidates[0];
    // S10 numbers map to a national post from the country code alone: likely, not certain.
    const likely = !!top?.country && top.carrier !== 'postal' && top.carrier === current ? ' (likely)' : '';
    chip.hidden = false;
    chip.textContent = manualCarrier
      ? `Chosen: ${carrierLabel(current, d.normalized)}`
      : ambiguous
        ? 'Not sure - pick the carrier'
        : d.candidates.length
          ? `Detected: ${carrierLabel(current, d.normalized)}${likely}`
          : 'Carrier not recognised';
    if (ambiguous) {
      hint.hidden = false;
      hint.textContent = `Not sure - pick the carrier. Could be: ${d.candidates.map((c) => getCarrier(c.carrier).name).join(', ')}.`;
      return;
    }
    const others = d.candidates
      .filter((c) => c.carrier !== current)
      .map((c) => getCarrier(c.carrier).name);
    hint.hidden = manualCarrier !== null || others.length === 0;
    hint.textContent = `Could also be: ${others.join(', ')}. Change the carrier if the link doesn’t work.`;
  };

  const hideFound = () => {
    foundBar.hidden = true;
  };

  number.addEventListener('input', () => {
    pasteNote.hidden = true;
    hideFound();
    refreshDetection();
  });
  select.addEventListener('change', () => {
    manualCarrier = select.value as CarrierId;
    refreshDetection();
  });

  const say = (text: string, isError = false) => {
    message.textContent = text;
    message.classList.toggle('error', isError);
  };

  /** Add whatever is in the form. Returns true when a package was added. */
  const addFromForm = (): boolean => {
    const d = detectCarriers(number.value);
    const result = store.add({
      number: d.normalized,
      carrier: manualCarrier ?? bestCarrier(d),
      carrierSource: manualCarrier ? 'manual' : 'detected',
      label: nickname.value,
    });
    if (!result.ok) {
      if (result.reason === 'empty') say('Please paste a tracking number first.', true);
      else {
        const name = result.existing.label ?? result.existing.number;
        say(`That number is already in your list (${name}).`, true);
      }
      hideFound();
      number.focus();
      return false;
    }
    number.value = '';
    nickname.value = '';
    manualCarrier = null;
    pasteNote.hidden = true;
    hideFound();
    refreshDetection();
    say('Added.');
    number.focus();
    return true;
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    addFromForm();
  });

  // ---- paste button (clipboard read needs this tap as its user gesture) ----
  const pasteFallback = (text: string) => {
    pasteNote.textContent = text;
    pasteNote.hidden = false;
    number.focus();
  };

  /** Shared by the Paste button and the native paste event: pull the number out of pasted text. */
  const applyPastedText = (text: string) => {
    const found = extractTrackingNumber(text);
    if (!found) {
      number.focus();
      pasteNote.textContent = text.trim()
        ? 'That doesn’t look like a tracking number. Copy the number itself, then tap Paste again.'
        : 'The clipboard is empty. Copy a tracking number first, then tap Paste.';
      pasteNote.hidden = false;
      hideFound();
      return;
    }
    pasteNote.hidden = true;
    number.value = found;
    refreshDetection();
    const label = carrierLabel(select.value, found);
    foundText.textContent = `Found ${found} (${label})`;
    foundBar.hidden = false;
    foundAdd.focus();
  };

  pasteBtn.addEventListener('click', async () => {
    const clip = deps.clipboard === undefined ? globalThis.navigator?.clipboard : deps.clipboard;
    if (!clip || typeof clip.readText !== 'function') {
      pasteFallback('Your browser won’t let the app read the clipboard. Long-press the box and choose Paste.');
      return;
    }
    let text: string;
    try {
      text = await clip.readText();
    } catch {
      pasteFallback('Couldn’t read the clipboard (permission was not given). Long-press the box and choose Paste.');
      return;
    }
    applyPastedText(text);
  });

  // iOS: long-press > Paste in the box fires a native paste event; handle it the same way as the button.
  number.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text/plain') ?? e.clipboardData?.getData('text') ?? '';
    if (!text.trim()) return; // nothing readable: let the browser do its normal paste
    e.preventDefault();
    applyPastedText(text);
  });
  foundAdd.addEventListener('click', () => {
    addFromForm();
  });

  // ---- undo toast ----
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  const showUndo = (pkg: Package) => {
    clearTimeout(toastTimer);
    const undo = el('button', { type: 'button', class: 'link-button' }, 'Undo');
    undo.addEventListener('click', () => {
      clearTimeout(toastTimer);
      store.restore(pkg);
      toast.hidden = true;
      // Keyboard / screen-reader users land on the row that came back.
      const restored = [...list.children].find((li) => (li as HTMLElement).dataset.id === pkg.id);
      const target = restored?.querySelector<HTMLElement>('a.track-link') ?? number;
      target.focus();
    });
    toast.replaceChildren(el('span', {}, `Deleted “${pkg.label ?? pkg.number}”. `), undo);
    toast.hidden = false;
    undo.focus(); // the Delete button just vanished; don't drop focus on the page body
    toastTimer = setTimeout(() => (toast.hidden = true), UNDO_MS);
  };

  // ---- storage warning banner ----
  let shownProblem = 'none';
  const renderBanner = () => {
    const problem = store.problem();
    if (problem === shownProblem) return; // don't re-announce on every render
    shownProblem = problem;
    banner.hidden = problem === 'none';
    if (problem === 'none') return;
    if (problem === 'not-saved') {
      banner.replaceChildren(
        el('span', {}, 'Your list can\'t be saved on this device right now - it will be lost when you close the page'),
      );
      return;
    }
    const reset = el('button', { type: 'button', class: 'link-button' }, 'Start a new list');
    reset.addEventListener('click', () => store.resetStorage());
    banner.replaceChildren(
      el(
        'span',
        {},
        'Saved data could not be read; the original is kept. Anything you add now will be lost when you close the page. ',
      ),
      reset,
    );
  };

  // ---- refreshing status ----
  type CardState = { busy: boolean; error?: string; info?: string };
  const cardState = new Map<string, CardState>();
  const openTimelines = new Set<string>();
  let refreshingAll = false;

  const isFresh = (p: Package) => {
    const t = p.status ? new Date(p.status.fetchedAt).getTime() : NaN;
    return !Number.isNaN(t) && now().getTime() - t < FRESH_MS;
  };

  /** Returns the error code if it failed (so "Refresh all" can stop early). */
  const focusRefresh = (id: string) =>
    [...list.querySelectorAll<HTMLElement>('[data-refresh]')].find((b) => b.dataset.refresh === id)?.focus();

  /** One in-flight refresh per package id, shared by the card button and "Refresh all". */
  const inflight = new Map<string, Promise<string | null>>();

  const timeOf = (iso: string | undefined) => {
    const t = iso ? new Date(iso).getTime() : NaN;
    return Number.isNaN(t) ? -Infinity : t;
  };

  const refreshOne = (id: string, force: boolean): Promise<string | null> => {
    const running = inflight.get(id);
    if (running) return running;
    const job = runRefresh(id, force).finally(() => inflight.delete(id));
    inflight.set(id, job);
    return job;
  };

  const runRefresh = async (id: string, force: boolean): Promise<string | null> => {
    const p = store.list().find((x) => x.id === id); // always the CURRENT state, never a stale copy
    if (!p) return null;
    const refocus = (document.activeElement as HTMLElement | null)?.dataset?.refresh === id;
    cardState.set(id, { busy: true });
    render();
    const result = await client.track(p.number, p.carrier, force);
    if (result.ok) {
      // Apply only an answer newer than what is stored (another refresh or tab may have won the race).
      const current = store.list().find((x) => x.id === id);
      if (current && timeOf(result.data.fetchedAt) > timeOf(current.status?.fetchedAt)) {
        store.update(id, { status: result.data });
      }
      cardState.set(id, {
        busy: false,
        ...(result.tooSoon ? { info: 'Already up to date - checked a few minutes ago.' } : {}),
      });
      render();
      if (refocus) focusRefresh(id);
      return null;
    }
    // Keep the last good snapshot; just explain what happened.
    cardState.set(id, { busy: false, error: result.message });
    render();
    if (refocus) focusRefresh(id);
    return result.code;
  };

  const refreshAll = async () => {
    if (refreshingAll) return;
    refreshingAll = true;
    refreshNote.textContent = '';
    refreshAllBtn.disabled = true;
    const needsRefresh = (p: Package) => p.status?.status !== 'delivered' && !isFresh(p);
    const ids = store.list().filter(needsRefresh).map((p) => p.id);
    const total = store.list().length;
    let done = 0;
    let failed = 0;
    let turn = 0;
    let stopped: string | null = null;
    try {
      for (const id of ids) {
        // Re-read this package right before its turn: it may have been deleted, delivered or refreshed meanwhile.
        const current = store.list().find((p) => p.id === id);
        if (!current || !needsRefresh(current)) continue;
        turn++;
        refreshNote.textContent = `Refreshing ${turn} of ${ids.length}…`;
        const err = await refreshOne(id, false);
        if (!err) done++;
        else if (STOP_ALL_CODES.has(err)) {
          // A wrong or missing passphrase fails every package the same way: stop here.
          stopped = cardState.get(id)?.error ?? null;
          break;
        } else failed++; // a per-package problem (quota, courier error ...): carry on with the rest
      }
    } finally {
      refreshingAll = false;
      refreshAllBtn.disabled = false;
    }
    refreshNote.textContent = stopped
      ? stopped
      : ids.length === 0
        ? total === 0
          ? ''
          : 'Everything is up to date already.'
        : `Updated ${done} of ${ids.length} package${ids.length === 1 ? '' : 's'}.${failed ? ` ${failed} could not be checked - see the cards.` : ''}`;
  };
  refreshAllBtn.addEventListener('click', () => void refreshAll());

  // ---- list rendering ----
  const fmtDate = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? ''
      : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  };

  /** Actions are re-derived from the saved events, so improved wording rules apply to old data too. */
  const actionsFor = (p: Package): ActionRequired[] => {
    if (!p.status) return [];
    const link = trackingLink(p.carrier, p.number);
    return detectActions(p.status.events, p.status.status, {
      ...(link.official ? { url: link.url } : {}),
      ...(p.status.actionHints ? { hints: p.status.actionHints } : {}),
    });
  };

  const progressBar = (p: Package) => {
    const s = p.status!;
    const step = currentStep(s.status, s.events);
    const problem = s.status === 'exception' || s.status === 'returned' || s.status === 'available_for_pickup';
    const ol = el('ol', { class: `steps${problem ? ' steps-problem' : ''}`, 'aria-label': 'Delivery progress' });
    STEPS.forEach((name, i) => {
      const state = i < step || (s.status === 'delivered' && i <= step) ? 'done' : i === step ? 'current' : 'todo';
      // State as text too (not only colour), for screen readers.
      const stateText = state === 'done' ? '(done)' : state === 'current' ? '(current)' : '(not yet)';
      const li = el(
        'li',
        { class: `step ${state}` },
        el('span', { class: 'step-dot', 'aria-hidden': 'true' }),
        el('span', { class: 'step-name' }, name),
        el('span', { class: 'visually-hidden' }, ` ${stateText}`),
      );
      if (state === 'current') li.setAttribute('aria-current', 'step');
      ol.append(li);
    });
    return ol;
  };

  const actionBanner = (a: ActionRequired, p: Package) => {
    const link = trackingLink(p.carrier, p.number);
    const children: (Node | string)[] = [
      el('span', { class: 'action-icon', 'aria-hidden': 'true' }, ACTION_ICON[a.kind] ?? '❗'),
      el('div', { class: 'action-body' }, el('strong', { class: 'action-title' }, 'Needs you'), el('span', { class: 'action-msg' }, a.message)),
    ];
    if (link.official && a.url) {
      children.push(
        el('a', { class: 'action-link', href: a.url, target: '_blank', rel: 'noopener noreferrer' }, `Open ${getCarrier(p.carrier).name} page`),
      );
    }
    return el('div', { class: `action-banner kind-${a.kind}`, role: 'group', 'aria-label': 'This package needs you' }, ...children);
  };

  const statusBlock = (p: Package) => {
    const s = p.status;
    if (!s) return null;
    const parts: Node[] = [];
    parts.push(
      el(
        'div',
        { class: 'status-row' },
        el('span', { class: `status-chip stage-${s.status}` }, STAGE_LABEL[s.status] ?? STAGE_LABEL.unknown),
        el('span', { class: 'updated', 'data-fetched': s.fetchedAt }, `Updated ${relativeTime(s.fetchedAt, now())}`),
      ),
    );
    parts.push(progressBar(p));
    if (s.lastEvent) parts.push(el('p', { class: 'last-event' }, el('strong', {}, 'Last event: '), s.lastEvent));
    if (s.location) parts.push(el('p', { class: 'location' }, `Location: ${s.location}`));
    if (s.eta && s.status !== 'delivered') {
      const t = etaText(s.eta);
      if (t) parts.push(el('p', { class: 'eta' }, t));
    }
    if (s.note && s.events.length === 0) parts.push(el('p', { class: 'status-note' }, s.note));
    return parts;
  };

  const timeline = (p: Package) => {
    const events = p.status?.events ?? [];
    if (events.length === 0) return null;
    const details = el('details', { class: 'timeline' }, el('summary', {}, `Event history (${events.length})`));
    if (openTimelines.has(p.id)) details.open = true;
    details.addEventListener('toggle', () => {
      if (details.open) openTimelines.add(p.id);
      else openTimelines.delete(p.id);
    });
    details.append(
      el(
        'ol',
        { class: 'events' },
        ...events.map((e) =>
          el(
            'li',
            {},
            el('time', { datetime: e.at }, eventTime(e.at)),
            el('span', { class: 'event-text' }, e.text),
            ...(e.location ? [el('span', { class: 'event-loc' }, e.location)] : []),
          ),
        ),
      ),
    );
    return details;
  };

  const row = (p: Package) => {
    const link = trackingLink(p.carrier, p.number);
    const state = cardState.get(p.id);
    const a = el('a', { class: 'track-link', href: link.url, target: '_blank', rel: 'noopener noreferrer' }, link.text);
    const del = el('button', { type: 'button', class: 'delete', 'aria-label': `Delete ${p.label ?? p.number}` }, 'Delete');
    del.addEventListener('click', () => {
      const removed = store.remove(p.id);
      if (removed) {
        cardState.delete(p.id);
        openTimelines.delete(p.id);
        showUndo(removed);
      }
    });
    const refresh = el(
      'button',
      { type: 'button', class: 'refresh', 'data-refresh': p.id, 'aria-label': `Refresh status for ${p.label ?? p.number}` },
      state?.busy ? 'Refreshing…' : 'Refresh status',
    );
    if (state?.busy) {
      refresh.disabled = true;
      refresh.setAttribute('aria-busy', 'true');
    }
    refresh.addEventListener('click', () => void refreshOne(p.id, true));

    const actions = actionsFor(p);
    const tl = timeline(p);
    const li = el(
      'li',
      { class: `pkg${actions.length ? ' has-actions' : ''}`, 'data-id': p.id, tabindex: '-1' },
      el('div', { class: 'pkg-head' }, el('strong', { class: 'pkg-title' }, p.label ?? p.number), el('span', { class: 'chip' }, carrierLabel(p.carrier, p.number))),
      ...(p.label ? [el('div', { class: 'pkg-number' }, p.number)] : []),
      ...actions.map((act) => actionBanner(act, p)),
      ...(statusBlock(p) ?? []),
      ...(state?.error ? [el('p', { class: 'refresh-error', role: 'alert' }, state.error)] : []),
      ...(state?.info ? [el('p', { class: 'refresh-info', role: 'status' }, state.info)] : []),
      ...(tl ? [tl] : []),
      el('div', { class: 'pkg-date' }, `Added ${fmtDate(p.addedAt)}`),
      el('div', { class: 'pkg-actions' }, refresh, a, del),
    );
    return li;
  };

  const renderStrip = (packages: Package[]) => {
    const n = packages.filter((p) => actionsFor(p).length > 0).length;
    needsStrip.hidden = n === 0;
    needsStrip.textContent = n === 1 ? '1 package needs you' : `${n} packages need you`;
  };

  const render = () => {
    const packages = store.list();
    const active = document.activeElement as HTMLElement | null;
    const focusedRefresh = active?.dataset?.refresh;
    list.replaceChildren(...packages.map(row));
    empty.hidden = packages.length > 0;
    refreshAllBtn.hidden = packages.length === 0;
    renderStrip(packages);
    renderBanner();
    if (focusedRefresh && document.activeElement !== active) {
      [...list.querySelectorAll<HTMLElement>('[data-refresh]')].find((b) => b.dataset.refresh === focusedRefresh)?.focus();
    }
  };

  needsStrip.addEventListener('click', () => {
    const target = store
      .list()
      .map((p) => ({ p, n: actionsFor(p).length }))
      .find((x) => x.n > 0);
    if (!target) return;
    const li = [...list.children].find((c) => (c as HTMLElement).dataset.id === target.p.id) as HTMLElement | undefined;
    if (!li) return;
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (typeof li.scrollIntoView === 'function') li.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    li.classList.add('highlight');
    li.focus({ preventScroll: true });
    setTimeout(() => li.classList.remove('highlight'), 2500);
  });

  // keep "Updated 5 min ago" honest without re-rendering the whole list
  setInterval(() => {
    for (const u of list.querySelectorAll<HTMLElement>('.updated[data-fetched]')) {
      u.textContent = `Updated ${relativeTime(u.dataset.fetched ?? '', now())}`;
    }
  }, 60_000);

  // ---- settings sheet ----
  let lastFocus: HTMLElement | null = null;
  const nativeDialog = typeof sheet.showModal === 'function' && typeof sheet.close === 'function';
  const openSheet = () => {
    lastFocus = document.activeElement as HTMLElement | null;
    urlInput.value = settings.workerUrl;
    passInput.value = settings.passphrase;
    settingsMsg.textContent = '';
    settingsMsg.classList.remove('error');
    if (sheet.hasAttribute('open')) return;
    document.body.classList.add('sheet-open');
    // Native modal dialog where available; a bare `open` attribute elsewhere (e.g. jsdom has no showModal).
    if (nativeDialog) sheet.showModal();
    else sheet.setAttribute('open', '');
    urlInput.focus();
  };
  /** Runs once the dialog is closed (by us, by Escape, or by the browser): hand focus back to the opener. */
  const onSheetClosed = () => {
    document.body.classList.remove('sheet-open');
    (lastFocus && lastFocus.isConnected ? lastFocus : settingsBtn).focus();
  };
  const closeSheet = () => {
    if (!sheet.hasAttribute('open')) return;
    if (nativeDialog) sheet.close(); // fires 'close' -> onSheetClosed
    else {
      sheet.removeAttribute('open');
      onSheetClosed();
    }
  };
  sheet.addEventListener('close', onSheetClosed);
  const sheetSay = (text: string, isError = false) => {
    settingsMsg.textContent = text;
    settingsMsg.classList.toggle('error', isError);
  };
  /** What is typed in the fields right now (a draft); null, with a message, if the address is not usable. */
  const readDraft = (): Settings | null => {
    const check = validateWorkerUrl(urlInput.value);
    if (!check.ok) {
      sheetSay(check.message, true);
      urlInput.focus();
      return null;
    }
    return { workerUrl: check.value, passphrase: passInput.value };
  };
  /** Make the draft the active settings (Save only). */
  const applySettings = (): boolean => {
    const draft = readDraft();
    if (!draft) return false;
    settings = draft;
    return true;
  };
  settingsBtn.addEventListener('click', openSheet);
  closeBtn.addEventListener('click', closeSheet);
  saveBtn.addEventListener('click', () => {
    if (!applySettings()) return;
    const saved = saveSettings(settingsBacking, settings);
    urlInput.value = settings.workerUrl;
    sheetSay(saved ? 'Saved on this device.' : 'Couldn’t save on this device, so this only lasts until you close the page.', !saved);
  });
  testBtn.addEventListener('click', async () => {
    if (testBtn.getAttribute('aria-busy') === 'true') return; // aria-disabled, not disabled: focus stays put
    const draft = readDraft();
    if (!draft) return;
    sheetSay('Testing…');
    testBtn.setAttribute('aria-busy', 'true');
    testBtn.setAttribute('aria-disabled', 'true');
    // The DRAFT is tested with its own client; the active settings only change on Save.
    const probe = createClient({ fetch: doFetch, getSettings: () => draft });
    const r = await probe.ping();
    testBtn.removeAttribute('aria-busy');
    testBtn.removeAttribute('aria-disabled');
    if (r.ok) sheetSay('Connected. The passphrase was accepted. Remember to tap Save.');
    else sheetSay(r.message, true);
  });
  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeSheet();
      return;
    }
    if (e.key !== 'Tab') return;
    const f = [...sheet.querySelectorAll<HTMLElement>('input, button')].filter((x) => !x.hasAttribute('disabled'));
    const first = f[0];
    const last = f[f.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) closeSheet(); // tap on the dimmed backdrop
  });

  store.subscribe(render);
  render();
}
