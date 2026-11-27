// masklet/react: a hook and a component for React 18 and 19.
// The "use client" line is added to the built files by tsup (see tsup.config.ts).
import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ForwardedRef,
  type InputHTMLAttributes,
  type Ref,
} from 'react';
import { attachMask, type MaskHandle } from './dom';
import { resolveMask, type Mask, type MaskInput } from './mask';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** Called after every change with the raw value, the formatted value and whether it is complete. */
export type ValueChangeHandler = (raw: string, formatted: string, complete: boolean) => void;

/** Options for {@link useMask}. */
export interface UseMaskOptions {
  /** Controlled value, raw or formatted. When set, the field always shows this value. */
  value?: string;
  /** Starting value for an uncontrolled field, raw or formatted. */
  defaultValue?: string;
  /** Called after every change the user makes. */
  onValueChange?: ValueChangeHandler;
}

/** Props to spread on an `<input>`. */
export interface MaskInputProps {
  ref: (element: HTMLInputElement | null) => void;
  defaultValue: string;
  inputMode: Mask['inputMode'];
  autoComplete?: string;
  autoCapitalize?: string;
}

/** What {@link useMask} returns. */
export interface UseMaskResult {
  /** Put this on your `<input>` as `ref`. */
  ref: (element: HTMLInputElement | null) => void;
  /** The formatted value, as shown in the field. */
  value: string;
  /** The raw value: only the user's characters (a number string for `inr`). */
  raw: string;
  /** `true` when every required character has been typed. */
  complete: boolean;
  /** `true` when the value is complete and passes the mask's checks. */
  valid: boolean;
  /** Sets a new value (raw or formatted). Does not call `onValueChange`. */
  setValue: (value: string) => void;
  /** The mask in use. */
  mask: Mask;
  /** `ref`, `defaultValue`, `inputMode`, `autoComplete` and `autoCapitalize`, ready to spread on an `<input>`. */
  inputProps: MaskInputProps;
}

interface Snapshot {
  value: string;
  raw: string;
  complete: boolean;
  valid: boolean;
}

function snapshotOf(mask: Mask, value: string): Snapshot {
  const e = mask._engine;
  const raw = e.parse(value);
  return { value: e.render(raw), raw: e.clean(raw), complete: e.complete(raw), valid: e.valid(raw) };
}

function sameSnapshot(a: Snapshot, b: Snapshot): boolean {
  return a.value === b.value && a.raw === b.raw && a.complete === b.complete && a.valid === b.valid;
}

/**
 * Adds a mask to an `<input>` in React. Works without a component library: spread
 * `inputProps` on your own input. Never uses `findDOMNode`. Safe for server rendering.
 *
 * @example
 * function AadhaarField() {
 *   const { inputProps, raw, complete } = useMask('aadhaar')
 *   return <input {...inputProps} />
 * }
 */
export function useMask(mask: MaskInput, options: UseMaskOptions = {}): UseMaskResult {
  const key = typeof mask === 'string' ? mask : mask.key;
  const latestMask = useRef(mask);
  latestMask.current = mask;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const m = useMemo(() => resolveMask(latestMask.current), [key]);

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const [state, setState] = useState<Snapshot>(() => snapshotOf(m, options.value ?? options.defaultValue ?? ''));
  const handleRef = useRef<MaskHandle | null>(null);

  const sync = useCallback(
    (h: MaskHandle) => {
      const next: Snapshot = { value: h.value, raw: h.raw, complete: h.complete, valid: h.valid };
      setState((prev) => (sameSnapshot(prev, next) ? prev : next));
    },
    [],
  );

  const ref = useCallback(
    (element: HTMLInputElement | null) => {
      handleRef.current?.();
      handleRef.current = null;
      if (!element) return;
      const opts = optionsRef.current;
      const start = opts.value !== undefined ? opts.value : element.value;
      const handle = attachMask(element, m, {
        value: start,
        onChange: (raw, formatted, complete) => {
          sync(handle);
          optionsRef.current.onValueChange?.(raw, formatted, complete);
        },
      });
      handleRef.current = handle;
      sync(handle);
    },
    [m, sync],
  );

  // Controlled: after each render, make the field show the value prop.
  useIsomorphicLayoutEffect(() => {
    const h = handleRef.current;
    const value = optionsRef.current.value;
    if (!h || value === undefined) return;
    if (m.unformat(value) !== h.raw) {
      h.setValue(value);
      sync(h);
    }
  });

  // Remove listeners if the component unmounts without React calling the ref with null.
  useEffect(
    () => () => {
      handleRef.current?.();
      handleRef.current = null;
    },
    [],
  );

  const setValue = useCallback(
    (value: string) => {
      const h = handleRef.current;
      if (h) {
        h.setValue(value);
        sync(h);
      } else {
        setState(snapshotOf(m, value));
      }
    },
    [m, sync],
  );

  const inputProps: MaskInputProps = { ref, defaultValue: state.value, inputMode: m.inputMode };
  if (m.autocomplete) inputProps.autoComplete = m.autocomplete;
  if (m.autocapitalize) inputProps.autoCapitalize = m.autocapitalize;

  return { ref, value: state.value, raw: state.raw, complete: state.complete, valid: state.valid, setValue, mask: m, inputProps };
}

/** Props of {@link MaskedInput}: every `<input>` prop, plus the mask props. */
export interface MaskedInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'ref'> {
  /** A preset name (like `'aadhaar'`), a pattern (like `'00/00/0000'`), or a mask from `createMask()`. */
  mask: MaskInput;
  /** Controlled value, raw or formatted. */
  value?: string;
  /** Starting value for an uncontrolled field, raw or formatted. */
  defaultValue?: string;
  /** Called after every change with the raw value, the formatted value and whether it is complete. */
  onValueChange?: ValueChangeHandler;
}

function assignRef<T>(ref: Ref<T> | ForwardedRef<T> | undefined, value: T | null): void | (() => void) {
  if (typeof ref === 'function') return ref(value) as void | (() => void);
  if (ref) (ref as { current: T | null }).current = value;
}

function MaskedInputInner(
  { mask, value, defaultValue, onValueChange, type = 'text', ...rest }: MaskedInputProps,
  forwardedRef: ForwardedRef<HTMLInputElement>,
) {
  const { inputProps } = useMask(mask, { value, defaultValue, onValueChange });
  const maskRef = inputProps.ref;
  const cleanup = useRef<(() => void) | null>(null);
  const ref = useCallback(
    (element: HTMLInputElement | null) => {
      maskRef(element);
      if (element) {
        const result = assignRef(forwardedRef, element);
        cleanup.current = typeof result === 'function' ? result : null;
      } else if (cleanup.current) {
        cleanup.current();
        cleanup.current = null;
      } else {
        assignRef(forwardedRef, null);
      }
    },
    [maskRef, forwardedRef],
  );
  return <input type={type} {...inputProps} {...rest} ref={ref} />;
}

/**
 * An `<input>` with a mask. Pass any normal input props as well.
 * Works controlled (`value` + `onValueChange`) and uncontrolled (`defaultValue`).
 * `ref` gives you the `<input>` element, in React 18 and 19.
 *
 * @example
 * <MaskedInput mask="aadhaar" onValueChange={(raw, formatted, complete) => console.log(raw)} />
 */
export const MaskedInput = forwardRef<HTMLInputElement, MaskedInputProps>(MaskedInputInner);
MaskedInput.displayName = 'MaskedInput';
