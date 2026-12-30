import { createHash, randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createAnnouncementService, resolveDepartment, type AnnouncementService } from './announcements'
import { ObsClient, ObsError } from './obsClient'
import { parseAttendance, parseStudentUnitCandidates } from './obsParser'
import { readProgramPage } from './programListing'
import { API_CSP, clientIp, isTrustedOriginMutation, securityHeaders } from './security'
import { bundleSchema, type ObsBundle } from '../src/obs'

type Result={data:ObsBundle,warnings:string[],fetchedAt:string}
type Session={client:ObsClient,created:number,expires:number,result?:Result,pending?:Promise<Result>,overview?:Promise<Result|null>,closed?:boolean}
const hash=(value:string)=>createHash('sha256').update(value).digest('hex')
const name='modernobs_obs_session'
const ttl=20*60_000, absolute=2*60*60_000, attemptWindow=10*60_000, maxAccountFailures=5, maxGlobalAccountFailures=8, maxIpFailures=15, maxAttemptKeys=10_000
function sendJson(res:ServerResponse,status:number,value:unknown,secure:boolean){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...securityHeaders(secure,API_CSP)});res.end(JSON.stringify(value))}
async function credentials(req:IncomingMessage) {
  if(req.headers['content-type']?.split(';')[0]!=='application/json')throw new Error('bad_request')
  let bytes=0;const chunks:Buffer[]=[]
  for await(const chunk of req){bytes+=chunk.length;if(bytes>4096)throw new Error('bad_request');chunks.push(Buffer.from(chunk))}
  const body=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if(typeof body.username!=='string'||typeof body.password!=='string'||body.password.length<1||body.password.length>256)throw new Error('bad_request')
  let username=body.username.trim()
  if(/^\d{5,15}$/.test(username))username+='@ogr.bozok.edu.tr'
  if(!/^\d{5,15}@ogr\.bozok\.edu\.tr$/i.test(username))throw new Error('bad_request')
  return {username,password:body.password as string}
}

