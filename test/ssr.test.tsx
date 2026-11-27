// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createMask } from '../src/index';
import { MaskedInput, useMask } from '../src/react';

describe('server rendering', () => {
  it('runs without window or document', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
  });

  it('renders MaskedInput with the formatted default value and hints', () => {
    const html = renderToString(<MaskedInput mask="aadhaar" defaultValue="234567890124" name="aadhaar" />);
    expect(html).toContain('value="2345 6789 0124"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('type="text"');
    expect(html).toContain('name="aadhaar"');
  });

  it('renders a controlled value', () => {
    const html = renderToString(<MaskedInput mask="inr" value="1234567.5" onValueChange={() => {}} />);
    expect(html).toContain('value="₹12,34,567.5"');
    expect(html).toContain('inputMode="decimal"');
  });

  it('renders autocomplete and autocapitalize hints', () => {
    expect(renderToString(<MaskedInput mask="card" />)).toContain('autoComplete="cc-number"');
    expect(renderToString(<MaskedInput mask="gstin" />)).toContain('autoCapitalize="characters"');
  });

  it('renders useMask state', () => {
    function Field() {
      const { inputProps, raw, complete, valid } = useMask(createMask('date-dmy'), { defaultValue: '29022024' });
      return (
        <label>
          <input {...inputProps} />
          <span>{`${raw} ${complete} ${valid}`}</span>
        </label>
      );
    }
    const html = renderToString(<Field />);
    expect(html).toContain('value="29/02/2024"');
    expect(html).toContain('29022024 true true');
  });
});
