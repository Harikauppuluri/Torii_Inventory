import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [
    // Only files/folders starting with "~" are routes; everything else in src/ is ignored by the router.
    tanstackRouter({ target: 'react', routesDirectory: './src', routeFilePrefix: '~', generatedRouteTree: './src/routeTree.gen.ts', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@shared': fileURLToPath(new URL('./shared', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: { port: 5173, proxy: { '/api': 'http://localhost:3001' } },
})
