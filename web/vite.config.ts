import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // API_URL: where the API runs (docker-compose.yml sets it to the api service).
    proxy: { '/api': { target: process.env.API_URL || 'http://localhost:4300', changeOrigin: false, ws: true } },
  },
  worker: { format: 'es' },
})
