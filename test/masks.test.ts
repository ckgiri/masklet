import { describe, expect, it } from 'vitest';
import {
  PRESET_NAMES,
  createMask,
  format,
  formatINR,
  groupIndian,
  isComplete,
  isMask,
  unformat,
  validate,
} from '../src/index';
import { FAKE_AADHAAR, FAKE_GSTIN, FAKE_PAN, TEST_CARDS, withLuhn } from './fixtures';

describe('pattern tokens', () => {
  it('9 and 0 are digits', () => {
    expect(format('1234', '99-00')).toBe('12-34');
    expect(format('12ab34', '99-00')).toBe('12-34');
  });

  it('a is a letter, A makes it upper case', () => {
    expect(format('abC', 'aaa')).toBe('abC');
    expect(format('abC', 'AAA')).toBe('ABC');
    expect(format('a1b', 'aaa')).toBe('ab');
  });

  it('* is a letter or digit, X makes letters upper case', () => {
    expect(format('a1-b2', '****')).toBe('a1b2');
    expect(format('a1b2', 'XXXX')).toBe('A1B2');
  });

  it('\\ makes the next character fixed', () => {
    expect(format('12', '\\9\\0-00')).toBe('90-12');
    expect(unformat('90-12', '\\9\\0-00')).toBe('12');
    expect(format('5', '\\a0')).toBe('a5');
  });

  it('other characters are fixed and added by the mask', () => {
    expect(format('25122026', '00/00/0000')).toBe('25/12/2026');
    expect(format('25/12/2026', '00/00/0000')).toBe('25/12/2026');
    expect(format('251', '00/00/0000')).toBe('25/1');
    expect(format('25', '00/00/0000')).toBe('25');
  });

  it('adds fixed characters at the end once the value is complete', () => {
    expect(format('12', '00 kg')).toBe('12 kg');
    expect(format('1', '00 kg')).toBe('1');
  });

  it('unformat returns only the user characters', () => {
    expect(unformat('25/12/2026', '00/00/0000')).toBe('25122026');
    expect(unformat('(201) 555-0123', 'phone-us')).toBe('2015550123');
  });

  it('isComplete checks that every slot is filled', () => {
    expect(isComplete('25/12/2026', '00/00/0000')).toBe(true);
    expect(isComplete('25/12/202', '00/00/0000')).toBe(false);
    expect(isComplete('', '00/00/0000')).toBe(false);
  });

  it('format is idempotent', () => {
    for (const name of PRESET_NAMES) {
      for (const v of ['2345678901240', 'abcpk1234z', '9876543210', '12345678.50', '4111111111111111']) {
        const once = format(v, name);
        expect(format(once, name), `${name} ${v}`).toBe(once);
      }
    }
  });

  it('accepts your own tokens', () => {
    const hex = createMask('#### ####', { tokens: { '#': { pattern: /[0-9a-f]/i, transform: 'upper' } } });
    expect(hex.format('deadbeef')).toBe('DEAD BEEF');
    expect(hex.format('xyz1')).toBe('1');
    const plain = createMask('##', { tokens: { '#': /[ab]/g } });
    expect(plain.format('abab')).toBe('ab');
    const lower = createMask('LL', { tokens: { L: { pattern: /[a-z]/i, transform: 'lower' } } });
    expect(lower.format('AB')).toBe('ab');
  });

  it('reads digits typed in Indian scripts and full-width digits', () => {
    expect(format('२५१२२०२६', '00/00/0000')).toBe('25/12/2026');
    expect(format('௨௫', '00')).toBe('25');
    expect(format('１２', '00')).toBe('12');
    expect(format('ａｂ', 'AA')).toBe('AB');
  });

  it('handles null, undefined and numbers', () => {
    expect(format(null, 'pincode')).toBe('');
    expect(format(undefined, 'pincode')).toBe('');
    expect(format(560001, 'pincode')).toBe('560001');
  });

  it('throws for empty patterns or patterns without slots', () => {
    expect(() => createMask('')).toThrow(TypeError);
    expect(() => createMask('--')).toThrow(/no places/);
    // @ts-expect-error checking a wrong call from plain JavaScript
    expect(() => createMask(42)).toThrow(TypeError);
  });

  it('createMask returns all the parts', () => {
    const m = createMask('00/00');
    expect(isMask(m)).toBe(true);
    expect(isMask({})).toBe(false);
    expect(m.placeholder).toBe('00/00');
    expect(m.inputMode).toBe('numeric');
    expect(createMask('AA').inputMode).toBe('text');
    expect(createMask('AA').autocapitalize).toBe('characters');
    expect(createMask('00', { placeholder: 'NN' }).placeholder).toBe('NN');
    expect(m.validate('12/34')).toBe(true);
    expect(m.validate('12/3')).toBe(false);
    const even = createMask('00', { validate: (raw) => Number(raw) % 2 === 0 });
    expect(even.validate('12')).toBe(true);
    expect(even.validate('13')).toBe(false);
    expect(createMask('00').key).toBe(createMask('00').key);
    expect(createMask('inr', { decimals: 0 }).key).not.toBe(createMask('inr').key);
  });
});

