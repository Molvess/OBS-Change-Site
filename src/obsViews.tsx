import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import type { ObsBundle } from './obs'
import { splitAcademicPeriod } from './calendarLayout'
import { WeeklyCalendar } from './weeklyCalendar'
import { SortTh, ThemePicker, letterTone, useTableSort } from './academicUi'

const fmt = (value: number | null | undefined) => value == null ? '—' : value.toLocaleString('tr-TR', { maximumFractionDigits: 2 })
const captured = (iso?: string) => iso ? new Date(iso).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '—'
const numericScore = (value: string | null) => value && /^\d+(?:[,.]\d+)?$/.test(value) ? Number(value.replace(',','.')) : null
const trackName = (value?: string) => value || 'Ana program'
function TrackPicker({ tracks, value, onChange }: { tracks: string[], value: string, onChange: (value: string) => void }) {
  if (tracks.length < 2) return null
  return <div className="track-picker" role="group" aria-label="Akademik program">{tracks.map(track =>
    <button key={track} type="button" aria-pressed={track === value} className={track === value ? 'selected' : ''} onClick={() => onChange(track)}>{track}</button>
  )}</div>
}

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
  if (!source) return <Missing title="Notlarım" path="Not Görüntüleme"/>
  return <ObsGradesBody source={source}/>
}

function ObsGradesBody({source}:{source:NonNullable<ObsBundle['grades']>}) {
  const [year, setYear] = useState('')
  const [season, setSeason] = useState('')
  const [track, setTrack] = useState('')
  const tracks=[...new Set(source.terms.map(term=>trackName(term.track)))]
  const selectedTrack=tracks.includes(track)?track:tracks[0]
  const periods=source.terms.filter(term=>trackName(term.track)===selectedTrack).map(term=>({...splitAcademicPeriod(term.label),term}))
  const years=[...new Set(periods.map(item=>item.year))]
  const selectedYear=years.includes(year)?year:years[0]||''
  const seasons=[...new Set(periods.filter(item=>item.year===selectedYear).map(item=>item.season))]
  const selectedSeason=seasons.includes(season)?season:seasons[0]||''
  const rows=periods.filter(item=>item.year===selectedYear&&item.season===selectedSeason).flatMap(item=>item.term.courses)
  const {sorted,sort,toggle}=useTableSort(rows,{
    course:item=>item.name, inTerm:item=>numericScore(item.inTermScore),
    success:item=>numericScore(item.successScore), letter:item=>item.letter, instructor:item=>item.instructor
  })
  return <><Head title="Notlarım" text="OBS’de görünen not alanları aynen aktarılmıştır." at={source.capturedAt}/>
    <TrackPicker tracks={tracks} value={selectedTrack} onChange={value=>{setTrack(value);setYear('');setSeason('')}}/>
    <div className="obs-toolbar"><div className="academic-period-controls"><label>Akademik yıl<select className="select" value={selectedYear} onChange={event=>{setSeason(selectedSeason);setYear(event.target.value)}} aria-label="Not akademik yılı">{years.map(item=><option key={item} value={item}>{item}</option>)}</select></label><label>Dönem<select className="select" value={selectedSeason} onChange={event=>setSeason(event.target.value)} aria-label="Not dönemi">{seasons.map(item=><option key={item} value={item}>{item||'Dönem belirtilmemiş'}</option>)}</select></label></div><span aria-live="polite">{rows.length} ders</span></div>
    <section className="panel"><div className="panel-heading"><h2>Ders notları</h2></div><div className="table-wrap"><table><thead><tr><SortTh id="course" sort={sort} toggle={toggle}>Ders</SortTh><SortTh id="inTerm" sort={sort} toggle={toggle}>Yıl içi</SortTh><SortTh id="success" sort={sort} toggle={toggle}>Başarı notu</SortTh><SortTh id="letter" sort={sort} toggle={toggle}>Harf</SortTh><SortTh id="instructor" sort={sort} toggle={toggle}>Öğretim üyesi</SortTh></tr></thead><tbody>{sorted.map((course, index) => <tr key={`${course.code}-${index}`}><td><strong>{course.name}</strong><small className="obs-code">{course.code}</small></td><td>{course.inTermScore || '—'}</td><td>{course.successScore || '—'}</td><td><span className={`letter-badge ${letterTone(course.letter)}`}>{course.letter || 'Bekleniyor'}</span></td><td>{course.instructor || '—'}</td></tr>)}</tbody></table></div></section><Note/></>
}

