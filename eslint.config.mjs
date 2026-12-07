import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const config = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: ['.next/**', 'dist/**', 'node_modules/**', 'coverage/**', 'next-env.d.ts', 'fase0/**', 'versiones_anteriores/**', 'public/vendor/**'],
  },
  {
    rules: {
      // Desestructurar para quitar propiedades ({ a: _a, ...resto }) es intencional.
      '@typescript-eslint/no-unused-vars': ['warn', { ignoreRestSiblings: true, varsIgnorePattern: '^_', argsIgnorePattern: '^_' }],
    },
  },
  {
    // Regla heredada del CRM: el código de interfaz no importa la base ni los repositorios.
    files: ['src/components/**', 'src/lib/**', 'src/app/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'mysql2', message: 'MySQL solo se usa en src/server/repos (server-only).' }],
          patterns: [
            { group: ['mysql2/*'], message: 'MySQL solo se usa en src/server/repos (server-only).' },
            { group: ['@/server/repos/*', '@/server/db'], message: 'Las pantallas usan servicios, nunca repositorios ni SQL directo.' },
          ],
        },
      ],
    },
  },
  {
    // Los componentes (que pueden terminar en el navegador) no importan nada del servidor, ni siquiera tipos:
    // los tipos compartidos viven en src/dominio.
    files: ['src/components/**', 'src/lib/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'mysql2', message: 'MySQL solo se usa en src/server/repos (server-only).' }],
          patterns: [{ group: ['@/server/*', '@/server/**'], message: 'Los componentes no importan código del servidor; usá los tipos de src/dominio.' }],
        },
      ],
    },
  },
];

export default config;
