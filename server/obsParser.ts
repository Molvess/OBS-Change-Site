import { load } from 'cheerio/slim'
import type { CheerioAPI } from 'cheerio'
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
type ProgramInfo = {track?:string, programKind?:'normal'|'cap'|'minor'}
function programInfo(text:string):ProgramInfo | undefined {
  const title=clean(text).replace(/Ç\.\s*A\.\s*P\.?/gi,'ÇAP')
  if (/\(\s*(?:ÇAP|Ç[iİ]ft\s*Ana\s*dal)\s*\)$/i.test(title)) {
    return {programKind:'cap',track:title.replace(/\s*\([^()]+\)$/,'').replace(/^Program\s*:\s*/i,'')}
  }
  const match=title.match(/^(Program|Ana\s*dal|Normal|ÇAP|Ç[iİ]ft\s*Ana\s*dal|YAP|Yan\s*Dal)(?:\s+(?:Programı|Dersleri|Notları|Ders Programı))?(?:\s*[:–-]\s*(.+))?$/i)
  if(!match)return
  const programKind=/^ç/i.test(match[1])?'cap':/^y/i.test(match[1])?'minor':'normal'
  return {track:match[2],programKind}
}
function tableProgram($:CheerioAPI,table:AnyNode,heading:ProgramInfo):ProgramInfo {
  const el=$(table)
  const caption=el.children('caption').first().text()
  const header=el.find('thead tr:first-child th[colspan]').first().text()
  const own=programInfo(caption) ?? programInfo(el.attr('aria-label') || '') ?? programInfo(header)
  if(own)return own
  const panel=el.closest('[role=tabpanel],.tab-pane')
  if(panel.length){
    const id=panel.attr('id'),label=panel.attr('aria-labelledby')
    const tab=$('[role=tab],a[data-toggle=tab],a[data-bs-toggle=tab]').filter((_,node)=>{
      const button=$(node)
      return !!((label && button.attr('id')===label) || (id && (button.attr('aria-controls')===id || button.attr('href')==='#'+id || button.attr('data-bs-target')==='#'+id)))
    }).first()
    const info=programInfo(tab.text())
    if(info)return info
  }
  return programAt($,table,heading)
}
function programAt($:CheerioAPI,node:AnyNode,heading:ProgramInfo):ProgramInfo {
  const owner=$(node).closest('[data-program],[data-track]')
  const track=clean(owner.attr('data-program')||owner.attr('data-track'))
  if(!track)return heading
  return programInfo(track) ?? {track,programKind:heading.track && heading.track!==track ? undefined : heading.programKind}
}
// Index headings once, without serializing and reparsing the page for each term.
function tableContext($:CheerioAPI,tables:AnyNode[]){
  const wanted=new Set(tables)
  const context=new Map<AnyNode,{label:string} & ProgramInfo>()
  let label='',heading:ProgramInfo={}
  const chunks:string[]=[]
  function visit(node:AnyNode){
    if(node.type==='text')chunks.push(node.data)
    if(node.type==='tag' && (/^(h[1-6]|legend)$/.test(node.name) || node.attribs.role==='heading' ||
        /(?:^|\s)(?:panel-heading|card-header|panel-title)(?:\s|$)/.test(node.attribs.class || ''))){
      heading=programInfo(clean($(node).text())) ?? heading
    }
    if(wanted.has(node)){
      for(const match of chunks.join('').matchAll(/20\d{2}\s*[-–]\s*20\d{2}\s+(?:Güz|Bahar|Yaz)/gi))label=match[0]
      chunks.length=0
      context.set(node,{label,...tableProgram($,node,heading)})
      return
    }
    if('children' in node)node.children.forEach(visit)
  }
  visit($.root()[0])
  return context
}
function period($:CheerioAPI) {return clean(`${$('#ccYilDonem__cmbYil_Input').val()||''} ${$('#ccYilDonem__cmbDonem_Input').val()||''}`)}
const time=()=>new Date().toISOString()
function tableFor($:CheerioAPI,suffix:string) {
  return $(`[id$="${suffix}"]`).toArray().map(node=>$(node).closest('table').get(0)!).filter((v,i,a)=>v&&a.indexOf(v)===i)
}
export function parseTranscript(html:string): NonNullable<ObsBundle['transcript']> {
  const $=prepare(html)
  const tables=tableFor($,'_thDersKoduHeader')
  const context=tableContext($,tables)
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
    return {label:clean(`${first.eq(1).text()} ${first.eq(2).text()}`),track:context.get(table)?.track,programKind:context.get(table)?.programKind,courses,yano:trNumber(semester.eq(5).text()),gano:trNumber(cumulative.eq(6).text()),completedEcts:trNumber(cumulative.eq(2).text().split('|')[1])}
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
  const context=tableContext($,tables)
  if(!tables.length)throw new ObsError('unexpected_page')
  const terms=tables.map(table=>{
    const courses=$(table).find('tr').toArray().map(row=>{
      const get=(suffix:string)=>clean($(row).find(`[id$="_${suffix}"]`).text())
      // OBS renders each year-internal event as a card pair, not as a nested table.
      // The repeated control IDs preserve the same left-to-right order as the page.
      const activities=$(row).find('[id$="_divVizeAdi"]').toArray().flatMap(head=>{
        const id=$(head).attr('id')!
        const raw=clean($(head).text())
        const label=raw.replace(/\s*\(%\s*\d+(?:[,.]\d+)?\)\s*/g,' ').replace(/\s*\(Tarih Girilmemiş\)/gi,'').trim()
        if(!label)return []
        const score=clean($(row).find(`[id="${id.replace(/_divVizeAdi$/,'_divVizeNotu')}"]`).text())
        return [{label,score:trNumber(score)===null?null:score}]
      })
      const yssnCell=$(row).children('td').toArray().find(cell=>/\bYSSN\b/i.test($(cell).text()))
      const yssnText=yssnCell?clean($(yssnCell).text()):''
      const yssnValue=yssnText.match(/\bYSSN\b[^)]*\)\s*(-?\d+(?:[,.]\d+)?)(?![\d.,])/i)?.[1]
      return {code:get('tdDersKodu'),name:get('tdDersAdi'),instructor:get('tdOgretimUyesi'),inTermScore:get('tdYid')||null,activities,finalScore:get('tdFn')||get('tdFinal')||yssnValue||null,successScore:get('tdBn')||null,letter:get('tdHbn')||null}
    }).filter(c=>c.code&&c.name)
    return {...context.get(table)!,courses}
  }).filter(t=>t.courses.length)
  if(!terms.length)throw new ObsError('unexpected_page')
  return {capturedAt:time(),terms}
}
export function parseSchedule(html:string):NonNullable<ObsBundle['schedule']> {
  const $=prepare(html)
  const tables=$('table').toArray().filter(node=>$(node).find('tr').first().children('th,td').toArray().slice(0,3).map(c=>clean($(c).text())).join('|')==='Saat|Pazartesi|Salı')
  if(!tables.length)throw new ObsError('unexpected_page')
  const context=tableContext($,tables)
  const meetings:NonNullable<ObsBundle['schedule']>['meetings']=[]
  for(const table of tables){
    const {track,programKind}=context.get(table)!
    $(table).find('tr').each((_,row)=>{
      const cells=$(row).children('td').toArray()
      const range=clean($(cells[0]).text()).match(/(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})/)
      if(!range)return
      cells.slice(1,8).forEach((cell,index)=>{
        const lines=$(cell).text().split(/\n+/).map(clean).filter(Boolean)
        if(!/^[A-ZÇĞİÖŞÜ]+\d+(?:\.\d+)?$/.test(lines[0]||'')||lines.length<2)return
        meetings.push({...programAt($,cell,{track,programKind}),code:lines[0],name:lines[1],day:index+1,start:range[1],end:range[2],online:/^online$/i.test(lines[2]||''),location:/^online$/i.test(lines[2]||'')?null:lines[2]||null,instructor:lines.slice(3).join(' ')})
      })
    })
  }
  if(!meetings.length && !tables.some(table=>/ders.*bulunamadı|ders.*yok/i.test($(table).text())))throw new ObsError('unexpected_page')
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

