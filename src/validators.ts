import { compact, digitsOnly, normalizeText } from './chars';

// ---------------------------------------------------------------------------
// Verhoeff checksum (used by Aadhaar)
// ---------------------------------------------------------------------------

const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

const VERHOEFF_INV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

function verhoeffRun(digits: string, offset: number): number {
  let c = 0;
  for (let i = 0; i < digits.length; i++) {
    const digit = digits.charCodeAt(digits.length - 1 - i) - 48;
    c = VERHOEFF_D[c]![VERHOEFF_P[(i + offset) % 8]![digit]!]!;
  }
  return c;
}

/**
 * Checks a number with the Verhoeff checksum. The last digit is the check digit.
 * Spaces and hyphens are ignored. Returns `false` if there are other non-digits.
 *
 * @example verhoeff('2363') // => true
 */
export function verhoeff(value: string): boolean {
  const digits = normalizeText(String(value ?? '')).replace(/[\s-]/g, '');
  if (!/^\d+$/.test(digits)) return false;
  return verhoeffRun(digits, 0) === 0;
}

/**
 * Computes the Verhoeff check digit for a number (without its check digit).
 *
 * @example verhoeffCheckDigit('236') // => '3'
 */
export function verhoeffCheckDigit(value: string): string {
  const digits = digitsOnly(String(value ?? ''));
  return String(VERHOEFF_INV[verhoeffRun(digits, 1)]);
}

// ---------------------------------------------------------------------------
// Luhn check (used by payment cards)
// ---------------------------------------------------------------------------

/**
 * Checks a number with the Luhn check (also called "mod 10"), used by payment cards.
 * Spaces and hyphens are ignored. Needs at least 2 digits.
 *
 * @example luhn('4111 1111 1111 1111') // => true
 */
