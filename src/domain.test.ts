import { describe, expect, it } from 'vitest'
import { activityAverage, attendanceStatus, gpa, snapshotSchema } from './domain'
import { mockProvider } from './provider'

describe('academic data', () => {
  it('prefers the published course average and never treats a missing grade as zero', async () => {
    const grade=(await mockProvider.getSnapshot()).grades[0]
    const activities=[{label:'Quiz',score:100},{label:'Vize',score:80}]
    expect(activityAverage({...grade,activities,inTermScore:84})).toBe(84)
    expect(activityAverage({...grade,activities,inTermScore:0})).toBe(0)
    expect(activityAverage({...grade,activities})).toBe(90)
    expect(activityAverage({...grade,activities:[...activities,{label:'Ödev',score:null}]})).toBeNull()
  })
  it('validates the complete mock snapshot and keeps references intact', async () => {
    const snapshot = snapshotSchema.parse(await mockProvider.getSnapshot())
    const ids = new Set(snapshot.courses.map(c => c.id))
    const periodIds = new Set(snapshot.periods.map(p => p.id))
    expect(snapshot.hasCap).toBe(true)
    expect(snapshot.periods.some(p => p.isCap)).toBe(true)
    expect(snapshot.meetings.some(m => m.program === 'cap')).toBe(true)
    expect(snapshot.meetings.every(m => ids.has(m.courseId))).toBe(true)
    expect(snapshot.grades.every(g => ids.has(g.courseId) && periodIds.has(g.periodId))).toBe(true)
    expect(snapshot.attendance.every(a => ids.has(a.courseId))).toBe(true)
    expect(snapshot.exams.every(e => ids.has(e.courseId))).toBe(true)
  })
  it('weights GPA by course credit and ignores unpublished grades', () => {
    const courses = [
      {id:'a',code:'A',name:'A',instructor:'',credits:3,ects:3,color:'blue'},
      {id:'b',code:'B',name:'B',instructor:'',credits:1,ects:1,color:'blue'}
    ]
    const grades = [
      {courseId:'a',periodId:'p',score:80,letter:'AA',points:4,publishedAt:'2026-01-01'},
      {courseId:'b',periodId:'p',score:50,letter:'CC',points:2,publishedAt:'2026-01-01'},
      {courseId:'a',periodId:'future',score:null,letter:null,points:null,publishedAt:null}
    ]
    expect(gpa(grades,courses)).toBe(3.5)
  })
  it('classifies remaining attendance allowance', () => {
    const item = {courseId:'a',missed:0,allowed:8,total:30,records:[]}
    expect(attendanceStatus(item)).toBe('good')
    expect(attendanceStatus({...item,missed:5})).toBe('warning')
    expect(attendanceStatus({...item,missed:7})).toBe('danger')
  })
})
