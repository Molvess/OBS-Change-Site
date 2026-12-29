import { afterEach, describe, expect, it } from 'vitest'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { createApp } from './app'
import { mockProvider } from '../src/provider'

const origin = 'http://127.0.0.1:5173'
let server: Server | undefined

async function baseUrl() {
  server = createApp({ provider: mockProvider, allowedOrigin: origin })
  await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

afterEach(async () => {
  if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()))
  server = undefined
})

describe('backend demo session', () => {
  it('requires a session before academic data and serves validated data after login', async () => {
    const base = await baseUrl()
    const unauthorized = await fetch(`${base}/api/snapshot`)
    expect(unauthorized.status).toBe(401)
    const login = await fetch(`${base}/api/session/demo`, { method: 'POST', headers: { Origin: origin } })
    expect(login.status).toBe(200)
    const cookie = login.headers.get('set-cookie')
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('SameSite=Strict')
    expect(login.headers.get('content-security-policy')).toContain("default-src 'none'")
    expect(login.headers.get('x-frame-options')).toBe('SAMEORIGIN')
    expect(login.headers.get('x-content-type-options')).toBe('nosniff')
    expect(login.headers.get('permissions-policy')).toContain('camera=()')
    expect(login.headers.get('cross-origin-opener-policy')).toBe('same-origin')
    const snapshot = await fetch(`${base}/api/snapshot`, { headers: { Cookie: cookie!.split(';')[0] } })
    expect(snapshot.status).toBe(200)
    expect((await snapshot.json()).snapshot.student.studentNo).toBe('DEMO-2026-041')
    const logout = await fetch(`${base}/api/session`, { method: 'DELETE', headers: { Origin: origin, Cookie: cookie!.split(';')[0] } })
    expect(logout.status).toBe(200)
    const afterLogout = await fetch(`${base}/api/snapshot`, { headers: { Cookie: cookie!.split(';')[0] } })
    expect(afterLogout.status).toBe(401)
  })

  it('rejects cross-origin and cross-site Fetch Metadata session creation', async () => {
    const base = await baseUrl()
    const response = await fetch(`${base}/api/session/demo`, { method: 'POST', headers: { Origin: 'https://unexpected.example' } })
    expect(response.status).toBe(403)
    expect(response.headers.get('set-cookie')).toBeNull()

    const crossSiteFetch = await fetch(`${base}/api/session/demo`, {
      method: 'POST',
      headers: { Origin: origin, 'Sec-Fetch-Site': 'cross-site' }
    })
    expect(crossSiteFetch.status).toBe(403)
    expect(crossSiteFetch.headers.get('set-cookie')).toBeNull()
    expect(server?.headersTimeout).toBe(10_000)
    expect(server?.requestTimeout).toBe(25_000)
  })
})
