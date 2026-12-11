import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { resolvePublicSupabaseConfig } from './scripts/public-supabase-config.ts'
import boardHandler from './api/board.mjs'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  define: resolvePublicSupabaseConfig({ ...loadEnv(mode, process.cwd(), ''), ...process.env }),
  plugins: [react(), {
    name: 'official-board-api',
    configureServer(server) { server.middlewares.use('/api/board', (req, res) => { void boardHandler(req, res); }); },
    configurePreviewServer(server) { server.middlewares.use('/api/board', (req, res) => { void boardHandler(req, res); }); },
  }],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules')) {
            if (id.includes('recharts')) return 'vendor-charts';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('@supabase')) return 'vendor-supabase';
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router-dom')) {
              return 'vendor-react';
            }
            return 'vendor';
          }
        },
      },
    },
    chunkSizeWarningLimit: 800,
  },
}))