describe('aadhaar preset', () => {
  it.each(FAKE_AADHAAR)('formats and validates the made-up number %s', (n) => {
    const formatted = `${n.slice(0, 4)} ${n.slice(4, 8)} ${n.slice(8)}`;
    expect(format(n, 'aadhaar')).toBe(formatted);
    expect(unformat(formatted, 'aadhaar')).toBe(n);
    expect(isComplete(formatted, 'aadhaar')).toBe(true);
    expect(validate(formatted, 'aadhaar')).toBe(true);
  });

  it('rejects a wrong checksum and ignores a first digit of 0 or 1', () => {
    expect(validate('2345 6789 0125', 'aadhaar')).toBe(false);
    expect(isComplete('2345 6789 0125', 'aadhaar')).toBe(true);
    expect(format('0123', 'aadhaar')).toBe('23');
    expect(validate('2345 6789', 'aadhaar')).toBe(false);
  });
});

describe('pan preset', () => {
  it.each(FAKE_PAN)('formats and validates %s', (pan) => {
    expect(format(pan.toLowerCase(), 'pan')).toBe(pan);
    expect(validate(pan, 'pan')).toBe(true);
  });

  it('drops characters in the wrong place and checks the holder type', () => {
    expect(format('AB1CPK', 'pan')).toBe('ABCPK');
    expect(validate('ABCDE1234F', 'pan')).toBe(false);
    expect(isComplete('ABCDE1234F', 'pan')).toBe(true);
    expect(createMask('pan').autocapitalize).toBe('characters');
  });
});

describe('pincode preset', () => {
  it('formats and validates', () => {
    expect(format('560001', 'pincode')).toBe('560001');
    expect(format('560 001', 'pincode')).toBe('560001');
    expect(validate('560001', 'pincode')).toBe(true);
    expect(format('060001', 'pincode')).toBe('60001');
    expect(validate('56000', 'pincode')).toBe(false);
    expect(createMask('pincode').autocomplete).toBe('postal-code');
  });
});

describe('ifsc preset', () => {
  it('formats and validates', () => {
    expect(format('abcd0001234', 'ifsc')).toBe('ABCD0001234');
    expect(format('abcdo001234', 'ifsc')).toBe('ABCD0001234'); // letter O read as zero
    expect(validate('ABCD0001234', 'ifsc')).toBe(true);
    expect(validate('ABCD0EF1234', 'ifsc')).toBe(true);
    expect(format('ABCD1001234', 'ifsc')).toBe('ABCD001234'); // the 1 cannot go in the 5th place
    expect(validate('ABCD1001234', 'ifsc')).toBe(false);
    expect(validate('ABCD000123', 'ifsc')).toBe(false);
  });
});

describe('gstin preset', () => {
  it.each(FAKE_GSTIN)('formats and validates the made-up GSTIN %s', (g) => {
    expect(format(g.toLowerCase(), 'gstin')).toBe(g);
    expect(validate(g, 'gstin')).toBe(true);
  });

  it('rejects a wrong check character', () => {
    expect(isComplete('27ABCFK1234Z1ZM', 'gstin')).toBe(true);
    expect(validate('27ABCFK1234Z1ZM', 'gstin')).toBe(false);
  });
});

