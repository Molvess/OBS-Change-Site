import { Component, useEffect, useMemo, useState, type ReactNode } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, BookOpen, CalendarDays, Check, ChevronDown, ChevronRight, Clock3, GraduationCap, LayoutDashboard, LogOut, MapPin, Menu, Moon, Search, ShieldCheck, Sparkles, Sun, UserRound, X } from 'lucide-react'
import { attendanceStatus, courseFor, gpa, type Snapshot } from './domain'
import { endSession, getSession, getSnapshot, startDemoSession, getObsSession } from './api'
import { ConnectionStatus } from './connection'
import { LiveObs, ObsLogin } from './liveObs'
import { SortTh, ThemePicker, letterTone, palettes, useTableSort } from './academicUi'

const days = ['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar']
const nav = [
  { to:'/', label:'Genel bakış', icon:LayoutDashboard }, { to:'/ders-programi',label:'Ders programı',icon:CalendarDays },
  { to:'/notlar',label:'Notlarım',icon:BookOpen }, { to:'/transkript',label:'Transkript',icon:GraduationCap },
  { to:'/devamsizlik',label:'Devamsızlık',icon:Clock3 }, { to:'/sinavlar',label:'Sınavlar',icon:Sparkles }, { to:'/profil',label:'Profilim',icon:UserRound }
]
const today = new Date()
const greeting = today.getHours() < 11 ? 'Günaydın' : today.getHours() < 18 ? 'İyi günler' : 'İyi akşamlar'
const fmtDate = (date: string, opts?: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('tr-TR', opts ?? { day:'numeric',month:'long',year:'numeric' }).format(new Date(`${date}T12:00:00`))
const formatDay = (date: Date) => new Intl.DateTimeFormat('tr-TR',{weekday:'long',day:'numeric',month:'long'}).format(date)
const score = (n: number | null) => n === null ? '—' : String(n)
const closeToNow = (date: string) => new Date(`${date}T23:59:59`) >= today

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
  const [ready,setReady] = useState(false)
  const [busy,setBusy] = useState(false)
  const [theme,setTheme] = useState(() => localStorage.getItem('modernobs-theme') ?? 'light')
  const [menu,setMenu] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('modernobs-theme',theme) },[theme])
  useEffect(() => {
    const saved = localStorage.getItem('modernobs-palette')
    document.documentElement.dataset.palette = palettes.some(item => item.id === saved) ? saved! : 'navy'
  },[])
  useEffect(() => {
    const controller = new AbortController()
    getObsSession(controller.signal).then(async session=>{if(session.authenticated){setLive(true);return {authenticated:false}}return getSession(controller.signal)})
      .then(async session => {
        if (!session.authenticated) return
        const response = await getSnapshot(controller.signal)
        setSnapshot(response.snapshot)
        setDemo(true)
      })
      .catch(error => { if (error?.name !== 'AbortError') setError(true) })
      .finally(() => { if (!controller.signal.aborted) setReady(true) })
    return () => controller.abort()
  },[])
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
      setDemo(true)
      navigate('/')
    } catch { setError(true) }
    finally { setBusy(false) }
  }
  const logout = async () => {
    setBusy(true)
    try {
      await endSession()
      setSnapshot(null)
      setDemo(false)
      navigate('/giris')
    } catch { setError(true) }
    finally { setBusy(false) }
  }
  if (live) return <ErrorBoundary><LiveObs onExit={()=>{setLive(false);navigate('/giris')}} theme={theme} onTheme={()=>setTheme(theme==='light'?'dark':'light')}/></ErrorBoundary>
  if (error) return <div className="fatal"><h1>Veriler yüklenemedi</h1><p>Demo verileri okunurken sorun oluştu.</p><button onClick={() => window.location.reload()}>Yeniden dene</button></div>
  if (!ready || (demo && !snapshot)) return <div className="loading"><div className="brand-mark">m</div><p>ModernOBS hazırlanıyor…</p></div>
  if (!demo || !snapshot) return <ObsLogin onObs={()=>{setLive(true);navigate('/')}} onDemo={login} demoBusy={busy}/>
  return <ErrorBoundary><div className="app-shell">
    <aside className={`sidebar ${menu?'open':''}`}>
      <div className="sidebar-top"><NavLink className="brand" to="/" aria-label="ModernOBS ana sayfa"><span className="brand-mark" aria-hidden="true">m</span><span className="brand-name">modern<span className="brand-weight">obs</span></span></NavLink><button className="icon-button mobile-close" aria-label="Menüyü kapat" onClick={() => setMenu(false)}><X size={19}/></button></div>
      <div className="sidebar-caption">ÖĞRENCİ PANELİ</div>
      <nav aria-label="Ana menü">{nav.map(item => <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({isActive}) => `nav-link ${isActive?'active':''}`}><item.icon size={18} strokeWidth={1.9}/><span>{item.label}</span>{item.to==='/sinavlar'&&<span className="nav-count">{snapshot.exams.filter(e=>closeToNow(e.date)).length}</span>}</NavLink>)}</nav>
      <div className="sidebar-bottom"><div className="demo-note"><span className="demo-dot"/> ÖRNEK VERİLER <p>Üniversite bağlantısı henüz kurulmadı.</p></div><button className="logout" onClick={logout} disabled={busy}><LogOut size={17}/> Oturumdan çık</button></div>
    </aside>
    {menu&&<button className="scrim" aria-label="Menüyü kapat" onClick={()=>setMenu(false)}/>}
    <div className="main-wrap"><header className="topbar"><button className="icon-button menu-button" aria-label="Menüyü aç" aria-expanded={menu} onClick={()=>setMenu(true)}><Menu size={22}/></button><div className="topbar-path">Öğrenci paneli <ChevronRight size={14}/> <strong>{nav.find(n=>n.to===location.pathname)?.label ?? 'Genel bakış'}</strong></div><div className="topbar-actions"><span className="period-chip"><span className="period-dot"/> {snapshot.periods.find(p=>p.id===snapshot.activePeriodId)?.label}</span><button className="icon-button theme-button" onClick={()=>setTheme(theme==='light'?'dark':'light')} aria-label={theme==='light'?'Koyu temaya geç':'Açık temaya geç'}>{theme==='light'?<Moon size={19}/>:<Sun size={19}/>}</button><NavLink className="avatar" to="/profil" aria-label="Profil">{snapshot.student.initials}</NavLink></div></header>
      <div className="data-source-banner"><ShieldCheck size={16}/><span>Örnek öğrenci verileri · Gerçek OBS bağlantısı henüz kurulmadı.</span></div>
      <main id="main-content" className="content"><div className="route-content" key={location.pathname}><Routes>
        <Route path="/" element={<Dashboard s={snapshot}/>} />
        <Route path="/ders-programi" element={<Timetable s={snapshot}/>} />
        <Route path="/notlar" element={<Grades s={snapshot}/>} />
        <Route path="/transkript" element={<Transcript s={snapshot}/>} />
        <Route path="/devamsizlik" element={<AttendancePage s={snapshot}/>} />
        <Route path="/sinavlar" element={<Exams s={snapshot}/>} />
        <Route path="/profil" element={<Profile s={snapshot}/>} />
        <Route path="*" element={<Navigate to="/" replace/>}/>
      </Routes></div></main>
    </div>
    <nav className="mobile-bottom-nav" aria-label="Hızlı gezinme">{nav.slice(0,3).map(item=><NavLink key={item.to} to={item.to} end={item.to==='/'}><item.icon size={20}/><span>{item.label}</span></NavLink>)}<button onClick={()=>setMenu(true)} aria-label="Diğer sayfalar" aria-expanded={menu}><Menu size={20}/><span>Diğer</span></button></nav>
  </div></ErrorBoundary>
}

