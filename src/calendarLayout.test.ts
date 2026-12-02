import{describe,it,expect}from 'vitest'
import{calendarLayout,splitAcademicPeriod,minutes}from './calendarLayout'
describe('academic calendar layout',()=>{
 it('groups years independently from seasons',()=>{
  expect(splitAcademicPeriod('2026 - 2027 Güz')).toEqual({year:'2026–2027',season:'Güz'})
  expect(splitAcademicPeriod('2025–2026 Bahar')).toEqual({year:'2025–2026',season:'Bahar'})
 })
 it('places overlaps side by side and restores full width after the group ends',()=>{
  const result=calendarLayout([{start:'08:30',end:'10:15'},{start:'09:00',end:'11:00'},{start:'10:15',end:'10:45'},{start:'11:00',end:'12:00'}])
  expect(result.map(x=>[x.lane,x.lanes])).toEqual([[0,2],[1,2],[0,2],[0,1]])
  expect(result[0].end-result[0].start).toBe(105)
 })
 it('keeps back to back and split sessions separate',()=>{
  const source=[{start:'13:30',end:'14:15'},{start:'11:30',end:'12:15'},{start:'14:15',end:'15:00'}]
  const result=calendarLayout(source)
  expect(result.map(x=>x.meeting.start)).toEqual(['11:30','13:30','14:15'])
  expect(result.every(x=>x.lanes===1)).toBe(true)
  expect(source[0].start).toBe('13:30');expect(minutes('08:30')).toBe(510)
 })
})
