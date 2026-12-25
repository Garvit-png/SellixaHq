import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite'

// Keys we copied from .env files. Kept on globalThis because Vite re-evaluates
// this config in the same process when it restarts itself.
const g = globalThis as typeof globalThis & { __envFileKeys?: Set<string> }
const envFileKeys = (g.__envFileKeys ??= new Set<string>())

/**
 * Load .env files into process.env. loadEnv() lets existing process.env values
 * win, so our previous copies must be dropped first or edits never apply.
 * Real shell variables still take precedence.
 */
function refreshEnv(mode: string, dir: string) {
  for (const k of envFileKeys) delete process.env[k]
  envFileKeys.clear()
  for (const [k, v] of Object.entries(loadEnv(mode, dir, ''))) {
    if (k in process.env) continue
    process.env[k] = v
    envFileKeys.add(k)
  }
}

// Serves the Vercel functions in /api during `npm run dev`, so the whole flow
// (order → checkout → confirm) works locally with .env.local.
function devApi(): Plugin {
  const routes = new Set(['order', 'confirm', 'webhook'])
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req, res, next) => {
        const m = req.url?.match(/^\/api\/([a-z]+)(?:\?.*)?$/)
        if (!m || !routes.has(m[1])) return next()
        // Re-read .env files on every call, so edits apply without restarting `npm run dev`.
        refreshEnv(server.config.mode, server.config.envDir || server.config.root)
        try {
          const mod = (await server.ssrLoadModule(`/api/${m[1]}.ts`)) as Record<string, (r: Request) => Promise<Response>>
          const fn = mod[req.method ?? 'GET']
          if (!fn) {
            res.statusCode = 405
            return res.end()
          }
          const chunks: Buffer[] = []
          for await (const c of req) chunks.push(c as Buffer)
          const host = req.headers.host ?? 'localhost'
          const headers = new Headers()
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
          const request = new Request(`http://${host}${req.url}`, {
            method: req.method,
            headers,
            body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
          })
          const response = await fn(request)
          res.statusCode = response.status
          response.headers.forEach((v, k) => res.setHeader(k, v))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (e) {
          console.error('[dev-api]', e)
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ ok: false, code: 'internal', message: 'Dev API error — see terminal.' }))
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // Expose server-only vars (RAZORPAY_*, SHEETS_*) to the dev API — never to the client bundle.
  refreshEnv(mode, process.cwd())
  return { plugins: [react(), devApi()] }
})
