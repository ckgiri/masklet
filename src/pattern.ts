// Pattern masks: a fixed layout of slots (the user's characters) and fixed characters.
import { normalizeChar, normalizeText } from './chars';
import type { Change, EditResult, EditState, Engine } from './engine';

/** A place in the mask where the user types one character. */
export interface Slot {
  readonly fixed?: undefined;
  /** Which characters this slot accepts when the user types them (tested one character at a time). */
  readonly test: RegExp;
  /**
   * Which characters may stay in this slot when other characters move into it after a deletion.
   * Lets a slot be strict about typing (only 6-9) without dropping the user's digits. Default: `test`.
   */
  readonly loose?: RegExp;
  /** Changes the accepted character, for example to upper case. */
  readonly transform?: (ch: string) => string;
}

/** A character the mask adds by itself, like `/` in a date. */
export interface Fixed {
  readonly fixed: string;
}

/** One position in a pattern mask. */
export type Item = Slot | Fixed;

/**
 * Describes your own token: a pattern character that stands for one user character.
 * `transform: 'upper'` turns letters upper case.
 */
export interface TokenDefinition {
  /** Which characters the token accepts, like `/[0-9a-f]/i`. Tested one character at a time. */
  pattern: RegExp;
  /** `'upper'`, `'lower'`, or a function that changes the accepted character. */
  transform?: 'upper' | 'lower' | ((ch: string) => string);
}

/** Your own tokens, by pattern character. A plain RegExp is short for `{ pattern }`. */
export type Tokens = Record<string, RegExp | TokenDefinition>;

const upper = (ch: string) => ch.toUpperCase();
const lower = (ch: string) => ch.toLowerCase();

/** The built-in tokens. */
export const DEFAULT_TOKENS: Readonly<Record<string, TokenDefinition>> = Object.freeze({
  '0': { pattern: /\d/ },
  '9': { pattern: /\d/ },
  a: { pattern: /[a-z]/i },
  A: { pattern: /[a-z]/i, transform: 'upper' },
  '*': { pattern: /[a-z\d]/i },
  X: { pattern: /[a-z\d]/i, transform: 'upper' },
});

function toSlot(def: RegExp | TokenDefinition): Slot {
  const d: TokenDefinition = def instanceof RegExp ? { pattern: def } : def;
  // Drop the g and y flags: they make RegExp.test() remember its last position.
  const test = new RegExp(d.pattern.source, d.pattern.flags.replace(/[gy]/g, ''));
  const t = d.transform;
  const transform = t === 'upper' ? upper : t === 'lower' ? lower : t;
  return transform ? { test, transform } : { test };
}

/**
 * Turns a pattern string into mask items.
 * Tokens become slots, `\` makes the next character fixed, everything else is fixed.
 */
export function parsePattern(pattern: string, tokens?: Tokens): Item[] {
  const all: Record<string, RegExp | TokenDefinition> = { ...DEFAULT_TOKENS, ...tokens };
  const items: Item[] = [];
  const chars = Array.from(pattern);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    if (ch === '\\' && i + 1 < chars.length) {
      items.push({ fixed: chars[++i]! });
    } else if (Object.prototype.hasOwnProperty.call(all, ch)) {
      items.push(toSlot(all[ch]!));
    } else {
      items.push({ fixed: ch });
    }
  }
  return items;
}

/** A digit slot. */
export const digit: Slot = { test: /\d/ };

/** Settings for a pattern engine. */
export interface PatternConfig {
  /** The items, or a function that picks them from the raw value (used by the card mask). */
  items: readonly Item[] | ((raw: string) => readonly Item[]);
  /** Cleans pasted or full text before it is read, for example to remove a country code. */
  prepare?: (text: string) => string;
  /** How many characters make the value complete. Default: every slot. */
  minLength?: number;
  /** Your own completeness check. Replaces `minLength`. */
  complete?: (raw: string) => boolean;
  /** Extra checks for a complete value. */
  validate?: (raw: string) => boolean;
}

function accept(slot: Slot, ch: string, loose = false): string | null {
  const c = normalizeChar(ch);
  if (!(loose && slot.loose ? slot.loose : slot.test).test(c)) return null;
  return slot.transform ? slot.transform(c) : c;
}

function slotList(items: readonly Item[]): Slot[] {
  return items.filter((item): item is Slot => item.fixed === undefined);
}

function slotPositions(items: readonly Item[]): number[] {
  const out: number[] = [];
  items.forEach((item, i) => {
    if (item.fixed === undefined) out.push(i);
  });
  return out;
}

function rawIndexAt(items: readonly Item[], pos: number): number {
  let count = 0;
  for (let i = 0; i < pos && i < items.length; i++) if (items[i]!.fixed === undefined) count++;
  return count;
}

