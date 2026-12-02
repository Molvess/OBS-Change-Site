import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import type { ObsBundle } from './obs'
import { splitAcademicPeriod } from './calendarLayout'
import { WeeklyCalendar } from './weeklyCalendar'

const fmt = (value: number | null | undefined) => value == null ? '—' : value.toLocaleString('tr-TR', { maximumFractionDigits: 2 })
const captured = (iso?: string) => iso ? new Date(iso).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '—'

function Head({ title, text, at }: { title: string, text: string, at?: string }) {
  return <div className="page-heading"><div><div className="eyebrow">OBS KAYITLARI</div><h1>{title}</h1><p>{text}</p></div><span className="source-pill">OBS · {captured(at)}</span></div>
}
function Missing({ title, path }: { title: string, path: string }) {
  return <><Head title={title} text="Bu sayfanın verisi henüz alınmadı."/><div className="obs-empty"><h2>{title} verisi bekleniyor</h2><p><strong>{path}</strong> sayfası bu oturumda alınamadı. Üstteki Yenile düğmesiyle yeniden deneyebilirsin.</p></div></>
}
function Note() { return <p className="data-disclaimer"><ShieldCheck size={16}/> Veriler OBS sayfalarından okunmuştur. Resmî belge için OBS’yi kullan.</p> }

export function ObsDashboard({ data }: { data: ObsBundle }) {
  const student = data.transcript?.profile || data.schedule?.profile
  const term = data.transcript?.terms.at(-1)
  const meetings = data.schedule?.meetings || []
  const weekday = (new Date().getDay() + 6) % 7 + 1
  const today = meetings.filter(item => item.day === weekday).sort((a, b) => a.start.localeCompare(b.start))
  const name = student?.name?.split(' ')[0] || 'Öğrenci'
  return <><Head title={`Merhaba, ${name}.`} text="Üniversite hesabından okunan akademik özet." at={data.schedule?.capturedAt || data.transcript?.capturedAt}/>
    <div className="summary-row"><div className="summary-card featured"><span>Genel not ortalaması</span><strong>{fmt(data.transcript?.overallGpa)} <small>/ 4,00</small></strong><p>OBS transkriptindeki değer</p></div><div className="summary-card"><span>Bugünkü dersler</span><strong>{data.schedule ? today.length : '—'} <small>ders oturumu</small></strong><p>{data.schedule?.period || 'Program henüz alınmadı'}</p></div><div className="summary-card"><span>Devamsızlık kayıtları</span><strong>{data.attendance ? data.attendance.courses.length : '—'} <small>ders</small></strong><p>{data.attendance ? (data.attendance.courses.length ? 'OBS’de listelenen dersler' : 'OBS’de kayıt bulunamadı') : 'Devamsızlık henüz alınmadı'}</p></div></div>
    <div className="obs-shortcuts"><NavLink to="/ders-programi">Ders programı <ArrowRight size={16}/></NavLink><NavLink to="/notlar">Notlarım <ArrowRight size={16}/></NavLink><NavLink to="/transkript">Transkript <ArrowRight size={16}/></NavLink><NavLink to="/devamsizlik">Devamsızlık <ArrowRight size={16}/></NavLink></div>
    {today.length > 0 && <section className="panel"><div className="panel-heading"><h2>Bugünkü derslerin</h2></div><div className="obs-list">{today.map((item, index) => <div key={`${item.code}-${index}`}><strong>{item.start}–{item.end}</strong><span>{item.name}</span><small>{item.online ? 'Çevrim içi' : item.location || 'Konum belirtilmemiş'}</small></div>)}</div></section>}
    {term && <p className="obs-subtle">Son transkript dönemi: {term.label} · {term.courses.length} ders</p>}<Note/></>
}

export function ObsGrades({ data }: { data: ObsBundle }) {
  const source = data.grades
  const [year, setYear] = useState('')
  const [season, setSeason] = useState('')
  if (!source) return <Missing title="Notlarım" path="Not Görüntüleme"/>
  const periods=source.terms.map(term=>({...splitAcademicPeriod(term.label),term}))
  const years=[...new Set(periods.map(item=>item.year))]
  const selectedYear=years.includes(year)?year:years[0]||''
  const seasons=[...new Set(periods.filter(item=>item.year===selectedYear).map(item=>item.season))]
  const selectedSeason=seasons.includes(season)?season:seasons[0]||''
  const term=periods.find(item=>item.year===selectedYear&&item.season===selectedSeason)?.term
  return <><Head title="Notlarım" text="OBS’de görünen not alanları aynen aktarılmıştır." at={source.capturedAt}/>
    <div className="obs-toolbar"><div className="academic-period-controls"><label>Akademik yıl<select className="select" value={selectedYear} onChange={event=>{setSeason(selectedSeason);setYear(event.target.value)}} aria-label="Not akademik yılı">{years.map(item=><option key={item} value={item}>{item}</option>)}</select></label><label>Dönem<select className="select" value={selectedSeason} onChange={event=>setSeason(event.target.value)} aria-label="Not dönemi">{seasons.map(item=><option key={item} value={item}>{item||'Dönem belirtilmemiş'}</option>)}</select></label></div><span aria-live="polite">{term?.courses.length || 0} ders</span></div>
    <section className="panel"><div className="panel-heading"><h2>Ders notları</h2></div><div className="table-wrap"><table><thead><tr><th>Ders</th><th>Yıl içi</th><th>Başarı notu</th><th>Harf</th><th>Öğretim üyesi</th></tr></thead><tbody>{term?.courses.map((course, index) => <tr key={`${course.code}-${index}`}><td><strong>{course.name}</strong><small className="obs-code">{course.code}</small></td><td>{course.inTermScore || '—'}</td><td>{course.successScore || '—'}</td><td><span className={`letter-badge ${course.letter ? '' : 'pending'}`}>{course.letter || 'Bekleniyor'}</span></td><td>{course.instructor || '—'}</td></tr>)}</tbody></table></div></section><Note/></>
}