const UNIT_PRIMARY_LABELS=new Set([
  'birim','birimi','birim adı','fakülte / birim','okul / birim','bölüm / birim',
  'birim / bölüm','birim / program','birim / bölüm / program',
  'kayıtlı olduğu birim','kayıtlı olduğu birim / program'
])
const UNIT_PROGRAM_LABELS=new Set([
  'program','programı','program adı','bölüm / program','fakülte / bölüm / program',
  'anadal','ana dal','anadal programı','kayıtlı olduğu program',
  'bölüm','bölümü','bölüm adı','okul','fakülte','yüksekokul','meslek yüksekokulu'
])
const NON_UNIT_LABELS=new Set([
  'ad soyad','adı soyadı','öğrenci no','öğrenci numarası','durum','kayıt tarihi','kayıt dönemi',
  'eğitim düzeyi','öğrenim düzeyi','sınıf','dönem','danışman','t.c. kimlik no','t.c. kimlik no.','tc kimlik no'
])
const UI_CHROME_VALUES=/^(?:ders\s+programı|sınav\s+programı|haftalık\s+ders\s+programı|akademik\s+takvim|not\s+listesi|transkript|devam\s+durumu|genel\s+bilgiler|öğrenci\s+bilgileri|duyurular|mesajlar|seçiniz|birim\s+seçiniz|program\s+seçiniz|tümü|listele|göster|sorgula)$/i

