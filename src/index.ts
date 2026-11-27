// masklet: input masks for form fields, with Indian formats built in.
// Importing this file never touches the DOM. Only attachMask() does, when you call it.

export { createMask, format, unformat, isComplete, validate, isMask } from './mask';
export type { Mask, MaskInput, MaskOptions } from './mask';
export { PRESET_NAMES } from './presets';
export type { PresetName, PresetOptions, InputMode } from './presets';
export { DEFAULT_TOKENS } from './pattern';
export type { TokenDefinition, Tokens } from './pattern';
export { formatINR, groupIndian } from './number';
export type { FormatINROptions, NumberMaskOptions } from './number';
export {
  isValidAadhaar,
  isValidPAN,
  isValidGSTIN,
  isValidIFSC,
  isValidPincode,
  isValidCardNumber,
  luhn,
  verhoeff,
  verhoeffCheckDigit,
  gstinCheckChar,
  detectCardType,
  isLeapYear,
  isRealDate,
  CARD_TYPES,
  PAN_HOLDER_TYPES,
} from './validators';
export type { CardType, CardTypeInfo } from './validators';
export { attachMask } from './dom';
export type { AttachMaskOptions, MaskHandle, MaskChangeHandler } from './dom';