export function ObsTranscript({ data }: { data: ObsBundle }) {
  const source = data.transcript
  const [selected, setSelected] = useState('all')
  if (!source) return <Missing title="Transkript" path="Transkript - Senaryo"/>
  const terms = selected === 'all' ? source.terms : source.terms.filter((_, index) => String(index) === selected)
  return <><Head title="Transkript" text="OBS transkriptinde yayımlanan dersler ve ortalamalar." at={source.capturedAt}/>
    <div className="transcript-hero"><div><span>GENEL NOT ORTALAMASI</span><strong>{fmt(source.overallGpa)} <small>/ 4,00</small></strong><p>OBS transkriptindeki değer</p></div><div className="transcript-hero-side"><div><span>Toplam ders</span><strong>{source.terms.reduce((n, item) => n + item.courses.length, 0)}</strong></div><div><span>Tamamlanan AKTS</span><strong>{fmt(source.terms.at(-1)?.completedEcts)}</strong></div></div></div>
    <div className="obs-toolbar"><select className="select" value={selected} onChange={event => setSelected(event.target.value)} aria-label="Transkript dönemi"><option value="all">Tüm dönemler</option>{source.terms.map((item, index) => <option key={index} value={index}>{item.label}</option>)}</select></div>
    <div className="period-list">{terms.map((term, index) => <section className="panel" key={`${term.label}-${index}`}><div className="panel-heading"><h2>{term.label}</h2><span className="period-gpa">YANO <strong>{fmt(term.yano)}</strong></span></div><div className="table-wrap"><table><thead><tr><th>Ders kodu</th><th>Ders adı</th><th>Kredi</th><th>AKTS</th><th>Başarı puanı</th><th>Harf</th></tr></thead><tbody>{term.courses.map((course, i) => <tr key={`${course.code}-${i}`}><td className="code-cell">{course.code}</td><td><strong>{course.name}</strong></td><td>{fmt(course.credits)}</td><td>{fmt(course.ects)}</td><td>{fmt(course.score)}</td><td><span className={`letter-badge ${course.letter ? '' : 'pending'}`}>{course.letter || '—'}</span></td></tr>)}</tbody></table></div></section>)}</div><Note/></>
}

export function ObsSchedule({ data }: { data: ObsBundle }) {
  const source = data.schedule
  if (!source) return <Missing title="Ders programı" path="Haftalık Ders Programı"/>
  return <><Head title="Ders programı" text={source.period || 'OBS haftalık ders programı'} at={source.capturedAt}/><WeeklyCalendar meetings={source.meetings}/><Note/></>
}

export function ObsAttendance({ data }: { data: ObsBundle }) {
  const source = data.attendance
  if (!source) return <Missing title="Devamsızlık" path="Öğrenci Devam Durum"/>
  return <><Head title="Devamsızlık" text={source.period || 'OBS’de seçili dönem'} at={source.capturedAt}/>{source.courses.length ? <section className="panel"><div className="panel-heading"><h2>Dersler</h2></div><div className="table-wrap"><table><thead><tr><th>Ders</th><th>Toplam saat</th><th>Devamsızlık saati</th><th>Üst oran</th><th>Devamsızlık oranı</th></tr></thead><tbody>{source.courses.map((course, index) => <tr key={`${course.code}-${index}`}><td><strong>{course.name}</strong><small className="obs-code">{course.code}</small></td><td>{fmt(course.totalHours)}</td><td>{fmt(course.missedHours)}</td><td>{fmt(course.maxRate)}%</td><td>{fmt(course.rate)}%</td></tr>)}</tbody></table></div></section> : <div className="obs-empty"><h2>Kayıt bulunamadı</h2><p>OBS’de seçili dönem için devamsızlık tablosu boş görünüyor.</p></div>}<Note/></>
}

export function ObsProfile({ data }: { data: ObsBundle }) {
  const student = data.transcript?.profile || data.schedule?.profile
  if (!student) return <Missing title="Profilim" path="Transkript veya Haftalık Ders Programı"/>
  return <><Head title="Profilim" text="OBS ekranında görünen temel öğrenci bilgileri."/><section className="panel"><div className="obs-profile"><div><span>Ad soyad</span><strong>{student.name || '—'}</strong></div><div><span>Öğrenci numarası</span><strong>{student.studentNo || '—'}</strong></div><div><span>Program</span><strong>{student.program || '—'}</strong></div><div><span>Durum</span><strong>{student.status || '—'}</strong></div></div></section><Note/></>
}

export function ObsExams() { return <><Head title="Sınavlar" text="Sınav programı aktarımı henüz eklenmedi."/><div className="obs-empty"><h2>Sınavlarını resmî OBS’den kontrol et</h2><p>Bu ekranda henüz gerçek sınav takvimi gösterilmiyor.</p><a className="text-link" href="https://obs.bozok.edu.tr/dashboard.aspx" target="_blank" rel="noopener noreferrer">Resmî OBS’yi aç ↗</a></div></> }
