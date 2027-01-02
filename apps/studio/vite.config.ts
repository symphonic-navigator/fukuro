import { execFileSync } from 'node:child_process'
import { rulesData } from '@fukuro/rules-data/vite'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { besideThePage, bundles } from './bundles.ts'
import { gameCode } from './code-plugin.ts'
import { files } from './files-plugin.ts'
import { ENGINE, gameFolder, placesIn } from './game-folder.ts'
import { game } from './game-plugin.ts'
import { looks } from './interface-plugin.ts'
import { lightModels } from './lighter.ts'
import { maps } from './maps-plugin.ts'
import { movements } from './movements-plugin.ts'
import { music } from './music-plugin.ts'
import { sounds } from './sounds-plugin.ts'
import { painter } from './painter-plugin.ts'
import { chosenGame } from './projects-folder.ts'
import { projects } from './projects-plugin.ts'
import { scenes } from './scenes-plugin.ts'
import { forWorker, gameScripts } from './scripts-plugin.ts'
import { stories } from './stories-plugin.ts'


/** Which engine this is, for error reports. A downloaded copy without git doesn't know. */
function commit(): string {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ENGINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return 'unknown'
  }
}

export default defineConfig(({ command, isPreview }) => {
  // The game that was chosen in the Studio, unless somebody names one. Never in a build: that may be put online.
  const open = gameFolder(process.env['FUKURO_GAME'] ?? (command === 'serve' && !isPreview ? chosenGame() : null) ?? undefined)
  return {
    define: { __ENGINE__: JSON.stringify(commit()), __PLAY_LOG__: String(process.env.FUKURO_PLAY_LOG === '1') },
    base: './',
    // Each game has its own, so that two of them can be open at once.
    cacheDir: `node_modules/.vite/${open.id}`,
    assetsInclude: ['**/*.glb', '**/*.body'],
    plugins: [besideThePage(), lightModels(), react(), tailwind(), game(open), rulesData(open), scenes(open.scenes, placesIn(open, 'scenes')), files(open), stories(open), music(open.music, placesIn(open, 'music')), sounds(placesIn(open, 'sounds')), movements(open.movements, placesIn(open, 'movements')), maps(placesIn(open, 'maps')), looks(placesIn(open, 'looks')), gameScripts(placesIn(open, 'scripts')), gameCode(placesIn(open, 'code')), painter(), projects(open), bundles()],
    worker: { plugins: () => forWorker(open) },
    // The code of a game lives in another folder and has to get the same React.
    resolve: { dedupe: ['react', 'react-dom'] },
    server: { fs: { allow: [ENGINE, open.dir, ...open.mods.map((it) => it.dir)] } },
    build: {
      target: 'es2022',
      chunkSizeWarningLimit: 4000,
      // The IDs of texts hold a tilde, and some places that take files refuse it in a name.
      rolldownOptions: { output: {
        // Names stay readable, so that an error report says where something went wrong. The program gets about a sixth larger by it.
        minify: { compress: { keepNames: { function: true, class: true } }, mangle: false, codegen: { removeWhitespace: true } },
        chunkFileNames: (chunk) => `assets/${chunk.name.replace(/[^\w-]/g, '-')}-[hash].js`,
      } },
    },
  }
})
