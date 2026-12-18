import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // El config vive en backend/, pero Vitest usa process.cwd() como root por
  // defecto (la raíz del proyecto). Anclamos la raíz aquí para que `include`
  // y `globalSetup` se resuelvan dentro de backend/.
  root: fileURLToPath(new URL('.', import.meta.url)),
  test: {
    environment: 'node',
    globals: false,
    // Un solo proceso: los tests comparten test.db y lo restauran en beforeEach.
    fileParallelism: false,
    globalSetup: ['./tests/global-setup.ts'],
    include: ['tests/**/*.test.ts'],
  },
})
