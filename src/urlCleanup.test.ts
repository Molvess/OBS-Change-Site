import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { shouldRedirectUnauthedToRoot } from './ui'

describe('unauthenticated URL cleanup & UI style invariants', () => {
  const origin = 'https://modernobs.vercel.app'

  it('keeps clean root / and preview iframe /onizleme-demo untouched', () => {
    expect(shouldRedirectUnauthedToRoot(`${origin}/`, origin)).toBe(false)
    expect(shouldRedirectUnauthedToRoot(`${origin}/onizleme-demo`, origin)).toBe(false)
  })

  it('flags non-root paths, query strings, hashes, and encoded whitespace for cleanup to /', () => {
    expect(shouldRedirectUnauthedToRoot(`${origin}/giris`, origin)).toBe(true)
    expect(shouldRedirectUnauthedToRoot(`${origin}/notlar`, origin)).toBe(true)
    expect(shouldRedirectUnauthedToRoot(`${origin}/ders-programi?foo=1`, origin)).toBe(true)
    expect(shouldRedirectUnauthedToRoot(`${origin}/%20`, origin)).toBe(true)
    expect(shouldRedirectUnauthedToRoot(`${origin}/%20%20`, origin)).toBe(true)
    expect(shouldRedirectUnauthedToRoot(`${origin}/?`, origin)).toBe(true)
    expect(shouldRedirectUnauthedToRoot(`${origin}/#`, origin)).toBe(true)
    expect(shouldRedirectUnauthedToRoot(`${origin}/?utm_source=x#top`, origin)).toBe(true)
    expect(shouldRedirectUnauthedToRoot(`${origin}//`, origin)).toBe(true)
  })

  it('keeps Grades rows compact without forcing Final to bottom or inflating labels', () => {
    const themeCss = readFileSync(resolve(import.meta.dirname, 'theme.css'), 'utf8')
    expect(themeCss).not.toContain('min-height:2.5em')
    expect(themeCss).not.toContain('.gr-page:not(.tr-page) .gr-row>.gr-part{align-self:end}')
    expect(themeCss).toContain(":root[data-theme='dark'] .gr-average")
  })

  it('restores LoginField entrance stagger and keeps inputs visible under reduced motion', () => {
    const loginSheet = readFileSync(resolve(import.meta.dirname, 'loginSheet.tsx'), 'utf8')
    const landingCss = readFileSync(resolve(import.meta.dirname, 'landing.css'), 'utf8')
    expect(loginSheet).toContain('delay={3}')
    expect(loginSheet).toContain('delay={4}')
    expect(landingCss).toContain('.lp-sheet.in .lp-sh-i{opacity:1;transform:none;')
    expect(landingCss).toContain("html[data-motion='reduce'] .lp-sh-i{opacity:1;transform:none}")
    expect(landingCss).not.toContain('color:transparent;-webkit-text-fill-color:transparent')
  })
})
