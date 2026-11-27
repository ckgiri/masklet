// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { attachMask, createMask, type MaskInput } from '../src/index';
import { backspace, del, given, insert, paste, setNativeValue, setup, show, typeText } from './dom-helpers';
import { withLuhn } from './fixtures';

describe('typing', () => {
  it.each<[MaskInput, string, string, string]>([
    ['aadhaar', '|', '2', '2|'],
    ['aadhaar', '234|', '5', '2345|'],
    ['aadhaar', '2345|', '6', '2345 6|'],
    ['aadhaar', '2345 |6', '7', '2345 7|6'],
    ['aadhaar', '2345| 6', '7', '2345 7|6'],
    ['aadhaar', '23|45', '9', '239|4 5'],
    ['aadhaar', '23|45', 'x', '23|45'],
    ['aadhaar', '|', '1', '|'],
    ['aadhaar', '2345 6789 0124|', '5', '2345 6789 0124|'],
    ['aadhaar', '2345 67|89 0124', '5', '2345 67|89 0124'],
    ['date-dmy', '1|', '2', '12|'],
    ['date-dmy', '12|', '0', '12/0|'],
    ['date-dmy', '12|', '/', '12|'],
    ['date-dmy', '12|/05', '/', '12/|05'],
    ['date-dmy', '12/05|', '2', '12/05/2|'],
    ['phone-in', '|', '9', '+91 9|'],
    ['phone-in', '|', '0', '|'],
    ['phone-in', '+91 9876|', '5', '+91 98765|'],
    ['phone-in', '+91 98765|', '4', '+91 98765 4|'],
    ['phone-us', '(201|', '5', '(201) 5|'],
    ['phone-us', '|', '2', '(2|'],
    ['pan', 'ABC|', 'p', 'ABCP|'],
    ['pan', 'ABCPK|', 'x', 'ABCPK|'],
    ['ifsc', 'ABCD|', 'o', 'ABCD0|'],
    ['card', '378|', '2', '3782|'],
    ['card', '3782|', '8', '3782 8|'],
    ['card', '3782 82246|', '3', '3782 822463|'],
    ['card', '3782 822463|', '1', '3782 822463 1|'],
    ['time', '2|', '3', '23|'],
    ['time', '23|', '7', '23|'],
    ['inr', '|', '1', '₹1|'],
    ['inr', '₹123|', '4', '₹1,234|'],
    ['inr', '₹1,234|', '5', '₹12,345|'],
    ['inr', '₹1|,234', '0', '₹10|,234'],
    ['inr', '₹|1,234', '5', '₹5|1,234'],
    ['inr', '₹1,234|', '.', '₹1,234.|'],
    ['inr', '₹1,234.5|', '.', '₹1,234.5|'],
    ['inr', '₹1,234.56|', '7', '₹1,234.56|'],
    ['inr', '₹1,234|', 'a', '₹1,234|'],
    ['inr', '₹1,234|', '-', '₹1,234|'],
  ])('%s: %j + type %j -> %j', (mask, before, key, after) => {
    const { input, handle } = setup(mask);
    given(input, handle, before);
    insert(input, key);
    expect(show(input)).toBe(after);
  });

  it('types a whole Aadhaar number key by key', () => {
    const { input, changes } = setup('aadhaar');
    typeText(input, '234567890124');
    expect(show(input)).toBe('2345 6789 0124|');
    expect(changes.length).toBe(12);
    expect(changes.at(-1)).toEqual(['234567890124', '2345 6789 0124', true]);
    expect(changes[3]).toEqual(['2345', '2345', false]);
  });

  it('types a phone number with the +91 prefix added', () => {
    const { input } = setup('phone-in');
    typeText(input, '9876543210');
    expect(show(input)).toBe('+91 98765 43210|');
  });

  it('types an amount with Indian grouping', () => {
    const { input, changes } = setup('inr');
    typeText(input, '12345678.50');
    expect(show(input)).toBe('₹1,23,45,678.50|');
    expect(changes.at(-1)).toEqual(['12345678.50', '₹1,23,45,678.50', true]);
  });

  it('allows a minus sign at the start when allowNegative is set', () => {
    const { input } = setup(createMask('inr', { allowNegative: true }));
    typeText(input, '-1234');
    expect(show(input)).toBe('-₹1,234|');
    input.setSelectionRange(3, 3);
    insert(input, '-');
    expect(input.value).toBe('-₹1,234');
  });
});

