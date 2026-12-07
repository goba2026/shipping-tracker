import { bestCarrier, detectCarriers, isAmbiguous } from '../carriers/detect';
import { CARRIER_OPTIONS, carrierLabel, getCarrier, trackingLink } from '../carriers/registry';
import type { CarrierId } from '../carriers/types';
import type { PackageStore } from '../model/store';
import type { Package } from '../model/types';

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

export function mountApp(root: HTMLElement, store: PackageStore): void {
  // ---- static structure (built once so typing never loses focus) ----
  const number = el('input', {
    id: 'number',
    type: 'text',
    autocomplete: 'off',
    autocapitalize: 'characters',
    autocorrect: 'off',
    spellcheck: 'false',
    placeholder: 'Paste a tracking number',
    'aria-describedby': 'message',
  });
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
    number,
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
    'No packages yet. Paste a tracking number above (from an email or a text message) and tap “Add package”. ' +
      'We’ll guess the carrier for you.',
  );
  const toast = el('div', { class: 'toast', role: 'status', hidden: '' });
  const banner = el('div', { class: 'banner', role: 'alert', hidden: '' });

  root.replaceChildren(
    el(
      'header',
      {},
      el('h1', {}, 'Parcel Tracker'),
      el('p', { class: 'sub' }, 'Private and ad-free. Your list stays on this device.'),
    ),
    el('main', {}, banner, form, el('section', { 'aria-labelledby': 'list-title' }, el('h2', { id: 'list-title' }, 'Your packages'), empty, list)),
    el(
      'footer',
      {},
      el(
        'p',
        { class: 'note' },
        'Live status updates will arrive in a later version. For now, tap “Open official tracking page” to check a package. ' +
          'That sends the tracking number to the carrier’s website; saving and carrier detection stay on this device.',
      ),
    ),
    toast,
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

  number.addEventListener('input', refreshDetection);
  select.addEventListener('change', () => {
    manualCarrier = select.value as CarrierId;
    refreshDetection();
  });

  const say = (text: string, isError = false) => {
    message.textContent = text;
    message.classList.toggle('error', isError);
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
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
      number.focus();
      return;
    }
    number.value = '';
    nickname.value = '';
    manualCarrier = null;
    refreshDetection();
    say('Added.');
    number.focus();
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

  // ---- list rendering ----
  const fmtDate = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? ''
      : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const row = (p: Package) => {
    const link = trackingLink(p.carrier, p.number);
    const a = el('a', { class: 'track-link', href: link.url, target: '_blank', rel: 'noopener noreferrer' }, link.text);
    const del = el('button', { type: 'button', class: 'delete', 'aria-label': `Delete ${p.label ?? p.number}` }, 'Delete');
    del.addEventListener('click', () => {
      const removed = store.remove(p.id);
      if (removed) showUndo(removed);
    });
    return el(
      'li',
      { class: 'pkg', 'data-id': p.id },
      el('div', { class: 'pkg-head' }, el('strong', { class: 'pkg-title' }, p.label ?? p.number), el('span', { class: 'chip' }, carrierLabel(p.carrier, p.number))),
      ...(p.label ? [el('div', { class: 'pkg-number' }, p.number)] : []),
      el('div', { class: 'pkg-date' }, `Added ${fmtDate(p.addedAt)}`),
      el('div', { class: 'pkg-actions' }, a, del),
    );
  };

  const render = () => {
    const packages = store.list();
    list.replaceChildren(...packages.map(row));
    empty.hidden = packages.length > 0;
    renderBanner();
  };

  store.subscribe(render);
  render();
}
