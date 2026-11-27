// Made-up example numbers. None of them belongs to a real person or business.
// The checksum-valid ones were generated with the same algorithms the package uses.

/** Made-up Aadhaar numbers with a correct Verhoeff check digit. */
export const FAKE_AADHAAR = ['234567890124', '345678901238', '987654321096', '567812345678'];

/** Made-up PANs with a valid holder type (4th letter). */
export const FAKE_PAN = ['ABCPK1234Z', 'ABCFK1234Z', 'AAACM1234A', 'ABCTV5678Q'];

/** Made-up GSTINs with a correct check character. */
export const FAKE_GSTIN = ['27ABCFK1234Z1ZL', '29ABCPK1234Z1ZW', '07AAACM1234A1ZA', '33ABCTV5678Q2ZH'];

/** Public test card numbers published by payment providers, plus made-up RuPay numbers. */
export const TEST_CARDS = {
  visa: '4111111111111111',
  mastercard: '5555555555554444',
  mastercard2: '2223003122003222',
  amex: '378282246310005',
  discover: '6011111111111117',
  diners: '30569309025904',
} as const;

/** Appends a Luhn check digit to a number. */
export function withLuhn(body: string): string {
  for (let d = 0; d <= 9; d++) {
    const n = body + d;
    let sum = 0;
    for (let i = 0; i < n.length; i++) {
      let x = Number(n[n.length - 1 - i]);
      if (i % 2 === 1) {
        x *= 2;
        if (x > 9) x -= 9;
      }
      sum += x;
    }
    if (sum % 10 === 0) return n;
  }
  throw new Error('unreachable');
}