describe('Backspace', () => {
  it.each<[MaskInput, string, string]>([
    ['aadhaar', '2345 6|', '2345|'],
    ['aadhaar', '2345 |6789', '234|6 789'],
    ['aadhaar', '23|45 6789', '2|456 789'],
    ['aadhaar', '2|', '|'],
    ['aadhaar', '2345 [6789] 0124', '2345 |0124'],
    ['phone-us', '(201) |555', '(20|5) 55'],
    ['phone-us', '(|201', '(|201'],
    ['phone-us', '(2|01', '(|01'],
    ['phone-in', '+91 9|', '|'],
    ['phone-in', '+91 |98765', '+91 |98765'],
    ['phone-in', '+91 98765 |4', '+91 9876|4'],
    ['date-dmy', '12/|05', '1|0/5'],
    ['date-dmy', '12/05/|2026', '12/0|2/026'],
    ['card', '3782 |822463 10005', '378|8 224631 0005'],
    ['inr', '₹1,|234', '₹|234'],
    ['inr', '₹1|', '|'],
    ['inr', '₹12,3|45', '₹1,2|45'],
    ['inr', '₹|1,234', '₹|1,234'],
    ['inr', '₹1,234.|5', '₹12,34|5'],
    ['inr', '₹1,00,000|', '₹10,000|'],
  ])('%s: %j -> %j', (mask, before, after) => {
    const { input, handle } = setup(mask);
    given(input, handle, before);
    backspace(input);
    expect(show(input)).toBe(after);
  });
});

describe('Delete', () => {
  it.each<[MaskInput, string, string]>([
    ['aadhaar', '2345| 6789', '2345| 789'],
    ['aadhaar', '23|45 6789', '23|56 789'],
    ['aadhaar', '2345 6789|', '2345 6789|'],
    ['phone-us', '(201|) 555', '(201|) 55'],
    ['date-dmy', '1|2/05', '1|0/5'],
    ['date-dmy', '12|/05/2026', '12|/52/026'],
    ['inr', '₹1|,234', '₹1|34'],
    ['inr', '|₹1,234', '₹|234'],
    ['inr', '₹1,234|', '₹1,234|'],
    ['inr', '₹1,234|.50', '₹1,23,4|50'],
  ])('%s: %j -> %j', (mask, before, after) => {
    const { input, handle } = setup(mask);
    given(input, handle, before);
    del(input);
    expect(show(input)).toBe(after);
  });
});

describe('selecting and replacing', () => {
  it.each<[MaskInput, string, string, string]>([
    ['date-dmy', '12/[05]/2026', '1', '12/1|2/026'],
    ['date-dmy', '[12/05/2026]', '3', '3|'],
    ['aadhaar', '2345 [6789] 0124', 'x', '2345 [6789] 0124'],
    ['aadhaar', '2345 [6789] 0124', '1', '2345 1|012 4'],
    ['phone-in', '+91 [98765] 43210', '7', '+91 7|4321 0'],
    ['pan', '[ABCPK]1234Z', 'x', 'X|Z'],
    ['inr', '₹1,[234]', '9', '₹19|'],
    ['inr', '[₹1,234]', '7', '₹7|'],
    ['inr', '₹1,[234]', 'x', '₹1,[234]'],
  ])('%s: %j + type %j -> %j', (mask, before, key, after) => {
    const { input, handle } = setup(mask);
    given(input, handle, before);
    insert(input, key);
    expect(show(input)).toBe(after);
  });
});