export function createObsRoutes(
  origin:string,
  secure:boolean,
  clientFactory=()=>new ObsClient(),
  trustProxy=secure||process.env.TRUST_PROXY==='1',
  announcements:AnnouncementService=createAnnouncementService()
) {
  const sessions=new Map<string,Session>()
  const attempts=new Map<string,{count:number,expires:number}>()
  let inFlight=0
  const flags=`Path=/api; HttpOnly; SameSite=Strict${secure?'; Secure':''}`
  const json=(res:ServerResponse,status:number,value:unknown)=>sendJson(res,status,value,secure)
  const recordFailure=(key:string)=>{
    if(!attempts.has(key)&&attempts.size>=maxAttemptKeys){
      prune()
      if(attempts.size>=maxAttemptKeys){const oldest=attempts.keys().next().value;if(oldest)attempts.delete(oldest)}
    }
    const prev=attempts.get(key)
    attempts.set(key,{count:(prev?.count||0)+1,expires:prev?.expires||Date.now()+attemptWindow})
  }
  const tokenFor=(req:IncomingMessage)=>req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)
  const remove=(key:string)=>{const s=sessions.get(key);sessions.delete(key);if(s){s.closed=true;void s.client.clear()}}
  const prune=()=>{const now=Date.now();for(const [key,s]of sessions)if(s.expires<=now||s.created+absolute<=now)remove(key);for(const [key,a]of attempts)if(a.expires<=now)attempts.delete(key)}
  const timer=setInterval(prune,60_000);timer.unref()
  const dispose=()=>{clearInterval(timer);for(const key of sessions.keys())remove(key);attempts.clear();announcements.clearCache()}
  const resolve=(req:IncomingMessage)=>{const token=tokenFor(req);return token&&/^[a-f0-9]{64}$/.test(token)?sessions.get(hash(token)):undefined}
  async function read(s:Session):Promise<Result>{
    if(s.result && Date.now()-Date.parse(s.result.fetchedAt)<60_000)return s.result
    s.pending??=(async()=>{
      const data:ObsBundle={},warnings:string[]=[]
      let unitCandidates:string[]=[]
      let earlyAnnouncements:Promise<NonNullable<ObsBundle['announcements']>>|undefined
      let earlyDeptKey:string|undefined
      let publish!:(value:Result|null)=>void
      s.overview=new Promise(resolve=>{publish=resolve})
      const readers=[
        ['schedule','/Ogrenci/Ogr0205/Default.aspx?lang=tr-TR'],
        ['transcript','/Ogrenci/Ogr0721/Default.aspx?lang=tr-TR'],
        ['grades','/Ogrenci/Ogr0201/Default.aspx?lang=tr-TR'],
        ['attendance','/Ogrenci/Ogr0123/Default.aspx?lang=tr-TR'],
        ['unit','/Ogrenci/Ogr0225/Default.aspx?lang=tr-TR']
      ] as const
      // Keep at most two university requests in flight per student.
      let next=0
      const worker=async()=>{
        while(next<readers.length && !s.closed){
          const [kind,path]=readers[next++]
          try {
            if(kind==='unit'){
              const html=await s.client.academicPage(path)
              if(s.closed)return
              unitCandidates=parseStudentUnitCandidates(html)
              const matched=resolveDepartment(unitCandidates)
              if(matched){
                earlyDeptKey=matched.key
                earlyAnnouncements=announcements.forDepartment(matched)
              }
              continue
            }
            const page=kind==='attendance'
              ? {attendance:parseAttendance(await s.client.listedAttendance(path))}
              : await readProgramPage(s.client,kind,path,warnings)
            if(s.closed)return
            Object.assign(data,page)
            if(kind==='schedule')publish({data:bundleSchema.parse({schedule:data.schedule}),warnings:[],fetchedAt:new Date().toISOString()})
          }
          catch(error){
            if(kind==='schedule')publish(null)
            if(error instanceof ObsError&&error.code==='session_expired'){s.closed=true;throw error}
            if(kind!=='unit')warnings.push(kind)
          }
        }
      }
      await Promise.all([worker(),worker()])
      if(s.closed)throw new ObsError('session_expired')
      const order=['transcript','grades','schedule','attendance']
      warnings.sort((a,b)=>order.indexOf(a)-order.indexOf(b))
      if(!Object.keys(data).length)throw new ObsError('unexpected_page')
      const nonCapTracks=[
        ...(data.transcript?.terms??[]),
        ...(data.grades?.terms??[]),
        ...(data.schedule?.meetings??[])
      ].filter(item=>item.programKind!=='cap'&&item.programKind!=='minor').map(item=>item.track)
      const department=resolveDepartment([
        ...unitCandidates,
        data.transcript?.profile.program,
        data.schedule?.profile.program,
        data.transcript?.profile.school,
        data.schedule?.profile.school,
        ...nonCapTracks
      ])
      const resolvedUnit=department?.matchedCandidate??unitCandidates[0]
      if(resolvedUnit)data.unit=resolvedUnit
      if(department){
        const items=earlyAnnouncements&&earlyDeptKey===department.key
          ? await earlyAnnouncements
          : await announcements.forDepartment(department)
        if(s.closed)throw new ObsError('session_expired')
        data.announcements=items
      }
      const result={data:bundleSchema.parse(data),warnings,fetchedAt:new Date().toISOString()}
      s.result=result;return result
    })().finally(()=>{s.pending=undefined;s.overview=undefined})
    return s.pending
  }
  async function handle(req:IncomingMessage,res:ServerResponse,path:string):Promise<boolean>{
    if(!path.startsWith('/api/obs/'))return false
    prune()
    if((path==='/api/obs/login'&&req.method==='POST')||(path==='/api/obs/session'&&req.method==='DELETE')){
      if(!isTrustedOriginMutation(req,origin)){json(res,403,{error:'origin_not_allowed'});return true}
      if(path==='/api/obs/session'){
        const token=tokenFor(req);if(token)remove(hash(token))
        res.setHeader('Set-Cookie',`${name}=; ${flags}; Max-Age=0`);json(res,200,{authenticated:false,mode:'obs'});return true
      }
      const ip=clientIp(req,trustProxy),ipKey=hash('ip:'+ip),ipLimit=attempts.get(ipKey)
      if((ipLimit&&ipLimit.count>=maxIpFailures)||inFlight>=3||sessions.size>=100){res.setHeader('Retry-After','600');json(res,429,{error:'login_rate_limited'});return true}
      let input:{username:string,password:string}
      try{input=await credentials(req)}catch{recordFailure(ipKey);json(res,400,{error:'bad_request'});return true}
      const account=input.username.toLowerCase()
      const accountKey=hash('acct:'+ip+':'+account),globalAccountKey=hash('user:'+account)
      const accountLimit=attempts.get(accountKey),globalLimit=attempts.get(globalAccountKey)
      if((accountLimit&&accountLimit.count>=maxAccountFailures)||(globalLimit&&globalLimit.count>=maxGlobalAccountFailures)){input.password='';res.setHeader('Retry-After','600');json(res,429,{error:'login_rate_limited'});return true}
      const client=clientFactory();inFlight++
      try{
        await client.login(input.username,input.password)
        attempts.delete(accountKey)
        const old=tokenFor(req);if(old)remove(hash(old))
        const token=randomBytes(32).toString('hex'),now=Date.now()
        const session:Session={client,created:now,expires:now+ttl}
        sessions.set(hash(token),session)
        // The panel joins this same read while the login response is in transit.
        if(req.headers['x-obs-prefetch']==='1'){
          void read(session).catch(()=>{if(session.closed)remove(hash(token))})
        }
        res.setHeader('Set-Cookie',`${name}=${token}; ${flags}; Max-Age=${absolute/1000}`)
        json(res,200,{authenticated:true,mode:'obs'})
      }catch(error){
        recordFailure(accountKey);recordFailure(globalAccountKey);recordFailure(ipKey)
        await client.clear();const code=error instanceof ObsError?error.code:'obs_unavailable';json(res,code==='login_failed'?401:code==='verification_required'?409:502,{error:code,stage:error instanceof ObsError?error.stage:undefined})
      }
      finally{input.password='';inFlight--}
      return true
    }
    if(path==='/api/obs/session'&&req.method==='GET'){
      json(res,200,{authenticated:!!resolve(req),mode:'obs'});return true
    }
    if(path==='/api/obs/data'&&req.method==='GET'){
      const session=resolve(req)
      if(!session){json(res,401,{error:'session_expired'});return true}
      try{
        const full=read(session)
        const early=req.headers['x-obs-overview']==='1' && session.overview
        const result=early ? await Promise.race([full,early.then(value=>value??full)]) : await full
        if(session.closed)throw new ObsError('session_expired')
        session.expires=Math.min(Date.now()+ttl,session.created+absolute)
        json(res,200,{source:'obs',...result,partial:result!==session.result})
      }
      catch(error){const code=error instanceof ObsError?error.code:'obs_unavailable';if(code==='session_expired'){const token=tokenFor(req);if(token)remove(hash(token))}json(res,code==='session_expired'?401:502,{error:code})}
      return true
    }
    json(res,405,{error:'method_not_allowed'});return true
  }
    return {handle,dispose,hasSession:(req:IncomingMessage)=>!!resolve(req)}
}
