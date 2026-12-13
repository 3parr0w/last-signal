import { defineConfig } from 'vitest/config';

/**
 * Vitest is used for the pure TypeScript surface only: `src/engine`, `src/levels`
 * and `tools`. It runs in a plain Node environment and never touches React Native,
 * which is why the engine must stay free of RN/Expo imports (enforced by ESLint).
 *
 * UI-level tests, if they are ever needed, belong in a separate Jest + jest-expo
 * setup — do not mix both runners.
 */
export default defineConfig({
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
