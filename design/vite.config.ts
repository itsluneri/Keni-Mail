import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** Only the page, with made-up mails, for working on the look in a browser. */
export default defineConfig({
  root: import.meta.dirname,
  cacheDir: '../node_modules/.vite-design',
  plugins: [react()],
  server: {
    port: 5212,
    strictPort: true,
    fs: { allow: ['..'] },
    // The changelog comes from the website. A browser may not read another site itself, so this does.
    proxy: {
      '/keni.app': {
        target: 'https://keni.app',
        changeOrigin: true,
        rewrite: (path) => path.slice('/keni.app'.length),
      },
    },
    // Without this it can read a file that is only half saved, and keeps it that way.
    watch: { awaitWriteFinish: { stabilityThreshold: 60, pollInterval: 15 } },
  },
})