function normalizeUnitLabel(raw:string|undefined):string {
  return clean(raw)
    .toLocaleLowerCase('tr-TR')
    .replace(/\u0307/g,'')
    .replace(/\s*[:–-]\s*$/,'')
    .replace(/\s*\/\s*/g,' / ')
    .trim()
}

function sanitizeUnitCandidate(raw:string|undefined):string|null {
  const text=clean(raw).replace(/^[:–-]\s*/,'').trim()
  if(!text||text.length<2||text.length>260||text===':'||text==='-'||text==='—')return null
  const norm=normalizeUnitLabel(text)
  if(!norm||UNIT_PRIMARY_LABELS.has(norm)||UNIT_PROGRAM_LABELS.has(norm)||NON_UNIT_LABELS.has(norm))return null
  if(UI_CHROME_VALUES.test(norm))return null
  if(/t\.?\s*c\.?\s*kimlik|kimlik\s*no|\b\d{11}\b/i.test(text))return null
  if(/(?:öğrenci\s*no|ad[ıi]?\s*soyad[ıi]?|durum|kayıt\s*tarihi)\s*:/i.test(text))return null
  return text
}

function readNodeValue($:CheerioAPI,node:AnyNode):string {
  const el=$(node)
  if(el.is('input')){
    const type=(el.attr('type')||'').toLowerCase()
    if(['hidden','password','submit','button','image','checkbox','radio'].includes(type))return ''
    return clean(typeof el.val()==='string'?(el.val() as string):el.attr('value'))
  }
  if(el.is('select')){
    const selected=el.find('option:selected').first()
    return clean(selected.length?selected.text():el.find('option').first().text())
  }
  const direct=clean(el.text())
  if(direct)return direct
  const control=el.find('input:not([type=hidden]):not([type=password]):not([type=submit]):not([type=button]),select').first()
  return control.length?readNodeValue($,control.get(0)!):''
}

