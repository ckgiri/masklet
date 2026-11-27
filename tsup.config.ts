import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'tsup';

// Files that need "use client" as their first line (Next.js and other React Server Component setups).
// esbuild drops directives from the source, so we add it after the build. Only the React entry gets it.
const clientFiles = ['dist/react.js', 'dist/react.cjs'];

export default defineConfig({
  entry: { index: 'src/index.ts', react: 'src/react.tsx' },
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  minify: true,
  target: 'es2020',
  external: ['react', 'react/jsx-runtime', 'react-dom'],
  async onSuccess() {
    for (const file of clientFiles) {
      const code = readFileSync(file, 'utf8');
      if (!code.startsWith('"use client";')) writeFileSync(file, `"use client";\n${code}`);
    }
  },
});