function Heading({eyebrow,title,description,action}:{eyebrow:string,title:string,description?:string,action?:ReactNode}) {return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{action&&<div className="heading-action">{action}</div>}</div>}
function Panel({title,action,children,className=''}:{title:string,action?:ReactNode,children:ReactNode,className?:string}) {return <section className={`panel ${className}`}><div className="panel-heading"><h2>{title}</h2>{action}</div>{children}</section>}
function Status({type,children}:{type:'good'|'warning'|'danger',children:ReactNode}) {return <span className={`status status-${type}`}><i/>{children}</span>}

function Dashboard({s}:{s:Snapshot}) {
  const activeGrades=s.grades.filter(g=>g.periodId===s.activePeriodId)
  const currentGpa=gpa(s.grades,s.courses)
  const day=(today.getDay()+6)%7+1
  const todays=s.meetings.filter(m=>m.day===day).sort((a,b)=>a.start.localeCompare(b.start))
  const next=todays.find(m=>m.end>new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false}).format(today)) ?? [...s.meetings].filter(m=>m.day>day).sort((a,b)=>a.day-b.day||a.start.localeCompare(b.start))[0] ?? [...s.meetings].sort((a,b)=>a.day-b.day||a.start.localeCompare(b.start))[0]
  const risky=s.attendance.filter(a=>attendanceStatus(a)!=='good')
  const upcoming=s.exams.filter(e=>closeToNow(e.date)).sort((a,b)=>a.date.localeCompare(b.date))
  const recent=activeGrades.filter(g=>g.publishedAt).sort((a,b)=>b.publishedAt!.localeCompare(a.publishedAt!)).slice(0,3)
  return <><Heading eyebrow={formatDay(today).toLocaleUpperCase('tr-TR')} title={`${greeting}, ${s.student.name.split(' ')[0]}.`} description="Akademik hayatında bugün neler olduğuna bir göz at." action={<span className="source-pill"><span className="demo-dot"/> Örnek veriler</span>}/>
    <div className="hero-grid"><div className="hero-card"><div><div className="hero-label">SIRADAKİ DERSİN {next&&next.day!==day?`· ${days[next.day-1].toLocaleUpperCase('tr-TR')}`:''}</div>{next?<><div className="hero-time">{next.start} <span>— {next.end}</span></div><h2>{courseFor(s,next.courseId)?.name}</h2><p><MapPin size={16}/>{next.mode==='online'?'Çevrim içi':next.location ?? 'Konum belirtilmemiş'}</p></>:<><h2>Bu hafta dersin yok</h2><p>Programına göz atarak haftanı planla.</p></>}</div><NavLink to="/ders-programi" className="hero-arrow" aria-label="Ders programına git"><ArrowRight size={21}/></NavLink><div className="hero-decoration">{String(day).padStart(2,'0')}</div></div><div className="stat-card"><div className="stat-icon purple"><GraduationCap size={20}/></div><div className="stat-label">Genel not ortalaman</div><div className="stat-value">{currentGpa?.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2}) ?? '—'}<span> / 4,00</span></div><div className="stat-foot">Yayımlanmış demo notlarına göre hesaplandı</div></div><div className="stat-card"><div className="stat-icon orange"><Clock3 size={20}/></div><div className="stat-label">Devamsızlık takibi</div><div className="stat-value">{risky.length}<span> dikkat gerektiren ders</span></div><NavLink to="/devamsizlik" className="text-link">Detayları gör <ArrowRight size={15}/></NavLink></div></div>
    <div className="dashboard-grid"><Panel title="Bugünün dersleri" action={<NavLink to="/ders-programi" className="text-link">Tüm program <ArrowRight size={15}/></NavLink>}><div className="today-list">{todays.length?todays.map((m,i)=>{const c=courseFor(s,m.courseId);return <div className="today-item" key={m.id}><div className="timeline"><span className={i===0?'current':''}/>{i<todays.length-1&&<i/>}</div><div className="today-time">{m.start}<small>{m.end}</small></div><span className={`course-bar ${c?.color}`}/><div className="today-info"><strong>{c?.name}</strong><span>{m.mode==='online'?'Çevrim içi':m.location ?? 'Konum belirtilmemiş'} · {c?.instructor}</span></div><ArrowRight size={16} className="muted-arrow"/></div>}):<Empty text="Bugün programında ders bulunmuyor."/>}</div></Panel><Panel title="Yaklaşan sınavlar" action={<NavLink to="/sinavlar" className="text-link">Sınav takvimi <ArrowRight size={15}/></NavLink>}><div className="exam-mini-list">{upcoming.length?upcoming.slice(0,3).map(e=><div className="exam-mini" key={e.id}><div className="date-square"><strong>{new Date(`${e.date}T12:00:00`).getDate()}</strong><span>{fmtDate(e.date,{month:'short'}).toLocaleUpperCase('tr-TR')}</span></div><div><strong>{courseFor(s,e.courseId)?.name}</strong><span>{e.title} · {e.start} · {e.location ?? 'Konum açıklanmadı'}</span></div></div>):<Empty text="Yaklaşan sınav görünmüyor."/>}</div></Panel></div>
    <div className="dashboard-grid bottom-grid"><Panel title="Son not güncellemeleri" action={<NavLink to="/notlar" className="text-link">Tüm notlar <ArrowRight size={15}/></NavLink>}><div className="grade-mini-list">{recent.map(g=><div className="grade-mini" key={g.courseId}><span className={`course-icon ${courseFor(s,g.courseId)?.color}`}>{courseFor(s,g.courseId)?.code.slice(0,2)}</span><div><strong>{courseFor(s,g.courseId)?.name}</strong><span>{fmtDate(g.publishedAt!)}</span></div><span className={`letter-badge ${letterTone(g.letter)}`}>{g.letter}</span></div>)}</div></Panel><Panel title="Duyurular" action={<span className="muted-small">Demo içerik</span>}><div className="announcements">{s.announcements.map(a=><div className="announcement" key={a.id}><div className={`announcement-dot ${a.important?'important':''}`}/><div><strong>{a.title}</strong><p>{a.body}</p><span>{fmtDate(a.date)}</span></div></div>)}</div></Panel></div>
  </>
}