describe('phone-in preset', () => {
  it.each([
    ['9876543210', '+91 98765 43210'],
    ['98765 43210', '+91 98765 43210'],
    ['+91 98765 43210', '+91 98765 43210'],
    ['+919876543210', '+91 98765 43210'],
    ['+91-98765-43210', '+91 98765 43210'],
    ['919876543210', '+91 98765 43210'],
    ['09876543210', '+91 98765 43210'],
    ['98765', '+91 98765'],
    ['987654', '+91 98765 4'],
    ['', ''],
  ])('formats %j as %j', (input, out) => {
    expect(format(input, 'phone-in')).toBe(out);
  });

  it('returns 10 digits as the raw value and checks the first digit', () => {
    expect(unformat('+91 98765 43210', 'phone-in')).toBe('9876543210');
    expect(validate('+91 98765 43210', 'phone-in')).toBe(true);
    expect(validate('+91 98765 4321', 'phone-in')).toBe(false);
    expect(format('5876543210', 'phone-in')).toBe('+91 87654 3210');
    expect(createMask('phone-in').inputMode).toBe('tel');
    expect(createMask('phone-in').autocomplete).toBe('tel');
  });
});

describe('phone-us preset', () => {
  it.each([
    ['2015550123', '(201) 555-0123'],
    ['(201) 555-0123', '(201) 555-0123'],
    ['201-555-0123', '(201) 555-0123'],
    ['+1 201 555 0123', '(201) 555-0123'],
    ['12015550123', '(201) 555-0123'],
    ['201', '(201'],
    ['2015', '(201) 5'],
  ])('formats %j as %j', (input, out) => {
    expect(format(input, 'phone-us')).toBe(out);
  });

  it('validates', () => {
    expect(validate('(201) 555-0123', 'phone-us')).toBe(true);
    expect(validate('(201) 555-012', 'phone-us')).toBe(false);
    expect(createMask('phone-us').autocomplete).toBe('tel-national');
  });
});

describe('date presets', () => {
  it.each([
    ['29/02/2024', true],
    ['29/02/2023', false],
    ['29/02/2000', true],
    ['29/02/1900', false],
    ['31/04/2026', false],
    ['30/04/2026', true],
    ['31/12/2026', true],
    ['00/12/2026', false],
    ['15/00/2026', false],
    ['15/13/2026', false],
    ['01/01/0000', false],
  ])('date-dmy %s valid: %s', (date, ok) => {
    expect(validate(date, 'date-dmy')).toBe(ok);
  });

  it('date-mdy puts the month first', () => {
    expect(format('02292024', 'date-mdy')).toBe('02/29/2024');
    expect(validate('02/29/2024', 'date-mdy')).toBe(true);
    expect(validate('02/29/2023', 'date-mdy')).toBe(false);
    expect(validate('12/31/2026', 'date-mdy')).toBe(true);
    expect(validate('31/12/2026', 'date-mdy')).toBe(false);
  });

  it('ignores digits that can never start a day or month', () => {
    expect(format('4', 'date-dmy')).toBe('');
    expect(format('31/2', 'date-dmy')).toBe('31');
    expect(format('2', 'date-mdy')).toBe('');
    expect(createMask('date-dmy').placeholder).toBe('DD/MM/YYYY');
  });
});

describe('time preset', () => {
  it.each([
    ['0000', '00:00', true],
    ['2359', '23:59', true],
    ['1230', '12:30', true],
    ['2400', '24:00', false],
    ['2960', '29:0', false],
    ['3', '', false],
  ])('%s -> %s (valid: %s)', (input, out, ok) => {
    expect(format(input, 'time')).toBe(out);
    expect(validate(input, 'time')).toBe(ok);
  });
});

