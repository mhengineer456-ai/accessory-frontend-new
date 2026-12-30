import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

function resolveBuildMetadata() {
  const buildTime = new Date().toISOString()
  let commitSha =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GITHUB_SHA ||
    ''

  if (!commitSha) {
    try {
      commitSha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim()
    } catch (_) {
      commitSha = ''
    }
  }

  const shortSha = commitSha ? commitSha.slice(0, 12) : 'local'
  const buildId = `${shortSha}-${Date.now()}`
  return { buildId, commitSha: shortSha, buildTime }
}

const buildMeta = resolveBuildMetadata()

function emitVersionJsonPlugin(meta) {
  return {
    name: 'emit-version-json',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
        res.end(JSON.stringify(meta))
      })
    },
    writeBundle(options) {
      const outDir = options.dir || 'dist'
      fs.mkdirSync(outDir, { recursive: true })
      fs.writeFileSync(
        path.join(outDir, 'version.json'),
        JSON.stringify(meta, null, 2),
        'utf8'
      )
    }
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), emitVersionJsonPlugin(buildMeta)],
  resolve: {
    dedupe: ['react', 'react-dom']
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'react-router-dom']
  },
  define: {
    __APP_BUILD_ID__: JSON.stringify(buildMeta.buildId),
    __APP_COMMIT_SHA__: JSON.stringify(buildMeta.commitSha),
    __APP_BUILD_TIME__: JSON.stringify(buildMeta.buildTime)
  },
  server: {
    proxy: {
      '/api': {
        target: 'https://accessory-backend-new-production.up.railway.app',
        changeOrigin: true,
        secure: false,
      }
    }
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('jspdf') || id.includes('jspdf-autotable') || id.includes('@react-pdf')) {
              return 'vendor-pdf';
            }
            if (id.includes('xlsx')) {
              return 'vendor-excel';
            }
            if (id.includes('@mui') || id.includes('@emotion')) {
              return 'vendor-mui';
            }
            if (id.includes('lucide-react') || id.includes('react-icons')) {
              return 'vendor-icons';
            }
            if (id.includes('react-router') || id.includes('framer-motion')) {
              return 'vendor-router-motion';
            }
          }
        }
      }
    }
  }
})