export function ObsTranscript({ data }: { data: ObsBundle }) {
  const source = data.transcript
  const [selected, setSelected] = useState('all')
  const [track, setTrack] = useState('')
  if (!source) return <Missing title="Transkript" path="Transkript - Senaryo"/>
  const tracks=[...new Set(source.terms.map(term=>trackName(term.track)))]
  const selectedTrack=tracks.includes(track)?track:tracks[0]
  const trackTerms=source.terms.filter(term=>trackName(term.track)===selectedTrack)
  const terms = selected === 'all' ? trackTerms : trackTerms.filter((_, index) => String(index) === selected)
  const displayGpa=tracks.length>1?trackTerms.at(-1)?.gano:source.overallGpa
  return <><Head title="Transkript" text="OBS transkriptinde yayımlanan dersler ve ortalamalar." at={source.capturedAt}/>
    <TrackPicker tracks={tracks} value={selectedTrack} onChange={value=>{setTrack(value);setSelected('all')}}/>
    <div className="transcript-hero"><div><span>GENEL NOT ORTALAMASI</span><strong>{fmt(displayGpa)} <small>/ 4,00</small></strong><p>OBS transkriptindeki değer</p></div><div className="transcript-hero-side"><div><span>Toplam ders</span><strong>{trackTerms.reduce((n, item) => n + item.courses.length, 0)}</strong></div><div><span>Tamamlanan AKTS</span><strong>{fmt(trackTerms.at(-1)?.completedEcts)}</strong></div></div></div>
    <div className="obs-toolbar"><select className="select" value={selected} onChange={event => setSelected(event.target.value)} aria-label="Transkript dönemi"><option value="all">Tüm dönemler</option>{trackTerms.map((item, index) => <option key={index} value={index}>{item.label}</option>)}</select></div>
    <div className="period-list">{terms.map((term, index) => <TranscriptTerm key={`${term.label}-${index}`} term={term}/>)}</div><Note/></>
}

function TranscriptTerm({term}:{term:NonNullable<ObsBundle['transcript']>['terms'][number]}) {
  const {sorted,sort,toggle}=useTableSort(term.courses,{
    code:item=>item.code,name:item=>item.name,credits:item=>item.credits,ects:item=>item.ects,score:item=>item.score,letter:item=>item.letter
  })
  const plannedEcts=term.courses.reduce((total,course)=>total+(course.ects||0),0)
  return <section className="panel"><div className="panel-heading"><h2>{term.label}</h2><div className="term-summary"><span className="period-ects">Dönem AKTS <strong>{fmt(plannedEcts)}</strong></span><span className="period-gpa">YANO <strong>{fmt(term.yano)}</strong></span></div></div><div className="table-wrap"><table><thead><tr><SortTh id="code" sort={sort} toggle={toggle}>Ders kodu</SortTh><SortTh id="name" sort={sort} toggle={toggle}>Ders adı</SortTh><SortTh id="credits" sort={sort} toggle={toggle}>Kredi</SortTh><SortTh id="ects" sort={sort} toggle={toggle}>AKTS</SortTh><SortTh id="score" sort={sort} toggle={toggle}>Başarı puanı</SortTh><SortTh id="letter" sort={sort} toggle={toggle}>Harf</SortTh></tr></thead><tbody>{sorted.map((course,i)=><tr key={`${course.code}-${i}`}><td className="code-cell">{course.code}</td><td><strong>{course.name}</strong></td><td>{fmt(course.credits)}</td><td>{fmt(course.ects)}</td><td>{fmt(course.score)}</td><td><span className={`letter-badge ${letterTone(course.letter)}`}>{course.letter||'—'}</span></td></tr>)}</tbody></table></div></section>
}