describe('card preset', () => {
  it.each([
    [TEST_CARDS.visa, '4111 1111 1111 1111'],
    [TEST_CARDS.mastercard, '5555 5555 5555 4444'],
    [TEST_CARDS.amex, '3782 822463 10005'],
    [TEST_CARDS.discover, '6011 1111 1111 1117'],
    [TEST_CARDS.diners, '3056 930902 5904'],
  ])('formats %s as %s', (n, out) => {
    expect(format(n, 'card')).toBe(out);
    expect(validate(out, 'card')).toBe(true);
    expect(unformat(out, 'card')).toBe(n);
  });

  it('groups American Express as 4-6-5 and stops at 15 digits', () => {
    expect(format('3782822463100051234', 'card')).toBe('3782 822463 10005');
    expect(format('37828', 'card')).toBe('3782 8');
  });

  it('allows 19 digits for Visa and unknown cards', () => {
    expect(format('4111111111111111222', 'card')).toBe('4111 1111 1111 1111 222');
    expect(format('99999999999999999999', 'card')).toBe('9999 9999 9999 9999 999');
  });

  it('checks Luhn and length', () => {
    expect(validate('4111 1111 1111 1112', 'card')).toBe(false);
    expect(validate('4111 1111 1111', 'card')).toBe(false);
    expect(isComplete('4111 1111 1111 1111', 'card')).toBe(true);
    expect(isComplete('5555 5555 5555 444', 'card')).toBe(false);
    const rupay = withLuhn('607000000000000');
    expect(validate(rupay, 'card')).toBe(true);
    expect(createMask('card').autocomplete).toBe('cc-number');
  });
});

describe('card-expiry preset', () => {
  const now = new Date(2026, 10, 28); // 28 November 2026
  const expiry = createMask('card-expiry', { now });

  it.each([
    ['11/26', true],
    ['12/26', true],
    ['01/27', true],
    ['10/26', false],
    ['12/25', false],
    ['13/27', false],
    ['00/27', false],
  ])('%s valid: %s', (value, ok) => {
    expect(expiry.validate(value)).toBe(ok);
  });

  it('reads pasted MM/YYYY and M/YY', () => {
    expect(expiry.format('12/2027')).toBe('12/27');
    expect(expiry.format('1/27')).toBe('01/27');
    expect(expiry.format('1227')).toBe('12/27');
    expect(expiry.unformat('12/27')).toBe('1227');
  });

  it('accepts now as a function and uses today by default', () => {
    const m = createMask('card-expiry', { now: () => new Date(2030, 0, 1) });
    expect(m.validate('12/29')).toBe(false);
    expect(m.validate('01/30')).toBe(true);
    expect(validate('01/99', 'card-expiry')).toBe(true);
    expect(validate('01/20', 'card-expiry')).toBe(false);
  });
});

describe('cvv preset', () => {
  it('needs 3 or 4 digits without a card type', () => {
    expect(validate('12', 'cvv')).toBe(false);
    expect(validate('123', 'cvv')).toBe(true);
    expect(validate('1234', 'cvv')).toBe(true);
    expect(format('12345', 'cvv')).toBe('1234');
    expect(isComplete('123', 'cvv')).toBe(true);
  });

  it('needs exactly 4 digits for American Express and 3 for the others', () => {
    const amex = createMask('cvv', { cardType: 'amex' });
    expect(amex.validate('123')).toBe(false);
    expect(amex.isComplete('123')).toBe(false);
    expect(amex.validate('1234')).toBe(true);
    expect(amex.placeholder).toBe('0000');
    const visa = createMask('cvv', { cardType: 'visa' });
    expect(visa.format('1234')).toBe('123');
    expect(visa.validate('123')).toBe(true);
    expect(createMask('cvv', { cardType: null }).validate('1234')).toBe(true);
  });
});

