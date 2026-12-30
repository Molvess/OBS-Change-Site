import { createHash, randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { snapshotSchema, type AcademicProvider } from '../src/domain'
import { getObsConnection } from './obsConnection'
import { createObsRoutes } from './obsRoutes'
import { API_CSP, APP_CSP, isTrustedOriginMutation, securityHeaders } from './security'

const cookieName = 'modernobs_demo_session'
const sessionLifetimeMs = 8 * 60 * 60 * 1000
const mimeTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json'
}

export type AppOptions = { provider: AcademicProvider; allowedOrigin: string; secureCookie?: boolean; staticDir?: string }

function sendJson(res: ServerResponse, status: number, data: unknown, secure = false) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...securityHeaders(secure, API_CSP)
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
  const cookieFlags = `Path=/api; HttpOnly; SameSite=Strict${secureCookie ? '; Secure' : ''}`
  const json = (res: ServerResponse, status: number, data: unknown) => sendJson(res, status, data, secureCookie)

  function hasSession(req: IncomingMessage): boolean {
    const token = readCookie(req)
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return false
    const hash = sessionHash(token)
    const expiry = sessions.get(hash)
    if (!expiry) return false
    if (expiry <= Date.now()) { sessions.delete(hash); return false }
    return true
  }

  async function serveStatic(req: IncomingMessage, pathname: string, rawUrl: string, res: ServerResponse) {
    if (!staticDir) return json(res, 404, { error: 'not_found' })
    let decoded: string
    try { decoded = decodeURIComponent(pathname) } catch { return json(res, 400, { error: 'bad_path' }) }
    const root = resolve(staticDir)
    const file = resolve(root, `.${decoded}`)
    if (file !== root && !file.startsWith(root + sep)) return json(res, 403, { error: 'forbidden' })
    let isStaticFile = false
    try { isStaticFile = (await stat(file)).isFile() } catch { isStaticFile = false }
    const authed = hasSession(req) || obsRoutes.hasSession(req)
    const hasQuery = rawUrl.includes('?')
    if (!isStaticFile && decoded !== '/onizleme-demo' && ((!authed && (decoded !== '/' || hasQuery)) || decoded === '/giris' || /\s/.test(decoded) || /\/{2,}/.test(decoded))) {
      res.writeHead(302, { Location: '/', 'Cache-Control': 'no-store', ...securityHeaders(secureCookie, APP_CSP) })
      res.end()
      return
    }
    const target = isStaticFile ? file : resolve(root, 'index.html')
    try {
      const details = await stat(target)
      if (!details.isFile()) throw new Error('not file')
      res.writeHead(200, {
        'Content-Type': mimeTypes[extname(target)] ?? 'application/octet-stream',
        'Cache-Control': target.endsWith('index.html') ? 'no-store' : 'public, max-age=3600',
        ...securityHeaders(secureCookie, APP_CSP)
      })
      createReadStream(target).pipe(res)
    } catch { json(res, 404, { error: 'not_found' }) }
  }

  const server = createServer(async (req, res) => {
    const rawPath = (req.url ?? '/').split('?')[0] || '/'
    const pathname = rawPath.startsWith('//') ? rawPath : new URL(req.url ?? '/', 'http://localhost').pathname
    if (await obsRoutes.handle(req,res,pathname)) return
    if (pathname.startsWith('/api/') && req.method && !['GET', 'POST', 'DELETE'].includes(req.method)) {
      return json(res, 405, { error: 'method_not_allowed' })
    }
    if (pathname === '/api/health' && req.method === 'GET') return json(res, 200, { status: 'ok', provider: 'demo' })
    if (pathname === '/api/session' && req.method === 'GET') return json(res, 200, { authenticated: hasSession(req), mode: 'demo' })

    if (pathname === '/api/integrations/obs' && req.method === 'GET') {
      if (!hasSession(req)) return json(res, 401, { error: 'not_authenticated' })
      return json(res, 200, await getObsConnection())
    }

    if ((pathname === '/api/session/demo' && req.method === 'POST') || (pathname === '/api/session' && req.method === 'DELETE')) {
      if (!isTrustedOriginMutation(req, allowedOrigin)) return json(res, 403, { error: 'origin_not_allowed' })
      if (pathname === '/api/session/demo') {
        const now = Date.now()
        for (const [key, expiry] of sessions) if (expiry <= now) sessions.delete(key)
        if (sessions.size >= 5000) return json(res, 429, { error: 'session_limit' })
        const token = randomBytes(32).toString('hex')
        sessions.set(sessionHash(token), now + sessionLifetimeMs)
        res.setHeader('Set-Cookie', `${cookieName}=${token}; ${cookieFlags}; Max-Age=${sessionLifetimeMs / 1000}`)
        return json(res, 200, { authenticated: true, mode: 'demo' })
      }
      const token = readCookie(req)
      if (token) sessions.delete(sessionHash(token))
      res.setHeader('Set-Cookie', `${cookieName}=; ${cookieFlags}; Max-Age=0`)
      return json(res, 200, { authenticated: false, mode: 'demo' })
    }

    if (pathname === '/api/snapshot' && req.method === 'GET') {
      if (!hasSession(req)) return json(res, 401, { error: 'not_authenticated' })
      try {
        const snapshot = snapshotSchema.parse(await provider.getSnapshot())
        return json(res, 200, { source: 'demo', fetchedAt: new Date().toISOString(), snapshot })
      } catch {
        console.error('Academic provider failed')
        return json(res, 503, { error: 'data_unavailable' })
      }
    }
    if (pathname.startsWith('/api/')) return json(res, 404, { error: 'not_found' })
    if (req.method !== 'GET') return json(res, 405, { error: 'method_not_allowed' })
    return serveStatic(req, pathname, req.url ?? '/', res)
  })
  server.headersTimeout = 10_000
  server.requestTimeout = 25_000
  server.keepAliveTimeout = 5_000
  server.maxHeadersCount = 64
  server.once('close',obsRoutes.dispose)
  return server
}
