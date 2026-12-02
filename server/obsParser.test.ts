import {describe,it,expect}from 'vitest'
import {parseGrades,parseTranscript,parseSchedule,parseAttendance,trNumber,formIdentity}from './obsParser'
describe('OBS HTML field mapping',()=>{
 it('reads the whitelisted student profile from div columns and excludes national identity',()=>{
  const html='<div class="row"><div><b>T.C. kimlik no. :</b></div><div>fixture-national-id</div></div><div class="row"><div><b>Öğrenci no:</b></div><div>DEMO-PRIVATE</div></div><div class="row"><div><b>Ad soyad:</b></div><div>Örnek Öğrenci</div></div><div class="row"><div><b>Program :</b></div><div>Örnek Program</div></div><div class="row"><div><b>Durum:</b></div><div>Aktif</div></div>'
  const result=formIdentity(html)
  expect(result.profile).toEqual({name:'Örnek Öğrenci',studentNo:'DEMO-PRIVATE',program:'Örnek Program',status:'Aktif'})
  expect(JSON.stringify(result)).not.toContain('fixture-national-id')
 })
 it('keeps year-internal marks separate from unpublished success marks',()=>{
  const parsed=parseGrades('<h2>2026 - 2027 Güz</h2><table><tr><th id="rptGrup_ctl00_thDersKodu">Kod</th></tr><tr><td id="rptGrup_ctl00_rptDers_ctl00_tdDersKodu">TEST101.1</td><td id="rptGrup_ctl00_rptDers_ctl00_tdDersAdi">Örnek Ders</td><td id="rptGrup_ctl00_rptDers_ctl00_tdYid">82</td><td id="rptGrup_ctl00_rptDers_ctl00_tdBn"></td></tr></table>')
  expect(parsed.terms[0].label).toBe('2026 - 2027 Güz')
  expect(parsed.terms[0].courses[0]).toMatchObject({inTermScore:'82',successScore:null,letter:null})
 })
 it('reads transcript credits, score and letter from different columns',()=>{
  const cells=['Zorunlu','2025 - 2026','Güz','TEST101','Örnek Ders','3,00 | 5,00','','','','4','20,00','91','AA','']
  const parsed=parseTranscript(`<table><tr><th id="rptTranskript_ctl00_thDersKoduHeader">Kod</th></tr><tr>${cells.map(x=>`<td>${x}</td>`).join('')}</tr></table>`)
  expect(parsed.terms[0].courses[0]).toMatchObject({credits:3,ects:5,score:91,letter:'AA'})
  expect(parsed.overallGpa).toBeNull()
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
})
