// Number masks for rupee amounts, and formatINR().
import { normalizeText } from './chars';
import type { Change, EditResult, EditState, Engine } from './engine';

/**
 * Groups digits the Indian way: the last 3 digits, then groups of 2 (lakh and crore).
 *
 * @example groupIndian('12345678') // => '1,23,45,678'
 */
export function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${head},${digits.slice(-3)}`;
}

function symbolText(symbol: boolean | string | undefined): string {
  if (symbol === undefined || symbol === true) return '₹';
  if (symbol === false) return '';
  return String(symbol);
}

function toDecimals(decimals: number | undefined, fallback: number): number {
  if (decimals === undefined) return fallback;
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 20) {
    throw new RangeError(`masklet: decimals must be a whole number from 0 to 20, got ${decimals}`);
  }
  return decimals;
}

/** Options for {@link formatINR}. */
export interface FormatINROptions {
  /** `true` (default) adds `₹`, `false` adds nothing, a string adds that text, like `'Rs. '`. */
  symbol?: boolean | string;
  /** Digits after the decimal point. Default `2`. */
  decimals?: number;
}

function addOne(digits: string): string {
  const out = digits.split('');
  for (let i = out.length - 1; i >= 0; i--) {
    if (out[i] === '9') {
      out[i] = '0';
    } else {
      out[i] = String(Number(out[i]) + 1);
      return out.join('');
    }
  }
  return `1${out.join('')}`;
}

function decimalString(value: number | string | bigint): string {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError(`masklet: cannot format ${value} as rupees`);
    const s = String(value);
    if (!/e/i.test(s)) return s;
    return Math.abs(value) >= 1 ? BigInt(Math.round(value)).toString() : value.toFixed(20);
  }
  const s = normalizeText(String(value)).replace(/[\s,₹]/g, '');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) throw new TypeError(`masklet: cannot format "${value}" as rupees`);
  return s;
}

/**
 * Formats an amount as Indian rupees with Indian digit grouping (lakh and crore).
 * A **lakh** is 1,00,000 (one hundred thousand) and a **crore** is 1,00,00,000 (ten million).
 *
 * Accepts a number, a numeric string (commas and `₹` are ignored) or a bigint.
 * Rounds half away from zero, using the decimal digits you see (so `1.005` becomes `1.01`).
 * Throws a `TypeError` for `NaN`, `Infinity` or text that is not a number.
 *
 * @example formatINR(12345678.5) // => '₹1,23,45,678.50'
 * @example formatINR(1500, { decimals: 0, symbol: false }) // => '1,500'
 */
export function formatINR(value: number | string | bigint, options: FormatINROptions = {}): string {
  const decimals = toDecimals(options.decimals, 2);
  let s = decimalString(value);
  let neg = false;
  if (s[0] === '-' || s[0] === '+') {
    neg = s[0] === '-';
    s = s.slice(1);
  }
  const dot = s.indexOf('.');
  let int = (dot < 0 ? s : s.slice(0, dot)).replace(/^0+(?=\d)/, '') || '0';
  let frac = dot < 0 ? '' : s.slice(dot + 1);
  if (frac.length > decimals) {
    const roundUp = frac.charCodeAt(decimals) >= 53;
    let digits = int + frac.slice(0, decimals);
    if (roundUp) digits = addOne(digits);
    int = digits.slice(0, digits.length - decimals) || '0';
    frac = digits.slice(digits.length - decimals);
  } else {
    frac = frac.padEnd(decimals, '0');
  }
  if (/^0*$/.test(int + frac)) neg = false;
  return `${neg ? '-' : ''}${symbolText(options.symbol)}${groupIndian(int)}${decimals > 0 ? `.${frac}` : ''}`;
}

/** Options for the `inr` number mask. */
export interface NumberMaskOptions {
  /** `true` (default) shows `₹` before the amount, `false` shows nothing, a string shows that text. */
  symbol?: boolean | string;
  /** How many digits the user may type after the decimal point. Default `2`. `0` turns off decimals. */
  decimals?: number;
  /** Let the user type a minus sign. Default `false`. */
  allowNegative?: boolean;
  /** Smallest amount that `validate` accepts. */
  min?: number;
  /** Largest amount that `validate` accepts. */
  max?: number;
}

/** Creates the engine for a rupee amount mask. */
export function numberEngine(options: NumberMaskOptions = {}): Engine {
  const prefix = symbolText(options.symbol);
  const decimals = toDecimals(options.decimals, 2);
  const allowNegative = options.allowNegative === true;

  const parseWith = (text: string, keepZeros: boolean): string => {
    let t = normalizeText(String(text ?? ''));
    if (prefix) t = t.split(prefix).join(' ');
    t = t.replace(/₹|\bRs\b\.?|\bINR\b/gi, ' ');
    let neg = false;
    let seenDigit = false;
    let int = '';
    let frac: string | null = null;
    let wholeDone = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i]!;
      if (ch >= '0' && ch <= '9') {
        seenDigit = true;
        if (wholeDone) continue;
        if (frac === null) int += ch;
        else if (frac.length < decimals) frac += ch;
      } else if (ch === '.' && frac === null && !wholeDone) {
        const next = t[i + 1];
        // A dot followed by a space or a letter (like "Rs. 500") is not a decimal point.
        if (next === undefined || (next >= '0' && next <= '9')) {
          // With decimals: 0, the digits after the point are dropped.
          if (decimals > 0) frac = '';
          else wholeDone = true;
        }
      } else if (ch === '-' && allowNegative && !seenDigit && frac === null) {
        neg = true;
      }
    }
    if (!keepZeros) int = int.replace(/^0+(?=\d)/, '');
    if (int === '' && frac === null) return neg ? '-' : '';
    return `${neg ? '-' : ''}${int}${frac !== null ? `.${frac}` : ''}`;
  };

  const render = (raw: string): string => {
    if (!raw) return '';
    const neg = raw[0] === '-';
    const body = neg ? raw.slice(1) : raw;
    if (!body) return '-';
    const dot = body.indexOf('.');
    const int = (dot < 0 ? body : body.slice(0, dot)) || '0';
    const frac = dot < 0 ? null : body.slice(dot + 1);
    return `${neg ? '-' : ''}${prefix}${groupIndian(int)}${frac !== null ? `.${frac}` : ''}`;
  };

  const clean = (raw: string): string => {
    const neg = raw[0] === '-';
    const body = neg ? raw.slice(1) : raw;
    const dot = body.indexOf('.');
    let int = (dot < 0 ? body : body.slice(0, dot)).replace(/^0+(?=\d)/, '');
    const frac = dot < 0 ? '' : body.slice(dot + 1);
    if (!int && !frac) return '';
    if (!int) int = '0';
    const out = frac ? `${int}.${frac}` : int;
    return neg && /[1-9]/.test(out) ? `-${out}` : out;
  };

  /** Which characters of a formatted value are part of the number (not the symbol or commas). */
  const significant = (value: string): boolean[] => {
    const marks = Array.from(value, () => true);
    const at = value[0] === '-' ? 1 : 0;
    if (prefix && value.startsWith(prefix, at)) for (let i = at; i < at + prefix.length; i++) marks[i] = false;
    for (let i = 0; i < value.length; i++) if (value[i] === ',') marks[i] = false;
    return marks;
  };

  const countSig = (marks: boolean[], from: number, to: number): number => {
    let n = 0;
    for (let i = from; i < to; i++) if (marks[i]) n++;
    return n;
  };

  const caretAfter = (value: string, n: number): number => {
    const marks = significant(value);
    if (n <= 0) {
      const first = marks.indexOf(true);
      return first < 0 ? value.length : first;
    }
    let count = 0;
    for (let i = 0; i < value.length; i++) {
      if (marks[i] && ++count === n) return i + 1;
    }
    return value.length;
  };

  const edit = (state: EditState, change: Change): EditResult | null => {
    const { raw, value } = state;
    const marks = significant(value);
    let { start, end } = change;

    if (change.inserted === '') {
      // Only the symbol or a comma was removed: remove the nearest digit instead.
      if (countSig(marks, start, end) === 0) {
        if (change.direction === 'forward') {
          let i = end;
          while (i < value.length && !marks[i]) i++;
          if (i >= value.length) return { raw, value, caret: start };
          end = i + 1;
        } else {
          let i = start - 1;
          while (i >= 0 && !marks[i]) i--;
          if (i < 0) return { raw, value, caret: caretAfter(value, 0) };
          start = i;
        }
      }
      const next = parseWith(value.slice(0, start) + value.slice(end), true);
      const v = render(next);
      return { raw: next, value: v, caret: caretAfter(v, countSig(marks, 0, start)) };
    }

    const kept = parseWith(value.slice(0, start) + value.slice(end), true);
    const hasDot = kept.includes('.');
    const before = countSig(marks, 0, start);
    let ins = '';
    const source = Array.from(change.inserted).length > 1 ? parseWith(change.inserted, true) : normalizeText(change.inserted);
    for (const ch of source) {
      if (ch >= '0' && ch <= '9') ins += ch;
      else if (ch === '.' && decimals > 0 && !hasDot && !ins.includes('.')) ins += '.';
      else if (ch === '-' && allowNegative && before === 0 && ins === '' && kept[0] !== '-') ins += '-';
    }
    if (!ins) return null;
    const next = parseWith(value.slice(0, start) + ins + value.slice(end), true);
    const v = render(next);
    return { raw: next, value: v, caret: caretAfter(v, before + ins.length) };
  };

  const complete = (raw: string) => clean(raw) !== '';

  return {
    kind: 'number',
    parse: (text) => parseWith(text, false),
    render,
    clean,
    complete,
    valid: (raw) => {
      const c = clean(raw);
      if (!c) return false;
      const n = Number(c);
      if (options.min !== undefined && n < options.min) return false;
      if (options.max !== undefined && n > options.max) return false;
      return true;
    },
    edit,
    blur: clean,
  };
}