export function luhn(value: string): boolean {
  const digits = normalizeText(String(value ?? '')).replace(/[\s-]/g, '');
  if (!/^\d{2,}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = digits.charCodeAt(digits.length - 1 - i) - 48;
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

// ---------------------------------------------------------------------------
// Indian IDs
// ---------------------------------------------------------------------------

/**
 * Checks an Aadhaar number: 12 digits, does not start with 0 or 1,
 * and passes the Verhoeff checksum. Spaces and hyphens are ignored.
 * This only checks the form of the number. It cannot tell whether the number was issued.
 *
 * @example isValidAadhaar('2345 6789 0124') // => true (a made-up number)
 */
export function isValidAadhaar(value: string): boolean {
  const digits = normalizeText(String(value ?? '')).replace(/[\s-]/g, '');
  return /^[2-9]\d{11}$/.test(digits) && verhoeff(digits);
}

/**
 * The 4th character of a PAN tells what kind of holder it belongs to.
 * These are the 10 letters published by the Income Tax Department.
 */
export const PAN_HOLDER_TYPES: Readonly<Record<string, string>> = Object.freeze({
  A: 'Association of persons (AOP)',
  B: 'Body of individuals (BOI)',
  C: 'Company',
  F: 'Firm or limited liability partnership',
  G: 'Government',
  H: 'Hindu undivided family (HUF)',
  J: 'Artificial juridical person',
  L: 'Local authority',
  P: 'Individual',
  T: 'Trust',
});

const PAN_RE = /^[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]$/;

/**
 * Checks a PAN (Permanent Account Number): 5 letters, 4 digits, 1 letter,
 * and the 4th letter is a known holder type (see {@link PAN_HOLDER_TYPES}).
 * Lower case letters and spaces are accepted.
 *
 * @example isValidPAN('ABCPK1234Z') // => true (a made-up number)
 */
export function isValidPAN(value: string): boolean {
  return PAN_RE.test(compact(value));
}

/**
 * Checks an IFSC (Indian Financial System Code) of a bank branch:
 * 4 letters, then `0`, then 6 letters or digits.
 *
 * @example isValidIFSC('ABCD0001234') // => true
 */
export function isValidIFSC(value: string): boolean {
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(compact(value));
}

/**
 * Checks an Indian PIN code: 6 digits, and the first digit is 1 to 9.
 * A space in the middle (`110 001`) is accepted.
 *
 * @example isValidPincode('560001') // => true
 */
export function isValidPincode(value: string): boolean {
  return /^[1-9]\d{5}$/.test(compact(value));
}

const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** State and territory codes that a GSTIN can start with: 01 to 38, 97 and 99. */
export function isGSTStateCode(code: string): boolean {
  if (!/^\d{2}$/.test(code)) return false;
  const n = Number(code);
  return (n >= 1 && n <= 38) || n === 97 || n === 99;
}

/**
 * Computes the GSTIN check character (the 15th character) from the first 14 characters.
 * This is the official algorithm: a Luhn-style "mod 36" sum over the characters 0-9 and A-Z.
 * Returns an empty string if the input is not 14 letters or digits.
 *
 * @example gstinCheckChar('27ABCFK1234Z1Z') // => 'L'
 */
export function gstinCheckChar(first14: string): string {
  const value = compact(first14);
  if (!/^[0-9A-Z]{14}$/.test(value)) return '';
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = GSTIN_CHARS.indexOf(value[i]!) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36]!;
}

/**
 * Checks a GSTIN (GST Identification Number) of a regular taxpayer. All of these must be true:
 * 15 characters; a valid state code (01 to 38, 97 or 99); characters 3 to 12 are a valid PAN;
 * the 13th character is 1 to 9 or A to Z; the 14th is `Z`; the 15th is the correct check character.
 *
 * @example isValidGSTIN('27ABCFK1234Z1ZL') // => true (a made-up number)
 */
export function isValidGSTIN(value: string): boolean {
  const v = compact(value);
  if (!/^\d{2}[A-Z0-9]{10}[1-9A-Z]Z[0-9A-Z]$/.test(v)) return false;
  if (!isGSTStateCode(v.slice(0, 2))) return false;
  if (!PAN_RE.test(v.slice(2, 12))) return false;
  return gstinCheckChar(v.slice(0, 14)) === v[14];
}

// ---------------------------------------------------------------------------
// Payment cards
// ---------------------------------------------------------------------------

/** The card networks that {@link detectCardType} knows. */
export type CardType = 'visa' | 'mastercard' | 'amex' | 'rupay' | 'discover' | 'diners';

/** Facts about one card network. */
export interface CardTypeInfo {
  /** The network name, like `'American Express'`. */
  readonly name: string;
  /** Number prefixes (IIN ranges). `[low, high]` pairs of the same length, inclusive. */
  readonly ranges: readonly (readonly [string, string])[];
  /** Possible card number lengths. */
  readonly lengths: readonly number[];
  /** Where spaces go: after how many digits. */
  readonly gaps: readonly number[];
  /** How many digits the security code (CVV) has. */
  readonly cvvLength: number;
}

const range = (low: string, high: string = low): readonly [string, string] => [low, high];

/**
 * The card networks and IIN ranges masklet knows. Only ranges that are well documented are included.
 * Cards outside these ranges are still accepted by the `card` mask. They get the default grouping (4-4-4-4).
 */
export const CARD_TYPES: Readonly<Record<CardType, CardTypeInfo>> = Object.freeze({
  visa: { name: 'Visa', ranges: [range('4')], lengths: [13, 16, 19], gaps: [4, 8, 12, 16], cvvLength: 3 },
  mastercard: {
    name: 'Mastercard',
    ranges: [range('51', '55'), range('2221', '2720')],
    lengths: [16],
    gaps: [4, 8, 12],
    cvvLength: 3,
  },
  amex: { name: 'American Express', ranges: [range('34'), range('37')], lengths: [15], gaps: [4, 10], cvvLength: 4 },
  rupay: {
    name: 'RuPay',
    // 60 except 6011 (Discover), 81, 82 and 508. RuPay cards that start with 65 are found as Discover.
    ranges: [range('6000', '6010'), range('6012', '6099'), range('81', '82'), range('508')],
    lengths: [16],
    gaps: [4, 8, 12],
    cvvLength: 3,
  },
  discover: {
    name: 'Discover',
    ranges: [range('6011'), range('644', '649'), range('65')],
    lengths: [16, 17, 18, 19],
    gaps: [4, 8, 12, 16],
    cvvLength: 3,
  },
  diners: {
    name: 'Diners Club',
    ranges: [range('300', '305'), range('3095'), range('36'), range('38', '39')],
    lengths: [14, 15, 16, 17, 18, 19],
    gaps: [4, 10],
    cvvLength: 3,
  },
});

function prefixMatches(digits: string, [low, high]: readonly [string, string]): boolean {
  if (digits.length < low.length) return false;
  const part = digits.slice(0, low.length);
  return part >= low && part <= high;
}

/**
 * Finds the card network from the first digits of a card number.
 * Works while the user is still typing: returns `null` until there are enough digits
 * to be sure (1 digit for Visa, 2 for American Express, up to 4 for some ranges).
 * Returns `null` for networks masklet does not know.
 *
 * @example detectCardType('4111') // => 'visa'
 * @example detectCardType('37')   // => 'amex'
 * @example detectCardType('6')    // => null (could be RuPay or Discover)
 */
export function detectCardType(value: string): CardType | null {
  const digits = digitsOnly(String(value ?? ''));
  if (!digits) return null;
  for (const type of Object.keys(CARD_TYPES) as CardType[]) {
    if (CARD_TYPES[type].ranges.some((r) => prefixMatches(digits, r))) return type;
  }
  return null;
}

/**
 * Checks a full card number: the Luhn check, and a length that fits the network.
 * Numbers from networks masklet does not know need 12 to 19 digits.
 *
 * @example isValidCardNumber('4111 1111 1111 1111') // => true (a well-known test number)
 */
export function isValidCardNumber(value: string): boolean {
  const digits = digitsOnly(String(value ?? ''));
  const type = detectCardType(digits);
  const okLength = type ? CARD_TYPES[type].lengths.includes(digits.length) : digits.length >= 12 && digits.length <= 19;
  return okLength && luhn(digits);
}

// ---------------------------------------------------------------------------
// Dates and times
// ---------------------------------------------------------------------------

/** `true` for leap years in the Gregorian calendar. */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** `true` if the day exists in that month and year (1-based month). Years 1 to 9999. */
export function isRealDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1) return false;
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]!;
  return day <= days;
}