describe('INR grouping', () => {
  it.each([
    ['0', '0'],
    ['999', '999'],
    ['1000', '1,000'],
    ['99999', '99,999'],
    ['100000', '1,00,000'],
    ['12345678', '1,23,45,678'],
    ['1000000000', '1,00,00,00,000'],
  ])('groupIndian(%s) = %s', (input, out) => {
    expect(groupIndian(input)).toBe(out);
  });

  const intl = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

  it.each([0, 999, 1000, 100000, 12345678.5, -1234.5, 0.5, 99999.99, 1e9])('formatINR(%s) matches Intl en-IN', (n) => {
    expect(formatINR(n)).toBe(intl.format(n));
  });

  it('has options for the symbol and decimals', () => {
    expect(formatINR(12345678.5)).toBe('₹1,23,45,678.50');
    expect(formatINR(12345678.5, { decimals: 0 })).toBe('₹1,23,45,679');
    expect(formatINR(1500, { symbol: false, decimals: 0 })).toBe('1,500');
    expect(formatINR(1500, { symbol: 'Rs. ' })).toBe('Rs. 1,500.00');
    expect(formatINR(1.005)).toBe('₹1.01');
    expect(formatINR(99.995)).toBe('₹100.00');
    expect(formatINR(-0.001)).toBe('₹0.00');
    expect(formatINR(0.1 + 0.2)).toBe('₹0.30');
  });

  it('accepts strings and bigints', () => {
    expect(formatINR('12345678.505')).toBe('₹1,23,45,678.51');
    expect(formatINR('₹1,23,456')).toBe('₹1,23,456.00');
    expect(formatINR('123456789012345678901234')).toBe('₹1,23,45,67,89,01,23,45,67,89,01,234.00');
    expect(formatINR(10n ** 12n)).toBe('₹10,00,00,00,00,000.00');
    expect(formatINR(1e21)).toBe(formatINR(`1${'0'.repeat(21)}`));
    expect(formatINR(1e-7, { decimals: 7 })).toBe('₹0.0000001');
  });

  it('throws for values that are not numbers', () => {
    expect(() => formatINR(Number.NaN)).toThrow(TypeError);
    expect(() => formatINR(Number.POSITIVE_INFINITY)).toThrow(TypeError);
    expect(() => formatINR('abc')).toThrow(TypeError);
    expect(() => formatINR(1, { decimals: -1 })).toThrow(RangeError);
  });
});

describe('inr preset (number mask)', () => {
  it.each([
    ['0', '₹0', '0'],
    ['999', '₹999', '999'],
    ['1000', '₹1,000', '1000'],
    ['100000', '₹1,00,000', '100000'],
    ['12345678.5', '₹1,23,45,678.5', '12345678.5'],
    ['12345678.50', '₹1,23,45,678.50', '12345678.50'],
    ['₹1,23,45,678.50', '₹1,23,45,678.50', '12345678.50'],
    ['Rs. 500', '₹500', '500'],
    ['INR 2,500', '₹2,500', '2500'],
    ['007', '₹7', '7'],
    ['.5', '₹0.5', '0.5'],
    ['1.239', '₹1.23', '1.23'],
    ['', '', ''],
    ['abc', '', ''],
  ])('%j -> %j (raw %j)', (input, out, raw) => {
    expect(format(input, 'inr')).toBe(out);
    expect(unformat(input, 'inr')).toBe(raw);
  });

  it('unformat returns a number string', () => {
    expect(unformat('₹1,000.', 'inr')).toBe('1000');
    expect(Number(unformat('₹1,23,456.75', 'inr'))).toBe(123456.75);
    expect(format(12345.5, 'inr')).toBe('₹12,345.5');
  });

  it('ignores the minus sign unless allowNegative is set', () => {
    expect(format('-1234', 'inr')).toBe('₹1,234');
    const signed = createMask('inr', { allowNegative: true });
    expect(signed.format('-1234')).toBe('-₹1,234');
    expect(signed.unformat('-₹1,234')).toBe('-1234');
    expect(signed.unformat('-0')).toBe('0');
    expect(signed.format('-')).toBe('-');
    expect(signed.inputMode).toBe('text');
  });

  it('has options for the symbol, decimals and limits', () => {
    expect(createMask('inr', { symbol: false }).format('1234.5')).toBe('1,234.5');
    expect(createMask('inr', { symbol: 'Rs. ' }).format('Rs. 1234.5')).toBe('Rs. 1,234.5');
    const whole = createMask('inr', { decimals: 0 });
    expect(whole.format('1234.56')).toBe('₹1,234');
    expect(whole.format('1,23,456')).toBe('₹1,23,456');
    expect(whole.inputMode).toBe('numeric');
    expect(createMask('inr').inputMode).toBe('decimal');
    expect(createMask('inr').placeholder).toBe('₹0.00');
    const limited = createMask('inr', { min: 100, max: 50000 });
    expect(limited.validate('99')).toBe(false);
    expect(limited.validate('100')).toBe(true);
    expect(limited.validate('50000')).toBe(true);
    expect(limited.validate('50000.01')).toBe(false);
    expect(isComplete('', 'inr')).toBe(false);
    expect(validate('', 'inr')).toBe(false);
  });
});
