import { describe, expect, it } from 'vitest'
import type { ObsBundle } from './obs'
import { realSnapshot } from './realSnapshot'

describe('live OBS view mapping', () => {
  it('shows AB without inventing grade points and keeps named activities', () => {
    const data: ObsBundle = { grades: { capturedAt: '2026-12-13T00:00:00Z', terms: [{ label: '2026 - 2027 Güz', courses: [{code:'TEST102.1',name:'Örnek Ders',instructor:'',inTermScore:'84',activities:[{label:'VİZE',score:'80'},{label:'ÖDEV',score:'100'}],finalScore:null,successScore:null,letter:'AB - Devamsız'}] }] } }
    const result=realSnapshot(data)
    expect(result.grades[0]).toMatchObject({letter:'AB',points:null,midterm:80,activities:[{label:'VİZE',score:80},{label:'ÖDEV',score:100}]})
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
})
