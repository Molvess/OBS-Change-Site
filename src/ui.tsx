import type { CSSProperties } from 'react'
import { Component, Fragment, createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, BookOpen, CalendarDays, ChevronDown, ChevronRight, Clock3, GraduationCap, LayoutDashboard, MapPin, Menu, ShieldCheck, Sparkles } from 'lucide-react'
import { activityAverage, attendanceStatus, courseFor, gpa, type Snapshot } from './domain'
import { endSession, getSession, getSnapshot, startDemoSession, getObsSession } from './api'
import { Sidebar } from './sidebar'
import { LiveObs } from './liveObs'
import { Landing } from './landing'
import { Loader } from './loader'
import { mockProvider } from './provider'
import { resolveTheme, setThemeMode, THEME_EVENT } from './preferences'
import { SortHead, useColumnSort } from './sortHead'
import { Dropdown, SettingsPage, SlideGroup } from './academicUi'
import type { ObsBundle } from './obs'
import { calendarLayout } from './calendarLayout'
import { realSnapshot, type RealSnapshot } from './realSnapshot'

// Verinin kaynağı: 'demo' = örnek veri, 'obs' = gerçek OBS. Demoya özel yazılar sadece 'demo'da görünür.
type DataSource = 'demo' | 'obs'
const SourceCtx = createContext<DataSource>('demo')
const useIsDemo = () => useContext(SourceCtx) === 'demo'
function DemoOnly({ children }: { children: ReactNode }) { return useIsDemo() ? <>{children}</> : null }
function Disclaimer({ demo, real }: { demo: string, real: string }) { return <p className="data-disclaimer"><ShieldCheck size={16}/> {useIsDemo() ? demo : real}</p> }