function Timetable({s}:{s:Snapshot}) {const [view,setView]=useState<'week'|'day'>('week');const currentDay=(today.getDay()+6)%7+1;const [selected,setSelected]=useState(currentDay<=5?currentDay:1);return <><Heading eyebrow="AKADEMİK TAKVİM" title="Ders programı" description="Haftalık ders akışın, tek bakışta." action={<span className="source-pill">2026–2027 Güz <ChevronDown size={15}/></span>}/><div className="toolbar"><div className="segmented"><button className={view==='week'?'selected':''} onClick={()=>setView('week')}>Haftalık</button><button className={view==='day'?'selected':''} onClick={()=>setView('day')}>Günlük</button></div><span className="toolbar-hint">{s.meetings.length} ders oturumu · {s.courses.filter(c=>s.meetings.some(m=>m.courseId===c.id)).length} ders</span></div><div className={`schedule-grid ${view==='day'?'single-day':''}`}>{days.slice(0,5).map((d,i)=>{const day=i+1,meetings=s.meetings.filter(m=>m.day===day).sort((a,b)=>a.start.localeCompare(b.start));return <section key={d} className={`day-col ${selected===day?'selected':''} ${view==='day'&&selected!==day?'day-hidden':''}`}><button className="day-heading" onClick={()=>{setSelected(day);setView('day')}}><span>{d}</span>{currentDay===day&&<i>BUGÜN</i>}</button><div className="day-events">{meetings.length?meetings.map(m=>{const c=courseFor(s,m.courseId);return <div className={`schedule-card ${c?.color}`} key={m.id}><div className="schedule-time"><Clock3 size={13}/>{m.start} — {m.end}</div><strong>{c?.name}</strong><span className="schedule-code">{c?.code}</span><div className="schedule-meta"><MapPin size={13}/>{m.mode==='online'?'Çevrim içi':m.location ?? 'Konum yok'}</div><div className="schedule-instructor">{c?.instructor}</div></div>}):<div className="day-empty">Ders yok. <span>Kendine zaman ayır.</span></div>}</div></section>})}</div><div className="mobile-day-picker">{days.slice(0,5).map((d,i)=><button key={d} className={selected===i+1?'active':''} onClick={()=>{setSelected(i+1);setView('day')}}>{d.slice(0,3)}</button>)}</div></>}

