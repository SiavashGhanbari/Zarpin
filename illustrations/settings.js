// The one motion panel shared by every illustration. Changes apply to all of them live, are remembered in this browser,
// and are what the downloaded file is written with.
import { DEFAULTS } from './engine.js';

const fa = n => n.toLocaleString('fa-IR', { maximumFractionDigits: 1 });
const degrees = n => `${fa(n)} درجه`;
const GROUPS = [
  { title: 'حرکت خودکار', fields: [
    { key: 'speed', label: 'سرعت چرخش', max: 3, step: .1, text: n => (n ? `${fa(n)} برابر` : 'ثابت') },
    { key: 'autoAngle', label: 'مقدار چرخش افقی', max: 45, step: 1, text: degrees },
    { key: 'autoTilt', label: 'مقدار چرخش عمودی', max: 45, step: 1, text: degrees },
  ] },
  { title: 'چرخش با لمس', fields: [
    { key: 'maxAngle', label: 'حداکثر افقی', max: 90, step: 1, text: degrees },
    { key: 'maxTilt', label: 'حداکثر عمودی', max: 60, step: 1, text: degrees },
  ] },
];
const FIELDS = GROUPS.flatMap(g => g.fields);
// The automatic motion can never go past the touch limit, so each pair moves together when it has to.
const PAIRS = [['autoAngle', 'maxAngle'], ['autoTilt', 'maxTilt']];

const make = (tag, props, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const STORE = 'zarpin-illustrations';
function load() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { /* storage blocked or damaged */ }
  return Object.fromEntries(FIELDS.map(({ key, max }) => {
    const ok = Number.isFinite(saved[key]) && saved[key] >= 0 && saved[key] <= max;
    return [key, ok ? saved[key] : DEFAULTS[key]];
  }));
}

export function settingsPanel(onChange) {
  const values = load(), rows = {};
  const show = () => {
    for (const { key, text } of FIELDS) {
      const { input, output } = rows[key];
      input.value = values[key];
      input.style.setProperty('--fill', `${values[key] / input.max * 100}%`);
      input.setAttribute('aria-valuetext', output.textContent = text(values[key]));
    }
    reset.disabled = FIELDS.every(({ key }) => values[key] === DEFAULTS[key]);
  };
  const changed = () => {
    show();
    try { localStorage.setItem(STORE, JSON.stringify(values)); } catch { /* not remembered, still applied */ }
    onChange({ ...values });
  };

  const groups = GROUPS.map(group => make('fieldset', {}, make('legend', { textContent: group.title }), ...group.fields.map(({ key, label, max, step }) => {
    const input = make('input', { type: 'range', id: `set-${key}`, min: 0, max, step });
    const output = make('output', { htmlFor: input.id });
    rows[key] = { input, output };
    input.addEventListener('input', () => {
      values[key] = input.valueAsNumber;
      for (const [auto, limit] of PAIRS) {
        if (key === auto) values[limit] = Math.max(values[limit], values[auto]);
        if (key === limit) values[auto] = Math.min(values[auto], values[limit]);
      }
      changed();
    });
    return make('div', { className: 'field' }, make('label', { htmlFor: input.id, textContent: label }), output, input);
  })));

  const reset = make('button', { className: 'zp-button', type: 'button', textContent: 'بازگشت به پیش‌فرض' });
  Object.assign(reset.dataset, { variant: 'naked', color: 'neutral', size: 'md', block: '' });
  reset.addEventListener('click', () => { for (const { key } of FIELDS) values[key] = DEFAULTS[key]; changed(); });

  const body = make('div', { className: 'settings-body' }, ...groups);
  const panel = make('details', { className: 'settings' }, make('summary', { textContent: 'تنظیمات حرکت همه‌ی تصویرسازی‌ها' }), body);
  // Beside the gallery on wide screens; a closed bar at the bottom on phones, so the result stays in view.
  const wide = matchMedia('(min-width: 1000px)');
  const fit = () => { panel.open = wide.matches; };
  wide.addEventListener('change', fit); fit();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) body.append(make('p', { textContent: 'حرکت خودکار دیده نمی‌شود، چون «کاهش حرکت» در دستگاه شما روشن است.' }));
  body.append(reset);
  show();
  return { panel, get values() { return { ...values }; } };
}
