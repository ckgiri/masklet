// Helpers that act like a browser: they change the value the way typing, deleting and pasting do,
// then fire the same events (keydown, beforeinput, input).
import { attachMask, type AttachMaskOptions, type MaskInput } from '../src/index';

export function setNativeValue(input: HTMLInputElement, value: string): void {
  const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!;
  desc.set!.call(input, value);
}

function fire(input: HTMLInputElement, key: string, inputType: string, data: string | null, apply: () => void): void {
  input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  input.dispatchEvent(new InputEvent('beforeinput', { inputType, data, bubbles: true, cancelable: true }));
  apply();
  input.dispatchEvent(new InputEvent('input', { inputType, data, bubbles: true }));
}

/** Inserts text at the caret or over the selection, like typing one key or pasting. */
export function insert(input: HTMLInputElement, text: string, inputType = 'insertText'): void {
  const s = input.selectionStart!;
  const e = input.selectionEnd!;
  const v = input.value;
  fire(input, inputType === 'insertText' ? text : 'v', inputType, text, () => {
    setNativeValue(input, v.slice(0, s) + text + v.slice(e));
    input.setSelectionRange(s + text.length, s + text.length);
  });
}

export function typeText(input: HTMLInputElement, text: string): void {
  for (const ch of text) insert(input, ch);
}

export function paste(input: HTMLInputElement, text: string): void {
  insert(input, text, 'insertFromPaste');
}

export function backspace(input: HTMLInputElement): void {
  const s = input.selectionStart!;
  const e = input.selectionEnd!;
  const v = input.value;
  if (s === e && s === 0) return; // the browser does nothing
  const from = s === e ? s - 1 : s;
  fire(input, 'Backspace', 'deleteContentBackward', null, () => {
    setNativeValue(input, v.slice(0, from) + v.slice(e));
    input.setSelectionRange(from, from);
  });
}

export function del(input: HTMLInputElement): void {
  const s = input.selectionStart!;
  const e = input.selectionEnd!;
  const v = input.value;
  if (s === e && s === v.length) return;
  const to = s === e ? s + 1 : e;
  fire(input, 'Delete', 'deleteContentForward', null, () => {
    setNativeValue(input, v.slice(0, s) + v.slice(to));
    input.setSelectionRange(s, s);
  });
}

/** Shows the value with the caret as `|` and a selection as `[...]`. */
export function show(input: HTMLInputElement): string {
  const v = input.value;
  const s = input.selectionStart!;
  const e = input.selectionEnd!;
  if (s === e) return `${v.slice(0, s)}|${v.slice(s)}`;
  return `${v.slice(0, s)}[${v.slice(s, e)}]${v.slice(e)}`;
}

/** Creates a focused input with a mask. */
export function setup(mask: MaskInput, options: AttachMaskOptions = {}) {
  document.body.innerHTML = '';
  const input = document.createElement('input');
  input.type = 'text';
  document.body.append(input);
  input.focus();
  const changes: [string, string, boolean][] = [];
  const handle = attachMask(input, mask, {
    ...options,
    onChange: (raw, formatted, complete) => {
      changes.push([raw, formatted, complete]);
      options.onChange?.(raw, formatted, complete);
    },
  });
  return { input, handle, changes };
}

/** Puts a value with a caret (`|`) or selection (`[...]`) into the field. */
export function given(input: HTMLInputElement, handle: { setValue(v: string): void }, marked: string): void {
  const value = marked.replace(/[|[\]]/g, '');
  handle.setValue(value);
  if (input.value !== value) throw new Error(`setValue("${value}") gave "${input.value}"`);
  const bar = marked.indexOf('|');
  if (bar >= 0) {
    input.setSelectionRange(bar, bar);
  } else {
    const s = marked.indexOf('[');
    const e = marked.indexOf(']') - 1;
    input.setSelectionRange(s, e);
  }
}