/** Creates the engine for a pattern mask. */
export function patternEngine(config: PatternConfig): Engine {
  const itemsFor = (raw: string): readonly Item[] =>
    typeof config.items === 'function' ? config.items(raw) : config.items;

  /** Puts characters into slots in order and drops the ones that do not fit. */
  const fit = (chars: string): string => {
    let input = chars;
    let out = '';
    for (let round = 0; round < 3; round++) {
      const slots = slotList(itemsFor(input));
      out = '';
      let si = 0;
      for (const ch of input) {
        if (si >= slots.length) break;
        const v = accept(slots[si]!, ch, true);
        if (v !== null) {
          out += v;
          si++;
        }
      }
      if (out === input) return out;
      input = out;
    }
    return out;
  };

  const parse = (text: string): string => {
    let t = normalizeText(String(text ?? ''));
    if (config.prepare) t = config.prepare(t);
    const items = itemsFor(t);
    // The fixed characters before the first slot, like "+91 " or "(".
    let first = 0;
    let prefix = '';
    while (first < items.length && items[first]!.fixed !== undefined) prefix += items[first++]!.fixed;
    // The mask always adds the prefix by itself. Remove it from the text if it is there,
    // and never read the user's characters as prefix characters (the 9 of "+91", for example).
    let body = t;
    const si0 = first;
    if (prefix) {
      const lead = t.trimStart();
      const short = prefix.trimEnd();
      if (lead.startsWith(prefix)) body = lead.slice(prefix.length);
      else if (short && lead.startsWith(short)) body = lead.slice(short.length);
    }
    let si = si0;
    let raw = '';
    for (const ch of body) {
      if (si >= items.length) break;
      let j = si;
      while (j < items.length && items[j]!.fixed !== undefined) j++;
      let k = -1;
      for (let x = si; x < j; x++) {
        if (items[x]!.fixed === ch) {
          k = x;
          break;
        }
      }
      if (k >= 0) {
        si = k + 1;
        continue;
      }
      if (j < items.length) {
        const v = accept(items[j] as Slot, ch);
        if (v !== null) {
          raw += v;
          si = j + 1;
        }
      }
    }
    return fit(raw);
  };

  const render = (raw: string): string => {
    const items = itemsFor(raw);
    const total = slotList(items).length;
    let out = '';
    let ri = 0;
    for (const item of items) {
      if (item.fixed !== undefined) {
        if (ri < raw.length || (ri === total && ri > 0)) out += item.fixed;
        else break;
      } else if (ri < raw.length) {
        out += raw[ri++];
      } else {
        break;
      }
    }
    return out;
  };

  const complete = (raw: string): boolean => {
    if (config.complete) return config.complete(raw);
    return raw.length > 0 && raw.length >= (config.minLength ?? slotList(itemsFor(raw)).length);
  };

  /** The result of an insertion: the caret goes after the k-th user character and any fixed characters after it. */
  const inserted = (raw: string, k: number): EditResult => {
    const items = itemsFor(raw);
    const value = render(raw);
    const pos = slotPositions(items);
    let caret = k <= 0 ? (pos[0] ?? 0) : (pos[k - 1] ?? value.length - 1) + 1;
    while (caret < value.length && items[caret]?.fixed !== undefined) caret++;
    return { raw, value, caret: Math.min(caret, value.length) };
  };

  const edit = (state: EditState, change: Change): EditResult | null => {
    const { raw, value } = state;
    const items = itemsFor(raw);
    let rs = Math.min(rawIndexAt(items, change.start), raw.length);
    let re = Math.min(rawIndexAt(items, change.end), raw.length);

    if (change.inserted === '') {
      // Only fixed characters were removed: remove the nearest user character instead.
      if (rs === re) {
        if (change.direction === 'forward') re = Math.min(rs + 1, raw.length);
        else rs = Math.max(0, rs - 1);
      }
      if (rs === re) {
        const caret = change.direction === 'forward' ? change.start : change.end;
        return { raw, value, caret: Math.min(caret, value.length) };
      }
      const next = fit(raw.slice(0, rs) + raw.slice(re));
      const nextValue = render(next);
      let caret: number;
      if (change.direction === 'forward' && change.start === change.end - 1) {
        // Delete key: the caret stays where it was.
        caret = Math.min(change.start, nextValue.length);
      } else {
        // Backspace or a removed selection: the caret goes where the removed characters were.
        caret = rs < next.length ? slotPositions(itemsFor(next))[rs]! : nextValue.length;
      }
      return { raw: next, value: nextValue, caret };
    }

    const base = raw.slice(0, rs);
    const after = raw.slice(re);
    // Text pasted at the start may be fully formatted, like "+91 98765 43210".
    const source = rs === 0 && Array.from(change.inserted).length > 1 ? parse(change.inserted) : change.inserted;
    let placed = '';
    for (const ch of source) {
      const slot = slotList(itemsFor(base + placed + ch + after))[base.length + placed.length];
      if (!slot) break;
      const v = accept(slot, ch);
      if (v !== null) placed += v;
    }
    // Never push the user's existing characters out of a full field.
    const room = slotList(itemsFor(base + placed + after)).length - base.length - after.length;
    if (placed.length > room) placed = placed.slice(0, Math.max(0, room));

    if (!placed) {
      if (rs !== re || change.start !== change.end) return null;
      // Typing a fixed character (like "/" in a date) moves the caret over it.
      let caret = change.start;
      const typed = Array.from(change.inserted);
      for (const ch of typed) {
        if (caret < value.length && items[caret]?.fixed === ch) caret++;
        else return null;
      }
      return { raw, value, caret };
    }
    return inserted(fit(base + placed + after), rs + placed.length);
  };

  return {
    kind: 'pattern',
    parse,
    render,
    clean: (raw) => raw,
    complete,
    valid: (raw) => complete(raw) && (config.validate ? config.validate(raw) : true),
    edit,
  };
}

/** `true` if every slot of the items accepts only digits. */
export function digitsOnlyItems(items: readonly Item[]): boolean {
  const slots = slotList(items);
  return slots.length > 0 && slots.every((s) => s.test.source === '\\d' || s.test.source === '[0-9]');
}

/** `true` if any slot turns letters upper case. */
export function hasUpperSlots(items: readonly Item[]): boolean {
  return slotList(items).some((s) => s.transform === upper);
}
