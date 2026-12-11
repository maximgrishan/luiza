import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const rootDir = path.dirname(fileURLToPath(import.meta.url))
const monorepoRoot = path.resolve(rootDir, '../..')

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    extensions: ['.mjs', '.mts', '.ts', '.tsx', '.jsx', '.js', '.json'],
    alias: {
      '@': path.resolve(rootDir, 'src'),
      '@luiza/shared': path.resolve(monorepoRoot, 'packages/shared/src/index.ts'),
    },
  },
  server: {
    fs: {
      allow: [monorepoRoot],
    },
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
  build: {
    outDir: path.resolve(monorepoRoot, 'dist'),
    emptyOutDir: true,
  },
})
