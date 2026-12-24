import { fileURLToPath } from 'node:url'
import { rulesData } from '@fukuro/rules-data/vite'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { scenes } from './scenes-plugin.ts'

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  plugins: [react(), tailwind(), rulesData(), scenes(fileURLToPath(new URL('../../scenes', import.meta.url)))],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
})
