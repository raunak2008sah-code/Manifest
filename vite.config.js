import { defineConfig } from 'vite'

// GitHub Pages serves the repository root. Keep Vite's source entry separate.
export default defineConfig({
  root: 'src',
  publicDir: '../public',
  build: { outDir: '../dist', emptyOutDir: true },
})
