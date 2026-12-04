import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// The app is served under /app/ (the public website, rendered by Spring Boot, has the root). Spring Boot
// (memecreator) runs on 8081. The dev server forwards every path outside /app/ to it (the public pages, /api, /oauth2,
// /login, /generated, /s/...), so the browser sees one site: the session cookie works and Google/Facebook redirect
// back to http://localhost:5173. The Host header is kept (no changeOrigin) so Spring builds that redirect URL with
// port 5173.
const backend = 'http://localhost:8081'

// The legal pages live in public/ but keep their root addresses (/terms.html...): in production Caddy serves them
// from the build, here this plugin points them at the copies Vite serves under /app/.
const LEGAL = ['/terms.html', '/privacy.html', '/data-deletion.html', '/legal.css']
const legalPages: Plugin = {
  name: 'legal-pages-at-root',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const r = req as { url?: string } // no Node types in this project
      const path = (r.url ?? '').split('?')[0]
      if (LEGAL.includes(path)) r.url = '/app' + r.url
      next()
    })
  },
}

export default defineConfig({
  base: '/app/',
  plugins: [react(), legalPages],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      // everything except /app (the app and Vite's own files) and the legal pages
      '^/(?!app(/|$)|terms\\.html|privacy\\.html|data-deletion\\.html|legal\\.css)': { target: backend },
    },
  },
})
