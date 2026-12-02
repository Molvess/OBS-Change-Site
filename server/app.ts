import { createHash, randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { snapshotSchema, type AcademicProvider } from '../src/domain'
import { getObsConnection } from './obsConnection'
import { createObsRoutes } from './obsRoutes'

const cookieName = 'modernobs_demo_session'
const sessionLifetimeMs = 8 * 60 * 60 * 1000
const mimeTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json'
}

export type AppOptions = { provider: AcademicProvider; allowedOrigin: string; secureCookie?: boolean; staticDir?: string }

function sendJson(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  })
  res.end(JSON.stringify(data))
}

function readCookie(req: IncomingMessage): string | null {
  const entry = req.headers.cookie?.split(';').map(v => v.trim()).find(v => v.startsWith(`${cookieName}=`))
  return entry?.slice(cookieName.length + 1) ?? null
}

function sessionHash(token: string) { return createHash('sha256').update(token).digest('hex') }

export function createApp({ provider, allowedOrigin, secureCookie = false, staticDir }: AppOptions) {
  const obsRoutes = createObsRoutes(allowedOrigin,secureCookie)
  const sessions = new Map<string, number>()
  const cookieFlags = `Path=/api; HttpOnly; SameSite=Lax${secureCookie ? '; Secure' : ''}`

  function hasSession(req: IncomingMessage): boolean {
    const token = readCookie(req)
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return false
    const hash = sessionHash(token)
    const expiry = sessions.get(hash)
    if (!expiry) return false
    if (expiry <= Date.now()) { sessions.delete(hash); return false }
    return true
  }

  async function serveStatic(pathname: string, res: ServerResponse) {
    if (!staticDir) return sendJson(res, 404, { error: 'not_found' })
    let decoded: string
    try { decoded = decodeURIComponent(pathname) } catch { return sendJson(res, 400, { error: 'bad_path' }) }
    const root = resolve(staticDir)
    const file = resolve(root, `.${decoded}`)
    if (file !== root && !file.startsWith(root + sep)) return sendJson(res, 403, { error: 'forbidden' })
    let target = file
    try {
      if (!(await stat(file)).isFile()) target = resolve(root, 'index.html')
    } catch { target = resolve(root, 'index.html') }
    try {
      const details = await stat(target)
      if (!details.isFile()) throw new Error('not file')
      res.writeHead(200, {
        'Content-Type': mimeTypes[extname(target)] ?? 'application/octet-stream',
        'Cache-Control': target.endsWith('index.html') ? 'no-store' : 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer'
      })
      createReadStream(target).pipe(res)
    } catch { sendJson(res, 404, { error: 'not_found' }) }
  }

  const server = createServer(async (req, res) => {
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
    if (await obsRoutes.handle(req,res,pathname)) return
    if (pathname.startsWith('/api/') && req.method && !['GET', 'POST', 'DELETE'].includes(req.method)) {
      return sendJson(res, 405, { error: 'method_not_allowed' })
    }
    if (pathname === '/api/health' && req.method === 'GET') return sendJson(res, 200, { status: 'ok', provider: 'demo' })
    if (pathname === '/api/session' && req.method === 'GET') return sendJson(res, 200, { authenticated: hasSession(req), mode: 'demo' })

    if (pathname === '/api/integrations/obs' && req.method === 'GET') {
      if (!hasSession(req)) return sendJson(res, 401, { error: 'not_authenticated' })
      return sendJson(res, 200, await getObsConnection())
    }

    if ((pathname === '/api/session/demo' && req.method === 'POST') || (pathname === '/api/session' && req.method === 'DELETE')) {
      if (req.headers.origin !== allowedOrigin) return sendJson(res, 403, { error: 'origin_not_allowed' })
      if (pathname === '/api/session/demo') {
        const now = Date.now()
        for (const [key, expiry] of sessions) if (expiry <= now) sessions.delete(key)
        if (sessions.size >= 5000) return sendJson(res, 429, { error: 'session_limit' })
        const token = randomBytes(32).toString('hex')
        sessions.set(sessionHash(token), now + sessionLifetimeMs)
        res.setHeader('Set-Cookie', `${cookieName}=${token}; ${cookieFlags}; Max-Age=${sessionLifetimeMs / 1000}`)
        return sendJson(res, 200, { authenticated: true, mode: 'demo' })
      }
      const token = readCookie(req)
      if (token) sessions.delete(sessionHash(token))
      res.setHeader('Set-Cookie', `${cookieName}=; ${cookieFlags}; Max-Age=0`)
      return sendJson(res, 200, { authenticated: false, mode: 'demo' })
    }

    if (pathname === '/api/snapshot' && req.method === 'GET') {
      if (!hasSession(req)) return sendJson(res, 401, { error: 'not_authenticated' })
      try {
        const snapshot = snapshotSchema.parse(await provider.getSnapshot())
        return sendJson(res, 200, { source: 'demo', fetchedAt: new Date().toISOString(), snapshot })
      } catch {
        console.error('Academic provider failed')
        return sendJson(res, 503, { error: 'data_unavailable' })
      }
    }
    if (pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'not_found' })
    if (req.method !== 'GET') return sendJson(res, 405, { error: 'method_not_allowed' })
    return serveStatic(pathname, res)
  })
  server.once('close',obsRoutes.dispose)
  return server
}