function AttendancePage({s}:{s:Snapshot}) {const [query,setQuery]=useState('');const [expanded,setExpanded]=useState<string|null>(null);const items=s.attendance.filter(a=>courseFor(s,a.courseId)?.name.toLocaleLowerCase('tr-TR').includes(query.toLocaleLowerCase('tr-TR'))).sort((a,b)=>(b.missed/b.allowed)-(a.missed/a.allowed));const risk=s.attendance.filter(a=>attendanceStatus(a)==='danger').length;const total=s.attendance.reduce((n,a)=>n+a.missed,0);return <><Heading eyebrow="DERS TAKİBİ" title="Devamsızlık" description="Her derste ne kadar hakkın kaldığını kolayca gör."/><div className="summary-row"><div className="summary-card"><span>Toplam devamsızlık</span><strong>{total} <small>saat</small></strong><p>Örnek yoklama kayıtlarının toplamı</p></div><div className="summary-card"><span>Kritik seviyedeki ders</span><strong>{risk} <small>ders</small></strong><p>Kalan hak 1 saat veya daha az</p></div><div className="summary-card"><span>Takip edilen ders</span><strong>{s.attendance.length} <small>ders</small></strong><p>Bu dönem için demo kayıtlar</p></div></div><div className="list-head"><h2>Derslerin</h2><label className="search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Ders ara" aria-label="Ders ara"/></label></div><div className="attendance-list">{items.length?items.map(a=>{const c=courseFor(s,a.courseId);const status=attendanceStatus(a);const remaining=Math.max(0,a.allowed-a.missed);return <div className="attendance-card" key={a.courseId}><button className="attendance-main" onClick={()=>setExpanded(expanded===a.courseId?null:a.courseId)} aria-expanded={expanded===a.courseId}><span className={`course-icon ${c?.color}`}>{c?.code.slice(0,2)}</span><span className="attendance-name"><strong>{c?.name}</strong><small>{c?.code} · {c?.instructor}</small></span><span className="attendance-meter"><span><strong>{a.missed}</strong> / {a.allowed} saat</span><i><b className={status} style={{width:`${Math.min(100,a.missed/a.allowed*100)}%`}}/></i></span><span className="attendance-remaining"><strong>{remaining} saat</strong><small>kalan hak</small></span><Status type={status}>{status==='danger'?'Kritik':status==='warning'?'Dikkat':'İyi durumda'}</Status><ChevronDown size={18} className={`chevron ${expanded===a.courseId?'rotated':''}`}/></button>{expanded===a.courseId&&<div className="attendance-detail"><div><strong>Yoklama kayıtları</strong><p>Bu sayılar yalnızca demo verilerine aittir.</p></div>{a.records.length?<ul>{a.records.map((r,i)=><li key={i}><span>{fmtDate(r.date)}</span><span>{r.note}</span><strong>{r.hours} saat</strong></li>)}</ul>:<p>Bu ders için devamsızlık kaydı bulunmuyor.</p>}</div>}</div>}):<Empty text="Aramanla eşleşen ders bulunamadı."/>}</div></>}

