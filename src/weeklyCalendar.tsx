import {useEffect,useRef,useState}from 'react'
import {X,Clock3,MapPin,UserRound}from 'lucide-react'
import type {ObsBundle}from './obs'
import {calendarLayout,clock,minutes}from './calendarLayout'

type Meeting=NonNullable<ObsBundle['schedule']>['meetings'][number]
const days=['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar']
const pxPerMinute=1.6
function CourseDetails({meeting,onClose}:{meeting:Meeting,onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>dialog?.close()},[])
 return <dialog ref={ref} className="calendar-dialog" aria-labelledby="course-detail-title" onCancel={onClose} onClick={event=>{if(event.target===event.currentTarget){const r=event.currentTarget.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)onClose()}}}><button className="icon-button calendar-dialog-close" aria-label="Ders detayını kapat" onClick={onClose} autoFocus><X size={20}/></button><div className="eyebrow">DERS DETAYI · {meeting.code}</div><h2 id="course-detail-title">{meeting.name}</h2><p><Clock3 size={17}/>{days[meeting.day-1]} · {meeting.start} – {meeting.end}</p><p><MapPin size={17}/>{meeting.online?'Çevrim içi':meeting.location||'Konum belirtilmemiş'}</p><p><UserRound size={17}/>{meeting.instructor||'Öğretim üyesi belirtilmemiş'}</p></dialog>
}
export function WeeklyCalendar({meetings}:{meetings:Meeting[]}){
 const [selected,setSelected]=useState<Meeting|null>(null)
 const scrollRef=useRef<HTMLDivElement>(null)
 const today=(new Date().getDay()+6)%7+1
 useEffect(()=>{if(today<=7&&scrollRef.current&&scrollRef.current.clientWidth<scrollRef.current.scrollWidth){scrollRef.current.scrollLeft=Math.max(0,(today-1)*140-64)}},[today])
 if(!meetings.length)return <div className="obs-empty"><h2>Bu dönem ders görünmüyor</h2><p>OBS’deki haftalık programda ders oturumu bulunmuyor.</p></div>
 const first=Math.max(0,Math.floor(Math.min(8*60,...meetings.map(item=>minutes(item.start)))/60)*60)
 const last=Math.min(24*60,Math.ceil(Math.max(18*60,...meetings.map(item=>minutes(item.end)))/60)*60)
 const height=(last-first)*pxPerMinute
 const dayCount=meetings.some(item=>item.day>5)?7:5
 const ticks=Array.from({length:Math.floor((last-first)/30)+1},(_,i)=>first+i*30)
 return <><div className="calendar-caption"><span><i/> Haftalık ders çizelgesi</span><span>Ders detayları için bloklara dokun</span></div><div ref={scrollRef} className="calendar-scroll" tabIndex={0} role="region" aria-label="Haftalık ders çizelgesi, yatay ve dikey kaydırılabilir"><div className="weekly-calendar" style={{gridTemplateColumns:`64px repeat(${dayCount},minmax(140px,1fr))`,minWidth:64+dayCount*140}}>
  <div className="calendar-corner">SAAT</div>{days.slice(0,dayCount).map((day,i)=><div className={`calendar-day-label ${today===i+1?'is-today':''}`} key={day}>{day}{today===i+1&&<small>BUGÜN</small>}</div>)}
  <div className="calendar-times" style={{height}}>{ticks.map(tick=><span key={tick} className={tick%60?'half-hour':''} style={{top:(tick-first)*pxPerMinute}}>{clock(tick)}</span>)}</div>
  {days.slice(0,dayCount).map((day,index)=>{const items=calendarLayout(meetings.filter(item=>item.day===index+1));return <section key={day} className={`calendar-day-track ${today===index+1?'is-today':''}`} aria-label={day} style={{height}}>{ticks.slice(0,-1).map(tick=><div aria-hidden="true" key={tick} className={`calendar-grid-line ${tick%60?'half-hour':''}`} style={{top:(tick-first)*pxPerMinute}}/>)}{items.map(item=>{const meeting=item.meeting;const duration=item.end-item.start;return <button key={`${meeting.code}-${item.index}`} className={`calendar-event ${meeting.online?'is-online':''} ${duration<=60?'is-short':''}`} style={{top:(item.start-first)*pxPerMinute+2,height:Math.max(20,duration*pxPerMinute-4),left:`calc(${item.lane/item.lanes*100}% + 4px)`,width:`calc(${100/item.lanes}% - 8px)`}} onClick={()=>setSelected(meeting)} aria-label={`${day}, ${meeting.start}–${meeting.end}, ${meeting.name}, ${meeting.online?'Çevrim içi':meeting.location||'Konum yok'}. Detayları aç`} title={`${meeting.name}\n${meeting.start}–${meeting.end}\n${meeting.instructor}`}><span className="calendar-event-time">{meeting.start} – {meeting.end}</span><strong>{meeting.name}</strong>{duration>60&&<><span className="calendar-event-code">{meeting.code}</span><span>{meeting.online?'Çevrim içi':meeting.location||'Konum belirtilmemiş'}</span></>}{duration>=100&&<span className="calendar-event-instructor">{meeting.instructor}</span>}</button>})}</section>})}
 </div></div><p className="calendar-footnote">Blokların konumu başlangıç saatini, yüksekliği ders süresini gösterir. Çakışan dersler yan yana yerleşir.</p>{selected&&<CourseDetails meeting={selected} onClose={()=>setSelected(null)}/>}</>
}
