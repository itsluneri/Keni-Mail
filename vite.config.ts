import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const strictPolicy: Plugin = {
  name: 'strict-policy',
  apply: 'build',
  transformIndexHtml: (html) =>
    html
      .replace("script-src 'self' 'unsafe-inline'", "script-src 'self'")
      .replace("connect-src 'self' ws://localhost:*", "connect-src 'self'"),
}

export default defineConfig({
  root: 'src/web',
  base: './',
  plugins: [react(), strictPolicy],
  server: { port: 5211, strictPort: true },
  build: {
    outDir: '../../dist/web',
    emptyOutDir: true,
    target: 'chrome140',
    rolldownOptions: { input: ['src/web/index.html', 'src/web/desk.html'] },
  },
})