function Grades({s}:{s:Snapshot}) {
  const [period,setPeriod] = useState(s.activePeriodId)
  const [filter,setFilter] = useState<'all'|'published'|'pending'>('all')
  const grades = s.grades.filter(g => g.periodId === period)
  const published = grades.filter(g => g.score !== null)
  const visible = grades.filter(g => filter === 'all' || (filter === 'published' ? g.score !== null : g.score === null))
  const average = gpa(grades,s.courses)
  const earnedEcts = published.filter(g => (g.points ?? 0) >= 2).reduce((n,g) => n + (courseFor(s,g.courseId)?.ects ?? 0),0)
  const {sorted:sortedGrades,sort:gradeSort,toggle:toggleGradeSort}=useTableSort(visible,{
    course:g=>courseFor(s,g.courseId)?.name,credits:g=>courseFor(s,g.courseId)?.credits,
    score:g=>g.score,letter:g=>g.letter,status:g=>g.publishedAt
  })
  return <div className="grades-page">
    <Heading eyebrow="AKADEMİK BAŞARI" title="Notlarım" description="Açıklanan notlarını ve bekleyen derslerini dönem dönem incele." action={<select className="select" value={period} onChange={e => {setPeriod(e.target.value);setFilter('all')}} aria-label="Dönem seç">{s.periods.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select>}/>
    <div className="summary-row grades-summary">
      <div className="summary-card featured"><span>Dönem ortalaması</span><strong>{average?.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2}) ?? '—'} <small>/ 4,00</small></strong><p>Yayımlanmış demo notlarından hesaplandı</p></div>
      <div className="summary-card"><span>Notu açıklanan</span><strong>{published.length} <small>/ {grades.length} ders</small></strong><p>{grades.length-published.length} dersin notu bekleniyor</p></div>
      <div className="summary-card"><span>Başarılı olunan AKTS</span><strong>{earnedEcts} <small>AKTS</small></strong><p>Yayımlanmış ve geçilmiş dersler</p></div>
    </div>
    <div className="grades-toolbar"><div><h2>Ders notları</h2><p>{s.periods.find(p => p.id === period)?.label} · {grades.length} ders</p></div><div className="grade-filters" aria-label="Not durumu filtresi"><button className={filter==='all'?'selected':''} onClick={() => setFilter('all')}>Tümü <span>{grades.length}</span></button><button className={filter==='published'?'selected':''} onClick={() => setFilter('published')}>Açıklanan <span>{published.length}</span></button><button className={filter==='pending'?'selected':''} onClick={() => setFilter('pending')}>Bekleyen <span>{grades.length-published.length}</span></button></div></div>
    <Panel title="Not listesi" action={<span className="muted-small">{visible.length} ders gösteriliyor</span>}><div className="table-wrap"><table className="grades-table"><thead><tr><SortTh id="course" sort={gradeSort} toggle={toggleGradeSort}>Ders</SortTh><SortTh id="credits" sort={gradeSort} toggle={toggleGradeSort}>Kredi / AKTS</SortTh><SortTh id="score" sort={gradeSort} toggle={toggleGradeSort}>Puan</SortTh><SortTh id="letter" sort={gradeSort} toggle={toggleGradeSort}>Harf notu</SortTh><SortTh id="status" sort={gradeSort} toggle={toggleGradeSort}>Durum</SortTh></tr></thead><tbody>{sortedGrades.map(g => {const c=courseFor(s,g.courseId);return <tr key={g.courseId}><td><div className="table-course"><span className={`course-icon ${c?.color}`}>{c?.code.slice(0,2)}</span><span><strong>{c?.name}</strong><small>{c?.code}</small></span></div></td><td>{c?.credits} <span className="table-divider">/</span> {c?.ects}</td><td><strong className="grade-score">{score(g.score)}</strong></td><td><span className={`letter-badge ${letterTone(g.letter)}`}>{g.letter??'Bekleniyor'}</span></td><td><span className="table-status">{g.publishedAt?`${fmtDate(g.publishedAt)} tarihinde açıklandı`:'Henüz yayımlanmadı'}</span></td></tr>})}</tbody></table>{visible.length===0&&<Empty text="Bu filtrede ders bulunmuyor."/>}</div></Panel>
    <p className="data-disclaimer"><ShieldCheck size={16}/> Ortalama yalnızca yayımlanmış örnek harf notları ve ders kredileriyle hesaplanır. Resmî not belgesi değildir.</p>
  </div>
}

