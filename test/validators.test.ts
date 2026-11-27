import { describe, expect, it } from 'vitest';
import {
  CARD_TYPES,
  PAN_HOLDER_TYPES,
  detectCardType,
  gstinCheckChar,
  isLeapYear,
  isRealDate,
  isValidAadhaar,
  isValidCardNumber,
  isValidGSTIN,
  isValidIFSC,
  isValidPAN,
  isValidPincode,
  luhn,
  verhoeff,
  verhoeffCheckDigit,
} from '../src/index';
import { FAKE_AADHAAR, FAKE_GSTIN, FAKE_PAN, TEST_CARDS, withLuhn } from './fixtures';

describe('Verhoeff checksum', () => {
  it('matches the textbook example (236 -> check digit 3)', () => {
    expect(verhoeffCheckDigit('236')).toBe('3');
    expect(verhoeff('2363')).toBe(true);
    expect(verhoeff('2364')).toBe(false);
  });

  it('catches every single-digit change and every swap of neighbours', () => {
    const good = FAKE_AADHAAR[0]!;
    for (let i = 0; i < good.length; i++) {
      for (let d = 0; d <= 9; d++) {
        if (String(d) === good[i]) continue;
        expect(verhoeff(good.slice(0, i) + d + good.slice(i + 1))).toBe(false);
      }
      if (i < good.length - 1 && good[i] !== good[i + 1]) {
        expect(verhoeff(good.slice(0, i) + good[i + 1] + good[i] + good.slice(i + 2))).toBe(false);
      }
    }
  });

  it('rejects text that is not digits', () => {
    expect(verhoeff('')).toBe(false);
    expect(verhoeff('23a3')).toBe(false);
  });
});

describe('isValidAadhaar', () => {
  it.each(FAKE_AADHAAR)('accepts the made-up number %s', (n) => {
    expect(isValidAadhaar(n)).toBe(true);
    expect(isValidAadhaar(`${n.slice(0, 4)} ${n.slice(4, 8)} ${n.slice(8)}`)).toBe(true);
    expect(isValidAadhaar(`${n.slice(0, 4)}-${n.slice(4, 8)}-${n.slice(8)}`)).toBe(true);
  });

  it('rejects numbers that start with 0 or 1, even with a correct checksum', () => {
    for (const first of ['0', '1']) {
      const body = `${first}2345678901`;
      const n = body + verhoeffCheckDigit(body);
      expect(verhoeff(n)).toBe(true);
      expect(isValidAadhaar(n)).toBe(false);
    }
  });

  it('rejects a wrong check digit, wrong length and letters', () => {
    expect(isValidAadhaar('234567890125')).toBe(false);
    expect(isValidAadhaar('23456789012')).toBe(false);
    expect(isValidAadhaar('2345678901240')).toBe(false);
    expect(isValidAadhaar('23456789012a')).toBe(false);
    expect(isValidAadhaar('')).toBe(false);
  });

  it('accepts digits typed in Devanagari', () => {
    expect(isValidAadhaar('२३४५ ६७८९ ०१२४')).toBe(true);
  });
});

describe('isValidPAN', () => {
  it.each(FAKE_PAN)('accepts the made-up PAN %s', (pan) => {
    expect(isValidPAN(pan)).toBe(true);
    expect(isValidPAN(pan.toLowerCase())).toBe(true);
  });

  it('accepts every holder type and only those', () => {
    expect(Object.keys(PAN_HOLDER_TYPES).sort().join('')).toBe('ABCFGHJLPT');
    for (let code = 65; code <= 90; code++) {
      const letter = String.fromCharCode(code);
      expect(isValidPAN(`ABC${letter}K1234Z`)).toBe(letter in PAN_HOLDER_TYPES);
    }
  });

  it('rejects the wrong shape', () => {
    expect(isValidPAN('ABCPK1234')).toBe(false);
    expect(isValidPAN('ABCPK12345')).toBe(false);
    expect(isValidPAN('1BCPK1234Z')).toBe(false);
    expect(isValidPAN('ABCPKA234Z')).toBe(false);
    expect(isValidPAN('ABCDE1234F')).toBe(false); // D is not a holder type
  });
});

describe('GSTIN check character', () => {
  it.each(FAKE_GSTIN)('computes the check character of %s', (g) => {
    expect(gstinCheckChar(g.slice(0, 14))).toBe(g[14]);
    expect(isValidGSTIN(g)).toBe(true);
    expect(isValidGSTIN(g.toLowerCase())).toBe(true);
  });

  it('rejects every other check character', () => {
    const g = FAKE_GSTIN[0]!;
    for (const c of '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      if (c !== g[14]) expect(isValidGSTIN(g.slice(0, 14) + c)).toBe(false);
    }
  });

  it('catches a changed character', () => {
    const g = FAKE_GSTIN[1]!;
    expect(isValidGSTIN(`28${g.slice(2)}`)).toBe(false);
    expect(isValidGSTIN(`${g.slice(0, 12)}2${g.slice(13)}`)).toBe(false);
  });

  it('checks the state code, the PAN part, the 13th and 14th characters', () => {
    const make = (first14: string) => first14 + gstinCheckChar(first14);
    expect(isValidGSTIN(make('38ABCFK1234Z1Z'))).toBe(true);
    expect(isValidGSTIN(make('97ABCFK1234Z1Z'))).toBe(true);
    expect(isValidGSTIN(make('99ABCFK1234Z1Z'))).toBe(true);
    expect(isValidGSTIN(make('00ABCFK1234Z1Z'))).toBe(false);
    expect(isValidGSTIN(make('39ABCFK1234Z1Z'))).toBe(false);
    expect(isValidGSTIN(make('27ABCDK1234Z1Z'))).toBe(false); // D is not a PAN holder type
    expect(isValidGSTIN(make('27ABCFK1234Z0Z'))).toBe(false); // 13th cannot be 0
    expect(isValidGSTIN(make('27ABCFK1234ZAZ'))).toBe(true); // 13th can be a letter
    expect(isValidGSTIN(make('27ABCFK1234Z1Y'))).toBe(false); // 14th must be Z
  });

  it('returns an empty string for bad input', () => {
    expect(gstinCheckChar('27ABC')).toBe('');
    expect(gstinCheckChar('27ABCFK1234Z1#')).toBe('');
  });
});

