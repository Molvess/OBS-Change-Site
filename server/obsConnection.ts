/** Observed public OBS contract; no credentials, cookies or form state are retained. */
export const obsLoginUrl = 'https://obs.bozok.edu.tr/login.aspx?lang=tr-TR'

export type ObsConnection = {
  status: 'reachable' | 'unavailable' | 'unexpected_page'
  checkedAt: string
  loginUrl: string
  authentication: 'webforms' | 'unknown'
  api: 'unconfigured'
  sso: 'unconfigured'
  liveDataEnabled: false
}

export async function checkObsConnection(): Promise<ObsConnection> {
  const result: ObsConnection = {
    status: 'unavailable', checkedAt: new Date().toISOString(), loginUrl: obsLoginUrl,
    authentication: 'unknown', api: 'unconfigured', sso: 'unconfigured', liveDataEnabled: false
  }
  try {
    const response = await fetch(obsLoginUrl, {
      redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: { Accept: 'text/html' }
    })
    if (!response.ok) return result
    // Read a bounded public response. Do not log or save VIEWSTATE or session headers.
    const reader = response.body?.getReader()
    if (!reader) return result
    const chunks: Uint8Array[] = []
    let size = 0
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > 512_000) return result
        chunks.push(value)
      }
    } finally { await reader.cancel() }
    const html = Buffer.concat(chunks).toString('utf8')
    const knownForm = ['__VIEWSTATE', '__EVENTVALIDATION', 'txtLogin', 'txtPassword', 'btnLogin']
      .every(name => html.includes(`name="${name}"`))
    return { ...result, status: knownForm ? 'reachable' : 'unexpected_page', authentication: knownForm ? 'webforms' : 'unknown' }
  } catch { return result }
}

// Share concurrent checks and cache briefly so frontend visits do not poll the university.
let cached: { expires: number, value: ObsConnection } | undefined
let pending: Promise<ObsConnection> | undefined
export async function getObsConnection(): Promise<ObsConnection> {
  if (cached && cached.expires > Date.now()) return cached.value
  pending ??= checkObsConnection().then(value => {
    cached = { expires: Date.now() + 60_000, value }
    return value
  }).finally(() => { pending = undefined })
  return pending
}