function Transcript({s}:{s:Snapshot}) {
  const [period,setPeriod]=useState('all')
  const filtered=period==='all'?s.periods:s.periods.filter(p=>p.id===period)
  const cumulative=gpa(s.grades,s.courses)
  return <><Heading eyebrow="AKADEMİK KAYIT" title="Transkript" description="Dönemlerini ve derslerini düzenli bir görünümde incele." action={<select className="select" value={period} onChange={e=>setPeriod(e.target.value)} aria-label="Transkript dönemi"><option value="all">Tüm dönemler</option>{s.periods.map(p=><option value={p.id} key={p.id}>{p.label}</option>)}</select>}/>
    <div className="transcript-hero"><div><span>GENEL NOT ORTALAMASI</span><strong>{cumulative?.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2})??'—'} <small>/ 4,00</small></strong><p>Yayımlanmış demo notlarına göre hesaplandı</p></div><div className="transcript-hero-side"><div><span>Toplam ders</span><strong>{s.grades.length}</strong></div><div><span>Tamamlanan AKTS</span><strong>{s.grades.filter(g=>g.points!==null).reduce((n,g)=>n+(courseFor(s,g.courseId)?.ects??0),0)}</strong></div></div></div>
    <div className="period-list">{filtered.map(p=><DemoTranscriptTerm key={p.id} s={s} periodId={p.id} label={p.label}/>)}</div>
    <p className="data-disclaimer"><ShieldCheck size={16}/> Bu transkript yalnızca prototipin örnek verilerinden oluşturulmuştur. Resmî belge yerine geçmez.</p></>
}

