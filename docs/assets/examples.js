// Made-up example values for the demo page. None of them belong to a real person.
// The Aadhaar and GSTIN values were created with masklet's own helpers
// (verhoeffCheckDigit and gstinCheckChar), so they pass the checksums.
// The card numbers are public test numbers that payment companies publish for testing.

/** Fake Aadhaar numbers for the hero's "Try a fake number" button. */
export const FAKE_AADHAAR = ['456789012341', '876543210988', '564738291058', '719283645017'];

/** "Fill example" values for each preset card. The button cycles through each list. */
export const EXAMPLES = {
  aadhaar: ['234567890124', '876543210988'],
  pan: ['ABCPK1234Z', 'ABCPV5678K'],
  pincode: ['560001', '110001'],
  ifsc: ['ABCD0001234', 'WXYZ0A1B2C3'],
  gstin: ['27ABCFK1234Z1ZL', '29ABCPV5678K1ZR'],
  'phone-in': ['9876543210', '7012345678'],
  'phone-us': ['2015550123', '3125550199'],
  'date-dmy': ['29022024', '25122026'],
  'date-mdy': ['02292024', '12252026'],
  time: ['0930', '2359'],
  card: ['4111111111111111', '5555555555554444', '378282246310005'],
  'card-expiry': ['1230', '0631'],
  cvv: ['123', '4321'],
  inr: ['12345678.50', '150000'],
};

/** Examples for the validators panel. */
export const VALIDATOR_EXAMPLES = [
  { label: 'Aadhaar', value: '2345 6789 0124' },
  { label: 'PAN', value: 'ABCPK1234Z' },
  { label: 'GSTIN', value: '27ABCFK1234Z1ZL' },
  { label: 'IFSC', value: 'ABCD0001234' },
  { label: 'Test card', value: '4111 1111 1111 1111' },
];

/** Rupee grouping examples: what is typed, and what the field shows (without the symbol). */
export const INR_GROUPING = [
  ['999', '999'],
  ['1000', '1,000'],
  ['100000', '1,00,000'],
  ['12345678.50', '1,23,45,678.50'],
];
