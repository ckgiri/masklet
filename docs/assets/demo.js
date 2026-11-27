// Demo page script for masklet. Everything runs in the browser. Nothing is sent anywhere.
import * as M from './masklet.js';
import { FAKE_AADHAAR, EXAMPLES, VALIDATOR_EXAMPLES, INR_GROUPING } from './examples.js';

// ---------------------------------------------------------------- helpers

const $ = (sel, root = document) => root.querySelector(sel);
const $all = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c);
  return node;
}

function pill(kind, text) {
  return el('span', { class: `pill ${kind}`, text });
}

/** Replaces the content of a readout with text, or "empty" in grey. */
function setText(node, text) {
  node.replaceChildren(text ? document.createTextNode(text) : el('span', { class: 'empty', text: 'empty' }));
}

function setPill(node, kind, text) {
  node.replaceChildren(pill(kind, text));
}

function completePill(node, complete) {
  setPill(node, complete ? 'ok' : 'off', complete ? 'Yes' : 'No');
}

function validPill(node, raw, complete, valid) {
  if (!raw || !complete) setPill(node, 'off', 'Not yet');
  else setPill(node, valid ? 'ok' : 'bad', valid ? 'Yes' : 'No');
}

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

function copyText(text) {
  const done = () => toast('Copied to clipboard');
  const fallback = () => {
    const ta = el('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    try {
      document.execCommand('copy');
      done();
    } catch {
      toast('Copy failed');
    }
    ta.remove();
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
  else fallback();
}

/** Connects a mask to an input and calls update(handle) now and after each change. */
function wire(input, mask, update) {
  let handle = null;
  handle = M.attachMask(input, mask, { onChange: () => update(handle) });
  update(handle);
  return handle;
}

// ---------------------------------------------------------------- code highlighting

const TOKEN_RE =
  /(\/\/[^\n]*|<!--[\s\S]*?-->)|('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")|(=>)|(<\/?[A-Za-z][\w.]*|\/?>)|\b(import|from|export|default|function|const|let|return|async|await|if|throw|new|true|false|null)\b/g;

function highlight(code) {
  const text = code.textContent;
  const out = document.createDocumentFragment();
  let last = 0;
  for (const m of text.matchAll(TOKEN_RE)) {
    if (m.index > last) out.append(text.slice(last, m.index));
    const cls = m[1] ? 'tok-c' : m[2] ? 'tok-s' : m[3] ? '' : m[4] ? 'tok-t' : 'tok-k';
    out.append(cls ? el('span', { class: cls, text: m[0] }) : m[0]);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.append(text.slice(last));
  code.replaceChildren(out);
}

$all('code[data-lang]').forEach(highlight);

// ---------------------------------------------------------------- copy buttons and tabs

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-copy], [data-copy-text]');
  if (!b) return;
  if (b.hasAttribute('data-copy-text')) copyText(b.getAttribute('data-copy-text'));
  else copyText(document.getElementById(b.getAttribute('data-copy')).textContent);
});

$all('[role="tablist"]').forEach((list) => {
  const tabs = $all('[role="tab"]', list);
  const select = (tab, focus) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
    if (focus) tab.focus();
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab, false));
    tab.addEventListener('keydown', (e) => {
      let next = null;
      if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
      else if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (e.key === 'Home') next = tabs[0];
      else if (e.key === 'End') next = tabs[tabs.length - 1];
      if (next) {
        e.preventDefault();
        select(next, true);
      }
    });
  });
});

$('#stat-presets').textContent = String(M.PRESET_NAMES.length);

// ---------------------------------------------------------------- hero

{
  const input = $('#hero-input');
  const update = (h) => {
    setText($('#hero-formatted'), h.value);
    setText($('#hero-raw'), h.raw);
    completePill($('#hero-complete'), h.complete);
    validPill($('#hero-valid'), h.raw, h.complete, h.valid);
  };
  const handle = wire(input, 'aadhaar', update);
  let next = 0;
  $('#hero-fake').addEventListener('click', () => {
    handle.setValue(FAKE_AADHAAR[next]);
    next = (next + 1) % FAKE_AADHAAR.length;
    update(handle);
  });
  $('#hero-clear').addEventListener('click', () => {
    handle.setValue('');
    update(handle);
    input.focus();
  });
}

// ---------------------------------------------------------------- presets gallery