function DemoTranscriptTerm({s,periodId,label}:{s:Snapshot,periodId:string,label:string}) {
  const grades=s.grades.filter(g=>g.periodId===periodId)
  const avg=gpa(grades,s.courses)
  const plannedEcts=grades.reduce((total,g)=>total+(courseFor(s,g.courseId)?.ects||0),0)
  const {sorted,sort,toggle}=useTableSort(grades,{
    code:g=>courseFor(s,g.courseId)?.code,name:g=>courseFor(s,g.courseId)?.name,
    credits:g=>courseFor(s,g.courseId)?.credits,ects:g=>courseFor(s,g.courseId)?.ects,
    score:g=>g.score,letter:g=>g.letter
  })
  return <Panel title={label} action={<div className="term-summary"><span className="period-ects">Dönem AKTS <strong>{plannedEcts}</strong></span><span className="period-gpa">Dönem ort. <strong>{avg?.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2})??'—'}</strong></span></div>}><div className="table-wrap"><table><thead><tr><SortTh id="code" sort={sort} toggle={toggle}>Ders kodu</SortTh><SortTh id="name" sort={sort} toggle={toggle}>Ders adı</SortTh><SortTh id="credits" sort={sort} toggle={toggle}>Kredi</SortTh><SortTh id="ects" sort={sort} toggle={toggle}>AKTS</SortTh><SortTh id="score" sort={sort} toggle={toggle}>Puan</SortTh><SortTh id="letter" sort={sort} toggle={toggle}>Harf</SortTh></tr></thead><tbody>{sorted.map(g=>{const c=courseFor(s,g.courseId);return <tr key={g.courseId}><td className="code-cell">{c?.code}</td><td><strong>{c?.name}</strong></td><td>{c?.credits}</td><td>{c?.ects}</td><td>{score(g.score)}</td><td><span className={`letter-badge ${letterTone(g.letter)}`}>{g.letter??'—'}</span></td></tr>})}</tbody></table></div></Panel>
}