export function ObsSchedule({ data }: { data: ObsBundle }) {
  const source = data.schedule
  if (!source) return <Missing title="Ders programı" path="Haftalık Ders Programı"/>
  return <><Head title="Ders programı" text={source.period || 'OBS haftalık ders programı'} at={source.capturedAt}/><WeeklyCalendar meetings={source.meetings}/><Note/></>
}

export function ObsAttendance({ data }: { data: ObsBundle }) {
  const source = data.attendance
  if (!source) return <Missing title="Devamsızlık" path="Öğrenci Devam Durum"/>
  return <><Head title="Devamsızlık" text={source.period || 'OBS’de seçili dönem'} at={source.capturedAt}/>{source.courses.length ? <AttendanceTable courses={source.courses}/> : <div className="obs-empty"><h2>Kayıt bulunamadı</h2><p>OBS’de seçili dönem için devamsızlık tablosu boş görünüyor.</p></div>}<Note/></>
}

function AttendanceTable({courses}:{courses:NonNullable<ObsBundle['attendance']>['courses']}) {
  const {sorted,sort,toggle}=useTableSort(courses,{
    name:item=>item.name,total:item=>item.totalHours,missed:item=>item.missedHours,max:item=>item.maxRate,rate:item=>item.rate
  })
  return <section className="panel"><div className="panel-heading"><h2>Dersler</h2></div><div className="table-wrap"><table><thead><tr><SortTh id="name" sort={sort} toggle={toggle}>Ders</SortTh><SortTh id="total" sort={sort} toggle={toggle}>Toplam saat</SortTh><SortTh id="missed" sort={sort} toggle={toggle}>Devamsızlık saati</SortTh><SortTh id="max" sort={sort} toggle={toggle}>Üst oran</SortTh><SortTh id="rate" sort={sort} toggle={toggle}>Devamsızlık oranı</SortTh></tr></thead><tbody>{sorted.map((course,index)=><tr key={`${course.code}-${index}`}><td><strong>{course.name}</strong><small className="obs-code">{course.code}</small></td><td>{fmt(course.totalHours)}</td><td>{fmt(course.missedHours)}</td><td>{fmt(course.maxRate)}%</td><td>{fmt(course.rate)}%</td></tr>)}</tbody></table></div></section>
}

export function ObsProfile({ data }: { data: ObsBundle }) {
  const student = data.transcript?.profile || data.schedule?.profile
  if (!student) return <Missing title="Profilim" path="Transkript veya Haftalık Ders Programı"/>
  return <><Head title="Profilim" text="OBS ekranında görünen temel öğrenci bilgileri."/><section className="panel"><div className="obs-profile"><div><span>Ad soyad</span><strong>{student.name || '—'}</strong></div><div><span>Öğrenci numarası</span><strong>{student.studentNo || '—'}</strong></div><div><span>Program</span><strong>{student.program || '—'}</strong></div><div><span>Durum</span><strong>{student.status || '—'}</strong></div></div></section><ThemePicker/><Note/></>
}

export function ObsExams() { return <><Head title="Sınavlar" text="Sınav programı aktarımı henüz eklenmedi."/><div className="obs-empty"><h2>Sınavlarını resmî OBS’den kontrol et</h2><p>Bu ekranda henüz gerçek sınav takvimi gösterilmiyor.</p><a className="text-link" href="https://obs.bozok.edu.tr/dashboard.aspx" target="_blank" rel="noopener noreferrer">Resmî OBS’yi aç ↗</a></div></> }
