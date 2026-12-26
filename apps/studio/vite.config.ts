import { fileURLToPath } from 'node:url'
import { rulesData } from '@fukuro/rules-data/vite'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { painter } from './painter-plugin.ts'
import { scenes } from './scenes-plugin.ts'
import { stories } from './stories-plugin.ts'

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  plugins: [react(), tailwind(), rulesData(), scenes(fileURLToPath(new URL('../../scenes', import.meta.url))), stories(fileURLToPath(new URL('../../stories', import.meta.url))), painter()],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
})
