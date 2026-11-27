// Character helpers shared by the masks and the validators.

/**
 * Code points of the digit zero in scripts whose digits we accept.
 * ASCII, Arabic-Indic, Extended Arabic-Indic (Urdu), Devanagari, Bengali,
 * Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam and the
 * full-width digits that East Asian IME keyboards type.
 */
const DIGIT_ZEROS = [
  0x30, 0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xff10,
];

/**
 * Turns one character into its plain ASCII form when that is safe:
 * digits from Indian scripts (like Devanagari `५`) and full-width
 * digits and letters (like `５` or `Ａ`) become `5` and `A`.
 * Any other character is returned unchanged.
 */
export function normalizeChar(ch: string): string {
  const code = ch.charCodeAt(0);
  if (code < 0x80) return ch;
  for (const zero of DIGIT_ZEROS) {
    if (code >= zero && code <= zero + 9) return String(code - zero);
  }
  if (code >= 0xff21 && code <= 0xff3a) return String.fromCharCode(code - 0xff21 + 65);
  if (code >= 0xff41 && code <= 0xff5a) return String.fromCharCode(code - 0xff41 + 97);
  return ch;
}

/** Normalizes every character of a string with {@link normalizeChar}. */
export function normalizeText(text: string): string {
  let out = '';
  for (const ch of text) out += normalizeChar(ch);
  return out;
}

/** Keeps only the ASCII digits of a string, after normalizing other scripts. */
export function digitsOnly(text: string): string {
  return normalizeText(text).replace(/\D/g, '');
}

/** Removes spaces and hyphens, normalizes characters and turns letters upper case. */
export function compact(text: string): string {
  return normalizeText(String(text ?? '')).replace(/[\s-]/g, '').toUpperCase();
}
