// attachMask(): connects a mask to an <input> element in the browser.
import type { Change, EditResult } from './engine';
import { resolveMask, type MaskInput } from './mask';

/** Called after every change the user makes. */
export type MaskChangeHandler = (raw: string, formatted: string, complete: boolean) => void;

/** Options for {@link attachMask}. */
export interface AttachMaskOptions {
  /** Called after each change with the raw value, the formatted value and whether it is complete. */
  onChange?: MaskChangeHandler;
  /** The starting value, raw or formatted. Default: the input's current value. */
  value?: string;
}

/**
 * What {@link attachMask} returns: call it to remove the mask.
 * It also has `setValue()` and read-only `raw`, `value` and `complete`.
 */
export interface MaskHandle {
  /** Removes the mask: event listeners and the attributes masklet added. The value stays. */
  (): void;
  /** Sets a new value (raw or formatted). Does not call `onChange`. */
  setValue(value: string): void;
  /** The current raw value. */
  readonly raw: string;
  /** The current formatted value. */
  readonly value: string;
  /** `true` when every required character has been typed. */
  readonly complete: boolean;
  /** `true` when the value is complete and passes the mask's checks. */
  readonly valid: boolean;
}

interface Selection {
  start: number;
  end: number;
}

/**
 * Sets the value through the native setter. React replaces the setter on each input to
 * track values. Going around it lets React see our change and fire its onChange.
 */
function writeValue(input: HTMLInputElement, value: string): void {
  if (input.value === value) return;
  let proto: object | null = Object.getPrototypeOf(input);
  while (proto) {
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc?.set) {
      desc.set.call(input, value);
      return;
    }
    proto = Object.getPrototypeOf(proto);
  }
  input.value = value;
}

function setCaret(input: HTMLInputElement, start: number, end = start): void {
  if (input.ownerDocument.activeElement !== input) return;
  try {
    input.setSelectionRange(start, end);
  } catch {
    // Inputs like type="number" do not support selection.
  }
}

/**
 * Finds what changed between the old and new text. The browser puts the caret at the end
 * of what was typed or pasted, so everything after the caret is the unchanged end.
 */
function findChange(old: string, next: string, caret: number): Omit<Change, 'direction'> {
  const at = Math.max(0, Math.min(caret, next.length));
  let suffix = Math.min(next.length - at, old.length);
  while (suffix > 0 && old.slice(old.length - suffix) !== next.slice(next.length - suffix)) suffix--;
  const maxPrefix = Math.min(old.length, next.length) - suffix;
  let prefix = 0;
  while (prefix < maxPrefix && old[prefix] === next[prefix]) prefix++;
  return { start: prefix, end: old.length - suffix, inserted: next.slice(prefix, next.length - suffix) };
}

/**
 * Adds a mask to an `<input>`. The user types and the value is formatted as they go.
 * The caret stays in the right place when typing in the middle, deleting, replacing a selection
 * and pasting. Text typed with an IME (for example on Chinese or Japanese keyboards) is formatted
 * when the composition ends.
 *
 * It also sets `inputmode`, `autocomplete` and `autocapitalize` when the input does not have them.
 * Use `type="text"` or `type="tel"`: `type="number"` does not let scripts move the caret.
 *
 * @returns a function that removes the mask. It also has `setValue()`, `raw`, `value`, `complete` and `valid`.
 *
 * @example
 * const detach = attachMask(document.querySelector('#aadhaar'), 'aadhaar', {
 *   onChange: (raw, formatted, complete) => console.log(raw, formatted, complete),
 * })
 */
