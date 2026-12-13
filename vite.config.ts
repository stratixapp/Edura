import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
// '/edura/' is the GitHub Pages path. The Android build overrides it with --base=/ (see package.json).
export default defineConfig({
  base: '/Edura/',
  plugins: [react()]
})