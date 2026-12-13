import type { ObsBundle } from './obs'
import type { Snapshot } from './domain'

// The demo and OBS screens share one view model. Missing OBS fields stay empty.
export type RealSnapshot = Snapshot & { officialGpa: number | null; termGpas: Record<string, number | null> }
const periodKey = (label: string, track?: string) => track ? `${label} · ${track}` : label

export function realSnapshot(data: ObsBundle): RealSnapshot {
  const profile = data.transcript?.profile ?? data.schedule?.profile
  const labels = [...new Set([
    ...(data.grades?.terms.map(t => periodKey(t.label, t.track)) ?? []),
    ...(data.transcript?.terms.map(t => periodKey(t.label, t.track)) ?? []),
    ...(data.schedule?.period ? [data.schedule.period] : []),
    ...(data.attendance?.period ? [data.attendance.period] : []),
  ])]
  if (!labels.length) labels.push('Dönem belirtilmemiş')
  const currentLabel = data.schedule?.period || data.attendance?.period
  const activePeriodId = labels.find(label => label === currentLabel || label.startsWith(`${currentLabel} · `)) || labels[0]
  const periods = labels.map(label => ({ id: label, label, short: label }))
  const courseMap = new Map<string, Snapshot['courses'][number]>()
  const addCourse = (item: { code: string; name: string; instructor?: string; credits?: number | null; ects?: number | null }) => {
    const previous = courseMap.get(item.code)
    courseMap.set(item.code, {
      id: item.code, code: item.code, name: item.name || previous?.name || item.code,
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
    courseId: course.code, periodId: periodKey(term.label, term.track), score: course.score,
    letter: course.letter, points: course.letter ? point[course.letter.toUpperCase()] ?? null : null,
    publishedAt: null, midterm: null, final: null,
  })))
  data.grades?.terms.forEach(term => term.courses.forEach(course => {
    const id = periodKey(term.label, term.track)
    const existing = grades.find(g => g.courseId === course.code && g.periodId === id)
    const inTerm = course.inTermScore && /^\d+(?:[,.]\d+)?$/.test(course.inTermScore) ? Number(course.inTermScore.replace(',', '.')) : null
    const score = course.successScore && /^\d+(?:[,.]\d+)?$/.test(course.successScore) ? Number(course.successScore.replace(',', '.')) : null
    if (existing) {
      existing.midterm = inTerm
      if (score !== null) existing.score = score
      if (course.letter) { existing.letter = course.letter; existing.points = point[course.letter.toUpperCase()] ?? null }
    } else grades.push({ courseId: course.code, periodId: id, score,
      letter: course.letter, points: course.letter ? point[course.letter.toUpperCase()] ?? null : null,
      publishedAt: null, midterm: inTerm, final: null })
  }))

  const meetings: Snapshot['meetings'] = data.schedule?.meetings.map((m, i) => ({
    id: `${m.code}-${m.day}-${m.start}-${i}`, courseId: m.code, periodId: activePeriodId,
    day: m.day, start: m.start, end: m.end, location: m.location, mode: m.online ? 'online' : 'in-person',
  })) ?? []
  const attendance: Snapshot['attendance'] = data.attendance?.courses.map(c => ({
    courseId: c.code, missed: c.missedHours ?? 0, total: c.totalHours ?? 0,
    allowed: c.totalHours !== null && c.maxRate !== null ? Math.round(c.totalHours * c.maxRate / 100) : 0,
    records: [],
  })) ?? []
  const names = profile?.name || 'Öğrenci'
  return {
    student: { name: names, initials: names.split(' ').map(x => x[0]).slice(0, 2).join(''),
      studentNo: profile?.studentNo || '', program: profile?.program || '', school: '', level: '',
      status: profile?.status || '', admission: '' },
    periods, activePeriodId, courses: [...courseMap.values()], meetings, attendance, grades,
    exams: [], announcements: [], officialGpa: data.transcript?.overallGpa ?? null,
    termGpas: Object.fromEntries(data.transcript?.terms.map(t => [periodKey(t.label, t.track), t.yano]) ?? []),
  }
}