// Sayfa başına son ayrılış zamanı: 1 dk'dan uzun süre uğranmadıysa zengin giriş animasyonu, değilse sade ve hızlı
const RICH_AFTER_MS=60_000
const lastLeft=new Map<string,number>()
function useRichIntro(key:string){
  const [rich]=useState(()=>{const t=lastLeft.get(key);return t===undefined||Date.now()-t>RICH_AFTER_MS})
  useEffect(()=>()=>{lastLeft.set(key,Date.now())},[key])
  return rich
}
// Ders adından kısaltma: bağlaçlar ve roma rakamları atılır, kelime baş harfleri (en çok 3); tek kelimeyse ilk 3 harf
const ROMAN=/^(i|ii|iii|iv|v|vi)$/i
const abbr=(name?:string)=>{
  const words=(name??'').split(/\s+/).filter(w=>w&&w.toLocaleLowerCase('tr-TR')!=='ve'&&!ROMAN.test(w))
  const letters=words.length>1?words.slice(0,3).map(w=>w[0]).join(''):(words[0]??'').slice(0,3)
  return letters.toLocaleUpperCase('tr-TR')
}
const attendanceOf=(s:Snapshot,periodId:string)=>'officialGpa' in s ? (periodId===s.activePeriodId?s.attendance:[]) : s.attendance.filter(a=>s.grades.some(g=>g.courseId===a.courseId&&g.periodId===periodId))
const shownGpa=(s:Snapshot, period?:string)=>{
  const real=s as RealSnapshot
  if(period && real.termGpas && period in real.termGpas) return real.termGpas[period]
  if(!period && 'officialGpa' in real) return real.officialGpa
  return gpa(period?s.grades.filter(g=>g.periodId===period):s.grades,s.courses)
}
const days = ['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar']
const nav = [
  { to:'/', label:'Genel bakış', icon:LayoutDashboard }, { to:'/ders-programi',label:'Ders programı',icon:CalendarDays },
  { to:'/notlar',label:'Notlarım',icon:BookOpen }, { to:'/transkript',label:'Transkript',icon:GraduationCap },
  { to:'/devamsizlik',label:'Devamsızlık',icon:Clock3 }, { to:'/sinavlar',label:'Sınavlar',icon:Sparkles }
]
const today = new Date()
const fmtDate = (date: string, opts?: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('tr-TR', opts ?? { day:'numeric',month:'long',year:'numeric' }).format(new Date(`${date}T12:00:00`))
const formatDay = (date: Date) => new Intl.DateTimeFormat('tr-TR',{weekday:'long',day:'numeric',month:'long'}).format(date)
const closeToNow = (date: string) => new Date(`${date}T23:59:59`) >= today

export function shouldRedirectUnauthedToRoot(href: string, origin: string): boolean {
  const suffix = href.startsWith(origin) ? href.slice(origin.length) : href
  return suffix !== '/' && suffix !== '/onizleme-demo'
}

class ErrorBoundary extends Component<{children:ReactNode},{error:boolean}> {
  state = {error:false}
  static getDerivedStateFromError() { return {error:true} }
  render() { return this.state.error ? <div className="fatal"><h1>Bir sorun oluştu</h1><p>Bu sayfa yüklenemedi. Yeniden deneyebilirsiniz.</p><button onClick={() => window.location.reload()}>Yeniden yükle</button></div> : this.props.children }
}

export default function App() {
  const [live,setLive] = useState(false)
  const [snapshot,setSnapshot] = useState<Snapshot | null>(null)
  const [error,setError] = useState(false)
  const [demo,setDemo] = useState(false)
  const [source,setSource] = useState<DataSource>('demo')
  const [ready,setReady] = useState(false)
  const [busy,setBusy] = useState(false)
  const [theme,setTheme] = useState<string>(() => resolveTheme())
  const toggleTheme = () => setThemeMode(theme==='light'?'dark':'light')
  useEffect(() => { const on = (e: Event) => setTheme((e as CustomEvent<string>).detail); window.addEventListener(THEME_EVENT,on); return () => window.removeEventListener(THEME_EVENT,on) },[])
  const [menu,setMenu] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => { document.documentElement.dataset.theme = theme },[theme])
  useEffect(() => {
    const controller = new AbortController()
    getObsSession(controller.signal).then(async session=>{if(session.authenticated){setLive(true);return {authenticated:false}}return getSession(controller.signal)})
      .then(async session => {
        if (!session.authenticated) return
        const response = await getSnapshot(controller.signal)
        setSnapshot(response.snapshot)
        setSource(response.source)
        setDemo(true)
      })
      .catch(error => { if (error?.name !== 'AbortError') setError(true) })
      .finally(() => { if (!controller.signal.aborted) setReady(true) })
    return () => controller.abort()
  },[])
  // Sayfa yenilenince (F5) hangi sayfada olursa olsun Genel bakış'a dön
  useEffect(() => {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    if (nav?.type === 'reload' && (location.pathname !== '/' || location.search || location.hash)) navigate('/', { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[])
  const authed = live || (demo && Boolean(snapshot))
  useEffect(() => {
    if (!ready || authed) return
    if (location.pathname !== '/' || location.search || location.hash || shouldRedirectUnauthedToRoot(window.location.href, window.location.origin)) {
      navigate('/', { replace: true })
      if (shouldRedirectUnauthedToRoot(window.location.href, window.location.origin)) {
        window.history.replaceState(window.history.state, '', '/')
      }
    }
  },[ready,authed,location.pathname,location.search,location.hash,navigate])
  useEffect(() => { setMenu(false); window.scrollTo({top:0,behavior:'instant'}) },[location.pathname])
  useEffect(() => {
    if (!menu) return
    const oldOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(false) }
    window.addEventListener('keydown',close)
    return () => { document.body.style.overflow = oldOverflow; window.removeEventListener('keydown',close) }
  },[menu])
  const login = async () => {
    setBusy(true)
    try {
      await startDemoSession()
      const response = await getSnapshot()
      setSnapshot(response.snapshot)
      setSource(response.source)
      setDemo(true)
      navigate('/', { replace: true })
    } catch { setError(true) }
    finally { setBusy(false) }
  }
  const logout = async () => {
    setBusy(true)
    try {
      await endSession()
      setSnapshot(null)
      setDemo(false)
      navigate('/', { replace: true })
    } catch { setError(true) }
    finally { setBusy(false) }
  }
  if (live) return <ErrorBoundary><LiveObs onExit={()=>{setLive(false);navigate('/', { replace: true })}} theme={theme} onTheme={toggleTheme}/></ErrorBoundary>
  if (error) return <div className="fatal"><h1>Veriler yüklenemedi</h1><p>Demo verileri okunurken sorun oluştu.</p><button onClick={() => window.location.reload()}>Yeniden dene</button></div>
  if (!ready || (demo && !snapshot)) return <Loader/>
  if (!demo || !snapshot) return <Landing onObs={()=>{setLive(true);navigate('/', { replace: true })}} onDemo={login} demoBusy={busy}/>
  return <ErrorBoundary><SourceCtx.Provider value={source}><div className="app-shell">
    <Sidebar items={nav} menu={menu} setMenu={setMenu} onLogout={logout} logoutDisabled={busy}
      profile={{name:snapshot.student.name.split(' ')[0],initials:snapshot.student.initials}} note={source!=='demo'?<div className="demo-note">OBS OTURUMU<p>Üniversiteden okunan gerçek kayıtlar.</p></div>:<div className="demo-chip" tabIndex={0}><i/>Örnek veri<div className="demo-card" role="tooltip"><strong>Uyarı</strong><p>Bu ekrandaki notlar, dersler ve devamsızlık bilgileri gerçek değildir; arayüzü denemek için hazırlanmış örnek verilerdir.</p><p>Gerçek OBS hesabınla giriş yapınca kendi bilgilerin görünür.</p></div></div>}/>
    {menu&&<button className="scrim" aria-label="Menüyü kapat" onClick={()=>setMenu(false)}/>}
    <div className="main-wrap"><header className="topbar"><button className="icon-button menu-button" aria-label="Menüyü aç" aria-expanded={menu} onClick={()=>setMenu(true)}><Menu size={22}/></button><div className="topbar-path">Öğrenci paneli <ChevronRight size={14}/> <strong>{location.pathname==='/ayarlar' ? 'Ayarlar' : location.pathname==='/profil' ? 'Profilim' : nav.find(n=>n.to===location.pathname)?.label ?? 'Genel bakış'}</strong></div><div className="topbar-actions"><span className="period-chip"><span className="period-dot"/> {snapshot.periods.find(p=>p.id===snapshot.activePeriodId)?.label}</span><NavLink className="avatar" to="/profil" aria-label="Profil">{snapshot.student.initials}</NavLink></div></header>
      <main id="main-content" className="content"><div className="route-content" key={location.pathname}><Routes>
        <Route path="/" element={<Dashboard s={snapshot}/>} />
        <Route path="/ders-programi" element={<Timetable s={snapshot}/>} />
        <Route path="/notlar" element={<Grades s={snapshot}/>} />
        <Route path="/transkript" element={<Transcript s={snapshot}/>} />
        <Route path="/devamsizlik" element={<AttendancePage s={snapshot}/>} />
        <Route path="/sinavlar" element={<Exams s={snapshot}/>} />
        <Route path="/profil" element={<Profile s={snapshot}/>} />
        <Route path="/ayarlar" element={<SettingsPage/>} />
        <Route path="*" element={<Navigate to="/" replace/>}/>
      </Routes></div></main>
    </div>
    <nav className="mobile-bottom-nav" aria-label="Hızlı gezinme">{nav.slice(0,3).map(item=><NavLink key={item.to} to={item.to} end={item.to==='/'}><item.icon size={20}/><span>{item.label}</span></NavLink>)}<button onClick={()=>setMenu(true)} aria-label="Diğer sayfalar" aria-expanded={menu}><Menu size={20}/><span>Diğer</span></button></nav>
  </div></SourceCtx.Provider></ErrorBoundary>
}

function Heading({eyebrow,title,description,action}:{eyebrow:string,title:string,description?:string,action?:ReactNode}) {return <div className="page-heading"><div>{eyebrow&&<div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description&&<p>{description}</p>}</div>{action&&<div className="heading-action">{action}</div>}</div>}

function Dashboard({s,partial=false}:{s:Snapshot,partial?:boolean}) {
  const activeGrades=s.grades.filter(g=>g.periodId===s.activePeriodId)
  const currentGpa=shownGpa(s)
  const dIntro=useRichIntro('dash')
  const gpaShown=useCountUp(currentGpa,dIntro,1000)
  const day=(today.getDay()+6)%7+1
  const activeMeetings=s.meetings.filter(m=>!m.periodId||m.periodId===s.activePeriodId)
  const todays=activeMeetings.filter(m=>m.day===day).sort((a,b)=>a.start.localeCompare(b.start))
  const next=todays.find(m=>m.end>new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false}).format(today)) ?? [...activeMeetings].filter(m=>m.day>day).sort((a,b)=>a.day-b.day||a.start.localeCompare(b.start))[0] ?? [...s.meetings].sort((a,b)=>a.day-b.day||a.start.localeCompare(b.start))[0]
  const risky=attendanceOf(s,s.activePeriodId).filter(a=>attendanceStatus(a)!=='good')
  const upcoming=s.exams.filter(e=>(e.periodId??s.activePeriodId)===s.activePeriodId&&closeToNow(e.date)).sort((a,b)=>a.date.localeCompare(b.date))
  const recent=activeGrades.filter(g=>g.publishedAt || ('officialGpa' in s && (g.letter || g.score!==null))).sort((a,b)=>(b.publishedAt??'').localeCompare(a.publishedAt??'')).slice(0,3)
  const fmtGpa = (currentGpa===null?null:gpaShown)?.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2}) ?? '—'
  const where = (m: {mode?: string, location?: string | null}) => m.mode==='online' ? 'Çevrim içi' : m.location ?? 'Konum belirtilmemiş'
  return <div className="dash" data-anim={dIntro?'rich':'lite'}>
    <Heading eyebrow="" title="Genel bakış"/>
    <div className="dash-layout">
      <div className="dash-main">
        <div className="dash-top">
          <NavLink to="/ders-programi" className="dash-next" aria-label="Ders programına git">
            <div className="dash-next-top"><div className="dash-next-label">SIRADAKİ DERSİN {next&&next.day!==day?`· ${days[next.day-1].toLocaleUpperCase('tr-TR')}`:''}</div><span className="dash-next-date">{formatDay(today).toLocaleUpperCase('tr-TR')}</span></div>
            {next ? <><div className="dash-next-time">{next.start} <span>– {next.end}</span></div><h2>{courseFor(s,next.courseId)?.name}</h2>{next.mode!=='online'&&<p><MapPin size={15}/>{where(next)}</p>}</> : <><h2>Bu hafta dersin yok</h2><p>Programına göz atarak haftanı planla.</p></>}
            <ArrowRight size={20} className="dash-next-arrow"/>
          </NavLink>
          <div className="dash-stats">
            <NavLink to="/transkript" className="dash-stat"><span>Genel not ortalaman</span>{partial?<small>Yükleniyor…</small>:<strong>{fmtGpa}<small> / 4,00</small></strong>}</NavLink>
            <NavLink to="/devamsizlik" className="dash-stat"><span>Devamsızlıkta dikkat</span>{partial?<small>Yükleniyor…</small>:<strong>{risky.length}<small> ders</small></strong>}</NavLink>
          </div>
        </div>
        <section className="dash-sec dash-today"><div className="dash-sec-head"><h2>Bugünün dersleri</h2><NavLink to="/ders-programi" className="text-link">Tüm program <ArrowRight size={14}/></NavLink></div>
          {todays.length ? todays.map(m=>{const c=courseFor(s,m.courseId);return <div className="dash-row" key={m.id}><div className="dash-time">{m.start}<small>{m.end}</small></div><span className={`course-bar ${c?.color}`}/><div className="dash-info"><strong>{c?.name}</strong><span>{where(m)} · {c?.instructor}</span></div></div>}) : <Empty icon={<CalendarDays aria-hidden="true"/>} text="Bugün programında ders bulunmuyor."/>}
        </section>
        <div className="dash-cols">
          <section className="dash-sec"><div className="dash-sec-head"><h2>Yaklaşan sınavlar</h2><NavLink to="/sinavlar" className="text-link">Sınav takvimi <ArrowRight size={14}/></NavLink></div>
            {upcoming.length ? upcoming.slice(0,3).map(e=><div className="dash-row" key={e.id}><div className="date-square"><strong>{new Date(`${e.date}T12:00:00`).getDate()}</strong><span>{fmtDate(e.date,{month:'short'}).toLocaleUpperCase('tr-TR')}</span></div><div className="dash-info"><strong>{courseFor(s,e.courseId)?.name}</strong><span>{e.title} · {e.start} · {e.location ?? 'Konum açıklanmadı'}</span></div></div>) : <Empty icon={<Clock3 aria-hidden="true"/>} text="Yaklaşan sınav görünmüyor."/>}
          </section>
          <section className="dash-sec"><div className="dash-sec-head"><h2>Son not güncellemeleri</h2><NavLink to="/notlar" className="text-link">Tüm notlar <ArrowRight size={14}/></NavLink></div>
            {partial?<Empty text="Notlar yükleniyor…"/>:recent.length ? recent.map(g=><div className="dash-row" key={g.courseId}><span className={`course-icon ${courseFor(s,g.courseId)?.color}`}>{abbr(courseFor(s,g.courseId)?.name)}</span><div className="dash-info"><strong>{courseFor(s,g.courseId)?.name}</strong><span>{g.publishedAt?fmtDate(g.publishedAt):'OBS not kaydı'}</span></div><span className="gr-badge" data-letter={g.letter ?? ''}>{g.letter||'—'}</span></div>) : <Empty icon={<BookOpen aria-hidden="true"/>} text="Henüz yayımlanmış not yok."/>}
          </section>
        </div>
      </div>
      <aside className="dash-side" aria-label="Duyurular"><div className="dash-sec-head"><h2>Duyurular</h2><DemoOnly><span className="muted-small">Demo içerik</span></DemoOnly></div>
        {s.announcements.map(a=>{const safeUrl=a.url&&/^https:\/\/(?:[\w-]+\.)*bozok\.edu\.tr\//i.test(a.url)?a.url:undefined,d=new Date(`${a.date}T12:00:00`),dateText=Number.isNaN(d.getTime())?a.date:fmtDate(a.date);return <div className="dash-note" key={a.id}><div className={`announcement-dot ${a.important?'important':''}`}/><div><strong>{safeUrl?<a href={safeUrl} target="_blank" rel="noopener noreferrer" className="text-link" style={{fontSize:'inherit',fontWeight:'inherit',color:'inherit'}}>{a.title}</a>:a.title}</strong><p>{a.body}</p><span>{dateText}</span></div></div>})}
        {!s.announcements.length&&<Empty text="Henüz duyuru bulunmuyor."/>}
      </aside>
    </div>
  </div>}

const toMin=(t:string)=>{const [h,m]=t.split(':').map(Number);return h*60+m}
function Timetable({s}:{s:Snapshot}) {
  const rich=useRichIntro('tt')
  const [mobile,setMobile]=useState(()=>window.matchMedia('(max-width:900px)').matches)
  const [desktopView,setDesktopView]=useState<'week'|'day'>('week')
  const [mobileView,setMobileView]=useState<'day'|'fit'|'week'>('day')
  useEffect(()=>{
    const media=window.matchMedia('(max-width:900px)')
    const update=()=>setMobile(media.matches)
    media.addEventListener('change',update)
    return ()=>media.removeEventListener('change',update)
  },[])
  const view=mobile?mobileView:desktopView
  const currentDay=(today.getDay()+6)%7+1
  const [selected,setSelected]=useState(currentDay<=5?currentDay:1)
  const [period,setPeriod]=useState(s.activePeriodId)
  const [program,setProgram]=useState<'normal'|'cap'|'both'>('both')
  const isActive=period===s.activePeriodId
  const periodLabel=s.periods.find(p=>p.id===period)?.label ?? ''
  const periodMeetings=s.meetings.filter(m=>m.day>=1&&m.day<=5&&(m.periodId??s.activePeriodId)===period)
  const meetings=periodMeetings.filter(m=>!s.hasCap || program==='both' || m.program===program || m.program==='shared')
  const hasUnknown=s.hasCap && periodMeetings.some(m=>m.program==='unknown')
  const first=Math.floor(Math.min(480,...meetings.map(m=>toMin(m.start)))/60)
  const last=Math.ceil(Math.max(1020,...meetings.map(m=>toMin(m.end)))/60)
  const hours=Array.from({length:last-first},(_,i)=>first+i)
  const nowMin=today.getHours()*60+today.getMinutes()
  const showNow=isActive&&currentDay<=5&&nowMin>=first*60&&nowMin<=last*60
  const where=(m:{mode?:string,location?:string|null})=>m.mode==='online'?'Çevrim içi':m.location ?? 'Konum yok'
  const dayList=(day:number)=>meetings.filter(m=>m.day===day).sort((a,b)=>a.start.localeCompare(b.start))
  return <div className="tt-page" data-anim={rich?'rich':'lite'} data-view={view}>
    <Heading eyebrow={periodLabel.toLocaleUpperCase('tr-TR')} title="Ders programı" action={<div className="tt-actions">
      {s.hasCap && <div className="program-picker">
        <Dropdown value={program} onChange={e=>setProgram(e.target.value as typeof program)} aria-label="Ders programı seç">
          <option value="normal">Normal</option><option value="cap">ÇAP</option><option value="both">İkisi</option>
        </Dropdown>
      </div>}
      <Dropdown value={period} onChange={e=>setPeriod(e.target.value)} aria-label="Dönem seç">{s.periods.filter(p=>!p.isCap).map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</Dropdown>
      <SlideGroup className="segmented tt-switch" label="Görünüm" dep={view+String(mobile)}>
        {(mobile ? ['day','fit','week'] as const : ['week','day'] as const).map(mode=>
          <button key={mode} type="button" className={view===mode?'selected':''} aria-pressed={view===mode}
            onClick={()=>mobile?setMobileView(mode):setDesktopView(mode==='week'?'week':'day')}>
            {mobile?{day:'Liste',fit:'Sığdır',week:'Kaydır'}[mode]:mode==='week'?'Haftalık':'Günlük'}
          </button>)}
      </SlideGroup></div>}/>
    {hasUnknown && <p className="tt-past-note">Programı belirlenemeyen dersler yalnızca “İkisi” görünümünde yer alır.</p>}
    {view==='fit' && <div className="tt-fit">
      {days.slice(0,5).map((day,i)=>{
        const events=dayList(i+1)
        return <section key={day}><h2>{day}</h2>
          {events.length?events.map(m=><div key={m.id} className="tt-fit-event">
            <time>{m.start}–{m.end}</time>
            <div><strong>{m.program==='cap' && program==='both'?'ÇAP · ':''}{courseFor(s,m.courseId)?.name}</strong><small>{where(m)}</small></div>
          </div>):<span>Ders yok</span>}
        </section>
      })}
    </div>}
    {view==='week' && <div className="tt-scroll" tabIndex={mobile?0:undefined} aria-label="Haftalık ders programı"><div className="tt-grid" style={{'--hours':hours.length} as CSSProperties}>
      <div className="tt-corner"/>
      <div className="tt-axis">{hours.map(h=><span key={h} style={{left:`${(h-first)/hours.length*100}%`}}>{String(h).padStart(2,'0')}:00</span>)}</div>
      {days.slice(0,5).map((d,i)=>{const day=i+1
        const events=calendarLayout(dayList(day))
        const rows=Math.max(1,...events.map(event=>event.lanes))
        return <Fragment key={d}>
        <div className={`tt-dayhead ${isActive&&currentDay===day?'today':''}`} style={{'--k':i} as CSSProperties}><span>{d}</span>{isActive&&currentDay===day&&<em>bugün</em>}</div>
        <div className={`tt-row ${isActive&&currentDay===day?'today':''}`} style={{'--k':i,minHeight:108*rows} as CSSProperties}>
          {showNow&&currentDay===day&&<u className="tt-now" style={{left:`${(nowMin-first*60)/60/hours.length*100}%`}}/>}
          {events.map(({meeting:m,lane,lanes},ei)=>{const c=courseFor(s,m.courseId);const left=(toMin(m.start)-first*60)/60/hours.length*100,w=(toMin(m.end)-toMin(m.start))/60/hours.length*100;return <div key={m.id} className={`tt-ev ${c?.color} ${toMin(m.end)-toMin(m.start)<=60?'short':''}`} style={{top:`calc(${lane*100/lanes}% + 9px)`,bottom:`calc(${(lanes-lane-1)*100/lanes}% + 9px)`,left:`calc(${left}% + 2px)`,width:`calc(${w}% - 4px)`,'--e':ei} as CSSProperties} title={`${c?.name} · ${m.start}–${m.end} · ${where(m)}`}>
            <strong>{m.program==='cap' && program==='both' ? 'ÇAP · ' : ''}{c?.name}</strong><span>{m.start}–{m.end}</span><small>{where(m)}</small></div>})}
        </div>
      </Fragment>})}
    </div></div>}
    <SlideGroup className="segmented tt-days" label="Gün" dep={selected+view}>{days.slice(0,5).map((d,i)=><button key={d} type="button" role="tab" aria-selected={selected===i+1} className={selected===i+1?'active on':''} onClick={()=>setSelected(i+1)}>{['Pzt','Sal','Çar','Per','Cum'][i]}{isActive&&currentDay===i+1&&<i/>}</button>)}</SlideGroup>
    <div className="tt-list">{dayList(selected).length?dayList(selected).map(m=>{const c=courseFor(s,m.courseId);return <div className="dash-row" key={m.id}><div className="dash-time">{m.start}<small>{m.end}</small></div><span className={`course-bar ${c?.color}`}/><div className="dash-info"><strong>{m.program==='cap' && program==='both' ? 'ÇAP · ' : ''}{c?.name}</strong><span>{where(m)} · {c?.instructor}</span></div></div>}):<Empty text="Bugün ders yok. Kendine zaman ayır."/>}</div>
  </div>
}

const STATE_TEXT={good:'İyi',warning:'Dikkat',danger:'Kritik'} as const
const PIPS=8 // her derste sabit 8 parça; kalan hakka oranla dolar
function AttendancePage({s}:{s:Snapshot}) {
  const unknown='attendanceUnknown' in s && (s as RealSnapshot).attendanceUnknown
  const intro=useRichIntro('attendance')
  const [shown,setShown]=useState(!intro)
  useEffect(()=>{if(!intro)return;const f=requestAnimationFrame(()=>setShown(true));return()=>cancelAnimationFrame(f)},[intro])
  const [period,setPeriod]=useState(s.activePeriodId)
  const records=attendanceOf(s,period)
  const [open,setOpen]=useState<string[]>([])
  const toggle=(id:string)=>setOpen(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id])
  const ranked=[...records].sort((a,b)=>(b.missed/b.allowed)-(a.missed/a.allowed))
  const col=useColumnSort(ranked,{
    course:{value:a=>courseFor(s,a.courseId)?.name,first:'asc',hints:['A → Z','Z → A']},
    left:{value:a=>Math.max(0,a.allowed-a.missed),first:'asc',hints:['En az hakkın kalan','En çok hakkın kalan']},
    state:{value:a=>({danger:2,warning:1,good:0})[attendanceStatus(a)],first:'desc',hints:['En kritik','En iyi durumda']},
  })
  const items=col.sorted
  const total=records.reduce((n,a)=>n+a.missed,0)
  const allowed=records.reduce((n,a)=>n+a.allowed,0)
  const counted=useCountUp(total,intro)
  const danger=unknown?0:records.filter(a=>attendanceStatus(a)==='danger').length
  const warning=unknown?0:records.filter(a=>attendanceStatus(a)==='warning').length
  const R=54,C=2*Math.PI*R,frac=allowed?Math.min(1,total/allowed):0
  return <div className={`gr-page att-page ${intro?'gr-intro':''}`}>
    <Heading eyebrow="" title="Devamsızlık" action={<Dropdown value={period} onChange={e=>setPeriod(e.target.value)} aria-label="Dönem seç">{s.periods.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</Dropdown>}/>
    <div className="gr-hero">
      <div className="gr-ring" aria-label={`Toplam ${total} saat devamsızlık`}>
        <svg viewBox="0 0 128 128" aria-hidden="true"><circle cx="64" cy="64" r={R} className="gr-ring-bg"/><circle cx="64" cy="64" r={R} className="gr-ring-fg" strokeDasharray={C} strokeDashoffset={shown?C*(1-frac):C} transform="rotate(-90 64 64)"/></svg>
        <div className="gr-ring-text"><strong>{unknown?'—':Math.round(counted)}</strong><span>{unknown?'kayıt yok':'saat'}</span></div>
      </div>
      <div className="gr-hero-info">
        <div className="gr-hero-label">Toplam devamsızlığın</div>
        <div className="gr-stats">
          <div><strong>{danger}</strong><span>kritik ders</span></div>
          <div><strong>{warning}</strong><span>dikkat edilecek ders</span></div>
          <div><strong>{records.length}</strong><span>takip edilen ders</span></div>
        </div>
      </div>
    </div>
    <section className="tr-term att-card">
      <div className="gr-list">
        <SortHead className="gr-head att-row" toggle={col.toggle} arrow={col.arrow} cells={[null,['course','Ders'],['left','Kalan hak'],['state','Durum'],null]}/>
        {items.length?items.map((a,i)=>{const c=courseFor(s,a.courseId);const status=attendanceStatus(a);const left=Math.max(0,a.allowed-a.missed);const isOpen=open.includes(a.courseId)
          const ratio=a.allowed?left/a.allowed:0
          const filled=left<=0?0:a.missed>0?Math.min(PIPS-1,Math.max(1,Math.round(ratio*PIPS))):PIPS
          return <div className={`att-item ${isOpen?'':'closed'}`} key={a.courseId} style={{'--i':i} as CSSProperties}>
            <div className="gr-row att-row" onClick={()=>toggle(a.courseId)}>
              <span className={`course-icon ${c?.color}`}>{abbr(c?.name)}</span>
              <div className="gr-course"><strong>{c?.name}</strong><span>{c?.code} · {c?.instructor}</span></div>
              <div className="att-num">{unknown?<span>—</span>:<><div><b>{left}</b><small> / {a.allowed} saat</small></div><div className={`att-pips ${status}`} aria-hidden="true">{Array.from({length:PIPS},(_,k)=><i key={k} className={k<filled?'left':''} style={{'--p':k} as CSSProperties}/>)}</div></>}</div>
              <div>{unknown?<span className="att-state">Kayıt bekleniyor</span>:<span className={`att-state ${status}`}><i/>{STATE_TEXT[status]}</span>}</div>
              <button type="button" className="tr-toggle att-toggle" aria-expanded={isOpen} aria-controls={`att-${a.courseId}`} aria-label={`${c?.name} yoklama kayıtlarını ${isOpen?'kapat':'aç'}`} onClick={e=>{e.stopPropagation();toggle(a.courseId)}}><ChevronDown size={18}/></button>
            </div>
            <div className="fold-body" id={`att-${a.courseId}`}><div className="att-records">
              {a.records.length?a.records.map((r,k)=><div className="att-record" key={k}><span>{fmtDate(r.date)}</span><span>{r.note}</span><b>{r.hours} saat</b></div>):<p>{unknown?'Bu dersin devamsızlık saatleri OBS’de henüz yayımlanmamış.':'Bu ders için devamsızlık kaydı bulunmuyor.'}</p>}
            </div></div>
          </div>}):<Empty text="Bu dönem için devamsızlık kaydı bulunmuyor."/>}
      </div>
    </section>
    <Disclaimer demo="Bu sayılar yalnızca prototipin örnek verilerine aittir. Resmî devamsızlık kaydı yerine geçmez." real="Devamsızlık bilgisi OBS kayıtlarından okunmuştur. Resmî kayıt yerine geçmez."/>
  </div>
}


const fmt2=(n:number|null)=>n===null?'—':n.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2})
const valueColor=(v:number)=>v>=90?'#16a34a':v>=80?'#65a30d':v>=70?'#0ea5e9':v>=60?'#6366f1':v>=50?'#d99a1d':'#e5484d'
function useCountUp(target:number|null,enabled:boolean,ms=900){
  const [v,setV]=useState(enabled?0:(target ?? 0))
  useEffect(()=>{
    if(target===null){setV(0);return}
    if(!enabled||document.documentElement.dataset.motion==='reduce'){setV(target);return}
    let raf=0;const t0=performance.now()
    const tick=(t:number)=>{const p=Math.min(1,(t-t0)/ms);setV(target*(1-Math.pow(1-p,3)));if(p<1)raf=requestAnimationFrame(tick)}
    raf=requestAnimationFrame(tick);return()=>cancelAnimationFrame(raf)
  },[target,enabled,ms])
  return v
}
function Grades({s}:{s:Snapshot}) {
  const intro = useRichIntro('grades')
  const [program,setProgram] = useState<'normal'|'cap'>('normal')
  const [semester,setSemester] = useState(() => s.periods.find(p => p.id === s.activePeriodId)?.semester ?? s.activePeriodId)
  const [filter,setFilter] = useState<'all'|'published'|'pending'>('all')
  const cap = !!s.hasCap && program==='cap'
  const periods = s.periods.filter(p=>Boolean(p.isCap)===cap)
    .map(p=>p.isCap && p.semester ? {...p,label:p.semester,short:s.periods.find(n=>!n.isCap&&(n.semester??n.id)===p.semester)?.short ?? p.semester} : p)
  const period = periods.find(p=>(p.semester??p.id)===semester)?.id ?? periods[0]?.id
  const setPeriod = (id:string) => {
    const chosen=periods.find(p=>p.id===id)
    setSemester(chosen?.semester ?? id)
    setFilter('all')
  }
  const [order,setOrder] = useState<'name'|'score'|'date'>('name')
  const [shown,setShown] = useState(!intro)
  useEffect(()=>{if(!intro)return;const f=requestAnimationFrame(()=>setShown(true));return()=>cancelAnimationFrame(f)},[intro])
  const grades = s.grades.filter(g => g.periodId === period)
  const published = grades.filter(g => g.score !== null)
  const pending = grades.filter(g => g.score === null)
  const average = period ? shownGpa(s,period) : null
  const counted = useCountUp(average,intro)
  const yearScore = (g:Snapshot['grades'][number]) => (g.activities?.length ?? 0)>1 ? activityAverage(g) : g.midterm
  const midDone = grades.filter(g => yearScore(g) != null).length
  const finDone = grades.filter(g => g.final != null).length
  const earnedEcts = published.filter(g => (g.points ?? 0) >= 2).reduce((n,g) => n + (courseFor(s,g.courseId)?.ects ?? 0),0)
  const totalEcts = grades.reduce((n,g) => n + (courseFor(s,g.courseId)?.ects ?? 0),0)
  const visible = grades.filter(g => filter === 'all' || (filter === 'published' ? g.score !== null : g.score === null)).sort((x,y) => {
    if (order==='score') return (y.score ?? -1)-(x.score ?? -1)
    if (order==='date') return (y.publishedAt ?? '').localeCompare(x.publishedAt ?? '')
    return (courseFor(s,x.courseId)?.name ?? '').localeCompare(courseFor(s,y.courseId)?.name ?? '','tr')
  })
  const col = useColumnSort(visible, {
    course: { value: g => courseFor(s,g.courseId)?.name, first: 'asc', hints: ['A → Z', 'Z → A'] },
    midterm: { value: yearScore, first: 'desc', hints: ['En yüksek yıl içi', 'En düşük yıl içi'] },
    final: { value: g => g.final, first: 'desc', hints: ['En yüksek final', 'En düşük final'] },
    score: { value: g => g.score, first: 'desc', hints: ['En yüksek başarı', 'En düşük başarı'] },
    letter: { value: g => g.points, first: 'desc', hints: ['En iyi harf', 'En zayıf harf'] },
  })
  const R=54, C=2*Math.PI*R
  const frac = average===null?0:average/4
  return <div className={`gr-page ${intro?'gr-intro':''}`}>
    <Heading eyebrow="" title="Notlarım" action={periods.length>0 && <Dropdown value={period} onChange={e=>setPeriod(e.target.value)} aria-label="Dönem seç">{periods.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</Dropdown>}/>
    <div className="gr-hero">
      <div className="gr-ring" aria-label={`Dönem ortalaması ${fmt2(average)} / 4`}>
        <svg viewBox="0 0 128 128" aria-hidden="true"><circle cx="64" cy="64" r={R} className="gr-ring-bg"/><circle cx="64" cy="64" r={R} className="gr-ring-fg" strokeDasharray={C} strokeDashoffset={shown?C*(1-frac):C} transform="rotate(-90 64 64)"/></svg>
        <div className="gr-ring-text"><strong>{average===null?'—':fmt2(counted)}</strong><span>/ 4,00</span></div>
      </div>
      <div className="gr-hero-info">
        <div className="gr-hero-label">Dönem ortalaman</div>
        <div className="gr-stats">
          <div><strong>{midDone}<small> / {grades.length}</small></strong><span>yıl içi açıklanan</span></div>
          <div><strong>{finDone}<small> / {grades.length}</small></strong><span>final açıklanan</span></div>
          <div><strong>{earnedEcts}<small> / {totalEcts}</small></strong><span>kazanılan AKTS</span></div>
        </div>
      </div>
      <TermTrend s={{...s,periods}} animate={intro} active={period} onPick={setPeriod}/>
    </div>
    <div className="gr-toolbar">
      <SlideGroup className="segmented" label="Not durumu filtresi" dep={filter}>
        <button type="button" className={filter==='all'?'selected':''} onClick={() => setFilter('all')}>Tümü {grades.length}</button>
        <button type="button" className={filter==='published'?'selected':''} onClick={() => setFilter('published')}>Açıklanan {published.length}</button>
        <button type="button" className={filter==='pending'?'selected':''} onClick={() => setFilter('pending')}>Bekleyen {pending.length}</button>
      </SlideGroup>
      <div className="gr-controls">
        {s.hasCap && <div className="program-picker">
          <Dropdown value={program} aria-label="Not programı seç" onChange={e=>{setProgram(e.target.value as typeof program);setFilter('all')}}>
            <option value="normal">Normal</option><option value="cap">ÇAP</option>
          </Dropdown>
        </div>}
        <div className="gr-order">Sırala <Dropdown value={order} onChange={e=>{setOrder(e.target.value as typeof order);col.reset()}} aria-label="Sıralama"><option value="name">Ders adı</option><option value="score">Başarı notu (yüksekten)</option><option value="date">Açıklanma tarihi</option></Dropdown></div>
      </div>
    </div>
    <div className="gr-list">
      <SortHead className="gr-head" toggle={col.toggle} arrow={col.arrow} cells={[null,['course','Ders'],['midterm','Yıl içi'],['final','Final'],['score','Başarı'],['letter','Harf']]}/>
      {col.sorted.map((g,i)=>{const c=courseFor(s,g.courseId)
        const averageScore=activityAverage(g)
        const part=(v:number|null|undefined,label:string)=>v==null?<div className="gr-part wait" aria-label={`${label} bilgisi yok`}><small className="gr-lbl">{label}</small><span>{label==='Final'?'Henüz girilmedi':'Bekleniyor'}</span></div>:<div className={`gr-part ${v<50?'bad':''}`} style={{'--lc':valueColor(v)} as CSSProperties}><small className="gr-lbl">{label}</small><b>{v}</b><div className="gr-track"><i style={{width:shown?`${v}%`:'0%'}}/></div></div>
        return <div className="gr-row" key={g.courseId} data-letter={g.letter ?? ''} style={{'--i':i} as CSSProperties}>
          <span className={`course-icon ${c?.color}`}>{abbr(c?.name)}</span>
          <div className="gr-course"><strong>{c?.name}</strong><span>{c?.code} · {c?.credits} kredi · {c?.ects} AKTS</span></div>
          <div className="gr-activities">{g.activities?.length ? g.activities.map((activity,index)=><div className="gr-activity" key={`${activity.label}-${index}`}>{part(activity.score,activity.label)}</div>) : part(g.midterm,'Vize')}
            {(g.activities?.length ?? 0)>1 && <div className="gr-average">
              <span>{g.inTermScore!=null?'Yıl içi ortalaması':'Aritmetik ortalama'}</span>
              <strong>{averageScore==null?'Bekleniyor':averageScore.toLocaleString('tr-TR',{maximumFractionDigits:2})}</strong>
            </div>}
          </div>
          {part(g.final,'Final')}
          <div className={`gr-total ${g.score!==null&&g.score<50?'bad':''}`}>{g.score!==null?g.score:'—'}</div>
          <div className="gr-letter">{g.letter?<span className="gr-badge">{g.letter}</span>:<span className="gr-none">—</span>}</div>
        </div>})}
      {visible.length===0&&<Empty text={cap && !grades.length ? "Bu dönem için ÇAP notu bulunmuyor." : "Bu filtrede ders bulunmuyor."}/>}
    </div>
    <Disclaimer demo="Ortalama yalnızca yayımlanmış örnek harf notları ve ders kredileriyle hesaplanır. Resmî not belgesi değildir." real="Ortalama yalnızca yayımlanmış harf notları ve ders kredileriyle hesaplanır. Resmî not belgesi değildir."/>
  </div>
}

function TermTrend({s,animate,active,onPick}:{s:Snapshot,animate:boolean,active:string,onPick:(id:string)=>void}) {
  const chrono=[...s.periods].reverse()
  return <div className={`tr-trend ${animate?'grow':''}`} role="group" aria-label="Dönem ortalamaları">
    {chrono.map(p=>{const term=shownGpa(s,p.id);return <button type="button" key={p.id} className={`tr-bar ${active===p.id?'on':''}`} title={`${p.label} · dönem ortalaması ${fmt2(term)}`} onClick={()=>onPick(p.id)}>
      <b>{fmt2(term)}</b><span className="tr-col"><i style={{height:term!==null?`${term/4*100}%`:'0%'}}/></span><em>{p.short}</em></button>})}
  </div>
}

function Transcript({s}:{s:Snapshot}) {
  const intro=useRichIntro('transcript')
  const [period,setPeriod]=useState('all')
  const [shown,setShown]=useState(!intro)
  useEffect(()=>{if(!intro)return;const f=requestAnimationFrame(()=>setShown(true));return()=>cancelAnimationFrame(f)},[intro])
  const filtered=period==='all'?s.periods:s.periods.filter(p=>p.id===period)
  const cumulative=shownGpa(s)
  const done=s.grades.filter(g=>g.points!==null)
  const earned='officialEarned' in s && (s as RealSnapshot).officialEarned!==null ? (s as RealSnapshot).officialEarned! : done.filter(g=>(g.points??0)>=2).reduce((n,g)=>n+(courseFor(s,g.courseId)?.ects??0),0)
  const counted=useCountUp(cumulative,intro)
  const R=54,C=2*Math.PI*R,frac=cumulative===null?0:cumulative/4
  return <div className={`gr-page tr-page ${intro?'gr-intro':''}`}>
    <Heading eyebrow="" title="Transkript" action={<Dropdown value={period} onChange={e=>setPeriod(e.target.value)} aria-label="Transkript dönemi"><option value="all">Tüm dönemler</option>{s.periods.map(p=><option value={p.id} key={p.id}>{p.label}</option>)}</Dropdown>}/>
    <div className="gr-hero">
      <div className="gr-ring" aria-label={`Genel ortalama ${fmt2(cumulative)} / 4`}>
        <svg viewBox="0 0 128 128" aria-hidden="true"><circle cx="64" cy="64" r={R} className="gr-ring-bg"/><circle cx="64" cy="64" r={R} className="gr-ring-fg" strokeDasharray={C} strokeDashoffset={shown?C*(1-frac):C} transform="rotate(-90 64 64)"/></svg>
        <div className="gr-ring-text"><strong>{cumulative===null?'—':fmt2(counted)}</strong><span>/ 4,00</span></div>
      </div>
      <div className="gr-hero-info">
        <div className="gr-hero-label">Genel not ortalaman</div>
        <div className="gr-stats">
          <div><strong>{done.length}<small> / {s.grades.length}</small></strong><span>notu açıklanan ders</span></div>
          <div><strong>{earned}</strong><span>kazanılan AKTS</span></div>
          <div><strong>{s.periods.length}</strong><span>dönem</span></div>
        </div>
      </div>
    </div>
    {filtered.map(p=><TermBlock key={p.id} s={s} periodId={p.id} label={p.label}/>)}
    <Disclaimer demo="Bu transkript yalnızca prototipin örnek verilerinden oluşturulmuştur. Resmî belge yerine geçmez." real="Bu transkript OBS kayıtlarından oluşturulmuştur. Resmî belge yerine geçmez."/></div>
}

const COLLAPSE_KEY='obs-transcript-collapsed'
const readCollapsed=():string[]=>{try{const v=JSON.parse(localStorage.getItem(COLLAPSE_KEY)||'[]');return Array.isArray(v)?v:[]}catch{return []}}
function TermBlock({s,periodId,label}:{s:Snapshot,periodId:string,label:string}) {
  const [closed,setClosed]=useState(()=>readCollapsed().includes(periodId))
  const toggle=()=>setClosed(prev=>{const next=!prev;try{const set=new Set(readCollapsed());if(next)set.add(periodId);else set.delete(periodId);localStorage.setItem(COLLAPSE_KEY,JSON.stringify([...set]))}catch{/* depolama kapalıysa yalnızca bu oturumda geçerli */}return next})
  const grades=s.grades.filter(g=>g.periodId===periodId)
  const avg=shownGpa(s,periodId)
  const ects=grades.reduce((n,g)=>n+(courseFor(s,g.courseId)?.ects||0),0)
  const col=useColumnSort(grades,{
    course:{value:g=>courseFor(s,g.courseId)?.name,first:'asc',hints:['A → Z','Z → A']},
    credits:{value:g=>courseFor(s,g.courseId)?.credits,first:'desc',hints:['En çok kredi','En az kredi']},
    ects:{value:g=>courseFor(s,g.courseId)?.ects,first:'desc',hints:['En çok AKTS','En az AKTS']},
    score:{value:g=>g.score,first:'desc',hints:['En yüksek puan','En düşük puan']},
    letter:{value:g=>g.points,first:'desc',hints:['En iyi harf','En zayıf harf']},
  })
  return <section className={`tr-term ${closed?'closed':''}`} style={{'--tc':valueColor(avg===null?0:avg*25)} as CSSProperties}>
    <div className="tr-term-head" onClick={toggle}><button type="button" className="tr-toggle" aria-expanded={!closed} aria-controls={`tr-body-${periodId}`} aria-label={`${label} dönemini ${closed?'aç':'kapat'}`} onClick={e=>{e.stopPropagation();toggle()}}><ChevronDown size={18}/></button><h2>{label}</h2><div className="tr-chips"><span>{grades.length} ders</span><span>{ects} AKTS</span><span className="tr-yano">Dönem ort. <b>{fmt2(avg)}</b></span></div></div>
    <div className="tr-body" id={`tr-body-${periodId}`}><div className="gr-list"><SortHead className="gr-head tr-row" toggle={col.toggle} arrow={col.arrow} cells={[null,['course','Ders'],['credits','Kredi'],['ects','AKTS'],['score','Puan'],['letter','Harf']]}/>{col.sorted.map((g,i)=>{const c=courseFor(s,g.courseId);return <div className="gr-row tr-row" key={g.courseId} data-letter={g.letter??''} style={{'--i':i} as CSSProperties}>
      <span className={`course-icon ${c?.color}`}>{abbr(c?.name)}</span>
      <div className="gr-course"><strong>{c?.name}</strong><span>{c?.code}</span></div>
      <div className="tr-num">{c?.credits}</div><div className="tr-num">{c?.ects}</div>
      <div className={`gr-total ${g.score!==null&&g.score<50?'bad':''}`}>{g.score??'—'}</div>
      <div className="gr-letter">{g.letter?<span className="gr-badge">{g.letter}</span>:<span className="gr-none">—</span>}</div>
    </div>})}</div></div>
  </section>
}

const durText=(m:number)=>m<=0?'':m%60===0?`${m/60} saat`:m<60?`${m} dk`:`${Math.floor(m/60)} sa ${m%60} dk`
const dayDiff=(date:string)=>Math.round((new Date(`${date}T00:00:00`).getTime()-new Date(today.getFullYear(),today.getMonth(),today.getDate()).getTime())/86400000)
const leftText=(d:number)=>d<0?'Geçti':d===0?'Bugün':d===1?'Yarın':`${d} gün`
const examTime=(e:{date:string,start:string})=>new Date(`${e.date}T${e.start}:00`).getTime()
// Saniyede bir akan geri sayım: yalnızca bu parça yeniden çizilir
function Countdown({to}:{to:number}) {
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t)},[])
  const left=Math.max(0,Math.floor((to-now)/1000))
  const parts:[number,string][]=[[Math.floor(left/86400),'gün'],[Math.floor(left/3600)%24,'saat'],[Math.floor(left/60)%60,'dakika'],[left%60,'saniye']]
  return <div className="xm-count" role="timer">{parts.map(([v,l])=><div key={l}><b key={v}>{String(v).padStart(2,'0')}</b><span>{l}</span></div>)}</div>
}
function Exams({s}:{s:Snapshot}) {
  const [period,setPeriod]=useState(s.activePeriodId)
  const isActive=period===s.activePeriodId
  const sorted=useMemo(()=>s.exams.filter(e=>(e.periodId??s.activePeriodId)===period).sort((a,b)=>examTime(a)-examTime(b)),[s.exams,s.activePeriodId,period])
  const upcoming=sorted.filter(e=>dayDiff(e.date)>=0)
  const [picked,setPicked]=useState<string|null>(null)
  const focus=sorted.find(e=>e.id===picked) ?? upcoming[0] ?? sorted[sorted.length-1]
  const col=useColumnSort(sorted,{
    date:{value:e=>examTime(e),first:'asc',hints:['En erken tarih','En geç tarih']},
    course:{value:e=>courseFor(s,e.courseId)?.name,first:'asc',hints:['A → Z','Z → A']},
    time:{value:e=>e.start,first:'asc',hints:['En erken saat','En geç saat']},
    left:{value:e=>{const d=dayDiff(e.date);return d<0?10000-d:d},first:'asc',hints:['En yakın sınav','En uzak sınav']},
  })
  // Zaman çizgisi: bugün ile ilk/son sınav arasındaki her şey orantılı yerleşir
  const day=(iso:string)=>dayDiff(iso)
  const days_=[...sorted.map(e=>day(e.date)),...(isActive?[0]:[])]
  const from=Math.min(...days_)-1, to=Math.max(...days_)+1
  const at=(d:number)=>`${(d-from)/(to-from)*100}%`
  const course=focus?courseFor(s,focus.courseId):undefined
  const passed=focus?dayDiff(focus.date)<0:false
  return <div className="xm-page">
    <Heading eyebrow="" title="Sınavlar" action={<Dropdown value={period} onChange={e=>setPeriod(e.target.value)} aria-label="Dönem seç">{s.periods.filter(p=>!p.isCap).map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</Dropdown>}/>
    {!focus?<Empty text="Bu dönem için sınav girilmemiş."/>:<>
    <section className="xm-stage" key={focus.id}>
      <div className="xm-focus">
        <span className="xm-kicker">{passed?'Tamamlanan sınav':focus.id===upcoming[0]?.id?'Sıradaki sınav':'Yaklaşan sınav'}</span>
        <h2>{course?.name}</h2>
        <p>{focus.title} · {fmtDate(focus.date,{day:'numeric',month:'long',weekday:'long'})} · {focus.start} – {focus.end}</p>
      </div>
      {passed?<div className="xm-done">Geçti</div>:<Countdown to={examTime(focus)}/>}
    </section>
    <div className="xm-line" role="group" aria-label="Sınav zaman çizgisi">
      <i className="xm-rail"/><i className="xm-gone" style={{width:isActive?at(0):'100%'}}/>
      {isActive&&<span className="xm-today" style={{left:at(0)}}>Bugün</span>}
      {sorted.map(e=><button type="button" key={e.id} className={`xm-node ${dayDiff(e.date)<0?'past':''} ${focus.id===e.id?'on':''}`} style={{left:at(day(e.date))}} onClick={()=>setPicked(e.id)} aria-label={`${courseFor(s,e.courseId)?.name} sınavı`}>
        <i/><b>{fmtDate(e.date,{day:'numeric',month:'short'})}</b><small>{courseFor(s,e.courseId)?.code}</small></button>)}
    </div>
    <SortHead className="xm-sort" toggle={col.toggle} arrow={col.arrow} cells={[['date','Tarih'],['course','Ders'],['time','Saat'],['left','Kalan']]}/>
    <div className="xm-tickets">{col.sorted.map((e,i)=>{const c=courseFor(s,e.courseId);const d=dayDiff(e.date)
      return <button type="button" key={e.id} className={`xm-ticket ${d<0?'past':''} ${focus.id===e.id?'on':''}`} style={{'--i':i} as CSSProperties} onClick={()=>setPicked(e.id)}>
        <span className="xm-stub"><b>{fmtDate(e.date,{day:'numeric'})}</b><em>{fmtDate(e.date,{month:'long'})}</em><small>{fmtDate(e.date,{weekday:'long'})}</small></span>
        <span className="xm-body">
          <strong>{c?.name}</strong><span className="xm-sub">{e.title} · {c?.code}</span>
          <span className="xm-facts"><span><small>Saat</small>{e.start} – {e.end}</span><span><small>Süre</small>{durText(toMin(e.end)-toMin(e.start))}</span></span>
        </span>
        {d<0?<span className="xm-stamp">Tamamlandı</span>:<span className={`xm-left ${d<=2?'soon':''}`}>{leftText(d)}</span>}
      </button>})}</div>
    </>}
    <Disclaimer demo="Üniversitenin resmî sistemini de kontrol edin." real="Sınav bilgileri OBS kayıtlarından okunmuştur; kesin bilgi için üniversitenin resmî sistemini kontrol edin."/>
  </div>
}

function Profile({s}:{s:Snapshot}) {
  const intro=useRichIntro('profile')
  const done=s.grades.filter(g=>g.points!==null)
  const earned=done.filter(g=>(g.points??0)>=2).reduce((n,g)=>n+(courseFor(s,g.courseId)?.ects??0),0)
  const avg=shownGpa(s)
  const active=s.periods.find(p=>p.id===s.activePeriodId)?.label
  const rows:[string,string|undefined][]=[['Ad soyad',s.student.name],['Durum',`${s.student.status} öğrenci`],['Öğrenci numarası',s.student.studentNo],['Program',s.student.program],['Okul',s.student.school],['Öğrenim düzeyi',s.student.level],['Kayıt dönemi',s.student.admission],['Aktif dönem',active],['Genel ortalama',fmt2(avg)],['Kazanılan AKTS',String(earned)]]
  return <div className={`gr-page pf-page ${intro?'gr-intro':''}`}>
    <Heading eyebrow="" title="Profilim"/>
    <section className="tr-term pf-card">
      <div className="tr-term-head pf-head"><h2>Öğrenci bilgileri</h2></div>
      <div className="pf-rows">{rows.map(([k,v],i)=><div className="pf-row" key={k} style={{'--i':i} as CSSProperties}><span>{k}</span><strong>{v||'—'}</strong></div>)}</div>
    </section>
  </div>
}
function Empty({text,icon}:{text:string,icon?:ReactNode}) {return <div className="empty-inline">{icon}{text}</div>}

// Tanıtım sayfasındaki önizleme: gerçek sayfalar, örnek veriyle, giriş gerektirmez. Üst sayfa postMessage ile sayfa değiştirir.
export function RealViews({ data,partial=false }: { data: ObsBundle,partial?:boolean }) {
  const s = useMemo(() => realSnapshot(data), [data])
  return <SourceCtx.Provider value="obs"><div className="route-content"><Routes>
    <Route path="/" element={<Dashboard s={s} partial={partial}/>} />
    <Route path="/ders-programi" element={<Timetable s={s}/>} />
    <Route path="/notlar" element={<Grades s={s}/>} />
    <Route path="/transkript" element={<Transcript s={s}/>} />
    <Route path="/devamsizlik" element={<AttendancePage s={s}/>} />
    <Route path="/sinavlar" element={<Exams s={s}/>} />
    <Route path="/profil" element={<Profile s={s}/>} />
    <Route path="/ayarlar" element={<SettingsPage/>} />
    <Route path="*" element={<Navigate to="/" replace/>} />
  </Routes></div></SourceCtx.Provider>
}

export function PreviewApp() {
  const [snapshot,setSnapshot] = useState<Snapshot | null>(null)
  const navigate = useNavigate()
  const location = useLocation()
  useEffect(() => { document.documentElement.dataset.theme = 'light'; document.documentElement.style.overflow = 'hidden'; void mockProvider.getSnapshot().then(setSnapshot) },[])
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.origin === window.location.origin && typeof e.data?.preview === 'string' && nav.some(n=>n.to===e.data.preview)) navigate(e.data.preview) }
    window.addEventListener('message',on); return () => window.removeEventListener('message',on)
  },[navigate])
  if (!snapshot) return null
  return <SourceCtx.Provider value="demo"><div className="app-shell">
    <Sidebar items={nav} menu={false} setMenu={()=>undefined} onLogout={()=>undefined} profile={{name:snapshot.student.name.split(' ')[0],initials:snapshot.student.initials}}/>
    <div className="main-wrap"><header className="topbar"><div className="topbar-path">Öğrenci paneli <ChevronRight size={14}/> <strong>{nav.find(n=>n.to===location.pathname)?.label ?? 'Genel bakış'}</strong></div><div className="topbar-actions"><span className="period-chip"><span className="period-dot"/> {snapshot.periods.find(p=>p.id===snapshot.activePeriodId)?.label}</span><span className="avatar">{snapshot.student.initials}</span></div></header>
      <main className="content"><div className="route-content" key={location.pathname}><Routes>
        <Route path="/" element={<Dashboard s={snapshot}/>} />
        <Route path="/ders-programi" element={<Timetable s={snapshot}/>} />
        <Route path="/notlar" element={<Grades s={snapshot}/>} />
        <Route path="/sinavlar" element={<Exams s={snapshot}/>} />
        <Route path="*" element={<Dashboard s={snapshot}/>} />
      </Routes></div></main>
    </div>
  </div></SourceCtx.Provider>
}
