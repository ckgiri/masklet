# Changelog

All notable changes to this package are documented here. This project follows [Semantic Versioning](https://semver.org/).

## 1.2.0 - Unreleased

Documentation only. No code or behavior changes.

- README: new "Screenshots" section with four images from the live demo: the Aadhaar field with its checks, the Indian ID presets, rupee amounts in lakh and crore (dark mode), and the demo on a phone. All values shown are fake.

## 1.1.0 - 2026-11-28

No code or behavior changes.

- New [live demo](https://ckgiri.github.io/masklet/): try every preset, the pattern playground and the rupee formatter in your browser. It runs fully in the browser and makes no outside requests.
- `homepage` in `package.json` now points to the live demo, so the npm page links to it. The GitHub link is still under "Repository".
- README: a link to the live demo under the badges.
- New `demo:build` script that rebuilds the demo's copy of masklet.

## 1.0.0 - 2026-11-28

First release.

- Pattern masks with the tokens `0` or `9` (digit), `a` (letter), `A` (upper case letter), `*` (letter or digit), `X` (upper case letter or digit) and `\` (escape). Your own tokens with `tokens`.
- `format()`, `unformat()`, `isComplete()`, `validate()` and `createMask()`, which returns `{ format, unformat, isComplete, validate, placeholder, inputMode, autocomplete }`.
- 14 presets: `aadhaar`, `pan`, `pincode`, `ifsc`, `gstin`, `phone-in`, `phone-us`, `date-dmy`, `date-mdy`, `time`, `card`, `card-expiry`, `cvv` and `inr`.
- Checks: the Aadhaar Verhoeff checksum, PAN holder types, the official GSTIN check character, IFSC and PIN code rules, real dates with leap years, 24-hour times, card expiry dates that are not in the past, and the card Luhn check.
- Card network detection for Visa, Mastercard, American Express (grouped 4-6-5), RuPay, Discover and Diners Club, with a matching CVV length.
- `inr` number mask with Indian grouping (lakh and crore), an optional `₹` symbol, `decimals`, `allowNegative`, `min` and `max`. `unformat` returns a plain number string.
- Validators on their own: `isValidAadhaar`, `isValidPAN`, `isValidGSTIN`, `isValidIFSC`, `isValidPincode`, `isValidCardNumber`, `luhn`, `verhoeff`, `gstinCheckChar`, `detectCardType` and `formatINR(value, options)`.
- `attachMask(input, mask, options)` for plain JavaScript. Keeps the caret in place when typing in the middle, deleting with Backspace and Delete, replacing a selection and pasting. Waits for IME composition to end. Sets `inputmode`, `autocomplete` and `autocapitalize` hints. Calls `onChange(raw, formatted, complete)`.
- Reads digits typed in Indian scripts (like Devanagari) and full-width digits and letters.
- `masklet/react`: `useMask()` and `<MaskedInput>`, controlled and uncontrolled, with `ref` in React 18 and 19. No `findDOMNode`. Safe for server rendering. The built files start with `"use client"`.
- ESM + CommonJS, TypeScript types, zero dependencies. React is an optional peer dependency.
