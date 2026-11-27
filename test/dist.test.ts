// @vitest-environment node
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const pkgDir = resolve(__dirname, '..');
const dist = resolve(pkgDir, 'dist');

beforeAll(() => {
  if (!existsSync(resolve(dist, 'react.js'))) execSync('npx tsup', { cwd: pkgDir, stdio: 'ignore' });
});

const coreNames = [
  'CARD_TYPES',
  'DEFAULT_TOKENS',
  'PAN_HOLDER_TYPES',
  'PRESET_NAMES',
  'attachMask',
  'createMask',
  'detectCardType',
  'format',
  'formatINR',
  'groupIndian',
  'gstinCheckChar',
  'isComplete',
  'isLeapYear',
  'isMask',
  'isRealDate',
  'isValidAadhaar',
  'isValidCardNumber',
  'isValidGSTIN',
  'isValidIFSC',
  'isValidPAN',
  'isValidPincode',
  'luhn',
  'unformat',
  'validate',
  'verhoeff',
  'verhoeffCheckDigit',
];

describe('built files', () => {
  it('the React files start with "use client" and the core files do not', () => {
    for (const file of ['react.js', 'react.cjs']) {
      expect(readFileSync(resolve(dist, file), 'utf8').startsWith('"use client";'), file).toBe(true);
    }
    for (const file of ['index.js', 'index.cjs']) {
      expect(readFileSync(resolve(dist, file), 'utf8').includes('use client'), file).toBe(false);
    }
  });

  it('no built file uses export *', () => {
    for (const file of readdirSync(dist).filter((f) => /\.(c|m)?js$/.test(f))) {
      expect(readFileSync(resolve(dist, file), 'utf8'), file).not.toMatch(/export\s*\*/);
    }
  });

  it('the core does not import React', () => {
    const core = readdirSync(dist).filter((f) => /^(index|chunk-).*\.(c)?js$/.test(f));
    for (const file of core) expect(readFileSync(resolve(dist, file), 'utf8'), file).not.toMatch(/from\s*"react|require\("react/);
  });

  it('both entries load with import and require in Node without touching window', async () => {
    expect(typeof window).toBe('undefined');
    const require = createRequire(import.meta.url);
    const esm = await import('../dist/index.js');
    const cjs = require('../dist/index.cjs');
    expect(Object.keys(esm).sort()).toEqual(coreNames);
    expect(Object.keys(cjs).sort()).toEqual(coreNames);
    expect(esm.format('9876543210', 'phone-in')).toBe('+91 98765 43210');
    expect(cjs.formatINR(12345678.5)).toBe('₹1,23,45,678.50');

    const reactEsm = await import('../dist/react.js');
    const reactCjs = require('../dist/react.cjs');
    expect(Object.keys(reactEsm).sort()).toEqual(['MaskedInput', 'useMask']);
    expect(Object.keys(reactCjs).sort()).toEqual(['MaskedInput', 'useMask']);
  });

  it('a mask from the CommonJS core works with the ESM React entry', async () => {
    const require = createRequire(import.meta.url);
    const { createMask } = require('../dist/index.cjs');
    const { renderToString } = await import('react-dom/server');
    const { createElement } = await import('react');
    const { MaskedInput } = await import('../dist/react.js');
    const html = renderToString(createElement(MaskedInput, { mask: createMask('inr', { decimals: 0 }), defaultValue: '123456' }));
    expect(html).toContain('value="₹1,23,456"');
  });

  it('package.json points to files that exist', () => {
    const pkg = JSON.parse(readFileSync(resolve(pkgDir, 'package.json'), 'utf8'));
    const targets = [pkg.main, pkg.module, pkg.types];
    for (const entry of ['.', './react']) {
      targets.push(pkg.exports[entry].import.types, pkg.exports[entry].import.default);
      targets.push(pkg.exports[entry].require.types, pkg.exports[entry].require.default);
    }
    for (const target of targets) expect(existsSync(resolve(pkgDir, target)), target).toBe(true);
    expect(pkg.peerDependencies).toEqual({ react: '>=18' });
    expect(pkg.peerDependenciesMeta).toEqual({ react: { optional: true } });
    expect(pkg.dependencies).toBeUndefined();
  });
});