describe('pasting', () => {
  it.each<[MaskInput, string, string, string]>([
    ['phone-in', '|', '+91 98765 43210', '+91 98765 43210|'],
    ['phone-in', '|', '919876543210', '+91 98765 43210|'],
    ['phone-in', '|', '098765 43210', '+91 98765 43210|'],
    ['phone-in', '+91 [98765] 43210', '77777', '+91 77777 |43210'],
    ['aadhaar', '|', '2345-6789-0124', '2345 6789 0124|'],
    ['aadhaar', '2345|', '6789 0124', '2345 6789 0124|'],
    ['aadhaar', '23|45', '6789', '2367 89|45'],
    ['aadhaar', '2345 6789 0124|', '9', '2345 6789 0124|'],
    ['aadhaar', '2345 678|9', '0000', '2345 6780 000|9'],
    ['aadhaar', '[2345 6789 0124]', '3456 7890 1238', '3456 7890 1238|'],
    ['pan', '|', 'abcpk1234z', 'ABCPK1234Z|'],
    ['date-dmy', '|', '25/12/2026', '25/12/2026|'],
    ['card', '[4111 1111 1111 1111]', '378282246310005', '3782 822463 10005|'],
    ['card', '|', '3782-822463-10005', '3782 822463 10005|'],
    ['card-expiry', '|', '12/2027', '12/27|'],
    ['inr', '|', '₹1,23,456.50', '₹1,23,456.50|'],
    ['inr', '₹1,000|', 'Rs. 500', '₹10,00,500|'],
    ['inr', '₹1,000|', 'abc', '₹1,000|'],
  ])('%s: %j + paste %j -> %j', (mask, before, text, after) => {
    const { input, handle } = setup(mask);
    given(input, handle, before);
    paste(input, text);
    expect(show(input)).toBe(after);
  });
});

describe('IME composition', () => {
  it('waits until the composition ends, then formats', () => {
    const { input, changes } = setup('pincode');
    input.dispatchEvent(new CompositionEvent('compositionstart', { data: '' }));
    setNativeValue(input, '５６');
    input.setSelectionRange(2, 2);
    input.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', data: '５６', isComposing: true }));
    expect(input.value).toBe('５６');
    expect(changes).toEqual([]);
    setNativeValue(input, '５６０００１');
    input.setSelectionRange(6, 6);
    input.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', data: '５６０００１', isComposing: true }));
    expect(changes).toEqual([]);
    input.dispatchEvent(new CompositionEvent('compositionend', { data: '５６０００１' }));
    expect(show(input)).toBe('560001|');
    expect(changes).toEqual([['560001', '560001', true]]);
    // Chrome fires one more input event after compositionend. It must not change anything.
    input.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: '５６０００１' }));
    expect(changes.length).toBe(1);
  });

  it('formats Devanagari digits typed in the middle of a value', () => {
    const { input, handle } = setup('aadhaar');
    given(input, handle, '2345|');
    input.dispatchEvent(new CompositionEvent('compositionstart', { data: '' }));
    setNativeValue(input, '2345६७');
    input.setSelectionRange(6, 6);
    input.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', data: '६७', isComposing: true }));
    expect(input.value).toBe('2345६७');
    input.dispatchEvent(new CompositionEvent('compositionend', { data: '६७' }));
    expect(show(input)).toBe('2345 67|');
  });

  it('ignores input events flagged isComposing even without compositionstart', () => {
    const { input } = setup('pincode');
    setNativeValue(input, '５');
    input.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', data: '５', isComposing: true }));
    expect(input.value).toBe('５');
    input.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: '５' }));
    expect(input.value).toBe('5');
  });
});

