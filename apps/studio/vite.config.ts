import { rulesData } from '@fukuro/rules-data/vite'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { ENGINE, gameFolder } from './game-folder.ts'
import { game } from './game-plugin.ts'
import { painter } from './painter-plugin.ts'
import { scenes } from './scenes-plugin.ts'
import { stories } from './stories-plugin.ts'

const open = gameFolder()

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  plugins: [react(), tailwind(), game(open), rulesData(open.content), scenes(open.scenes), stories(open.stories), painter()],
  server: { fs: { allow: [ENGINE, open.dir] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
})
