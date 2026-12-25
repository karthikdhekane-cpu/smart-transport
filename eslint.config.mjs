import nextVitals from 'eslint-config-next/core-web-vitals';

export default [
  ...nextVitals,
  {
    // Keep new React Compiler diagnostics visible without changing the legacy lint gate.
    rules: {
      'react-hooks/immutability': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  { ignores: ['.next/**', '.next-emulator/**', 'playwright-report/**', 'test-results/**'] },
];
