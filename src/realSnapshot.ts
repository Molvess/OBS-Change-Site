import type { ObsBundle } from './obs'
import type { Snapshot } from './domain'

// The demo and OBS screens share one view model. Missing OBS fields stay empty.
export type RealSnapshot = Snapshot & { officialGpa: number | null; termGpas: Record<string, number | null>; officialEarned: number | null; attendanceUnknown: boolean }
const canonicalPeriod = (label: string) => label.replace(/\s*[-–]\s*/g, ' - ').replace(/\s+/g, ' ').trim()
const canonicalCode = (code: string) => code.replace(/\.\d+$/, '').trim().toLocaleUpperCase('tr-TR')
const cleanLetter = (value: string | null) => value?.match(/^(AA|AB|BA|BB|CB|CC|DC|DD|FD|FF)\b/i)?.[1].toUpperCase() ?? null
const number = (value: string | null | undefined) => value && /^\d+(?:[,.]\d+)?$/.test(value) ? Number(value.replace(',', '.')) : null

export function realSnapshot(data: ObsBundle): RealSnapshot {
  const profile = data.transcript?.profile ?? data.schedule?.profile
  const allTerms = [...(data.grades?.terms ?? []), ...(data.transcript?.terms ?? [])]
  const tracks = new Map<string, Set<string>>()
  allTerms.forEach(t => { const label = canonicalPeriod(t.label); if (!tracks.has(label)) tracks.set(label, new Set()); if(t.track) tracks.get(label)!.add(t.track) })
  const periodKey = (label: string, track?: string) => { const normalized = canonicalPeriod(label); return (tracks.get(normalized)?.size ?? 0) > 1 && track ? `${normalized} · ${track}` : normalized }
  const labels = [...new Set([
    ...allTerms.map(t => periodKey(t.label, t.track)),
    ...(data.schedule?.period ? [periodKey(data.schedule.period)] : []),
    ...(data.attendance?.period ? [periodKey(data.attendance.period)] : []),
  ])]
  if (!labels.length) labels.push('Dönem belirtilmemiş')
  const currentLabel = canonicalPeriod(data.schedule?.period || data.attendance?.period || '')
  const activePeriodId = labels.find(label => label === currentLabel || label.startsWith(`${currentLabel} · `)) || labels[0]
  const periods = labels.map(label => ({ id: label, label, short: label }))
  const courseMap = new Map<string, Snapshot['courses'][number]>()
  const addCourse = (item: { code: string; name: string; instructor?: string; credits?: number | null; ects?: number | null }) => {
    const code = canonicalCode(item.code)
    const previous = courseMap.get(code)
    courseMap.set(code, {
      id: code, code, name: item.name || previous?.name || code,
      instructor: item.instructor || previous?.instructor || '',
      credits: item.credits ?? previous?.credits ?? 0,
      ects: item.ects ?? previous?.ects ?? 0,
      color: previous?.color || 'blue',
    })
  }
  data.transcript?.terms.forEach(t => t.courses.forEach(addCourse))
  data.grades?.terms.forEach(t => t.courses.forEach(addCourse))
  data.schedule?.meetings.forEach(addCourse)
  data.attendance?.courses.forEach(addCourse)

  const point: Record<string, number> = { AA: 4, BA: 3.5, BB: 3, CB: 2.5, CC: 2, DC: 1.5, DD: 1, FD: .5, FF: 0 }
  const grades: Snapshot['grades'] = []
  data.transcript?.terms.forEach(term => term.courses.forEach(course => grades.push({
    courseId: canonicalCode(course.code), periodId: periodKey(term.label, term.track), score: course.score,
    letter: cleanLetter(course.letter), points: cleanLetter(course.letter) ? point[cleanLetter(course.letter)!] ?? null : null,
    publishedAt: null, midterm: null, final: null,
  })))
  data.grades?.terms.forEach(term => term.courses.forEach(course => {
    const id = periodKey(term.label, term.track)
    const code = canonicalCode(course.code)
    const existing = grades.find(g => g.courseId === code && g.periodId === id)
    const activities=course.activities?.map(a=>({label:a.label,score:number(a.score)})) ?? []
    const vize=activities.find(a=>/ara\s*sınav|vize/.test(a.label.toLocaleLowerCase('tr-TR')))
    const inTerm = vize ? vize.score : number(course.inTermScore)
    const final = number(course.finalScore)
    const score = number(course.successScore)
    const letter = cleanLetter(course.letter)
    if (existing) {
      existing.midterm = inTerm
      existing.activities = activities
      existing.final = final
      if (score !== null) existing.score = score
      if (letter) { existing.letter = letter; existing.points = point[letter] ?? null }
    } else grades.push({ courseId: code, periodId: id, score,
      letter, points: letter ? point[letter] ?? null : null,
      publishedAt: null, midterm: inTerm, activities, final })
  }))

  const meetings: Snapshot['meetings'] = data.schedule?.meetings.map((m, i) => ({
    id: `${m.code}-${m.day}-${m.start}-${i}`, courseId: canonicalCode(m.code), periodId: activePeriodId,
    day: m.day, start: m.start, end: m.end, location: m.location, mode: m.online ? 'online' : 'in-person',
  })) ?? []
  const attendanceCourses = data.attendance?.courses.length ? data.attendance.courses : data.schedule?.meetings ?? []
  const attendance: Snapshot['attendance'] = [...new Map(attendanceCourses.map(c => [canonicalCode(c.code), c])).values()].map(c => ({
    courseId: canonicalCode(c.code), missed: 'missedHours' in c ? c.missedHours ?? 0 : 0,
    total: 'totalHours' in c ? c.totalHours ?? 0 : 0,
    allowed: 'totalHours' in c && 'maxRate' in c && c.totalHours !== null && c.maxRate !== null ? Math.round(c.totalHours * c.maxRate / 100) : 0,
    records: [],
  }))
  const names = profile?.name || 'Öğrenci'
  return {
    student: { name: names, initials: names.split(' ').map(x => x[0]).slice(0, 2).join(''),
      studentNo: profile?.studentNo || '', program: profile?.program || '', school: profile?.school || profile?.program.split('/')[0]?.trim() || '', level: profile?.level || profile?.program.split('/').at(-1)?.trim() || '',
      status: profile?.status || '', admission: profile?.admission || '' },
    periods, activePeriodId, courses: [...courseMap.values()], meetings, attendance, grades,
    exams: [], announcements: [], officialGpa: data.transcript?.overallGpa ?? null,
    termGpas: Object.fromEntries(data.transcript?.terms.map(t => [periodKey(t.label, t.track), t.yano]) ?? []),
    officialEarned: data.transcript?.terms.at(-1)?.completedEcts ?? null,
    attendanceUnknown: !data.attendance?.courses.some(c => (c.totalHours ?? 0) > 0),
  }
}
