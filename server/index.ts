import { resolve } from 'node:path'
import { mockProvider } from '../src/provider'
import { createApp } from './app'

const port = Number(process.env.PORT ?? 8787)
const production = process.env.NODE_ENV === 'production'
const nfHost = process.env.NF_HOSTS?.split(',')[0]?.trim()
const configuredOrigin = process.env.APP_ORIGIN ?? process.env.RENDER_EXTERNAL_URL ?? (nfHost ? 'https://' + nfHost : undefined)
const allowedOrigin = configuredOrigin ?? 'http://127.0.0.1:5173'
const host = process.env.HOST ?? (production ? '0.0.0.0' : '127.0.0.1')

if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port')
if (production && !configuredOrigin) throw new Error('APP_ORIGIN is required in production')
const originUrl = new URL(allowedOrigin)
if (originUrl.origin !== allowedOrigin || (production && originUrl.protocol !== 'https:')) throw new Error('APP_ORIGIN must be an exact HTTPS origin in production')

const server = createApp({
  provider: mockProvider,
  allowedOrigin,
  secureCookie: production,
  staticDir: production ? resolve('dist') : undefined
})

server.listen(port, host, () => console.log(`OBS-Change Site listening on port ${port}`))
