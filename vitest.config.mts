import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const srcRoot = fileURLToPath(new URL('./src', import.meta.url));
const assetsRoot = fileURLToPath(new URL('./assets', import.meta.url));
const toolsRoot = fileURLToPath(new URL('./tools', import.meta.url));

/**
 * Vitest is used for the pure TypeScript surface only: `src/engine`, `src/levels`
 * and `tools`. It runs in a plain Node environment and never touches React Native,
 * which is why the engine must stay free of RN/Expo imports (enforced by ESLint).
 *
 * UI-level tests, if they are ever needed, belong in a separate Jest + jest-expo
 * setup — do not mix both runners.
 */
export default defineConfig({
  resolve: {
    // Keep in sync with `compilerOptions.paths` in tsconfig.json: Expo's Metro
    // resolver reads tsconfig paths directly, Vitest needs the same mapping here.
    alias: [
      { find: /^@assets\//, replacement: `${assetsRoot}/` },
      { find: /^@tools\//, replacement: `${toolsRoot}/` },
      { find: /^@\//, replacement: `${srcRoot}/` },
    ],
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tools/**/*.test.ts'],
    passWithNoTests: false,
    // Worker threads instead of forked child processes: the suite is pure TypeScript
    // with no native modules, so isolation-by-fork buys nothing, and some sandboxed
    // shells refuse the piped stdio that `pool: 'forks'` needs.
    pool: 'threads',
  },
});
