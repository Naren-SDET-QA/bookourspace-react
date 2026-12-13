/**
 * The repository's TypeScript correctness gate is `tsc --noEmit`.
 * ESLint covers the JavaScript-family files that do not require a separate
 * TypeScript parser; TypeScript and TSX remain intentionally excluded here.
 */
export default [
  {
    ignores: [
      '**/*.ts',
      '**/*.tsx',
      'dist/**',
      'android/**',
      'ios/**',
      'node_modules/**',
      'coverage/**',
    ],
    rules: {
      'no-debugger': 'error',
      'no-duplicate-case': 'error',
      'no-unreachable': 'error',
    },
  },
];
