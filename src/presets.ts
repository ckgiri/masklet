// The built-in presets.
import type { Engine } from './engine';
import { numberEngine, type NumberMaskOptions } from './number';
import { digit, parsePattern, patternEngine, type Item, type Slot } from './pattern';
import {
  CARD_TYPES,
  detectCardType,
  isRealDate,
  isValidAadhaar,
  isValidCardNumber,
  isValidGSTIN,
  isValidIFSC,
  isValidPAN,
  isValidPincode,
  type CardType,
} from './validators';

/** The names of the built-in masks. */
export type PresetName =
  | 'aadhaar'
  | 'pan'
  | 'pincode'
  | 'ifsc'
  | 'gstin'
  | 'phone-in'
  | 'phone-us'
  | 'date-dmy'
  | 'date-mdy'
  | 'time'
  | 'card'
  | 'card-expiry'
  | 'cvv'
  | 'inr';

/** Every preset name, in the order of the README table. */
export const PRESET_NAMES: readonly PresetName[] = Object.freeze([
  'aadhaar',
  'pan',
  'pincode',
  'ifsc',
  'gstin',
  'phone-in',
  'phone-us',
  'date-dmy',
  'date-mdy',
  'time',
  'card',
  'card-expiry',
  'cvv',
  'inr',
] as PresetName[]);

/** The keyboard a phone shows for the field (the `inputmode` attribute). */
export type InputMode = 'numeric' | 'decimal' | 'tel' | 'text';

/** Options for the presets. Each preset reads only the options it needs. */
export interface PresetOptions extends NumberMaskOptions {
  /** `cvv` only: the card network. American Express needs 4 digits, the others 3. Without it, 3 or 4 digits are allowed. */
  cardType?: CardType | null;
  /** `card-expiry` only: the date to compare with, instead of today. A `Date` or a function that returns one. */
  now?: Date | (() => Date);
}

/** What a preset gives: the engine and hints for the input field. */
export interface PresetParts {
  engine: Engine;
  placeholder: string;
  inputMode: InputMode;
  autocomplete?: string;
  autocapitalize?: string;
}

// A digit slot that is strict about typed digits but keeps any digit that moves into it.
const only = (re: RegExp): Slot => ({ test: re, loose: /\d/ });

function card(): PresetParts {
  const layouts = new Map<string, Item[]>();
  const itemsFor = (raw: string): Item[] => {
    const type = detectCardType(raw);
    const info = type ? CARD_TYPES[type] : null;
    const gaps = info ? info.gaps : [4, 8, 12, 16];
    const max = info ? Math.max(...info.lengths) : 19;
    const key = `${gaps.join(',')}:${max}`;
    let items = layouts.get(key);
    if (!items) {
      items = [];
      for (let i = 0; i < max; i++) {
        if (gaps.includes(i)) items.push({ fixed: ' ' });
        items.push(digit);
      }
      layouts.set(key, items);
    }
    return items;
  };
  return {
    engine: patternEngine({
      items: itemsFor,
      complete: (raw) => {
        const type = detectCardType(raw);
        return type ? CARD_TYPES[type].lengths.includes(raw.length) : raw.length >= 12;
      },
      validate: isValidCardNumber,
    }),
    placeholder: '0000 0000 0000 0000',
    inputMode: 'numeric',
    autocomplete: 'cc-number',
  };
}

function resolveNow(now: PresetOptions['now']): Date {
  if (typeof now === 'function') return now();
  return now ?? new Date();
}

