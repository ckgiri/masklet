// @vitest-environment happy-dom
// Runs the README examples against the built files in dist/.
import { act, cleanup, render, screen } from '@testing-library/react';
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { useState, type FormEvent } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { backspace, insert } from './dom-helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pkgDir = resolve(__dirname, '..');
beforeAll(() => {
  if (!existsSync(resolve(pkgDir, 'dist/react.js'))) execSync('npx tsup', { cwd: pkgDir, stdio: 'ignore' });
});

const lib = await import('../dist/index.js');
const reactLib = await import('../dist/react.js');
const {
  attachMask,
  createMask,
  detectCardType,
  format,
  formatINR,
  groupIndian,
  isComplete,
  isValidAadhaar,
  isValidCardNumber,
  isValidGSTIN,
  isValidIFSC,
  isValidPAN,
  isValidPincode,
  luhn,
  unformat,
  validate,
  verhoeffCheckDigit,
  PAN_HOLDER_TYPES,
  PRESET_NAMES,
  CARD_TYPES,
} = lib;
const { MaskedInput, useMask } = reactLib;

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

function typeInto(input: HTMLInputElement, text: string) {
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
  for (const ch of text) act(() => insert(input, ch));
}

describe('README: quick start', () => {
  it('plain JavaScript', () => {
    document.body.innerHTML = '<input id="aadhaar" type="text">';
    const log: unknown[][] = [];
    attachMask(document.querySelector<HTMLInputElement>('#aadhaar')!, 'aadhaar', {
      onChange: (raw: string, formatted: string, complete: boolean) => log.push([raw, formatted, complete]),
    });
    const input = document.querySelector<HTMLInputElement>('#aadhaar')!;
    input.focus();
    for (const ch of '234567890124') insert(input, ch);
    expect(log.at(-1)).toEqual(['234567890124', '2345 6789 0124', true]);
    expect(log.at(-2)![2]).toBe(false);
  });

  it('React', () => {
    const spy = vi.fn();
    function AadhaarField() {
      return <MaskedInput mask="aadhaar" name="aadhaar" onValueChange={(raw, formatted, complete) => spy(raw, formatted, complete)} />;
    }
    render(<AadhaarField />);
    typeInto(screen.getByRole('textbox') as HTMLInputElement, '234567890124');
    expect(spy).toHaveBeenLastCalledWith('234567890124', '2345 6789 0124', true);
  });

  it('step 3', () => {
    expect(isValidAadhaar('2345 6789 0124')).toBe(true);
    expect(isValidAadhaar('2345 6789 0125')).toBe(false);
  });
});

