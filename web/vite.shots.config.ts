// TEMPORARY (screenshots during the redesign): the site in dev, reading the live API.
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5199, strictPort: true, proxy: {
      '/api': {
        target: 'https://staad-relaxation.consoles.workers.dev',
        changeOrigin: true,
        ws: true,
        // The live API only accepts its own origin.
        configure: (proxy) => {
          const origin = 'https://staad-relaxation.consoles.workers.dev'
          proxy.on('proxyReq', (req) => req.setHeader('origin', origin))
          proxy.on('proxyReqWs', (req) => req.setHeader('origin', origin))
        },
      },
    } },
  worker: { format: 'es' },
})