const PRESETS = [
  { name: 'aadhaar', group: 'ids', title: 'Aadhaar', label: 'Aadhaar number', desc: '12 digits with a Verhoeff check digit. Never starts with 0 or 1.' },
  { name: 'pan', group: 'ids', title: 'PAN', label: 'PAN', desc: '5 letters, 4 digits, 1 letter. Letters turn upper case. The 4th letter is the holder type.' },
  { name: 'gstin', group: 'ids', title: 'GSTIN', label: 'GSTIN', desc: '15 characters: state code, PAN, entity number, Z and a check character.' },
  { name: 'ifsc', group: 'ids', title: 'IFSC', label: 'Bank branch code', desc: '4 letters, 0, then 6 letters or digits. A letter O in the 5th place becomes 0.' },
  { name: 'pincode', group: 'ids', title: 'PIN code', label: 'PIN code', desc: '6 digits. The first digit is 1 to 9.' },
  { name: 'phone-in', group: 'phone', title: 'Indian mobile', label: 'Mobile number', desc: 'Shows +91. The first digit is 6 to 9. Paste 09876543210 or +91 98765 43210.' },
  { name: 'phone-us', group: 'phone', title: 'US phone', label: 'US phone number', desc: 'The area code and the next part start with 2 to 9. A leading 1 is removed.' },
  { name: 'date-dmy', group: 'date', title: 'Date (DD/MM/YYYY)', label: 'Date, day first', desc: 'As used in India. Checks for a real date, leap years included.' },
  { name: 'date-mdy', group: 'date', title: 'Date (MM/DD/YYYY)', label: 'Date, month first', desc: 'As used in the US. Checks for a real date, leap years included.' },
  { name: 'time', group: 'date', title: 'Time', label: 'Time (24-hour)', desc: '00:00 to 23:59.' },
  { name: 'card', group: 'cards', title: 'Card number', label: 'Card number', desc: 'Finds the network and groups the digits to match. Runs the Luhn check. Use test numbers only.' },
  { name: 'card-expiry', group: 'cards', title: 'Expiry date', label: 'Expiry date (MM/YY)', desc: 'Month 01 to 12, and not in the past.' },
  { name: 'cvv', group: 'cards', title: 'Security code', label: 'CVV', desc: '3 or 4 digits. Pass cardType to need exactly 4 for American Express.' },
  { name: 'inr', group: 'money', title: 'Rupee amount', label: 'Amount in rupees', desc: 'Lakh and crore grouping. Up to 2 decimals. Extra zeros go when the field loses focus.' },
];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function isStateCode(code) {
  const n = Number(code);
  return /^\d{2}$/.test(code) && ((n >= 1 && n <= 38) || n === 97 || n === 99);
}

function dateReason(year, month, day) {
  if (month < 1 || month > 12) return `There is no month ${String(month).padStart(2, '0')}.`;
  if (day < 1) return 'The day cannot be 00.';
  if (year < 1) return 'The year cannot be 0000.';
  if (month === 2 && day === 29) return `${year} is not a leap year, so February has 28 days.`;
  return `${MONTHS[month - 1]} does not have ${day} days.`;
}

/**
 * A short reason for the readouts. masklet's validate() only says true or false,
 * so this page works out the reason with masklet's exported helpers.
 * Returns { text, info } or null.
 */
function reasonFor(name, raw, complete, valid) {
  if (!raw || !complete) return null;
  switch (name) {
    case 'aadhaar':
      return valid ? null : { text: 'The last digit does not match the Verhoeff checksum.' };
    case 'pan': {
      const holder = M.PAN_HOLDER_TYPES[raw[3]];
      if (valid) return { info: true, text: `Holder type: ${holder}.` };
      return { text: `The 4th letter, ${raw[3]}, is not a PAN holder type.` };
    }
    case 'gstin': {
      if (valid) return { info: true, text: `State code ${raw.slice(0, 2)}, PAN ${raw.slice(2, 12)}.` };
      if (!isStateCode(raw.slice(0, 2))) return { text: `${raw.slice(0, 2)} is not a state code (01 to 38, 97 or 99).` };
      if (!M.isValidPAN(raw.slice(2, 12))) return { text: 'Characters 3 to 12 are not a valid PAN.' };
      if (raw[12] === '0') return { text: 'The 13th character must be 1 to 9 or A to Z.' };
      if (raw[13] !== 'Z') return { text: 'The 14th character must be Z.' };
      return { text: 'The 15th character does not match the GSTIN check character.' };
    }
    case 'date-dmy':
      return valid ? null : { text: dateReason(Number(raw.slice(4, 8)), Number(raw.slice(2, 4)), Number(raw.slice(0, 2))) };
    case 'date-mdy':
      return valid ? null : { text: dateReason(Number(raw.slice(4, 8)), Number(raw.slice(0, 2)), Number(raw.slice(2, 4))) };
    case 'time':
      return valid ? null : { text: 'Hours go from 00 to 23.' };
    case 'card':
      if (valid) return null;
      return { text: M.luhn(raw) ? 'The length does not fit this card network.' : 'The Luhn check failed. Look for a typo.' };
    case 'card-expiry': {
      if (valid) return null;
      const month = Number(raw.slice(0, 2));
      return { text: month < 1 || month > 12 ? 'The month must be 01 to 12.' : 'This date is in the past.' };
    }
    default:
      return valid ? null : { text: 'The value does not pass the check.' };
  }
}

