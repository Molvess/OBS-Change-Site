import { load, type CheerioAPI } from 'cheerio'
import type { AnyNode } from 'domhandler'
import { bundleSchema, type ObsBundle } from '../src/obs'
import { ObsError } from './obsClient'

const clean=(value:string|undefined)=> (value || '').replace(/\s+/g,' ').trim()
export function trNumber(value:string|undefined):number|null {
  const text=clean(value)
  if (!/^-?\d+(?:[.,]\d+)?$/.test(text)) return null
  const result=Number(text.replace(',','.'))
  return Number.isFinite(result)?result:null
}
function prepare(html:string) {
  const $=load(html)
  $('script,style').remove(); $('br').replaceWith('\n')
  return $
}
function profile($:CheerioAPI) {
  const values={name:'',studentNo:'',program:'',status:'',school:'',level:'',admission:''}
  const labels:Record<string,keyof typeof values>={'ad soyad':'name','öğrenci no':'studentNo','program':'program','durum':'status','okul':'school','birim':'school','eğitim düzeyi':'level','öğrenim düzeyi':'level','kayıt tarihi':'admission','kayıt dönemi':'admission'}
  $('tr').each((_,row)=>{
    const cells=$(row).children('td').toArray()
    cells.forEach((cell,index)=>{
      const key=labels[clean($(cell).text()).toLocaleLowerCase('tr-TR').replace(/\s*:\s*$/,'')]
      if(key && cells[index+1])values[key]=clean($(cells[index+1]).text())
    })
  })
  // OBS also renders the student summary with Bootstrap div columns instead of td.
  // Match only the four explicit labels and walk to a sibling value, never the whole profile.
  $('b,strong,label,span,div').each((_,node)=>{
    const key=labels[clean($(node).text()).toLocaleLowerCase('tr-TR').replace(/\s*:\s*$/,'')]
    if(!key||values[key])return
    let current=$(node)
    for(let depth=0;depth<4;depth++){
      const candidate=clean(current.next().text())
      if(candidate && candidate.length<=400 && !/T\.C\.|kimlik no|Öğrenci no\s*:|Ad soyad\s*:|Program\s*:|Durum\s*:/i.test(candidate)){
        values[key]=candidate;break
      }
      current=current.parent()
      if(!current.length||current.is('body,html,form'))break
    }
  })
  return values
}
function termBefore($:CheerioAPI,node:AnyNode) {
  // Read preceding text in document order; never infer a term from a different table's rows.
  const prefix=$.html().split($.html(node))[0]
  const text=load(prefix).text()
  return [...text.matchAll(/20\d{2}\s*[-–]\s*20\d{2}\s+(?:Güz|Bahar|Yaz)/gi)].at(-1)?.[0] || ''
}
function trackBefore($:CheerioAPI,node:AnyNode) {
  const explicit=$(node).attr('data-program') || $(node).attr('data-track') || $(node).closest('[data-program],[data-track]').attr('data-program') || $(node).closest('[data-program],[data-track]').attr('data-track')
  if(explicit)return clean(explicit)
  const prefix=$.html().split($.html(node))[0]
  const headings=load(prefix)('h1,h2,h3,h4,h5').toArray().map(item=>clean(load(item).text()))
  const labelled=headings.filter(value=>/^(?:Program|ÇAP|YAP|Çift Anadal|Yan Dal|Yandal)\s*:/i.test(value)).at(-1)
  return labelled?.replace(/^(?:Program|ÇAP|YAP|Çift Anadal|Yan Dal|Yandal)\s*:\s*/i,'').trim() || undefined
}
function period($:CheerioAPI) {return clean(`${$('#ccYilDonem__cmbYil_Input').val()||''} ${$('#ccYilDonem__cmbDonem_Input').val()||''}`)}
const time=()=>new Date().toISOString()
function tableFor($:CheerioAPI,suffix:string) {
  return $(`[id$="${suffix}"]`).toArray().map(node=>$(node).closest('table').get(0)!).filter((v,i,a)=>v&&a.indexOf(v)===i)
}
export function parseTranscript(html:string): NonNullable<ObsBundle['transcript']> {
  const $=prepare(html)
  const tables=tableFor($,'_thDersKoduHeader')
  if(!tables.length)throw new ObsError('unexpected_page')
  const terms=tables.map(table=>{
    // Some OBS result rows (including AB and ungraded courses) omit trailing cells.
    const rows=$(table).find('tr').filter((_,row)=>{
      const cells=$(row).children('td')
      return cells.length>=5 && /^[A-ZÇĞİÖŞÜ]+\d+/i.test(clean(cells.eq(3).text())) && !!clean(cells.eq(4).text())
    }).toArray()
    const first=$(rows[0]).children('td')
    const courses=rows.map(row=>{
      const c=$(row).children('td').toArray().map(n=>clean($(n).text()))
      const [credits,ects]=(c[5]||'').split('|').map(trNumber)
      return {code:c[3],name:c[4],credits:credits??null,ects:ects??null,score:trNumber(c[11]),letter:c[12]||null,category:c[0],note:c[13]||''}
    }).filter(c=>c.code&&c.name)
    const prefix=$(table).find('[id$="_thDersKoduHeader"]').attr('id')?.replace('_thDersKoduHeader','')
    const summary=$(`[id^="${prefix}_rptTranskriptOrtalama"][id$="_tdYariyil"]`).closest('table')
    const semester=summary.find('tr').filter((_,r)=>clean($(r).children('td').first().text())==='Yarıyıl').first().children('td')
    const cumulative=summary.find('tr').filter((_,r)=>clean($(r).children('td').first().text())==='Birikimli').first().children('td')
    return {label:clean(`${first.eq(1).text()} ${first.eq(2).text()}`),track:trackBefore($,table),courses,yano:trNumber(semester.eq(5).text()),gano:trNumber(cumulative.eq(6).text()),completedEcts:trNumber(cumulative.eq(2).text().split('|')[1])}
  }).filter(t=>t.courses.length)
  if(!terms.length)throw new ObsError('unexpected_page')
  let overallGpa:number|null=null
  $('tr').each((_,row)=>{
    const c=$(row).children('td').toArray()
    c.forEach((cell,i)=>{if(/^Genel Ağırlıklı Not Ortalaması\s*:$/i.test(clean($(cell).text())))overallGpa=trNumber($(c[i+1]).text())})
  })
  overallGpa??=terms.at(-1)?.gano??null
  return bundleSchema.shape.transcript.unwrap().parse({capturedAt:time(),profile:profile($),overallGpa,terms})
}
export function parseGrades(html:string):NonNullable<ObsBundle['grades']> {
  const $=prepare(html)
  const tables=tableFor($,'_thDersKodu')
  if(!tables.length)throw new ObsError('unexpected_page')
  const terms=tables.map(table=>{
    const courses=$(table).find('tr').toArray().map(row=>{
      const get=(suffix:string)=>clean($(row).find(`[id$="_${suffix}"]`).text())
      const activities=$(row).children('td').toArray().flatMap(cell=>$(cell).find('table').toArray())
        .filter(n=>!$(n).find('table').length)
        .flatMap(n=>{
          const lines=$(n).find('tr').toArray()
          if(lines.length<2)return []
          const heads=$(lines[0]).children('td,th').toArray()
          const scores=$(lines[1]).children('td,th').toArray()
          return heads.flatMap((head,i)=>{
            const raw=clean($(head).text())
            if(!raw||/\bYSSN\b/i.test(raw))return []
            const label=raw.replace(/\s*\(%\s*\d+(?:[,.]\d+)?\)\s*/g,' ').replace(/\s*\(Tarih Girilmemiş\)/gi,'').trim()
            const score=clean($(scores[i]).text())
            return label ? [{label,score:trNumber(score)===null?null:score}] : []
          })
        })
      const yssnCell=$(row).children('td').toArray().find(cell=>/\bYSSN\b/i.test($(cell).text()))
      const yssnText=yssnCell?clean($(yssnCell).text()):''
      const yssnValue=yssnText.match(/\bYSSN\b[^)]*\)\s*(-?\d+(?:[,.]\d+)?)(?![\d.,])/i)?.[1]
      return {code:get('tdDersKodu'),name:get('tdDersAdi'),instructor:get('tdOgretimUyesi'),inTermScore:get('tdYid')||null,activities,finalScore:get('tdFn')||get('tdFinal')||yssnValue||null,successScore:get('tdBn')||null,letter:get('tdHbn')||null}
    }).filter(c=>c.code&&c.name)
    return {label:termBefore($,table),track:trackBefore($,table),courses}
  }).filter(t=>t.courses.length)
  if(!terms.length)throw new ObsError('unexpected_page')
  return {capturedAt:time(),terms}
}
export function parseSchedule(html:string):NonNullable<ObsBundle['schedule']> {
  const $=prepare(html)
  const table=$('table').toArray().find(node=>$(node).find('tr').first().children('th,td').toArray().slice(0,3).map(c=>clean($(c).text())).join('|')==='Saat|Pazartesi|Salı')
  if(!table)throw new ObsError('unexpected_page')
  const meetings:NonNullable<ObsBundle['schedule']>['meetings']=[]
  $(table).find('tr').each((_,row)=>{
    const cells=$(row).children('td').toArray()
    const range=clean($(cells[0]).text()).match(/(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})/)
    if(!range)return
    cells.slice(1,8).forEach((cell,index)=>{
      const lines=$(cell).text().split(/\n+/).map(clean).filter(Boolean)
      if(!/^[A-ZÇĞİÖŞÜ]+\d+(?:\.\d+)?$/.test(lines[0]||'')||lines.length<2)return
      meetings.push({code:lines[0],name:lines[1],day:index+1,start:range[1],end:range[2],online:/^online$/i.test(lines[2]||''),location:/^online$/i.test(lines[2]||'')?null:lines[2]||null,instructor:lines.slice(3).join(' ')})
    })
  })
  if(!meetings.length && !/ders.*bulunamadı|ders.*yok/i.test($(table).text()))throw new ObsError('unexpected_page')
  return {capturedAt:time(),period:period($),profile:profile($),meetings}
}
export function parseAttendance(html:string):NonNullable<ObsBundle['attendance']> {
  const $=prepare(html), table=$('#grdDevamDurum_ctl00')
  if(!table.length)throw new ObsError('unexpected_page')
  const rows=table.find('tr.rgRow,tr.rgAltRow').toArray()
  const courses=rows.map(row=>{
    const c=$(row).children('td').toArray().map(n=>clean($(n).text()))
    if(c.length<13)throw new ObsError('unexpected_page')
    return {code:c[1],name:c[4],totalHours:trNumber(c[9]),missedHours:trNumber(c[10]),maxRate:trNumber(c[11]),rate:trNumber(c[12])}
  }).filter(c=>c.code&&c.name)
  if(!courses.length&&!/Kayıt Bulunamadı/i.test(table.text()))throw new ObsError('unexpected_page')
  return {capturedAt:time(),period:period($),courses}
}

export function formIdentity(html:string) {const $=prepare(html);return {profile:profile($),hasForm:$('form').length>0}}
