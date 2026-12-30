import { afterEach, describe, expect, it } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { createApp } from './app'
import { mockProvider } from '../src/provider'

const origin = 'http://127.0.0.1:5173'
let server: Server | undefined
let tempStaticDir: string | undefined

async function baseUrl(staticDir?: string) {
  server = createApp({ provider: mockProvider, allowedOrigin: origin, staticDir })
  await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

afterEach(async () => {
  if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()))
  server = undefined
  if (tempStaticDir) await rm(tempStaticDir, { recursive: true, force: true })
  tempStaticDir = undefined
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

  it('redirects /giris, whitespace paths, and double slashes to / while keeping /onizleme-demo and static assets', async () => {
    tempStaticDir = await mkdtemp(join(tmpdir(), 'modernobs-static-'))
    await writeFile(join(tempStaticDir, 'index.html'), '<!doctype html><div id="root"></div>')
    await writeFile(join(tempStaticDir, 'icon.svg'), '<svg></svg>')
    const base = await baseUrl(tempStaticDir)

    const rootRes = await fetch(`${base}/`, { redirect: 'manual' })
    expect(rootRes.status).toBe(200)

    const previewRes = await fetch(`${base}/onizleme-demo`, { redirect: 'manual' })
    expect(previewRes.status).toBe(200)

    const assetRes = await fetch(`${base}/icon.svg`, { redirect: 'manual' })
    expect(assetRes.status).toBe(200)

    for (const dirtyPath of ['/giris', '/notlar', '/ders-programi?foo=1', '/?utm=1', '/%20', '/%20%20', '/notlar%20', '//unexpected']) {
      const redirected = await fetch(`${base}${dirtyPath}`, { redirect: 'manual' })
      expect(redirected.status).toBe(302)
      expect(redirected.headers.get('location')).toBe('/')
    }

    const login = await fetch(`${base}/api/session/demo`, { method: 'POST', headers: { Origin: origin } })
    const cookie = login.headers.get('set-cookie')!.split(';')[0]
    const authedRoute = await fetch(`${base}/notlar`, { redirect: 'manual', headers: { Cookie: cookie } })
    expect(authedRoute.status).toBe(200)
  })
})
