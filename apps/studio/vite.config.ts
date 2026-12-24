import { rulesData } from '@fukuro/rules-data/vite'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [react(), tailwind(), rulesData()],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
})
