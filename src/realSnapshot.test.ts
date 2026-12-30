import { describe, expect, it } from 'vitest'
import type { ObsBundle } from './obs'
import { realSnapshot } from './realSnapshot'

describe('live OBS view mapping', () => {
  const label = '2026 - 2027 Güz'
  const course = (code:string, name=code, score='90') => ({
    code, name, instructor:'', inTermScore:null, successScore:score, letter:null
  })
  it('separates grades, course details and schedule membership for a double major', () => {
    const result=realSnapshot({
      grades:{capturedAt:'',terms:[
        {label,programKind:'cap',track:'Grafik',courses:[course('ART101'),course('ORT101','ÇAP dersi','70')]},
        {label,programKind:'normal',courses:[course('BPR101'),course('ORT101','Ana ders')]},
        {label:'2025 - 2026 Güz',programKind:'cap',courses:[course('OLD101')]}
      ]},
      schedule:{capturedAt:'',period:'2026-2027 Güz',profile:{name:'',program:'',studentNo:'',status:''},
        meetings:['ART101.1','BPR101','ORT101','OLD101','XYZ101'].map((code,i)=>({
          code,name:'',day:1,start:'09:00',end:'10:00',location:null,online:false,instructor:'',
          track:i===4?'Grafik':undefined
        }))}
    })
    expect(result.hasCap).toBe(true)
    expect(result.activePeriodId).toBe(label)
    expect(result.periods).toHaveLength(3)
    expect(result.meetings.map(m=>m.program)).toEqual(['cap','normal','shared','unknown','cap'])
    expect(result.meetings.every(m=>m.periodId===label)).toBe(true)
    const names=result.grades.map(g=>[result.courses.find(c=>c.id===g.courseId)?.name,g.score])
    expect(names).toContainEqual(['ÇAP dersi',70])
    expect(names).toContainEqual(['Ana ders',90])
  })
  it('does not interpret a minor or two named programs as a double major', () => {
    const result=realSnapshot({grades:{capturedAt:'',terms:[
      {label,track:'Program A',courses:[course('AAA101')]},
      {label,track:'Program B',courses:[course('BBB101')]},
      {label,programKind:'minor',track:'Grafik',courses:[course('ART101')]}
    ]}})
    expect(result.hasCap).toBe(false)
    expect(new Set(result.grades.map(g=>g.periodId)).size).toBe(3)
  })
  it('shows AB without inventing grade points and keeps named activities', () => {
    const data: ObsBundle = { grades: { capturedAt: '2026-12-13T00:00:00Z', terms: [{ label: '2026 - 2027 Güz', courses: [{code:'TEST102.1',name:'Örnek Ders',instructor:'',inTermScore:'84',activities:[{label:'VİZE',score:'80'},{label:'ÖDEV',score:'100'}],finalScore:null,successScore:null,letter:'AB - Devamsız'}] }] } }
    const result=realSnapshot(data)
    expect(result.grades[0]).toMatchObject({letter:'AB',points:null,midterm:80,inTermScore:84,activities:[{label:'VİZE',score:80},{label:'ÖDEV',score:100}]})
  })
  it('merges the transcript and grade record despite term spacing and group suffixes', () => {
    const data: ObsBundle = {
      transcript: {
        capturedAt: '2026-12-13T00:00:00Z', profile: { name: 'Örnek Öğrenci', studentNo: '42', program: 'Okul / Program / Önlisans', status: 'Aktif' }, overallGpa: 4,
        terms: [{ label: '2025 - 2026 Bahar', yano: 4, gano: 4, completedEcts: 30, courses: [{ code: 'BPR124', name: 'Ağ Temelleri', credits: 2, ects: 3, score: 91, letter: 'AA', category: 'Zorunlu', note: '' }] }],
      },
      grades: { capturedAt: '2026-12-13T00:00:00Z', terms: [{ label: '2025-2026 Bahar', courses: [{ code: 'BPR124.1', name: 'Ağ Temelleri', instructor: 'Örnek Hoca', inTermScore: '96', finalScore: '89', successScore: '91', letter: 'AA - Başarılı' }] }] },
      attendance: { capturedAt: '2026-12-13T00:00:00Z', period: '2025-2026 Bahar', courses: [{ code: 'BPR124.1', name: 'Ağ Temelleri', totalHours: 0, missedHours: 0, maxRate: 40, rate: 0 }] },
    }
    const result = realSnapshot(data)
    expect(result.periods).toHaveLength(1)
    expect(result.grades).toHaveLength(1)
    expect(result.grades[0]).toMatchObject({ courseId: 'BPR124', midterm: 96, final: 89, score: 91, letter: 'AA' })
    expect(result.courses[0]).toMatchObject({ credits: 2, ects: 3 })
    expect(result.attendance[0].courseId).toBe('BPR124')
    expect(result.attendanceUnknown).toBe(true)
    expect(result.student.school).toBe('Okul')
  })
  it('passes department announcements and unit fallback into the snapshot and defaults to empty announcements', () => {
    const withAnnouncements = realSnapshot({
      unit: 'Boğazlıyan Meslek Yüksekokulu / Bilgisayar Programcılığı',
      announcements: [
        {
          id: 'bozok-59890',
          title: '2026-2027 Güz Dönemi Final Sınav Tarihleri',
          body: 'Bilgisayar Programcılığı',
          date: '2026-12-15',
          important: true,
          url: 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyobtb/duyuru/final_2026_g%C3%BCz/59890',
        },
      ],
    })
    expect(withAnnouncements.student.program).toBe('Boğazlıyan Meslek Yüksekokulu / Bilgisayar Programcılığı')
    expect(withAnnouncements.student.school).toBe('Boğazlıyan Meslek Yüksekokulu')
    expect(withAnnouncements.announcements).toEqual([
      {
        id: 'bozok-59890',
        title: '2026-2027 Güz Dönemi Final Sınav Tarihleri',
        body: 'Bilgisayar Programcılığı',
        date: '2026-12-15',
        important: true,
        url: 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyobtb/duyuru/final_2026_g%C3%BCz/59890',
      },
    ])

    const emptyFallback = realSnapshot({})
    expect(emptyFallback.announcements).toEqual([])
  })
})
