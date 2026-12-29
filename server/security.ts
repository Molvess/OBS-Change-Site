import type { IncomingMessage } from 'node:http'

export const APP_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data:",
  "connect-src 'self'",
  "frame-src 'self'",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'"
].join('; ')

export const API_CSP = "default-src 'none'; frame-ancestors 'none'"

export function securityHeaders(secure: boolean, csp: string): Record<string, string> {
  return {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    ...(secure ? { 'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload' } : {})
  }
}

export function isTrustedOriginMutation(req: IncomingMessage, allowedOrigin: string): boolean {
  if (req.headers.origin !== allowedOrigin) return false
  const fetchSite = req.headers['sec-fetch-site']
  if (typeof fetchSite === 'string' && fetchSite !== 'same-origin') return false
  return true
}

// Behind Vercel -> Northflank (2 proxy hops), read from the right end of X-Forwarded-For
// so forged leading entries sent directly to the origin cannot rotate rate-limit buckets.
export function clientIp(req: IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const raw = req.headers['x-forwarded-for']
    const value = Array.isArray(raw) ? raw.join(',') : raw
    if (typeof value === 'string' && value.trim()) {
      const hops = value.split(',').map(part => part.trim()).filter(Boolean)
      const picked = hops.length >= 2 ? hops[hops.length - 2]! : hops[0]
      if (picked) return picked.slice(0, 64)
    }
  }
  return (req.socket.remoteAddress || 'local').slice(0, 64)
}