describe('attachMask', () => {
  it('formats the existing value and sets inputmode and autocomplete', () => {
    document.body.innerHTML = '<input id="f" value="9876543210">';
    const input = document.querySelector<HTMLInputElement>('#f')!;
    const detach = attachMask(input, 'phone-in');
    expect(input.value).toBe('+91 98765 43210');
    expect(input.getAttribute('inputmode')).toBe('tel');
    expect(input.getAttribute('autocomplete')).toBe('tel');
    expect(detach.raw).toBe('9876543210');
    expect(detach.complete).toBe(true);
    expect(detach.valid).toBe(true);
    detach();
    expect(input.hasAttribute('inputmode')).toBe(false);
    expect(input.hasAttribute('autocomplete')).toBe(false);
    expect(input.value).toBe('+91 98765 43210');
  });

  it('keeps attributes you set yourself', () => {
    document.body.innerHTML = '<input id="f" inputmode="text" autocomplete="off">';
    const input = document.querySelector<HTMLInputElement>('#f')!;
    const detach = attachMask(input, 'card');
    expect(input.getAttribute('inputmode')).toBe('text');
    expect(input.getAttribute('autocomplete')).toBe('off');
    detach();
    expect(input.getAttribute('inputmode')).toBe('text');
  });

  it('sets autocapitalize for upper case masks', () => {
    const { input } = setup('gstin');
    expect(input.getAttribute('autocapitalize')).toBe('characters');
    expect(input.getAttribute('inputmode')).toBe('text');
  });

  it('uses the value option instead of the current value', () => {
    const { input, handle } = setup('date-dmy', { value: '25122026' });
    expect(input.value).toBe('25/12/2026');
    expect(handle.value).toBe('25/12/2026');
  });

  it('stops formatting after detach', () => {
    const { input, handle, changes } = setup('pincode');
    handle();
    handle(); // calling twice is safe
    typeText(input, 'ab');
    expect(input.value).toBe('ab');
    expect(changes).toEqual([]);
  });

  it('setValue formats and does not call onChange', () => {
    const { input, handle, changes } = setup('card');
    handle.setValue('4111111111111111');
    expect(input.value).toBe('4111 1111 1111 1111');
    expect(handle.raw).toBe('4111111111111111');
    expect(changes).toEqual([]);
  });

  it('cleans up rupee amounts on blur', () => {
    const { input, changes } = setup('inr');
    typeText(input, '007.');
    expect(input.value).toBe('₹007.');
    input.dispatchEvent(new FocusEvent('blur'));
    expect(input.value).toBe('₹7');
    expect(changes.at(-1)).toEqual(['7', '₹7', true]);
  });

  it('does nothing on blur for pattern masks', () => {
    const { input, changes } = setup('aadhaar');
    typeText(input, '23');
    input.dispatchEvent(new FocusEvent('blur'));
    expect(input.value).toBe('23');
    expect(changes.length).toBe(2);
  });

  it('handles autofill that replaces the whole value', () => {
    const { input, changes } = setup('phone-in');
    setNativeValue(input, '+919876543210');
    input.dispatchEvent(new Event('input'));
    expect(input.value).toBe('+91 98765 43210');
    expect(changes).toEqual([['9876543210', '+91 98765 43210', true]]);
  });

  it('does not move the caret when the input is not focused', () => {
    const { input, handle } = setup('pincode');
    input.blur();
    const spy = vi.spyOn(input, 'setSelectionRange');
    handle.setValue('560');
    setNativeValue(input, '5600');
    input.dispatchEvent(new Event('input'));
    expect(input.value).toBe('5600');
    expect(spy).not.toHaveBeenCalled();
  });

  it('does not throw when the input does not support selection (type="number")', () => {
    const { input } = setup('pincode');
    input.setSelectionRange = () => {
      throw new Error('not supported');
    };
    setNativeValue(input, '5');
    expect(() => input.dispatchEvent(new Event('input'))).not.toThrow();
    expect(input.value).toBe('5');
  });

  it('throws a clear error without an element', () => {
    // @ts-expect-error checking a wrong call from plain JavaScript
    expect(() => attachMask(null, 'pan')).toThrow(/needs an <input>/);
  });

  it('a long RuPay number is grouped 4-4-4-4', () => {
    const { input } = setup('card');
    paste(input, withLuhn('607000000000000'));
    expect(input.value).toMatch(/^6070 0000 0000 000\d$/);
  });
});
