/**
 * Flat ESLint config.
 *
 * Beyond the Expo defaults, two architecture rules from the task plan are
 * enforced mechanically instead of by convention (see DECISIONS.md, D-03):
 *
 *  1. `src/engine` and `tools` are pure TypeScript. They may not import React,
 *     React Native, Expo modules or the Zustand stores.
 *  2. The engine stays deterministic. No `Math.random()` and no `Date.now()`;
 *     randomness is injected as a seeded RNG, time is passed in as an argument.
 */

const expoConfig = require('eslint-config-expo/flat');

const purityMessage =
  'src/engine and tools must stay pure TypeScript (no React / React Native / Expo / store imports).';

const determinismMessage =
  'The engine must stay deterministic. Inject a seeded RNG or pass the time in as an argument.';

module.exports = [
  ...expoConfig,
  {
    ignores: ['dist/*', 'coverage/*', 'android/*', 'ios/*', '.expo/*'],
  },
  {
    files: ['src/engine/**/*.ts', 'tools/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: purityMessage },
            { name: 'react-native', message: purityMessage },
          ],
          patterns: [
            { group: ['expo', 'expo-*', '@expo/*'], message: purityMessage },
            { group: ['react-native-*', '@react-native*'], message: purityMessage },
            { group: ['zustand'], message: purityMessage },
            {
              group: ['../store/*', '../../src/store/*', '@/store', '@/store/*'],
              message: purityMessage,
            },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: determinismMessage },
        { object: 'Date', property: 'now', message: determinismMessage },
      ],
    },
  },
];