export function parseStudentUnitCandidates(html:string):string[] {
  const $=prepare(html)
  const primaryBirim:string[]=[]
  const primaryProgram:string[]=[]
  const idCandidates:string[]=[]
  const slashCandidates:string[]=[]
  const secondaryCap:string[]=[]

  const pushTo=(bucket:string[],raw:string|undefined)=>{
    const value=sanitizeUnitCandidate(raw)
    if(value)bucket.push(value)
  }

  // 1. Key-value table rows (supports 2-column and 3-column `Label | : | Value` rows)
  $('tr').each((_,row)=>{
    const cells=$(row).children('td,th').toArray()
    cells.forEach((cell,index)=>{
      const label=normalizeUnitLabel($(cell).text())
      const isBirim=UNIT_PRIMARY_LABELS.has(label)
      const isProg=!isBirim&&UNIT_PROGRAM_LABELS.has(label)
      if((!isBirim&&!isProg)||!cells[index+1])return
      let target=cells[index+1]!
      const nextText=clean($(target).text())
      if((nextText===':'||nextText==='-'||(!nextText&&!readNodeValue($,target)))&&cells[index+2]){
        target=cells[index+2]!
      }
      if($(target).is('th'))return
      pushTo(isBirim?primaryBirim:primaryProgram,readNodeValue($,target))
    })
  })

  // 2. Horizontal GridView / RadGrid tables where `Birim` or `Program` is a column header
  $('table').each((_,table)=>{
    if($(table).closest('.cssPager').length)return
    const rows=$(table).children('thead,tbody').addBack().children('tr').not('.cssPager').toArray()
    if(rows.length<2)return
    const headerCells=$(rows[0]!).children('th,td').toArray()
    if(headerCells.length<2)return
    const matchedCols:Array<{index:number,isBirim:boolean}>=[]
    headerCells.forEach((cell,idx)=>{
      const label=normalizeUnitLabel($(cell).text())
      if(UNIT_PRIMARY_LABELS.has(label))matchedCols.push({index:idx,isBirim:true})
      else if(UNIT_PROGRAM_LABELS.has(label))matchedCols.push({index:idx,isBirim:false})
    })
    if(!matchedCols.length)return
    // Confirm the first row really acts as a header row (either uses <th> or has >=2 recognized column headers)
    const hasTh=headerCells.some(cell=>$(cell).is('th'))
    const knownCount=headerCells.filter(cell=>{
      const l=normalizeUnitLabel($(cell).text())
      return UNIT_PRIMARY_LABELS.has(l)||UNIT_PROGRAM_LABELS.has(l)||NON_UNIT_LABELS.has(l)
    }).length
    if(!hasTh&&knownCount<2)return
    for(const dataRow of rows.slice(1)){
      const dataCells=$(dataRow).children('td').toArray()
      if(dataCells.length<2)continue
      const rowText=clean($(dataRow).text()).toLocaleLowerCase('tr-TR').replace(/\u0307/g,'')
      const isCapRow=/(?:^|[^a-z0-9çğıöşü])(?:çap|ç\.?\s*a\.?\s*p\.?|çift\s*ana\s*dal|yap|yan\s*dal)(?:$|[^a-z0-9çğıöşü])/i.test(rowText)
      for(const col of matchedCols){
        const cell=dataCells[col.index]
        if(!cell)continue
        pushTo(isCapRow?secondaryCap:col.isBirim?primaryBirim:primaryProgram,readNodeValue($,cell))
      }
    }
  })

  // 3. Bootstrap / form-group / label[for] / sibling pairs
  $('label,b,strong,dt,span,div').each((_,node)=>{
    const label=normalizeUnitLabel($(node).text())
    const isBirim=UNIT_PRIMARY_LABELS.has(label)
    const isProg=!isBirim&&UNIT_PROGRAM_LABELS.has(label)
    if(!isBirim&&!isProg)return
    const bucket=isBirim?primaryBirim:primaryProgram
    const forId=$(node).attr('for')
    if(forId){
      const target=$(`[id="${forId.replace(/"/g,'\\"')}"]`).first()
      if(target.length){
        pushTo(bucket,readNodeValue($,target.get(0)!))
        return
      }
    }
    let current=$(node)
    for(let depth=0;depth<4;depth++){
      let sibling=current.next()
      if(sibling.length&&[':','-'].includes(clean(sibling.text())))sibling=sibling.next()
      if(sibling.length){
        const candidate=sanitizeUnitCandidate(readNodeValue($,sibling.get(0)!))
        if(candidate){
          bucket.push(candidate)
          break
        }
      }
      current=current.parent()
      if(!current.length||current.is('body,html,form,table,tr'))break
    }
  })

  // 4. Inline `Birim : ...` or `Program : ...` lines inside single elements
  const inlinePattern=/^(?:kayıtlı\s+olduğu\s+)?(birim(?:i|\s+adı)?|fakülte\s*\/\s*birim|okul\s*\/\s*birim|bölüm\s*\/\s*birim|birim\s*\/\s*(?:bölüm|program)(?:\s*\/\s*program)?|fakülte\s*\/\s*bölüm\s*\/\s*program|bölüm\s*\/\s*program|anadal(?:\s+programı)?|ana\s*dal|program(?:ı|\s+adı)?|bölüm(?:ü|\s+adı)?)\s*[:–-]\s*(.+)$/i
  $('td,div,p,li,span,dd,h1,h2,h3,h4,h5').each((_,node)=>{
    if($(node).children('table,tr,div,p,ul,ol').length)return
    for(const rawLine of $(node).text().split(/\n+/)){
      const line=clean(rawLine)
      const match=line.match(inlinePattern)
      if(!match)continue
      const isBirim=normalizeUnitLabel(match[1]).includes('birim')
      pushTo(isBirim?primaryBirim:primaryProgram,match[2])
    }
  })

  // 5. ASP.NET / Proliz control IDs & names (`lblBirim`, `txtBirim`, `lblProgram`, `lblBolum`, ...)
  const scanControlAttr=(selector:string)=>{
    $(selector).each((_,node)=>{
      const el=$(node)
      if(el.is('a,button,option,form,table,tr,th')||el.closest('nav,.sidebar,.navbar,.menu').length)return
      if(el.children('table,tr,.row,.form-group').length)return
      pushTo(idCandidates,readNodeValue($,node))
    })
  }
  scanControlAttr('[id*="Birim" i],[name*="Birim" i]')
  scanControlAttr('[id*="Program" i],[name*="Program" i],[id*="Bolum" i],[name*="Bolum" i]')

  // 6. Slash-separated unit/program hierarchy strings (`Okul / Bölüm / Program` or `/ Birim`)
  $('td,div,span,p,li,h1,h2,h3,h4,h5').each((_,node)=>{
    const el=$(node)
    if(el.is('a')||el.closest('nav,.sidebar,.navbar,.menu').length)return
    if(el.children('table,tr,div,p,ul,ol').length)return
    for(const rawLine of el.text().split(/\n+/)){
      const line=clean(rawLine)
      if(line.includes('/')&&line.length<=220)pushTo(slashCandidates,line)
    }
  })

  const ordered=[...primaryBirim,...primaryProgram,...idCandidates,...slashCandidates,...secondaryCap]
  const unique:string[]=[]
  const seen=new Set<string>()
  for(const item of ordered){
    const key=item.toLocaleLowerCase('tr-TR')
    if(!seen.has(key)){
      seen.add(key)
      unique.push(item)
    }
  }
  return unique
}

export function parseStudentUnit(html:string):string|null {
  return parseStudentUnitCandidates(html)[0]??null
}
