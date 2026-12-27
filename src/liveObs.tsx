import {useEffect,useState}from 'react'
import {NavLink,useLocation}from 'react-router-dom'
import {Menu,ShieldCheck,LayoutDashboard,CalendarDays,BookOpen,GraduationCap,Clock3,Sparkles}from 'lucide-react'
import {ApiError,endObsSession,getObsData}from './api'
import type {ObsBundle}from './obs'
import {Sidebar}from './sidebar'
import './loader.css'
import {DataLoader}from './dataLoader'

function AcademicLoading(){
 const [slow,setSlow]=useState(false)
 useEffect(()=>{
  const timer=setTimeout(()=>setSlow(true),5000)
  return ()=>clearTimeout(timer)
 },[])
 return <section className="obs-loading" role="status" aria-live="polite">
  <p>{slow?'OBS yanıtı bekleniyor. Sayfayı yenilemene gerek yok.':'Oturum açık. Derslerin ve notların yükleniyor…'}</p>
  <div aria-hidden="true"><span/><span/><span/><span/></div>
 </section>
}
import { RealViews } from './ui'

const messages:Record<string,string>={login_failed:'Numara, e-posta veya parola hatalı. Kontrol edip tekrar dene.',verification_required:'OBS ek doğrulama istiyor; bu giriş buradan tamamlanamıyor.',unexpected_page:'OBS beklenmedik bir yanıt verdi. Biraz sonra tekrar dene.',obs_unavailable:'OBS şu an yanıt vermiyor. Biraz sonra tekrar dene.',login_rate_limited:'Çok fazla deneme yapıldı. 10 dakika sonra tekrar dene.',bad_request:'Öğrenci e-postanı (…@ogr.bozok.edu.tr) ve parolanı kontrol et.',session_expired:'Oturumun sona erdi. Yeniden giriş yap.'}
export const errorText=(error:unknown)=>error instanceof ApiError?(messages[error.code]||'Sistem şu an yanıt vermiyor. Biraz sonra tekrar dene.'):'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.'
const nav=[{to:'/',label:'Genel bakış',icon:LayoutDashboard},{to:'/ders-programi',label:'Ders programı',icon:CalendarDays},{to:'/notlar',label:'Notlarım',icon:BookOpen},{to:'/transkript',label:'Transkript',icon:GraduationCap},{to:'/devamsizlik',label:'Devamsızlık',icon:Clock3},{to:'/sinavlar',label:'Sınavlar',icon:Sparkles}]

export function LiveObs({onExit}:{onExit:()=>void,theme?:string,onTheme?:()=>void}){
 const [data,setData]=useState<ObsBundle|null>(null),[warnings,setWarnings]=useState<string[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[menu,setMenu]=useState(false)
 const location=useLocation()
 const [partial,setPartial]=useState(false)
 const waiting=partial && !['/','/ders-programi','/ayarlar'].includes(location.pathname)
 async function refresh(signal?:AbortSignal){
  setBusy(true);setError('')
  try{
   let result=await getObsData(signal,!data && location.pathname==='/')
   if(signal?.aborted)return
   if(result.partial){
    setPartial(true)
    setData(result.data)
    result=await getObsData(signal)
   }
   if(signal?.aborted)return
   setData(result.data);setWarnings(result.warnings);setPartial(false)
  }catch(error){
   if(signal?.aborted)return
   setError(errorText(error))
   if(error instanceof ApiError&&error.status===401)setData(null)
  }finally{if(!signal?.aborted)setBusy(false)}
 }
 useEffect(()=>{const controller=new AbortController();void refresh(controller.signal);return()=>controller.abort()},[])
 useEffect(()=>{setMenu(false);window.scrollTo(0,0)},[location.pathname])
 useEffect(()=>{if(!menu)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';const close=(event:KeyboardEvent)=>{if(event.key==='Escape')setMenu(false)};window.addEventListener('keydown',close);return()=>{document.body.style.overflow=previous;window.removeEventListener('keydown',close)}},[menu])
 const logout=async()=>{try{await endObsSession();onExit()}catch(error){setError(errorText(error))}}
 const profile=data?.transcript?.profile||data?.schedule?.profile
 const initials=profile?.name.split(' ').filter(Boolean).map(x=>x[0]).slice(0,2).join('')||'Ö'
 const names:Record<string,string>={transcript:'Transkript',grades:'Notlar',schedule:'Ders programı',attendance:'Devamsızlık',cap_schedule:'ÇAP ders programı',cap_grades:'ÇAP notları',cap_transcript:'ÇAP transkripti'}
 const reasons:Record<string,string>={form:'form adresi',control:'listeleme düğmesi',state:'form alanları',request:'OBS yanıtı',table:'tablo yapısı'}
 const sourceWarning=(warning:string)=>{
  const [key,reason]=warning.split(':')
  return (names[key]||key)+(reasons[reason]?' ('+reasons[reason]+')':'')
 }
 return <div className="app-shell"><DataLoader ready={Boolean(data&&!waiting)} failed={Boolean(error)}/><Sidebar items={nav} menu={menu} setMenu={setMenu} profile={profile?{name:profile.name.split(' ')[0]||profile.name,initials}:undefined} onLogout={()=>void logout()} note={<div className="demo-note">OBS OTURUMU<p>Üniversiteden okunan gerçek kayıtlar.</p></div>}/>{menu&&<button className="scrim" aria-label="Menüyü kapat" onClick={()=>setMenu(false)}/>}<div className="main-wrap"><header className="topbar"><button className="icon-button menu-button" aria-label="Menüyü aç" aria-expanded={menu} onClick={()=>setMenu(true)}><Menu size={22}/></button><div className="topbar-path">Öğrenci paneli › <strong>{location.pathname==='/ayarlar'?'Ayarlar':location.pathname==='/profil'?'Profilim':nav.find(x=>x.to===location.pathname)?.label}</strong></div><div className="topbar-actions"><button type="button" className="refresh-button" disabled={busy} onClick={()=>void refresh()}>{busy?'Yükleniyor…':'Yenile'}</button><NavLink className="avatar" to="/profil">{initials}</NavLink></div></header><div className="data-source-banner"><ShieldCheck size={16}/><span>OBS bağlantısı · Veriler en fazla dakikada bir yenilenir.</span></div><main className="content">{error&&<div className="obs-login-error" role="alert">{error}<button className="demo-alternative" onClick={()=>void logout()}>Giriş ekranına dön</button></div>}{warnings.length>0&&<p className="obs-warning" role="status">Şu sayfalar alınamadı: {warnings.map(sourceWarning).join(', ')}. Yeniden deneyebilirsin.</p>}{(!data||waiting)&&!error&&<AcademicLoading/>}{data&&!waiting&&<RealViews data={data} partial={partial}/>}</main></div><nav className="mobile-bottom-nav" aria-label="Hızlı gezinme">{nav.slice(0,3).map(item=><NavLink key={item.to} to={item.to} end={item.to==='/'}><item.icon size={20}/><span>{item.label}</span></NavLink>)}<button onClick={()=>setMenu(true)}><Menu size={20}/><span>Diğer</span></button></nav></div>
}