describe('README: usage', () => {
  it('Aadhaar', () => {
    expect(format('234567890124', 'aadhaar')).toBe('2345 6789 0124');
    expect(unformat('2345 6789 0124', 'aadhaar')).toBe('234567890124');
    expect(validate('2345 6789 0124', 'aadhaar')).toBe(true);
    expect(validate('2345 6789 0125', 'aadhaar')).toBe(false);
    document.body.innerHTML = '<input id="aadhaar">';
    const input = document.querySelector<HTMLInputElement>('#aadhaar')!;
    attachMask(input, 'aadhaar');
    input.focus();
    insert(input, '1');
    expect(input.value).toBe('');
  });

  it('PAN, IFSC and GSTIN', () => {
    expect(format('abcpk1234z', 'pan')).toBe('ABCPK1234Z');
    expect(format('abcd0001234', 'ifsc')).toBe('ABCD0001234');
    expect(format('27abcfk1234z1zl', 'gstin')).toBe('27ABCFK1234Z1ZL');
    expect(validate('ABCPK1234Z', 'pan')).toBe(true);
    expect(validate('ABCDE1234F', 'pan')).toBe(false);
    expect(validate('27ABCFK1234Z1ZL', 'gstin')).toBe(true);
    expect(format('abcdo001234', 'ifsc')).toBe('ABCD0001234');
    expect(Object.keys(PAN_HOLDER_TYPES).sort()).toEqual(['A', 'B', 'C', 'F', 'G', 'H', 'J', 'L', 'P', 'T']);
    expect(createMask('pan').autocapitalize).toBe('characters');
  });

  it('phone numbers', () => {
    expect(format('9876543210', 'phone-in')).toBe('+91 98765 43210');
    expect(format('919876543210', 'phone-in')).toBe('+91 98765 43210');
    expect(format('09876543210', 'phone-in')).toBe('+91 98765 43210');
    expect(unformat('+91 98765 43210', 'phone-in')).toBe('9876543210');
    expect(format('2015550123', 'phone-us')).toBe('(201) 555-0123');
    expect(format('+1 201 555 0123', 'phone-us')).toBe('(201) 555-0123');
    expect(createMask('phone-in').inputMode).toBe('tel');
    expect(createMask('phone-us').inputMode).toBe('tel');
  });

  it('dates and times', () => {
    expect(format('25122026', 'date-dmy')).toBe('25/12/2026');
    expect(validate('29/02/2024', 'date-dmy')).toBe(true);
    expect(validate('29/02/2023', 'date-dmy')).toBe(false);
    expect(validate('31/04/2026', 'date-dmy')).toBe(false);
    expect(format('12252026', 'date-mdy')).toBe('12/25/2026');
    expect(format('0930', 'time')).toBe('09:30');
    expect(validate('24:00', 'time')).toBe(false);
    expect(unformat('25/12/2026', 'date-dmy')).toBe('25122026');
    expect(format('4', 'date-dmy')).toBe('');
    expect(format('012', 'date-dmy')).toBe('01');
  });

  it('cards', () => {
    expect(format('4111111111111111', 'card')).toBe('4111 1111 1111 1111');
    expect(format('378282246310005', 'card')).toBe('3782 822463 10005');
    expect(validate('4111 1111 1111 1111', 'card')).toBe(true);
    expect(detectCardType('3782 8224')).toBe('amex');
    expect(format('1227', 'card-expiry')).toBe('12/27');
    expect(format('12/2027', 'card-expiry')).toBe('12/27');
    const amexCvv = createMask('cvv', { cardType: 'amex' });
    expect(amexCvv.validate('123')).toBe(false);
    expect(amexCvv.validate('1234')).toBe(true);
    const cardRaw = '378282246310005';
    const cardType = detectCardType(cardRaw);
    const cvvMask = createMask('cvv', { cardType });
    expect(cvvMask.validate('1234')).toBe(true);
    expect(cvvMask.validate('123')).toBe(false);
    // The network table.
    expect(CARD_TYPES.visa.lengths).toEqual([13, 16, 19]);
    expect(CARD_TYPES.amex.gaps).toEqual([4, 10]);
    expect(CARD_TYPES.rupay.lengths).toEqual([16]);
    expect(CARD_TYPES.discover.lengths).toEqual([16, 17, 18, 19]);
    expect(CARD_TYPES.diners.lengths).toEqual([14, 15, 16, 17, 18, 19]);
    for (const [prefix, type] of [
      ['4', 'visa'], ['51', 'mastercard'], ['55', 'mastercard'], ['2221', 'mastercard'], ['2720', 'mastercard'],
      ['34', 'amex'], ['37', 'amex'], ['6012', 'rupay'], ['81', 'rupay'], ['82', 'rupay'], ['508', 'rupay'],
      ['6011', 'discover'], ['644', 'discover'], ['649', 'discover'], ['65', 'discover'],
      ['300', 'diners'], ['305', 'diners'], ['3095', 'diners'], ['36', 'diners'], ['38', 'diners'], ['39', 'diners'],
    ] as const) {
      expect(detectCardType(prefix), prefix).toBe(type);
    }
    expect(detectCardType('353')).toBe(null);
    expect(isValidCardNumber('6304000000000000')).toBe(true); // unknown network, Luhn ok
  });

  it('rupee amounts', () => {
    expect(format('1234567.5', 'inr')).toBe('₹12,34,567.5');
    expect(unformat('₹12,34,567.50', 'inr')).toBe('1234567.50');
    const wholeRupees = createMask('inr', { decimals: 0, symbol: false });
    expect(wholeRupees.format('150000')).toBe('1,50,000');
    expect(formatINR(1234567.5)).toBe('₹12,34,567.50');
    expect(formatINR(1234567.5, { decimals: 0 })).toBe('₹12,34,568');
    expect(formatINR(-2500, { symbol: 'Rs. ' })).toBe('-Rs. 2,500.00');
    expect(format('-5', 'inr')).toBe('₹5');
    expect(createMask('inr', { allowNegative: true }).format('-5')).toBe('-₹5');
    expect(createMask('inr', { min: 10, max: 20 }).validate('25')).toBe(false);
    expect(formatINR('1234')).toBe('₹1,234.00');
    expect(formatINR(10n)).toBe('₹10.00');
    // Clean-up on blur
    document.body.innerHTML = '<input id="amount">';
    const input = document.querySelector<HTMLInputElement>('#amount')!;
    attachMask(input, 'inr');
    input.focus();
    for (const ch of '007.') insert(input, ch);
    expect(input.value).toBe('₹007.');
    input.dispatchEvent(new FocusEvent('blur'));
    expect(input.value).toBe('₹7');
  });

  it('your own pattern', () => {
    expect(format('mh12ab1234', 'AA 00 AA 0000')).toBe('MH 12 AB 1234');
    expect(format('9876543210', '+\\91 00000-00000')).toBe('+91 98765-43210');
    const hex = createMask('#### ####', { tokens: { '#': { pattern: /[0-9a-f]/i, transform: 'upper' } } });
    expect(hex.format('deadbeef')).toBe('DEAD BEEF');
    const evenOnly = createMask('00', { validate: (raw: string) => Number(raw) % 2 === 0 });
    expect(evenOnly.validate('12')).toBe(true);
    expect(evenOnly.validate('13')).toBe(false);
    expect(format('a', '\\pan')).toBe('pan'); // a pattern: fixed p, a letter, fixed n
    expect(format('ab', 'pan')).toBe('AB'); // the preset
    expect(format('a', '*')).toBe('a');
    expect(format('a1', 'X0')).toBe('A1');
  });

  it('validate on submit', () => {
    document.body.innerHTML = '<form><input name="pan" value="abcdk1234z"></form>';
    const form = document.querySelector('form')!;
    const showError = vi.fn();
    form.addEventListener('submit', (event) => {
      const data = new FormData(form);
      if (!isValidPAN(String(data.get('pan')))) {
        event.preventDefault();
        showError('Please enter a valid PAN.');
      }
    });
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(showError).toHaveBeenCalledWith('Please enter a valid PAN.');
    expect(isValidAadhaar('2345-6789-0124')).toBe(true);
    expect(isValidGSTIN('27abcfk1234z1zl')).toBe(true);
    expect(isValidIFSC('abcd0001234')).toBe(true);
    expect(isValidPincode('560 001')).toBe(true);
    expect(luhn('4111-1111-1111-1111')).toBe(true);
  });

  it('React: uncontrolled', () => {
    render(<MaskedInput mask="phone-in" defaultValue="9876543210" name="phone" />);
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('+91 98765 43210');
  });

  it('React: controlled', () => {
    function PanField() {
      const [pan, setPan] = useState('');
      return (
        <>
          <MaskedInput mask="pan" value={pan} onValueChange={(raw) => setPan(raw)} />
          <button onClick={() => setPan('')}>Clear</button>
          <output>{pan}</output>
        </>
      );
    }
    render(<PanField />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    typeInto(input, 'abcpk');
    expect(input.value).toBe('ABCPK');
    expect(screen.getByRole('status').textContent).toBe('ABCPK');
    act(() => screen.getByText('Clear').click());
    expect(input.value).toBe('');
  });

  it('React: your own input with useMask', () => {
    function AmountField() {
      const { inputProps, raw, complete } = useMask('inr');
      return (
        <label>
          Amount
          <input {...inputProps} />
          {complete && <small>You entered {raw} rupees.</small>}
        </label>
      );
    }
    render(<AmountField />);
    typeInto(screen.getByRole('textbox') as HTMLInputElement, '150000');
    expect(screen.getByText(/You entered/).textContent).toBe('You entered 150000 rupees.');
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('₹1,50,000');
  });

  it('React Hook Form: the Controller pattern', () => {
    // A small stand-in for Controller's field object: it keeps the value in state.
    const submitted = vi.fn();
    function KycForm() {
      const [value, setValue] = useState('');
      const field = { name: 'pan', value, onChange: setValue, onBlur: () => {}, ref: () => {} };
      const rule = (v: string) => isValidPAN(v) || 'Please enter a valid PAN.';
      return (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            submitted(value, rule(value));
          }}
        >
          <MaskedInput
            mask="pan"
            name={field.name}
            value={field.value}
            onValueChange={(raw) => field.onChange(raw)}
            onBlur={field.onBlur}
            ref={field.ref}
          />
          <button type="submit">Save</button>
        </form>
      );
    }
    render(<KycForm />);
    typeInto(screen.getByRole('textbox') as HTMLInputElement, 'abcpk1234z');
    act(() => screen.getByText('Save').click());
    expect(submitted).toHaveBeenCalledWith('ABCPK1234Z', true);
  });

  it('React Hook Form: the register pattern stores the formatted value', () => {
    // register() returns { name, onChange, onBlur, ref }, and reads event.target.value.
    const store: Record<string, string> = {};
    let element: HTMLInputElement | null = null;
    const register = (name: string) => ({
      name,
      onChange: (e: { target: HTMLInputElement }) => {
        store[name] = e.target.value;
      },
      onBlur: () => {},
      ref: (el: HTMLInputElement | null) => {
        element = el;
      },
    });
    render(<MaskedInput mask="phone-in" {...register('phone')} />);
    expect(element).toBe(screen.getByRole('textbox'));
    typeInto(screen.getByRole('textbox') as HTMLInputElement, '9876543210');
    expect(store.phone).toBe('+91 98765 43210');
  });

  it('Next.js: the page renders on the server and the check works', () => {
    const html = renderToString(<MaskedInput mask="aadhaar" name="aadhaar" required />);
    expect(html).toContain('name="aadhaar"');
    expect(html).toContain('required');
    const formData = new FormData();
    formData.set('aadhaar', '2345 6789 0124');
    expect(isValidAadhaar(String(formData.get('aadhaar')))).toBe(true);
    expect(unformat(String(formData.get('aadhaar')), 'aadhaar')).toBe('234567890124');
  });
});

