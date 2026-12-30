import {describe,it,expect}from 'vitest'
import {parseGrades,parseTranscript,parseSchedule,parseAttendance,parseStudentUnit,parseStudentUnitCandidates,trNumber,formIdentity}from './obsParser'
describe('OBS HTML field mapping',()=>{
 it('reads the whitelisted student profile from div columns and excludes national identity',()=>{
  const html='<div class="row"><div><b>T.C. kimlik no. :</b></div><div>fixture-national-id</div></div><div class="row"><div><b>Öğrenci no:</b></div><div>DEMO-PRIVATE</div></div><div class="row"><div><b>Ad soyad:</b></div><div>Örnek Öğrenci</div></div><div class="row"><div><b>Program :</b></div><div>Örnek Program</div></div><div class="row"><div><b>Durum:</b></div><div>Aktif</div></div>'
  const result=formIdentity(html)
  expect(result.profile).toEqual({name:'Örnek Öğrenci',studentNo:'DEMO-PRIVATE',program:'Örnek Program',status:'Aktif',school:'',level:'',admission:''})
  expect(JSON.stringify(result)).not.toContain('fixture-national-id')
 })
 it('keeps year-internal marks separate from unpublished success marks',()=>{
  const parsed=parseGrades('<h2>2026 - 2027 Güz</h2><table><tr><th id="rptGrup_ctl00_thDersKodu">Kod</th></tr><tr><td id="rptGrup_ctl00_rptDers_ctl00_tdDersKodu">TEST101.1</td><td id="rptGrup_ctl00_rptDers_ctl00_tdDersAdi">Örnek Ders</td><td id="rptGrup_ctl00_rptDers_ctl00_tdYid">82</td><td id="rptGrup_ctl00_rptDers_ctl00_tdBn"></td></tr></table>')
  expect(parsed.terms[0].label).toBe('2026 - 2027 Güz')
  expect(parsed.terms[0].courses[0]).toMatchObject({inTermScore:'82',successScore:null,letter:null})
 })
 it('reads the YSSN final score from a nested year-end activity without using its weight',()=>{
  const html='<h2>2025 - 2026 Güz</h2><table><tr><th id="rptGrup_ctl00_thDersKodu">Kod</th></tr><tr><td id="rptGrup_ctl00_rptDers_ctl00_tdDersKodu">BPR112.1</td><td id="rptGrup_ctl00_rptDers_ctl00_tdDersAdi">İşletim Sistemleri</td><td><table><tr><td>YSSN (%100,00)</td></tr><tr><td>100</td></tr></table></td><td id="rptGrup_ctl00_rptDers_ctl00_tdBn">98</td><td id="rptGrup_ctl00_rptDers_ctl00_tdHbn">AA - Başarılı</td></tr></table>'
  expect(parseGrades(html).terms[0].courses[0]).toMatchObject({finalScore:'100',successScore:'98',letter:'AA - Başarılı'})
  const noScore=html.replace('<tr><td>100</td></tr>','')
  expect(parseGrades(noScore).terms[0].courses[0].finalScore).toBeNull()
  const card='<h2>2025 - 2026 Güz</h2><table><tr><th id="rptGrup_ctl00_thDersKodu">Kod</th></tr><tr><td id="rptGrup_ctl00_rptDers_ctl00_tdDersKodu">BPR112.1</td><td id="rptGrup_ctl00_rptDers_ctl00_tdDersAdi">İşletim Sistemleri</td><td id="rptGrup_ctl00_rptDers_ctl00_tdYssn"><div id="rptGrup_ctl00_rptDers_ctl00_divFinalAdi">YSSN (%100,00)</div><div id="rptGrup_ctl00_rptDers_ctl00_divFinalNotu">75</div></td></tr></table>'
  expect(parseGrades(card).terms[0].courses[0].finalScore).toBe('75')
 })
 it('keeps both year-internal activities in OBS order and ignores empty scores',()=>{
  const activity=(index:number,name:string,score:string)=>`<div class="card"><div id="rptGrup_ctl00_rptDers_ctl00_rptVize_ctl0${index}_divVizeAdi" class="card-header">${name} (%0,00)<br>(Tarih Girilmemiş)</div><div id="rptGrup_ctl00_rptDers_ctl00_rptVize_ctl0${index}_divVizeNotu" class="card-body">${score}</div></div>`
  const html=`<h2>2026 - 2027 Güz</h2><table><tr><th id="rptGrup_ctl00_thDersKodu">Kod</th></tr><tr><td id="rptGrup_ctl00_rptDers_ctl00_tdDersKodu">BPR722.1</td><td id="rptGrup_ctl00_rptDers_ctl00_tdDersAdi">Dönem Projesi</td><td><div class="card-group">${activity(0,'VİZE','80')}${activity(1,'ÖDEV','100')}</div></td><td id="rptGrup_ctl00_rptDers_ctl00_tdYid">84,00</td></tr><tr><td id="rptGrup_ctl00_rptDers_ctl01_tdDersKodu">ING001.1</td><td id="rptGrup_ctl00_rptDers_ctl01_tdDersAdi">İngilizce</td><td><div id="rptGrup_ctl00_rptDers_ctl01_rptVize_ctl00_divVizeAdi">Quiz (%0,00)</div><div id="rptGrup_ctl00_rptDers_ctl01_rptVize_ctl00_divVizeNotu">100</div><div id="rptGrup_ctl00_rptDers_ctl01_rptVize_ctl01_divVizeAdi">Vize (%0,00)</div><div id="rptGrup_ctl00_rptDers_ctl01_rptVize_ctl01_divVizeNotu"></div></td></tr></table>`
  const courses=parseGrades(html).terms[0].courses
  expect(courses[0].activities).toEqual([{label:'VİZE',score:'80'},{label:'ÖDEV',score:'100'}])
  expect(courses[1].activities).toEqual([{label:'Quiz',score:'100'},{label:'Vize',score:null}])
 })
 it('reads transcript credits, score and letter from different columns',()=>{
  const cells=['Zorunlu','2025 - 2026','Güz','TEST101','Örnek Ders','3,00 | 5,00','','','','4','20,00','91','AA','']
  const parsed=parseTranscript(`<table><tr><th id="rptTranskript_ctl00_thDersKoduHeader">Kod</th></tr><tr>${cells.map(x=>`<td>${x}</td>`).join('')}</tr></table>`)
  expect(parsed.terms[0].courses[0]).toMatchObject({credits:3,ects:5,score:91,letter:'AA'})
  expect(parsed.overallGpa).toBeNull()
 })
 it('retains AB and other rows with omitted trailing transcript cells',()=>{
  const base=['Zorunlu','2026 - 2027','Güz','TEST102','Eksik Alanlı Ders','2,00 | 3,00','','','','','','','AB']
  const html=`<table><tr><th id="rptTranskript_ctl00_thDersKoduHeader">Kod</th></tr><tr>${base.map(x=>`<td>${x}</td>`).join('')}</tr></table>`
  expect(parseTranscript(html).terms[0].courses[0]).toMatchObject({code:'TEST102',name:'Eksik Alanlı Ders',letter:'AB',note:''})
 })
 it('keeps explicitly labelled double-major program rows separate',()=>{
  const transcriptRow=(code:string)=>['Zorunlu','2025 - 2026','Güz',code,'Örnek Ders','3,00 | 5,00','','','','4','20,00','91','AA',''].map(value=>`<td>${value}</td>`).join('')
  const transcript=parseTranscript(`<h2>Program: Bilgisayar Programcılığı</h2><table><tr><th id="main_thDersKoduHeader">Kod</th></tr><tr>${transcriptRow('MAIN101')}</tr></table><h2>ÇAP: Grafik Tasarım</h2><table><tr><th id="double_thDersKoduHeader">Kod</th></tr><tr>${transcriptRow('DOUBLE101')}</tr></table>`)
  expect(transcript.terms.map(term=>[term.track,term.courses[0].code])).toEqual([['Bilgisayar Programcılığı','MAIN101'],['Grafik Tasarım','DOUBLE101']])
  expect(transcript.terms.map(term=>term.programKind)).toEqual(['normal','cap'])
  const gradeTable=(prefix:string,code:string)=>`<table><tr><th id="${prefix}_thDersKodu">Kod</th></tr><tr><td id="${prefix}_tdDersKodu">${code}</td><td id="${prefix}_tdDersAdi">Örnek Ders</td></tr></table>`
  const grades=parseGrades(`<h2>Program: Bilgisayar Programcılığı</h2><p>2025 - 2026 Güz</p>${gradeTable('main','MAIN101')}<h2>YAP: Grafik Tasarım</h2><p>2025 - 2026 Güz</p>${gradeTable('double','DOUBLE101')}`)
  expect(grades.terms.map(term=>[term.track,term.courses[0].code])).toEqual([['Bilgisayar Programcılığı','MAIN101'],['Grafik Tasarım','DOUBLE101']])
  expect(grades.terms.map(term=>term.programKind)).toEqual(['normal','minor'])
 })
 it('preserves both timetable tables and their program headings',()=>{
  const table='<table><tr><th>Saat</th><th>Pazartesi</th><th>Salı</th></tr><tr><td>09:00 - 11:00</td><td>TEST101.1<br>Ders<br>A101</td><td></td></tr></table>'
  const result=parseSchedule('<h2>Program: Yazılım</h2>'+table+'<h2>ÇİFT ANADAL: Grafik</h2>'+table)
  expect(result.meetings.map(m=>[m.programKind,m.track])).toEqual([['normal','Yazılım'],['cap','Grafik']])
 })
 it('links each grade table to its own tab even when tab titles come before both panels',()=>{
  const table=(id:string)=>'<table><tr><th id="'+id+'_thDersKodu">Kod</th></tr><tr><td id="'+id+'_tdDersKodu">ABC101</td><td id="'+id+'_tdDersAdi">Ders</td></tr></table>'
  const tabs='<button role="tab" aria-controls="main">Anadal</button><button id="second" role="tab">Çift Anadal Programı</button>'
  const grades=parseGrades(tabs+'<section id="main" role="tabpanel">2026-2027 Güz'+table('normal')+'</section><section aria-labelledby="second" role="tabpanel">2026-2027 Güz'+table('extra')+'</section>')
  expect(grades.terms.map(t=>t.programKind)).toEqual(['normal','cap'])
  expect(grades.terms.map(t=>t.label)).toEqual(['2026-2027 Güz','2026-2027 Güz'])
 })
 it('resolves schedule captions, including a ÇAP suffix, without leaking it into the next table',()=>{
  const table=(caption:string)=>'<table><caption>'+caption+'</caption><tr><th>Saat</th><th>Pazartesi</th><th>Salı</th></tr><tr><td>09:00 - 11:00</td><td>TEST101.1<br>Ders<br>A101</td><td></td></tr></table>'
  const result=parseSchedule(table('Grafik (ÇAP)')+table('Anadal'))
  expect(result.meetings.map(m=>m.programKind)).toEqual(['cap','normal'])
 })
 it('preserves split weekly meetings and online locations',()=>{
  const row=(time:string)=>`<tr><td>${time}</td><td>TEST101.1<br>Örnek Ders<br>online<br>Örnek Hoca</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`
  const parsed=parseSchedule(`<table><tr><th>Saat</th><th>Pazartesi</th><th>Salı</th></tr>${row('08:30 - 10:15')}${row('13:30 - 14:15')}</table>`)
  expect(parsed.meetings).toHaveLength(2)
  expect(parsed.meetings[0]).toMatchObject({day:1,online:true,location:null,instructor:'Örnek Hoca'})
 })
 it('accepts an explicit empty attendance grid but rejects a changed or missing grid',()=>{
  expect(parseAttendance('<table id="grdDevamDurum_ctl00"><tr><td>Kayıt Bulunamadı</td></tr></table>').courses).toEqual([])
  expect(()=>parseAttendance('<table id="grdDevamDurum_ctl00"></table>')).toThrow('unexpected_page')
  expect(()=>parseGrades('<h1>Maintenance</h1>')).toThrow('unexpected_page')
  expect(trNumber('')).toBeNull();expect(trNumber('—')).toBeNull();expect(trNumber('3,50')).toBe(3.5)
 })
 it('extracts student Birim from Ogr0225 across table, Bootstrap, control ID and slash-hierarchy layouts while stripping national IDs',()=>{
  // 3-column colon table (`Birim | : | Value`) + national ID exclusion
  const tableHtml='<table><tr><td>T.C. Kimlik No</td><td>:</td><td>12345678901</td></tr><tr><td>Birim</td><td>:</td><td>Boğazlıyan Meslek Yüksekokulu / Bilgisayar Teknolojileri Bölümü / Bilgisayar Programcılığı</td></tr></table>'
  expect(parseStudentUnit(tableHtml)).toBe('Boğazlıyan Meslek Yüksekokulu / Bilgisayar Teknolojileri Bölümü / Bilgisayar Programcılığı')
  expect(JSON.stringify(parseStudentUnitCandidates(tableHtml))).not.toContain('12345678901')

  // Horizontal GridView table prioritizing primary program row ahead of ÇAP row
  const gridHtml='<table><tr><th>Öğrenci No</th><th>Birim</th><th>Kayıt Türü</th></tr><tr><td>101</td><td>Elektronik Teknolojisi Programı</td><td>Çift Anadal (ÇAP)</td></tr><tr><td>102</td><td>Büyük Veri Analistliği Programı</td><td>Normal</td></tr></table>'
  expect(parseStudentUnitCandidates(gridHtml)).toEqual(['Büyük Veri Analistliği Programı','Elektronik Teknolojisi Programı'])

  // Bootstrap div / label[for] / readonly input
  const bootstrapHtml='<div class="form-group"><label for="ctl00_txtBirim">Birim :</label><div><input id="ctl00_txtBirim" type="text" value="Gıda Teknolojisi Programı" readonly></div></div>'
  expect(parseStudentUnit(bootstrapHtml)).toBe('Gıda Teknolojisi Programı')

  // Control IDs ignoring sidebar nav chrome (`Ders Programı`) + inline `Birim:` and `/` hierarchy
  const idAndSlashHtml='<nav class="sidebar"><a id="lnkDersProgrami" href="/Ogrenci/Ogr0205">Ders Programı</a></nav><span id="ContentPlaceHolder1_lblBirim">Boğazlıyan Meslek Yüksekokulu</span><h4>Boğazlıyan Meslek Yüksekokulu / Mimari Restorasyon Programı</h4>'
  expect(parseStudentUnitCandidates(idAndSlashHtml)).toEqual([
   'Boğazlıyan Meslek Yüksekokulu',
   'Boğazlıyan Meslek Yüksekokulu / Mimari Restorasyon Programı'
  ])
 })
})
