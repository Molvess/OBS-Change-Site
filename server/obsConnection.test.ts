import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkObsConnection, obsLoginUrl } from './obsConnection'

afterEach(() => vi.unstubAllGlobals())
describe('OBS public connection diagnosis', () => {
  it('recognizes the observed form without treating reachability as SSO or data access', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(
      ['__VIEWSTATE','__EVENTVALIDATION','txtLogin','txtPassword','btnLogin'].map(name => `<input name="${name}">`).join('')
    ))
    vi.stubGlobal('fetch',fetchMock)
    const result = await checkObsConnection()
    expect(result).toMatchObject({ status:'reachable',authentication:'webforms',api:'unconfigured',sso:'unconfigured',liveDataEnabled:false })
    expect(fetchMock.mock.calls[0][0]).toBe(obsLoginUrl)
    expect(JSON.stringify(result)).not.toContain('__VIEWSTATE')
  })
  it('does not accept an unrelated successful HTML page as the login form', async () => {
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('<h1>Maintenance</h1>')))
    expect(await checkObsConnection()).toMatchObject({status:'unexpected_page',authentication:'unknown',liveDataEnabled:false})
  })
  it('returns an unavailable state on transport failure without leaking error details', async () => {
    vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new Error('private diagnostics')))
    const result = await checkObsConnection()
    expect(result.status).toBe('unavailable')
    expect(JSON.stringify(result)).not.toContain('private diagnostics')
  })
})
