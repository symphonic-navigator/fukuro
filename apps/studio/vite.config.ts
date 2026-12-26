import { rulesData } from '@fukuro/rules-data/vite'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { gameCode } from './code-plugin.ts'
import { ENGINE, gameFolder } from './game-folder.ts'
import { game } from './game-plugin.ts'
import { music } from './music-plugin.ts'
import { painter } from './painter-plugin.ts'
import { scenes } from './scenes-plugin.ts'
import { stories } from './stories-plugin.ts'

const open = gameFolder()

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  plugins: [react(), tailwind(), game(open), rulesData(open.content), scenes(open.scenes), stories(open.stories), music(open.music), gameCode(open.code), painter()],
  // The code of a game lives in another folder and has to get the same React.
  resolve: { dedupe: ['react', 'react-dom'] },
  server: { fs: { allow: [ENGINE, open.dir] } },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
    // The IDs of texts hold a tilde, and some places that take files refuse it in a name.
    rolldownOptions: { output: { chunkFileNames: (chunk) => `assets/${chunk.name.replace(/[^\w-]/g, '-')}-[hash].js` } },
  },
})