function cardName(raw) {
  const type = M.detectCardType(raw);
  if (type) return M.CARD_TYPES[type].name;
  return raw ? 'Not known yet' : '';
}

for (const p of PRESETS) {
  const id = `p-${p.name}`;
  const mask = M.createMask(p.name);
  const input = el('input', { class: 'field', id, type: 'text', placeholder: mask.placeholder, spellcheck: 'false' });
  const fill = el('button', { class: 'btn link', type: 'button', 'aria-label': `Fill example ${p.label}`, text: 'Fill example' });
  const raw = el('dd');
  const complete = el('dd');
  const valid = el('dd');
  const rows = [
    el('div', {}, el('dt', { text: 'Raw value' }), raw),
    el('div', {}, el('dt', { text: 'Complete' }), complete),
    el('div', {}, el('dt', { text: 'Valid' }), valid),
  ];
  let type = null;
  if (p.name === 'card') {
    type = el('dd');
    rows.push(el('div', {}, el('dt', { text: 'Card type' }), type));
  }
  const reason = el('p', { class: 'reason' });
  const card = el(
    'article',
    { class: 'card preset', 'aria-labelledby': `${id}-title` },
    el('div', { class: 'card-head' }, el('h4', { id: `${id}-title`, text: p.title }), el('span', { class: 'sub', text: `'${p.name}'` })),
    el(
      'div',
      { class: 'card-body' },
      el('p', { class: 'desc', text: p.desc }),
      el('div', {}, el('div', { class: 'label-row' }, el('label', { class: 'label', for: id, text: p.label }), fill), input),
      el('div', { 'aria-live': 'polite' }, el('dl', { class: 'readouts' }, ...rows), reason),
    ),
  );
  const grid = $(`.preset-grid[data-group="${p.group}"]`);
  grid.insertBefore(card, $('.aside', grid));

  const update = (h) => {
    setText(raw, h.raw);
    completePill(complete, h.complete);
    validPill(valid, h.raw, h.complete, h.valid);
    if (type) setText(type, cardName(h.raw));
    const r = reasonFor(p.name, h.raw, h.complete, h.valid);
    reason.textContent = r ? r.text : '';
    reason.classList.toggle('info', Boolean(r && r.info));
  };
  const handle = wire(input, p.name, update);
  const examples = EXAMPLES[p.name];
  let next = 0;
  fill.addEventListener('click', () => {
    handle.setValue(examples[next]);
    next = (next + 1) % examples.length;
    update(handle);
  });
}

for (const grid of $all('.preset-grid')) {
  const title = grid.parentElement.querySelector('.group-title');
  const n = $all('.preset', grid).length;
  title.append(el('span', { class: 'count', text: `${n} ${n === 1 ? 'preset' : 'presets'}` }));
}

// ---------------------------------------------------------------- rupee amounts

/** Says an amount in lakh or crore, like "1.23 crore". Worked out here, not by masklet. */
function amountInWords(raw) {
  const n = Math.abs(Number(raw));
  if (raw === '' || !Number.isFinite(n)) return null;
  const nice = (x) => {
    const [int, frac] = (Math.round(x * 100) / 100).toFixed(2).split('.');
    const f = frac.replace(/0+$/, '');
    return M.groupIndian(int) + (f ? `.${f}` : '');
  };
  const round2 = (x) => Math.round(x * 100) / 100;
  if (n >= 1e7) return { words: `${nice(n / 1e7)} crore`, unit: 'One crore is 1,00,00,000.' };
  if (n >= 1e5) {
    if (round2(n / 1e5) >= 100) return { words: '1 crore', unit: 'One crore is 1,00,00,000.' };
    return { words: `${nice(n / 1e5)} lakh`, unit: 'One lakh is 1,00,000.' };
  }
  if (n >= 1e3) {
    if (round2(n / 1e3) >= 100) return { words: '1 lakh', unit: 'One lakh is 1,00,000.' };
    return { words: `${nice(n / 1e3)} thousand`, unit: 'Less than one lakh.' };
  }
  return { words: nice(n), unit: 'Less than one thousand.' };
}

{
  const words = $('#inr-words');
  const update = (h) => {
    $('#inr-raw').textContent = JSON.stringify(h.raw);
    const w = amountInWords(h.raw);
    if (!w) {
      words.replaceChildren(el('span', { class: 'empty', text: 'Type an amount' }));
      return;
    }
    words.replaceChildren(`₹${w.words}`, el('small', { text: `${w.unit} Rounded to 2 decimal places.` }));
  };
  const handle = wire($('#inr-input'), 'inr', update);
  $all('[data-inr]').forEach((b) =>
    b.addEventListener('click', () => {
      handle.setValue(b.getAttribute('data-inr'));
      update(handle);
    }),
  );

  const plain = M.createMask('inr', { symbol: false });
  const body = $('#inr-table');
  body.replaceChildren(
    ...INR_GROUPING.map(([typed]) =>
      el('tr', {}, el('td', { class: 'mono', text: typed }), el('td', { class: 'mono', text: plain.format(typed) })),
    ),
  );
}