describe('README: presets and API', () => {
  it('preset table', () => {
    const rows: [string, string, string, string | undefined][] = [
      ['aadhaar', '2345 6789 0124', 'numeric', undefined],
      ['pan', 'ABCPK1234Z', 'text', undefined],
      ['pincode', '560001', 'numeric', 'postal-code'],
      ['ifsc', 'ABCD0001234', 'text', undefined],
      ['gstin', '27ABCFK1234Z1ZL', 'text', undefined],
      ['phone-in', '+91 98765 43210', 'tel', 'tel'],
      ['phone-us', '(201) 555-0123', 'tel', 'tel-national'],
      ['date-dmy', '29/02/2024', 'numeric', undefined],
      ['date-mdy', '02/29/2024', 'numeric', undefined],
      ['time', '23:59', 'numeric', undefined],
      ['card', '3782 822463 10005', 'numeric', 'cc-number'],
      ['card-expiry', '12/99', 'numeric', 'cc-exp'],
      ['cvv', '123', 'numeric', 'cc-csc'],
      ['inr', '₹1,23,45,678.50', 'decimal', undefined],
    ];
    expect(rows.map((r) => r[0])).toEqual([...PRESET_NAMES]);
    for (const [name, example, inputMode, autocomplete] of rows) {
      const mask = createMask(name);
      expect(mask.format(example), name).toBe(example);
      expect(mask.validate(example), name).toBe(true);
      expect(mask.inputMode, name).toBe(inputMode);
      expect(mask.autocomplete, name).toBe(autocomplete);
    }
    expect(format('12/27', 'card-expiry')).toBe('12/27');
  });

  it('createMask members', () => {
    const m = createMask('date-dmy');
    expect(m.placeholder).toBe('DD/MM/YYYY');
    expect(createMask('aadhaar').placeholder).toBe('0000 0000 0000');
    expect(m.name).toBe('date-dmy');
    expect(m.kind).toBe('pattern');
    expect(createMask('inr').kind).toBe('number');
    expect(typeof m.key).toBe('string');
    expect(() => createMask('')).toThrow(TypeError);
    expect(format(null, 'pan')).toBe('');
    expect(isComplete('12/05', 'date-dmy')).toBe(false);
  });

  it('attachMask handle', () => {
    document.body.innerHTML = '<input>';
    const input = document.querySelector('input')!;
    const detach = attachMask(input, 'pincode');
    detach.setValue('560001');
    expect(detach.valid).toBe(true);
    expect(detach.raw).toBe('560001');
    expect(detach.value).toBe('560001');
    expect(detach.complete).toBe(true);
    detach();
    expect(input.value).toBe('560001');
  });

  it('validators table', () => {
    expect(verhoeffCheckDigit('236')).toBe('3');
    expect(lib.gstinCheckChar('27ABCFK1234Z1Z')).toBe('L');
    expect(lib.isLeapYear(2024)).toBe(true);
    expect(lib.isRealDate(2026, 2, 29)).toBe(false);
    expect(lib.verhoeff('2363')).toBe(true);
    expect(isValidAadhaar('२३४५ ६७८९ ०१२४')).toBe(true);
    expect(groupIndian('12345678')).toBe('1,23,45,678');
    expect(() => formatINR(Number.NaN)).toThrow(TypeError);
  });

  it('migrating from react-input-mask', () => {
    expect(format('25122026', '99/99/9999')).toBe('25/12/2026');
    expect(format('5', '\\0-0')).toBe('0-5');
    function Field() {
      const [value, setValue] = useState('');
      return (
        <>
          <MaskedInput mask="aadhaar" value={value} onValueChange={(raw) => setValue(raw)} />
          <output>{value}</output>
        </>
      );
    }
    render(<Field />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    typeInto(input, '23456');
    act(() => backspace(input));
    expect(screen.getByRole('status').textContent).toBe('2345');
  });
});
