// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { StrictMode, createRef, useState, version } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMask } from '../src/index';
import { MaskedInput, useMask, type UseMaskResult } from '../src/react';
import { backspace, insert, paste, show } from './dom-helpers';

// Tell React this is a test environment that uses act().
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => cleanup());

const field = () => screen.getByRole('textbox') as HTMLInputElement;

function typeInto(input: HTMLInputElement, text: string) {
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
  for (const ch of text) act(() => insert(input, ch));
}

it('runs on React 19', () => {
  expect(version.startsWith('19.')).toBe(true);
});

describe('useMask', () => {
  function Hooked({ onResult }: { onResult?: (r: UseMaskResult) => void }) {
    const result = useMask('aadhaar');
    onResult?.(result);
    return (
      <>
        <input {...result.inputProps} />
        <output data-testid="out">{JSON.stringify([result.raw, result.value, result.complete, result.valid])}</output>
      </>
    );
  }

  it('formats as you type and returns raw, value, complete and valid', () => {
    render(<Hooked />);
    typeInto(field(), '234567890124');
    expect(field().value).toBe('2345 6789 0124');
    expect(screen.getByTestId('out').textContent).toBe(JSON.stringify(['234567890124', '2345 6789 0124', true, true]));
  });

  it('puts inputMode and the ref in inputProps', () => {
    let last: UseMaskResult | undefined;
    render(<Hooked onResult={(r) => (last = r)} />);
    expect(field().getAttribute('inputmode')).toBe('numeric');
    expect(last!.inputProps.ref).toBe(last!.ref);
    expect(last!.mask.name).toBe('aadhaar');
  });

  it('keeps the same ref while the mask stays the same, even when created inline', () => {
    const refs = new Set<unknown>();
    function Inline() {
      const [n, setN] = useState(0);
      const { inputProps, ref } = useMask(createMask('inr', { decimals: 0 }));
      refs.add(ref);
      return (
        <>
          <input {...inputProps} />
          <button onClick={() => setN(n + 1)}>again</button>
        </>
      );
    }
    render(<Inline />);
    act(() => screen.getByText('again').click());
    act(() => screen.getByText('again').click());
    expect(refs.size).toBe(1);
    typeInto(field(), '1234.5');
    expect(field().value).toBe('₹12,345');
  });

  it('setValue changes the value without calling onValueChange', () => {
    const onValueChange = vi.fn();
    let api: UseMaskResult | undefined;
    function SetValue() {
      api = useMask('phone-in', { onValueChange });
      return <input {...api.inputProps} />;
    }
    render(<SetValue />);
    act(() => api!.setValue('9876543210'));
    expect(field().value).toBe('+91 98765 43210');
    expect(api!.raw).toBe('9876543210');
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('re-attaches when the mask changes', () => {
    function Switch() {
      const [mask, setMask] = useState<'pincode' | 'aadhaar'>('pincode');
      const { inputProps } = useMask(mask);
      return (
        <>
          <input {...inputProps} />
          <button onClick={() => setMask('aadhaar')}>switch</button>
        </>
      );
    }
    render(<Switch />);
    typeInto(field(), '560001');
    expect(field().value).toBe('560001');
    act(() => screen.getByText('switch').click());
    expect(field().value).toBe('5600 01');
    expect(field().getAttribute('inputmode')).toBe('numeric');
  });
});

describe('MaskedInput, uncontrolled', () => {
  it('formats defaultValue and calls onValueChange with raw, formatted and complete', () => {
    const onValueChange = vi.fn();
    render(<MaskedInput mask="phone-in" defaultValue="98765" onValueChange={onValueChange} />);
    expect(field().value).toBe('+91 98765');
    typeInto(field(), '43210');
    expect(field().value).toBe('+91 98765 43210');
    expect(onValueChange).toHaveBeenCalledTimes(5);
    expect(onValueChange).toHaveBeenLastCalledWith('9876543210', '+91 98765 43210', true);
  });

  it('passes other props to the input and lets them win', () => {
    render(<MaskedInput mask="aadhaar" name="aadhaar" placeholder="0000 0000 0000" inputMode="text" className="x" />);
    expect(field().name).toBe('aadhaar');
    expect(field().placeholder).toBe('0000 0000 0000');
    expect(field().getAttribute('inputmode')).toBe('text');
    expect(field().className).toBe('x');
    expect(field().type).toBe('text');
  });

  it('still calls your onChange with the formatted value', () => {
    const seen: string[] = [];
    render(<MaskedInput mask="date-dmy" onChange={(e) => seen.push(e.target.value)} />);
    typeInto(field(), '251');
    expect(seen).toEqual(['2', '25', '25/1']);
  });

  it('keeps the caret right in the middle of the value', () => {
    render(<MaskedInput mask="aadhaar" defaultValue="2345 6789 0124" />);
    const input = field();
    input.focus();
    input.setSelectionRange(5, 5);
    act(() => backspace(input));
    expect(show(input)).toBe('234|6 7890 124');
  });
});

describe('MaskedInput, controlled', () => {
  function Form({ initial = '' }: { initial?: string }) {
    const [pan, setPan] = useState(initial);
    return (
      <>
        <MaskedInput mask="pan" value={pan} onValueChange={(raw) => setPan(raw)} />
        <output data-testid="state">{pan}</output>
        <button onClick={() => setPan('')}>clear</button>
        <button onClick={() => setPan('abcfk1234z')}>fill</button>
      </>
    );
  }

  it('updates the parent state and follows it', () => {
    render(<Form />);
    typeInto(field(), 'abcpk1234z');
    expect(field().value).toBe('ABCPK1234Z');
    expect(screen.getByTestId('state').textContent).toBe('ABCPK1234Z');
    act(() => screen.getByText('clear').click());
    expect(field().value).toBe('');
    act(() => screen.getByText('fill').click());
    expect(field().value).toBe('ABCFK1234Z');
  });

  it('shows the value prop on the first render', () => {
    render(<Form initial="ABCPK1234Z" />);
    expect(field().value).toBe('ABCPK1234Z');
  });

  it('goes back to the value prop when the parent does not accept a change', () => {
    render(<MaskedInput mask="pincode" value="560001" onValueChange={() => {}} />);
    act(() => paste(field(), '9'));
    expect(field().value).toBe('560001');
  });

  it('keeps a typed decimal point while the parent stores the number', () => {
    function Amount() {
      const [amount, setAmount] = useState('');
      return <MaskedInput mask="inr" value={amount} onValueChange={(raw) => setAmount(raw)} />;
    }
    render(<Amount />);
    typeInto(field(), '1500.');
    expect(field().value).toBe('₹1,500.');
    typeInto(field(), '5');
    expect(field().value).toBe('₹1,500.5');
  });
});

describe('ref', () => {
  it('forwards an object ref to the input', () => {
    const ref = createRef<HTMLInputElement>();
    render(<MaskedInput mask="card" ref={ref} />);
    expect(ref.current).toBe(field());
    cleanup();
    expect(ref.current).toBe(null);
  });

  it('forwards a callback ref, and its cleanup function in React 19', () => {
    const calls: (HTMLInputElement | null | 'cleanup')[] = [];
    render(
      <MaskedInput
        mask="card"
        ref={(el) => {
          calls.push(el);
          return () => void calls.push('cleanup');
        }}
      />,
    );
    expect(calls).toEqual([field()]);
    cleanup();
    expect(calls.at(-1)).toBe('cleanup');
  });

  it('forwards a plain callback ref', () => {
    const calls: (HTMLInputElement | null)[] = [];
    render(<MaskedInput mask="card" ref={(el) => void calls.push(el)} />);
    cleanup();
    expect(calls.length).toBe(2);
    expect(calls[1]).toBe(null);
  });
});

describe('Strict Mode', () => {
  it('attaches once: one onValueChange call per key, and nothing after unmount', () => {
    const onValueChange = vi.fn();
    const ref = createRef<HTMLInputElement>();
    render(
      <StrictMode>
        <MaskedInput mask="aadhaar" ref={ref} onValueChange={onValueChange} />
      </StrictMode>,
    );
    const input = field();
    typeInto(input, '2345');
    expect(onValueChange).toHaveBeenCalledTimes(4);
    expect(input.value).toBe('2345');
    cleanup();
    insert(input, '6');
    expect(onValueChange).toHaveBeenCalledTimes(4);
    expect(input.value).toBe('23456');
  });

  it('works controlled in Strict Mode', () => {
    function Form() {
      const [v, setV] = useState('');
      return <MaskedInput mask="date-dmy" value={v} onValueChange={(raw) => setV(raw)} />;
    }
    render(
      <StrictMode>
        <Form />
      </StrictMode>,
    );
    typeInto(field(), '29022024');
    expect(field().value).toBe('29/02/2024');
  });
});

describe('hydration', () => {
  it('hydrates server HTML without warnings and then formats', () => {
    function App() {
      return <MaskedInput mask="aadhaar" defaultValue="234567890124" aria-label="Aadhaar" />;
    }
    const container = document.createElement('div');
    container.innerHTML = renderToString(<App />);
    document.body.append(container);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | undefined;
    act(() => {
      root = hydrateRoot(container, <App />);
    });
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    const input = container.querySelector('input')!;
    expect(input.value).toBe('2345 6789 0124');
    input.focus();
    input.setSelectionRange(14, 14);
    act(() => backspace(input));
    expect(input.value).toBe('2345 6789 012');
    act(() => root!.unmount());
    container.remove();
  });
});
