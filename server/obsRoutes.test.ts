import {afterEach,describe,it,expect,vi}from 'vitest'
import {createServer,type Server}from 'node:http'
import type {AddressInfo}from 'node:net'
import {createAnnouncementService,type AnnouncementService}from './announcements'
import {createObsRoutes}from './obsRoutes'
import {ObsClient,ObsError}from './obsClient'
import {clientIp}from './security'
const origin='http://127.0.0.1:5173'
let server:Server|undefined
afterEach(async()=>{vi.useRealTimers();if(server)await new Promise<void>(r=>server!.close(()=>r()));server=undefined})
async function setup(fail=false, beforeRead?:(path:string)=>Promise<string|void>, announcements?:AnnouncementService){
 const clients:ObsClient[]=[]
 const handler=createObsRoutes(origin,false,()=>{
  const client=new ObsClient()
  client.login=vi.fn(async()=>{if(fail)throw new ObsError('login_failed');return {html:'',url:'https://obs.bozok.edu.tr/dashboard.aspx'}})
  client.clear=vi.fn(async()=>{})
  client.academicPage=vi.fn(async(path:string)=>{
   const fixture=await beforeRead?.(path)
   if(fixture)return fixture
   return path.includes('Ogr0123')?'<table id="grdDevamDurum_ctl00"><tr><td>Kayıt Bulunamadı</td></tr></table>':'<h1>Unsupported fixture</h1>'
  })
  client.listedAttendance=vi.fn(async()=>client.academicPage('/Ogrenci/Ogr0123/Default.aspx'))
  clients.push(client);return client
 },false,announcements)
 server=createServer(async(req,res)=>{await handler.handle(req,res,new URL(req.url||'/','http://localhost').pathname)})
 server.once('close',handler.dispose)
 await new Promise<void>(r=>server!.listen(0,'127.0.0.1',r))
 return {base:`http://127.0.0.1:${(server.address() as AddressInfo).port}`,clients}
}
const login=(base:string,site=origin)=>fetch(base+'/api/obs/login',{method:'POST',headers:{Origin:site,'Content-Type':'application/json'},body:JSON.stringify({username:'00000000000',password:'fictional-test-only'})})
describe('OBS session HTTP boundary',()=>{
 it('returns the schedule while the other pages are still blocked, without refetching',async()=>{
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  const {base,clients}=await setup(false,async path=>{
   if(path.includes('Ogr0205'))return '<table><tr><th>Saat</th><th>Pazartesi</th><th>Salı</th></tr><tr><td>08:30 - 10:15</td><td>TEST101.1<br>Örnek Ders<br>online<br>Örnek Hoca</td></tr></table>'
   await gate
  })
  const Cookie=(await login(base)).headers.get('set-cookie')!.split(';')[0]
  try{
   const first=await fetch(base+'/api/obs/data',{headers:{Cookie,'X-OBS-Overview':'1'},signal:AbortSignal.timeout(2000)})
   expect(await first.json()).toMatchObject({partial:true,data:{schedule:{meetings:[{day:1}]}}})
  }finally{release()}
  const full=await fetch(base+'/api/obs/data',{headers:{Cookie}})
  expect(await full.json()).toMatchObject({partial:false,data:{schedule:{},attendance:{courses:[]}}})
  expect(clients[0].academicPage).toHaveBeenCalledTimes(5)
 })
 it('overlaps two reads at login and shares the work with the panel',async()=>{
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  const {base,clients}=await setup(false,()=>gate)
  const res=await fetch(base+'/api/obs/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-OBS-Prefetch':'1'},body:JSON.stringify({username:'00000000000',password:'fixture'})})
  try{expect(clients[0].academicPage).toHaveBeenCalledTimes(2)}finally{release()}
  const data=await fetch(base+'/api/obs/data',{headers:{Cookie:res.headers.get('set-cookie')!.split(';')[0]}})
  expect(data.status).toBe(200)
  expect(clients[0].academicPage).toHaveBeenCalledTimes(5)
 })
 it('rejects forged origins and never starts an upstream login',async()=>{const {base,clients}=await setup();expect((await login(base,'https://unexpected.example')).status).toBe(403);expect(clients).toHaveLength(0)})
 it('keeps users separate, rotates cookies, caches data and revokes logout',async()=>{
  const {base,clients}=await setup()
  expect((await fetch(base+'/api/obs/data')).status).toBe(401)
  const a=await login(base),b=await login(base)
  const ca=a.headers.get('set-cookie')!.split(';')[0],cb=b.headers.get('set-cookie')!.split(';')[0]
  expect(ca).not.toBe(cb);expect(a.headers.get('set-cookie')).toContain('HttpOnly');expect(a.headers.get('set-cookie')).toContain('SameSite=Strict')
  const data=await fetch(base+'/api/obs/data',{headers:{Cookie:ca}})
  expect(data.status).toBe(200);expect(data.headers.get('cache-control')).toBe('no-store')
  expect(await data.json()).toMatchObject({source:'obs',data:{attendance:{courses:[]}},warnings:['transcript','grades','schedule']})
  await fetch(base+'/api/obs/data',{headers:{Cookie:ca}})
  expect(clients[0].academicPage).toHaveBeenCalledTimes(5);expect(clients[1].academicPage).not.toHaveBeenCalled()
  await fetch(base+'/api/obs/session',{method:'DELETE',headers:{Origin:origin,Cookie:ca}})
  expect(clients[0].clear).toHaveBeenCalled();expect((await fetch(base+'/api/obs/data',{headers:{Cookie:ca}})).status).toBe(401)
  expect(await(await fetch(base+'/api/obs/session',{headers:{Cookie:cb}})).json()).toMatchObject({authenticated:true})
 })
 it('loads department announcements from Ogr0225 Birim and degrades gracefully when bozok.edu.tr fails',async()=>{
  let failAnnouncements=false
  const bozokFetch=vi.fn(async(url:string)=>{
   if(failAnnouncements)throw new Error('upstream_down')
   expect(url).toBe('https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyobtb/duyurular')
   return new Response('<table id="ContentPlaceHolder1_grdduyurular"><tr><th>Tarih</th><th>Başlık</th></tr><tr><td><span id="lbltarih_0">15.12.2026</span></td><td><a href="/okul/bogazliyan-myo/bolum/bmyobtb/duyuru/final/59890">Final Sınav Takvimi</a></td></tr></table>',{status:200,headers:{'Content-Type':'text/html; charset=utf-8'}})
  })
  const svc=createAnnouncementService({transport:bozokFetch as unknown as typeof fetch})
  const {base}=await setup(false,async path=>{
   if(path.includes('Ogr0225'))return '<table><tr><td>Birim</td><td>:</td><td>Boğazlıyan Meslek Yüksekokulu / Bilgisayar Programcılığı</td></tr></table>'
  },svc)
  const cookie=(await login(base)).headers.get('set-cookie')!.split(';')[0]
  const okRes=await fetch(base+'/api/obs/data',{headers:{Cookie:cookie}})
  expect(okRes.status).toBe(200)
  expect(await okRes.json()).toMatchObject({
   data:{
    unit:'Boğazlıyan Meslek Yüksekokulu / Bilgisayar Programcılığı',
    announcements:[{id:'bozok-59890',title:'Final Sınav Takvimi',body:'Bilgisayar Programcılığı',date:'2026-12-15',important:true,url:'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyobtb/duyuru/final/59890'}]
   }
  })

  // Second user when bozok.edu.tr is cold and down still gets 200 with empty announcements
  svc.clearCache()
  failAnnouncements=true
  const cookie2=(await login(base)).headers.get('set-cookie')!.split(';')[0]
  const degraded=await fetch(base+'/api/obs/data',{headers:{Cookie:cookie2}})
  expect(degraded.status).toBe(200)
  expect(await degraded.json()).toMatchObject({data:{announcements:[]}})
 })
 it('expires the local session without retaining a password',async()=>{
  const {base,clients}=await setup(),res=await login(base),cookie=res.headers.get('set-cookie')!.split(';')[0]
  const clock=vi.spyOn(Date,'now').mockReturnValue(Date.now()+21*60_000)
  expect(await(await fetch(base+'/api/obs/session',{headers:{Cookie:cookie}})).json()).toMatchObject({authenticated:false})
  expect(clients[0].clear).toHaveBeenCalled();clock.mockRestore()
 })
 it('bounds bad login retries without automatic repeats',async()=>{
  const {base,clients}=await setup(true)
  for(let i=0;i<5;i++)expect((await login(base)).status).toBe(401)
  expect((await login(base)).status).toBe(429);expect(clients).toHaveLength(5)
 })
 it('does not lock out legitimate logins sharing a reverse proxy IP',async()=>{
  const {base}=await setup(false)
  for(let i=0;i<8;i++){
   const res=await fetch(base+'/api/obs/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({username:String(10000000000+i),password:'valid'})})
   expect(res.status).toBe(200)
  }
 })
 it('isolates per-account lockouts on a shared IP and blocks cross-site Fetch Metadata',async()=>{
  const {base}=await setup(true)
  for(let i=0;i<5;i++)expect((await login(base)).status).toBe(401)
  expect((await login(base)).status).toBe(429)
  const otherAccount=await fetch(base+'/api/obs/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({username:'11111111111',password:'wrong'})})
  expect(otherAccount.status).toBe(401)
  const crossSite=await fetch(base+'/api/obs/login',{method:'POST',headers:{Origin:origin,'Sec-Fetch-Site':'cross-site','Content-Type':'application/json'},body:JSON.stringify({username:'99999999999',password:'valid'})})
  expect(crossSite.status).toBe(403)
 })
 it('reads proxy client IP from the trusted right side of X-Forwarded-For',()=>{
  const req=(xff?:string)=>({headers:xff?{'x-forwarded-for':xff}:{},socket:{remoteAddress:'10.0.0.5'}} as never)
  expect(clientIp(req('1.1.1.1, 198.51.100.7, 203.0.113.9'),true)).toBe('198.51.100.7')
  expect(clientIp(req('198.51.100.7'),true)).toBe('198.51.100.7')
  expect(clientIp(req('1.1.1.1, 198.51.100.7'),false)).toBe('10.0.0.5')
 })
})