// ---------------------------------------------------------------- playground

{
  const patternInput = $('#pattern-input');
  const test = $('#pattern-test');
  const error = $('#pattern-error');
  const hint = $('#pattern-hint');
  const code = $('#pg-code');
  const HINTS = {
    'AA 00 AA 0000': '(a vehicle number, like MH 12 AB 1234)',
    'AA-0000': '(two letters and four digits)',
    '(000) 000-0000': '(a phone number)',
    '00/00': '(like a day and month)',
    'XXXX-XXXX-XXXX': '(a code, like a licence key)',
    '+\\91 00000-00000': '(an Indian mobile number with a fixed +91)',
  };
  const update = (h) => {
    setText($('#pg-formatted'), h ? h.value : '');
    setText($('#pg-raw'), h ? h.raw : '');
    completePill($('#pg-complete'), h ? h.complete : false);
  };
  const jsString = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  let handle = null;

  const apply = () => {
    const pattern = patternInput.value;
    const previous = test.value;
    if (handle) {
      handle();
      handle = null;
    }
    code.textContent = `attachMask(input, ${jsString(pattern)})`;
    highlight(code);
    let mask;
    try {
      mask = M.createMask(pattern);
    } catch (e) {
      error.textContent = String(e.message || e).replace(/^masklet: /, '').replace(/^./, (c) => c.toUpperCase()) + '.';
      test.placeholder = '';
      hint.textContent = '(no mask)';
      update(null);
      return;
    }
    error.textContent = M.PRESET_NAMES.includes(pattern) ? `"${pattern}" is a preset name, so the preset is used. Escape a character to use it as a pattern.` : '';
    test.placeholder = mask.placeholder;
    hint.textContent = HINTS[pattern] || `(placeholder: ${mask.placeholder})`;
    handle = M.attachMask(test, mask, { value: previous, onChange: () => update(handle) });
    update(handle);
  };

  patternInput.addEventListener('input', apply);
  $all('[data-pattern]').forEach((b) =>
    b.addEventListener('click', () => {
      patternInput.value = b.getAttribute('data-pattern');
      test.value = '';
      apply();
    }),
  );
  apply();
}

// ---------------------------------------------------------------- caret demo

{
  const input = $('#caret-input');
  const pos = $('#caret-pos');
  const handle = M.attachMask(input, 'aadhaar');
  const show = () => {
    requestAnimationFrame(() => {
      const v = input.value;
      if (document.activeElement !== input && !v) {
        pos.textContent = 'Caret position: none';
        return;
      }
      const at = input.selectionStart ?? v.length;
      pos.replaceChildren(
        `Caret position: ${at}   `,
        v.slice(0, at),
        el('mark', { text: '|' }),
        v.slice(at),
      );
    });
  };
  for (const type of ['input', 'keyup', 'click', 'select', 'focus']) input.addEventListener(type, show);

  $all('[data-format]').forEach((td) => {
    td.textContent = M.format(td.getAttribute('data-format'), 'aadhaar');
  });
  $all('[data-paste]').forEach((b) =>
    b.addEventListener('click', () => {
      const text = b.getAttribute('data-paste');
      handle.setValue('');
      input.focus();
      // Put the text in the field the way a paste does, then fire the input event masklet listens to.
      input.value = text;
      input.setSelectionRange(text.length, text.length);
      input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: text }));
      show();
    }),
  );
}

// ---------------------------------------------------------------- validators

{
  const input = $('#val-input');
  const checks = [
    ['#v-aadhaar', M.isValidAadhaar],
    ['#v-pan', M.isValidPAN],
    ['#v-gstin', M.isValidGSTIN],
    ['#v-ifsc', M.isValidIFSC],
    ['#v-luhn', M.luhn],
  ];
  const update = () => {
    const v = input.value;
    for (const [sel, fn] of checks) {
      const ok = fn(v);
      setPill($(sel), ok ? 'ok' : v ? 'bad' : 'off', String(ok));
    }
  };
  input.addEventListener('input', update);
  const box = $('#val-examples');
  for (const ex of VALIDATOR_EXAMPLES) {
    const b = el('button', { class: 'btn small', type: 'button', text: ex.label, 'aria-label': `Fill fake ${ex.label} example` });
    b.addEventListener('click', () => {
      input.value = ex.value;
      update();
    });
    box.append(b);
  }
  update();
}
