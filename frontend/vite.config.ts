import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  // Dev-server only (no VITE_ prefix): the browser always calls the same-origin /api path.
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
    server: {
      host: true,
      port: 5173,
      strictPort: true,
      proxy: { '/api': { target: env.GREENROUTE_API_PROXY_TARGET || 'http://127.0.0.1:8000', changeOrigin: true } },
    },
    preview: { host: true, port: 4173, strictPort: true },
  }
})
