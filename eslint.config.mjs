import { domainModules } from './tests/helpers/domainModules.js';
import js from '@eslint/js';
import globals from 'globals';
import sonarjs from 'eslint-plugin-sonarjs';
import tseslint from 'typescript-eslint';

export default [
  {
    ignores: ['node_modules/**', 'dist/**', 'coverage/**'],
  },
  js.configs.recommended,
  {
    files: domainModules,
    rules: {
      'no-restricted-globals': ['error', { globals: ['window', 'document'], checkGlobalObject: true }],
    },
  },
  sonarjs.configs.recommended,
  {
    files: ['src/ui/ribbon.js'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'CallExpression[callee.property.name=/^(click|dispatchEvent)$/]',
          message: 'Invoke the shared command directly.',
        },
        {
          selector: 'NewExpression[callee.name="MutationObserver"]',
          message: 'Render Ribbon state from the application model.',
        },
      ],
    },
  },
  ...tseslint.configs.recommended.map((cfg) => ({
    ...cfg,
    files: ['**/*.ts', '**/*.mts'],
  })),
  {
    files: ['src/**/*.js', 'src/**/*.ts'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.es2024,
      },
    },
  },
  {
    files: ['src/bench/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2024,
      },
    },
  },
  {
    files: ['tests/**/*.js', 'scripts/**.mjs', 'server.mjs', 'eslint.config.mjs'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.es2024,
      },
    },
  },
  {
    rules: {
      'sonarjs/pseudo-random': 'off',
      'sonarjs/cognitive-complexity': ['warn', 20],
      'max-depth': ['warn', 4],
      'no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },
];
