import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const alias = {
  '@': path.resolve(import.meta.dirname, 'src'),
  // `server-only` lanza un error fuera de Next.js; en las pruebas se reemplaza por un módulo vacío.
  'server-only': path.resolve(import.meta.dirname, 'tests/vacio.ts'),
};

export default defineConfig({
  plugins: [react()],
  test: {
    // Cobertura (pnpm test:cobertura): unitarias + integración sobre las reglas de negocio.
    coverage: {
      provider: 'v8',
      include: ['src/server/servicios/**', 'src/dominio/**'],
      reporter: ['text-summary', 'text', 'html'],
      reportsDirectory: 'coverage',
    },
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.test.{ts,tsx}'],
          environment: 'node',
          setupFiles: ['tests/setup-unit.ts'],
        },
      },
      {
        resolve: { alias },
        test: {
          name: 'integracion',
          include: ['tests/integracion/**/*.test.ts'],
          environment: 'node',
          setupFiles: ['tests/setup-integracion.ts'],
          globalSetup: ['tests/global-integracion.ts'],
          fileParallelism: false,
          testTimeout: 20000,
          hookTimeout: 60000,
        },
      },
    ],
  },
});
