import { defineConfig } from 'vitest/config'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@pindou/app-shared': fileURLToPath(
        new URL('./packages/app-shared/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    include: [
      'server/**/*.test.ts',
      'packages/app-shared/src/**/*.test.ts',
      'src/**/*.test.ts',
    ],
  },
})