/** Builds a preset, or returns `undefined` if the name is not a preset. */
export function buildPreset(name: string, options: PresetOptions = {}): PresetParts | undefined {
  switch (name) {
    case 'aadhaar':
      return {
        engine: patternEngine({
          items: [only(/[2-9]/), ...parsePattern('000 0000 0000')],
          validate: isValidAadhaar,
        }),
        placeholder: '0000 0000 0000',
        inputMode: 'numeric',
      };
    case 'pan':
      return {
        engine: patternEngine({ items: parsePattern('AAAAA0000A'), validate: isValidPAN }),
        placeholder: 'AAAAA0000A',
        inputMode: 'text',
        autocapitalize: 'characters',
      };
    case 'pincode':
      return {
        engine: patternEngine({ items: [only(/[1-9]/), ...parsePattern('00000')], validate: isValidPincode }),
        placeholder: '000000',
        inputMode: 'numeric',
        autocomplete: 'postal-code',
      };
    case 'ifsc':
      return {
        engine: patternEngine({
          // The 5th character is always zero. A typed letter O is read as zero.
          items: [...parsePattern('AAAA'), { test: /[0oO]/, transform: () => '0' }, ...parsePattern('XXXXXX')],
          validate: isValidIFSC,
        }),
        placeholder: 'AAAA0000000',
        inputMode: 'text',
        autocapitalize: 'characters',
      };
    case 'gstin':
      return {
        engine: patternEngine({ items: parsePattern('00AAAAA0000AXXX'), validate: isValidGSTIN }),
        placeholder: '00AAAAA0000A0Z0',
        inputMode: 'text',
        autocapitalize: 'characters',
      };
    case 'phone-in':
      return {
        engine: patternEngine({
          items: [...parsePattern('+\\91 '), only(/[6-9]/), ...parsePattern('0000 00000')],
          prepare: (text) => {
            const t = text.trim();
            let d = t.replace(/\D/g, '');
            if (t.startsWith('+')) {
              if (d.startsWith('91')) d = d.slice(2);
              else if (d === '9') d = '';
            } else if (d.length > 10 && d.startsWith('91')) {
              d = d.slice(2);
            } else if (d.length === 11 && d.startsWith('0')) {
              d = d.slice(1);
            }
            return d;
          },
        }),
        placeholder: '+91 00000 00000',
        inputMode: 'tel',
        autocomplete: 'tel',
      };
    case 'phone-us':
      return {
        engine: patternEngine({
          items: [{ fixed: '(' }, only(/[2-9]/), ...parsePattern('00) '), only(/[2-9]/), ...parsePattern('00-0000')],
          prepare: (text) => {
            const t = text.trim();
            let d = t.replace(/\D/g, '');
            if ((t.startsWith('+1') || d.length === 11) && d.startsWith('1')) d = d.slice(1);
            return d;
          },
        }),
        placeholder: '(000) 000-0000',
        inputMode: 'tel',
        autocomplete: 'tel-national',
      };
    case 'date-dmy':
      return {
        engine: patternEngine({
          items: [only(/[0-3]/), digit, { fixed: '/' }, only(/[01]/), ...parsePattern('0/0000')],
          validate: (raw) => isRealDate(Number(raw.slice(4, 8)), Number(raw.slice(2, 4)), Number(raw.slice(0, 2))),
        }),
        placeholder: 'DD/MM/YYYY',
        inputMode: 'numeric',
      };
    case 'date-mdy':
      return {
        engine: patternEngine({
          items: [only(/[01]/), digit, { fixed: '/' }, only(/[0-3]/), ...parsePattern('0/0000')],
          validate: (raw) => isRealDate(Number(raw.slice(4, 8)), Number(raw.slice(0, 2)), Number(raw.slice(2, 4))),
        }),
        placeholder: 'MM/DD/YYYY',
        inputMode: 'numeric',
      };
    case 'time':
      return {
        engine: patternEngine({
          items: [only(/[0-2]/), digit, { fixed: ':' }, only(/[0-5]/), digit],
          validate: (raw) => Number(raw.slice(0, 2)) <= 23 && Number(raw.slice(2, 4)) <= 59,
        }),
        placeholder: 'HH:MM',
        inputMode: 'numeric',
      };
    case 'card':
      return card();
    case 'card-expiry':
      return {
        engine: patternEngine({
          items: [only(/[01]/), ...parsePattern('0/00')],
          prepare: (text) => {
            const m = /^\s*(\d{1,2})\s*[/\-.\s]\s*(\d{4}|\d{2})\s*$/.exec(text);
            return m ? m[1]!.padStart(2, '0') + m[2]!.slice(-2) : text;
          },
          validate: (raw) => {
            const month = Number(raw.slice(0, 2));
            if (month < 1 || month > 12) return false;
            const now = resolveNow(options.now);
            const year = 2000 + Number(raw.slice(2, 4));
            return year * 12 + month >= now.getFullYear() * 12 + now.getMonth() + 1;
          },
        }),
        placeholder: 'MM/YY',
        inputMode: 'numeric',
        autocomplete: 'cc-exp',
      };
    case 'cvv': {
      const size = options.cardType ? CARD_TYPES[options.cardType].cvvLength : null;
      return {
        engine: patternEngine({
          items: parsePattern(size === 3 ? '000' : '0000'),
          minLength: size ?? 3,
          validate: (raw) => (size ? raw.length === size : raw.length === 3 || raw.length === 4),
        }),
        placeholder: size === 4 ? '0000' : '000',
        inputMode: 'numeric',
        autocomplete: 'cc-csc',
      };
    }
    case 'inr': {
      const engine = numberEngine(options);
      const decimals = options.decimals ?? 2;
      const symbol = options.symbol === undefined || options.symbol === true ? '₹' : options.symbol || '';
      return {
        engine,
        placeholder: `${symbol}0${decimals > 0 ? `.${'0'.repeat(decimals)}` : ''}`,
        inputMode: options.allowNegative ? 'text' : decimals > 0 ? 'decimal' : 'numeric',
      };
    }
    default:
      return undefined;
  }
}
