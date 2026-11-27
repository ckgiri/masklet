// createMask() and the one-call helpers format(), unformat(), isComplete() and validate().
import type { Engine } from './engine';
import { digitsOnlyItems, hasUpperSlots, parsePattern, patternEngine, type Tokens } from './pattern';
import { buildPreset, type InputMode, type PresetName, type PresetOptions } from './presets';

/** Options for {@link createMask}. Each mask reads only the options it needs. */
export interface MaskOptions extends PresetOptions {
  /** Pattern masks: your own tokens, or changes to the built-in ones. */
  tokens?: Tokens;
  /** An extra check that `validate()` runs on the raw value, after the mask's own checks. */
  validate?: (raw: string) => boolean;
  /** Replaces the mask's `placeholder` text. */
  placeholder?: string;
}

/** A ready-to-use mask. Create one with {@link createMask}. */
export interface Mask {
  /** The preset name or pattern this mask was made from. */
  readonly name: string;
  /** `'pattern'` for fixed layouts, `'number'` for amounts (`inr`). */
  readonly kind: 'pattern' | 'number';
  /** Formats raw or formatted text. Characters that do not fit are dropped. */
  format(value: string | number | null | undefined): string;
  /** Returns the raw value: only the user's characters. For `inr`, a number string like `'12345.5'`. */
  unformat(value: string | number | null | undefined): string;
  /** `true` when every required character has been typed. */
  isComplete(value: string | number | null | undefined): boolean;
  /** `true` when the value is complete and passes the mask's checks (like a checksum or a real date). */
  validate(value: string | number | null | undefined): boolean;
  /** A short hint for the field's `placeholder`, like `'DD/MM/YYYY'`. */
  readonly placeholder: string;
  /** The keyboard a phone should show: the `inputmode` attribute. */
  readonly inputMode: InputMode;
  /** The browser autofill hint (the `autocomplete` attribute), if there is a standard one. */
  readonly autocomplete: string | undefined;
  /** `'characters'` for masks that use upper case letters, so phones start with capitals. */
  readonly autocapitalize: string | undefined;
  /** A text that is the same for masks with the same settings. Used to avoid needless work in React. */
  readonly key: string;
  /** @internal */
  readonly _engine: Engine;
}

/** What you can pass as a mask: a preset name, a pattern string, or a mask from {@link createMask}. */
export type MaskInput = PresetName | (string & {}) | Mask;

const functionIds = new WeakMap<object, number>();
let nextFunctionId = 1;

function optionsKey(options: MaskOptions): string {
  return JSON.stringify(options, (_key, value: unknown) => {
    if (value instanceof RegExp) return `re:${value.toString()}`;
    if (value instanceof Date) return `date:${value.getTime()}`;
    if (typeof value === 'function') {
      let id = functionIds.get(value);
      if (!id) functionIds.set(value, (id = nextFunctionId++));
      return `fn:${id}`;
    }
    return value;
  });
}

function text(value: string | number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

/** `true` if the value is a mask made by {@link createMask}. */
export function isMask(value: unknown): value is Mask {
  return typeof value === 'object' && value !== null && typeof (value as Mask)._engine === 'object';
}

/**
 * Creates a mask from a preset name (like `'aadhaar'`) or a pattern (like `'00/00/0000'`).
 *
 * Pattern tokens: `0` or `9` is a digit, `a` is a letter, `A` is a letter made upper case,
 * `*` is a letter or digit, `X` is a letter or digit made upper case, and `\` makes the next
 * character fixed. Every other character is fixed: the mask adds it by itself.
 * A preset name always wins over a pattern with the same text.
 *
 * @example
 * const pan = createMask('pan')
 * pan.format('abcpk1234z') // => 'ABCPK1234Z'
 * pan.validate('ABCPK1234Z') // => true
 */
export function createMask(mask: PresetName | (string & {}), options: MaskOptions = {}): Mask {
  if (typeof mask !== 'string') throw new TypeError('masklet: the mask must be a preset name or a pattern string');
  const preset = buildPreset(mask, options);
  let engine: Engine;
  let placeholder: string;
  let inputMode: InputMode;
  let autocomplete: string | undefined;
  let autocapitalize: string | undefined;
  if (preset) {
    ({ engine, placeholder, inputMode, autocomplete, autocapitalize } = preset);
  } else {
    if (!mask) throw new TypeError('masklet: the pattern is empty');
    const items = parsePattern(mask, options.tokens);
    if (!items.some((item) => item.fixed === undefined)) {
      throw new TypeError(`masklet: the pattern "${mask}" has no places to type into`);
    }
    engine = patternEngine({ items });
    placeholder = mask.replace(/\\(.)/g, '$1');
    inputMode = digitsOnlyItems(items) ? 'numeric' : 'text';
    autocapitalize = hasUpperSlots(items) ? 'characters' : undefined;
  }
  const extra = options.validate;
  if (extra) {
    const base = engine;
    engine = { ...base, valid: (raw) => base.valid(raw) && extra(base.clean(raw)) };
  }
  const e = engine;
  return Object.freeze({
    name: mask,
    kind: e.kind,
    format: (value) => e.render(e.parse(text(value))),
    unformat: (value) => e.clean(e.parse(text(value))),
    isComplete: (value) => e.complete(e.parse(text(value))),
    validate: (value) => e.valid(e.parse(text(value))),
    placeholder: options.placeholder ?? placeholder,
    inputMode,
    autocomplete,
    autocapitalize,
    key: `${mask}\u0000${optionsKey(options)}`,
    _engine: e,
  } satisfies Mask);
}

const cache = new Map<string, Mask>();

/** Turns any {@link MaskInput} into a {@link Mask}. Masks made from plain strings are cached. */
export function resolveMask(mask: MaskInput): Mask {
  if (isMask(mask)) return mask;
  let found = cache.get(mask);
  if (!found) {
    found = createMask(mask);
    if (cache.size > 200) cache.clear();
    cache.set(mask, found);
  }
  return found;
}

/**
 * Formats a value with a mask. The value can be raw (`'234567890124'`) or already formatted.
 *
 * @example format('9876543210', 'phone-in') // => '+91 98765 43210'
 */
export function format(value: string | number | null | undefined, mask: MaskInput): string {
  return resolveMask(mask).format(value);
}

/**
 * Returns the raw value: only the characters the user typed, without the mask's fixed characters.
 * For `inr` it returns a plain number string.
 *
 * @example unformat('+91 98765 43210', 'phone-in') // => '9876543210'
 * @example unformat('₹1,23,456.50', 'inr') // => '123456.50'
 */
export function unformat(value: string | number | null | undefined, mask: MaskInput): string {
  return resolveMask(mask).unformat(value);
}

/**
 * `true` when every required character has been typed. It does not run checksums: use {@link validate}.
 *
 * @example isComplete('12/05', 'date-dmy') // => false
 */
export function isComplete(value: string | number | null | undefined, mask: MaskInput): boolean {
  return resolveMask(mask).isComplete(value);
}

/**
 * `true` when the value is complete and passes the mask's checks, like the Aadhaar checksum or a real date.
 *
 * @example validate('29/02/2024', 'date-dmy') // => true (2024 is a leap year)
 */
export function validate(value: string | number | null | undefined, mask: MaskInput): boolean {
  return resolveMask(mask).validate(value);
}