describe('isValidIFSC and isValidPincode', () => {
  it('checks IFSC codes', () => {
    expect(isValidIFSC('ABCD0001234')).toBe(true);
    expect(isValidIFSC('abcd0ef1234')).toBe(true);
    expect(isValidIFSC('ABCD1001234')).toBe(false);
    expect(isValidIFSC('ABC00001234')).toBe(false);
    expect(isValidIFSC('ABCD000123')).toBe(false);
  });

  it('checks PIN codes', () => {
    expect(isValidPincode('560001')).toBe(true);
    expect(isValidPincode('110 001')).toBe(true);
    expect(isValidPincode('999999')).toBe(true);
    expect(isValidPincode('060001')).toBe(false);
    expect(isValidPincode('56000')).toBe(false);
    expect(isValidPincode('5600011')).toBe(false);
  });
});

describe('Luhn check', () => {
  it.each(Object.entries(TEST_CARDS))('accepts the %s test number', (_type, n) => {
    expect(luhn(n)).toBe(true);
  });

  it('rejects a changed digit', () => {
    expect(luhn('4111111111111112')).toBe(false);
    expect(luhn('4111 1111 1111 1111')).toBe(true);
    expect(luhn('0')).toBe(false);
    expect(luhn('00')).toBe(true);
    expect(luhn('4111-1111-1111-111a')).toBe(false);
  });
});

describe('detectCardType', () => {
  const rupay = withLuhn('607000000000000');

  it.each([
    [TEST_CARDS.visa, 'visa'],
    [TEST_CARDS.mastercard, 'mastercard'],
    [TEST_CARDS.mastercard2, 'mastercard'],
    [TEST_CARDS.amex, 'amex'],
    [TEST_CARDS.discover, 'discover'],
    [TEST_CARDS.diners, 'diners'],
    [rupay, 'rupay'],
  ])('finds the network of %s', (n, type) => {
    expect(detectCardType(n)).toBe(type);
    expect(isValidCardNumber(n)).toBe(true);
  });

  it.each([
    ['4', 'visa'],
    ['34', 'amex'],
    ['37', 'amex'],
    ['51', 'mastercard'],
    ['55', 'mastercard'],
    ['2221', 'mastercard'],
    ['2720', 'mastercard'],
    ['6011', 'discover'],
    ['644', 'discover'],
    ['649', 'discover'],
    ['65', 'discover'],
    ['6012', 'rupay'],
    ['6000', 'rupay'],
    ['81', 'rupay'],
    ['82', 'rupay'],
    ['508', 'rupay'],
    ['300', 'diners'],
    ['305', 'diners'],
    ['3095', 'diners'],
    ['36', 'diners'],
    ['38', 'diners'],
    ['39', 'diners'],
  ])('reads the prefix %s as %s', (prefix, type) => {
    expect(detectCardType(prefix)).toBe(type);
  });

  it.each(['', '2', '3', '6', '30', '309', '60', '601', '50', '2220', '2721', '56', '306', '1', '9', '35'])(
    'returns null for %j (unknown or not decided yet)',
    (prefix) => {
      expect(detectCardType(prefix)).toBe(null);
    },
  );

  it('ignores spaces and has data for each network', () => {
    expect(detectCardType('3782 8224')).toBe('amex');
    expect(CARD_TYPES.amex.cvvLength).toBe(4);
    expect(CARD_TYPES.visa.cvvLength).toBe(3);
  });

  it('checks lengths per network', () => {
    expect(isValidCardNumber(withLuhn('411111111111'))).toBe(true); // Visa, 13 digits
    expect(isValidCardNumber(withLuhn('41111111111111'))).toBe(false); // Visa, 15 digits
    expect(isValidCardNumber(withLuhn('3782822463100'))).toBe(false); // Amex, 14 digits
    expect(isValidCardNumber(withLuhn('99999999999'))).toBe(true); // unknown network, 12 digits
    expect(isValidCardNumber(withLuhn('9999999999'))).toBe(false); // too short
    expect(isValidCardNumber('4111111111111112')).toBe(false);
  });
});

describe('dates', () => {
  it('knows leap years', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2023)).toBe(false);
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
  });

  it('knows real dates', () => {
    expect(isRealDate(2024, 2, 29)).toBe(true);
    expect(isRealDate(2023, 2, 29)).toBe(false);
    expect(isRealDate(1900, 2, 29)).toBe(false);
    expect(isRealDate(2000, 2, 29)).toBe(true);
    expect(isRealDate(2026, 4, 31)).toBe(false);
    expect(isRealDate(2026, 12, 31)).toBe(true);
    expect(isRealDate(2026, 13, 1)).toBe(false);
    expect(isRealDate(2026, 0, 1)).toBe(false);
    expect(isRealDate(0, 1, 1)).toBe(false);
  });
});