export function attachMask(input: HTMLInputElement, mask: MaskInput, options: AttachMaskOptions = {}): MaskHandle {
  if (!input || typeof input.addEventListener !== 'function') {
    throw new TypeError('masklet: attachMask needs an <input> element');
  }
  const m = resolveMask(mask);
  const engine = m._engine;
  let raw = engine.parse(options.value ?? input.value);
  let value = engine.render(raw);
  let sel: Selection = { start: value.length, end: value.length };
  let direction: Change['direction'] = 'backward';
  let composing = false;
  let pending = false;
  let attached = true;

  writeValue(input, value);

  const added: string[] = [];
  const hint = (name: string, v: string | undefined) => {
    if (v && !input.hasAttribute(name)) {
      input.setAttribute(name, v);
      added.push(name);
    }
  };
  hint('inputmode', m.inputMode);
  hint('autocomplete', m.autocomplete);
  hint('autocapitalize', m.autocapitalize);

  const readSel = (): Selection => {
    const len = input.value.length;
    return { start: input.selectionStart ?? len, end: input.selectionEnd ?? len };
  };

  const emit = () => options.onChange?.(engine.clean(raw), value, engine.complete(raw));

  const apply = (result: EditResult) => {
    const changed = result.raw !== raw || result.value !== value;
    raw = result.raw;
    value = result.value;
    writeValue(input, value);
    setCaret(input, result.caret);
    sel = { start: result.caret, end: result.caret };
    if (changed) emit();
  };

  const process = () => {
    pending = false;
    const next = input.value;
    if (next === value) return;
    const caret = input.selectionEnd ?? next.length;
    const found = findChange(value, next, caret);
    let result: EditResult | null;
    if (value === '' || (found.start === 0 && found.end === value.length)) {
      // The whole value was replaced: typed into an empty field, select-all and paste, or autofill.
      const r = engine.parse(next);
      const v = engine.render(r);
      result = { raw: r, value: v, caret: v.length };
    } else {
      result = engine.edit({ raw, value }, { ...found, direction });
    }
    direction = 'backward';
    if (result) {
      apply(result);
    } else {
      writeValue(input, value);
      setCaret(input, sel.start, sel.end);
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    sel = readSel();
    direction = e.key === 'Delete' ? 'forward' : 'backward';
  };
  const onBeforeInput = (e: Event) => {
    if (composing) return;
    sel = readSel();
    pending = true;
    const type = (e as InputEvent).inputType || '';
    direction = /Forward$/.test(type) ? 'forward' : 'backward';
  };
  const onSelect = () => {
    // Between beforeinput and input, the browser has already changed the selection.
    if (!composing && !pending) sel = readSel();
  };
  const onInput = (e: Event) => {
    if (composing || (e as InputEvent).isComposing) return;
    process();
  };
  const onCompositionStart = () => {
    composing = true;
  };
  const onCompositionEnd = () => {
    composing = false;
    process();
  };
  const onBlur = () => {
    if (!engine.blur) return;
    const r = engine.blur(raw);
    if (r === raw) return;
    raw = r;
    value = engine.render(r);
    writeValue(input, value);
    emit();
  };

  const listeners: [string, EventListener][] = [
    ['keydown', onKeyDown as EventListener],
    ['beforeinput', onBeforeInput],
    ['select', onSelect],
    ['keyup', onSelect],
    ['mouseup', onSelect],
    ['focus', onSelect],
    ['input', onInput],
    ['compositionstart', onCompositionStart],
    ['compositionend', onCompositionEnd],
    ['blur', onBlur],
  ];
  for (const [type, fn] of listeners) input.addEventListener(type, fn);

  const detach = (() => {
    if (!attached) return;
    attached = false;
    for (const [type, fn] of listeners) input.removeEventListener(type, fn);
    for (const name of added) input.removeAttribute(name);
  }) as MaskHandle;

  Object.defineProperties(detach, {
    setValue: {
      value: (next: string) => {
        raw = engine.parse(next ?? '');
        value = engine.render(raw);
        writeValue(input, value);
        sel = { start: value.length, end: value.length };
      },
    },
    raw: { get: () => engine.clean(raw), enumerable: true },
    value: { get: () => value, enumerable: true },
    complete: { get: () => engine.complete(raw), enumerable: true },
    valid: { get: () => engine.valid(raw), enumerable: true },
  });
  return detach;
}
