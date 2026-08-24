import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

const appSharedSrc = fileURLToPath(new URL('./packages/app-shared/src', import.meta.url))

export default defineConfig({
  base: '/pindou/',
  plugins: [vue()],
  resolve: {
    dedupe: ['vue', 'pinia'],
    extensions: ['.mjs', '.mts', '.ts', '.tsx', '.js', '.jsx', '.json'],
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@pindou/app-shared': appSharedSrc,
      pinia: fileURLToPath(new URL('./node_modules/pinia', import.meta.url)),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: 'modern-compiler',
        additionalData: `@use "@/styles/tokens.scss" as *;\n`,
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/pindou/api/ai-preprocess': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/pindou/, ''),
      },
      '/pindou/api/xhs-parse': {
        target: 'http://127.0.0.1:8788',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/pindou/, ''),
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
})