function Exams({s}:{s:Snapshot}) {const [all,setAll]=useState(false);const exams=useMemo(()=>s.exams.filter(e=>all||closeToNow(e.date)).sort((a,b)=>a.date.localeCompare(b.date)),[s.exams,all]);return <><Heading eyebrow="SINAV TAKVİMİ" title="Sınavlar" description="Yaklaşan değerlendirmeleri erkenden gör, planını yap." action={<span className="source-pill">2026–2027 Güz <ChevronDown size={15}/></span>}/><div className="exam-toolbar"><div><strong>{exams.length} sınav</strong><span>{all?'Tüm demo sınavları':'Yaklaşan demo sınavları'}</span></div><label className="toggle"><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/> Tümünü göster</label></div>{exams.length?<div className="exam-list">{exams.map(e=>{const c=courseFor(s,e.courseId);return <div className="exam-card" key={e.id}><div className="exam-date"><strong>{new Date(`${e.date}T12:00:00`).getDate()}</strong><span>{fmtDate(e.date,{month:'short'}).toLocaleUpperCase('tr-TR')}</span></div><div className="exam-main"><span className="exam-type">{e.title}</span><h2>{c?.name}</h2><span>{c?.code}</span></div><div className="exam-details"><span><CalendarDays size={16}/>{fmtDate(e.date,{weekday:'long',day:'numeric',month:'long'})}</span><span><Clock3 size={16}/>{e.start} – {e.end}</span><span><MapPin size={16}/>{e.location??'Konum açıklanmadı'}</span></div></div>})}</div>:<div className="empty-large"><div className="empty-icon"><CalendarDays size={28}/></div><h2>Şimdilik sınav görünmüyor</h2><p>Yeni bir sınav eklendiğinde burada listelenecek.</p></div>}<p className="data-disclaimer"><ShieldCheck size={16}/> Tarihler örnektir; gerçek sınav bilgileri için üniversitenin resmî sistemini kontrol edin.</p></>}

function Profile({s}:{s:Snapshot}) {return <><ConnectionStatus/><Heading eyebrow="HESAP" title="Profilim" description="Demo öğrenci kimliğine ait akademik bilgiler."/><div className="profile-banner"><span className="profile-avatar">{s.student.initials}</span><div><h2>{s.student.name}</h2><p>{s.student.program}</p><span className="profile-status"><Check size={14}/> {s.student.status} öğrenci</span></div></div><div className="profile-grid"><Panel title="Öğrenci bilgileri"><div className="details"><div><span>Öğrenci numarası</span><strong>{s.student.studentNo}</strong></div><div><span>Program</span><strong>{s.student.program}</strong></div><div><span>Okul</span><strong>{s.student.school}</strong></div><div><span>Öğrenim düzeyi</span><strong>{s.student.level}</strong></div><div><span>Kayıt dönemi</span><strong>{s.student.admission}</strong></div><div><span>Aktif dönem</span><strong>{s.periods.find(p=>p.id===s.activePeriodId)?.label}</strong></div></div></Panel><Panel title="Bu hesap hakkında"><div className="profile-explain"><ShieldCheck size={24}/><h3>Bu bir demo profildir</h3><p>Öğrenci bilgileri ve akademik kayıtlar kurgusal örneklerdir. Üniversite hesabına giriş yapılmaz ve gerçek sistemle veri alışverişi kurulmaz.</p></div></Panel></div><ThemePicker/></>}
function Empty({text}:{text:string}) {return <div className="empty-inline">{text}</div>}
