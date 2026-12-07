import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  // content/ and verifier/test/fixtures/ hold LeetCode-style solution snippets checked by the verifier (EN-16), not app code.
  // web/ is its own package with its own lint; harness/, load/ (k6) and build output are not part of the API.
  {
    ignores: [
      'node_modules/',
      'dist/',
      'coverage/',
      'web/',
      'harness/',
      'load/',
      '.harness/',
      'redteam/',
      'content/',
      'verifier/test/fixtures/',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      'no-console': 'error',
    },
  },
  {
    files: ['scripts/**', 'docker/**'],
    rules: { 'no-console': 'off' },
  },
  prettier,
);
