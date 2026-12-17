import { z } from 'zod'
import { snapshotSchema } from './domain'
import { bundleSchema } from './obs'

const sessionSchema = z.object({ authenticated: z.boolean(), mode: z.literal('demo') })
const responseSchema = z.object({ source: z.literal('demo'), fetchedAt: z.string(), snapshot: snapshotSchema })

export class ApiError extends Error {
  constructor(public status: number, public code='request_failed',public stage?:string) { super(`API request failed: ${status}`) }
}

async function request(path: string, init?: RequestInit) {
  const response = await fetch(path, { credentials: 'same-origin', headers: { Accept: 'application/json' }, ...init })
  if (!response.ok) { const body=await response.json().catch(()=>null); throw new ApiError(response.status,typeof body?.error==='string'?body.error:'request_failed',typeof body?.stage==='string'?body.stage:undefined) }
  return response.json() as Promise<unknown>
}

export async function getSession(signal?: AbortSignal) { return sessionSchema.parse(await request('/api/session', { signal })) }
export async function startDemoSession() { return sessionSchema.parse(await request('/api/session/demo', { method: 'POST' })) }
export async function endSession() { return sessionSchema.parse(await request('/api/session', { method: 'DELETE' })) }
export async function getSnapshot(signal?: AbortSignal) { return responseSchema.parse(await request('/api/snapshot', { signal })) }

const obsSessionSchema=z.object({authenticated:z.boolean(),mode:z.literal('obs')})
export async function getObsSession(signal?:AbortSignal){return obsSessionSchema.parse(await request('/api/obs/session',{signal}))}
export async function startObsSession(username:string,password:string){return obsSessionSchema.parse(await request('/api/obs/login',{method:'POST',headers:{'X-OBS-Prefetch':'1',Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({username,password})}))}
export async function endObsSession(){return obsSessionSchema.parse(await request('/api/obs/session',{method:'DELETE'}))}
const obsDataSchema=z.object({partial:z.boolean().optional(),source:z.literal('obs'),data:bundleSchema,warnings:z.array(z.string()),fetchedAt:z.string()})
export async function getObsData(signal?:AbortSignal,overview=false){return obsDataSchema.parse(await request('/api/obs/data',{signal,headers:{Accept:'application/json',...(overview?{'X-OBS-Overview':'1'}:{})}}))}

const obsConnectionSchema = z.object({
  status: z.enum(['reachable','unavailable','unexpected_page']), checkedAt: z.string(),
  loginUrl: z.string().url(), authentication: z.enum(['webforms','unknown']),
  api: z.literal('unconfigured'), sso: z.literal('unconfigured'), liveDataEnabled: z.literal(false)
})
export type ObsConnection = z.infer<typeof obsConnectionSchema>
export async function getObsConnection(signal?: AbortSignal) {
  return obsConnectionSchema.parse(await request('/api/integrations/obs', { signal }))
}
