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
  // Only an explicit double major identifies a second program. Another track can be a minor.
  type Program = { track?: string; programKind?: 'normal' | 'cap' | 'minor' }
  const trackName = (p: Program) => p.track?.trim().toLocaleLowerCase('tr-TR')
  const tagged = (p: Program) => p.programKind === 'cap' || /(?:^|[(])(?:çap|çift\s*ana\s*dal)(?:\s*[:–-]|[)]|$)/.test(trackName(p) ?? '')
  const capRecords = [...allTerms, ...(data.schedule?.meetings ?? [])].filter(tagged)
  const capNames = new Set(capRecords.map(trackName).filter(Boolean))
  const hasCap = capRecords.length > 0
  const isCap = (p: Program) => tagged(p) || (p.programKind !== 'minor' && !!p.track && capNames.has(trackName(p)))
  const otherTracks = new Map<string, Set<string>>()
  for (const term of allTerms) {
    if (!term.track || isCap(term) || term.programKind === 'minor') continue
    const semester = canonicalPeriod(term.label)
    if (!otherTracks.has(semester)) otherTracks.set(semester, new Set())
    otherTracks.get(semester)!.add(term.track)
  }
  const periodKey = (term: Program & { label: string }) => {
    const semester = canonicalPeriod(term.label)
    if (isCap(term)) return `${semester} · ÇAP`
    if (term.programKind === 'minor') return `${semester} · ${term.track || 'Yan dal'}`
    return term.track && (otherTracks.get(semester)?.size ?? 0) > 1 ? `${semester} · ${term.track}` : semester
  }
  const periodMap = new Map<string, Snapshot['periods'][number]>()
  const currentLabel = canonicalPeriod(data.schedule?.period || data.attendance?.period || allTerms[0]?.label || 'Dönem belirtilmemiş')
  for (const term of allTerms) {
    const id = periodKey(term)
    periodMap.set(id, { id, label: id, short: id, semester: canonicalPeriod(term.label), isCap: isCap(term) })
  }
  for (const label of [currentLabel, data.attendance?.period]) {
    if (!label) continue
    const id = canonicalPeriod(label)
    if (![...periodMap.values()].some(p=>p.semester===id && !p.isCap)) {
      periodMap.set(id, { id, label: id, short: id, semester: id })
    }
  }
  const periods = [...periodMap.values()]
  const activePeriodId = periodMap.get(currentLabel)?.id ?? periods.find(p=>p.semester===currentLabel && !p.isCap)!.id
  const courseKey = (code:string, cap:boolean) => cap ? `cap:${canonicalCode(code)}` : canonicalCode(code)
  const courseMap = new Map<string, Snapshot['courses'][number]>()
  const addCourse = (item: { code: string; name: string; instructor?: string; credits?: number | null; ects?: number | null }, cap=false) => {
    const code = canonicalCode(item.code)
    const id = courseKey(code, cap)
    const previous = courseMap.get(id)
    courseMap.set(id, {
      id, code, name: item.name || previous?.name || code,
      instructor: item.instructor || previous?.instructor || '',
      credits: item.credits ?? previous?.credits ?? 0,
      ects: item.ects ?? previous?.ects ?? 0,
      color: cap ? 'violet' : 'blue',
    })
  }
  const normalCodes = new Set<string>(), capCodes = new Set<string>()
  for (const term of [...(data.transcript?.terms ?? []), ...(data.grades?.terms ?? [])]) {
    const cap = isCap(term)
    for (const course of term.courses) {
      addCourse(course, cap)
      if (canonicalPeriod(term.label) === currentLabel) (cap ? capCodes : normalCodes).add(canonicalCode(course.code))
    }
  }

  const point: Record<string, number> = { AA: 4, BA: 3.5, BB: 3, CB: 2.5, CC: 2, DC: 1.5, DD: 1, FD: .5, FF: 0 }
  const grades: Snapshot['grades'] = []
  data.transcript?.terms.forEach(term => term.courses.forEach(course => grades.push({
    courseId: courseKey(course.code, isCap(term)), periodId: periodKey(term), score: course.score,
    letter: cleanLetter(course.letter), points: cleanLetter(course.letter) ? point[cleanLetter(course.letter)!] ?? null : null,
    publishedAt: null, midterm: null, final: null,
  })))
  data.grades?.terms.forEach(term => term.courses.forEach(course => {
    const id = periodKey(term)
    const code = courseKey(course.code, isCap(term))
    const existing = grades.find(g => g.courseId === code && g.periodId === id)
    const activities=course.activities?.map(a=>({label:a.label,score:number(a.score)})) ?? []
    const vize=activities.find(a=>/ara\s*sınav|vize/.test(a.label.toLocaleLowerCase('tr-TR')))
    const inTermScore = number(course.inTermScore)
    const inTerm = vize ? vize.score : inTermScore
    const final = number(course.finalScore)
    const score = number(course.successScore)
    const letter = cleanLetter(course.letter)
    if (existing) {
      existing.inTermScore = inTermScore
      existing.midterm = inTerm
      existing.activities = activities
      existing.final = final
      if (score !== null) existing.score = score
      if (letter) { existing.letter = letter; existing.points = point[letter] ?? null }
    } else grades.push({ courseId: code, periodId: id, score,
      letter, points: letter ? point[letter] ?? null : null,
      publishedAt: null, midterm: inTerm, inTermScore, activities, final })
  }))

  function meetingProgram(m: Program & { code: string }): NonNullable<Snapshot['meetings'][number]['program']> {
    if (isCap(m)) return 'cap'
    if (!hasCap || m.programKind === 'normal') return 'normal'
    const code = canonicalCode(m.code)
    if (capCodes.has(code)) return normalCodes.has(code) ? 'shared' : 'cap'
    return normalCodes.has(code) ? 'normal' : 'unknown'
  }
  const meetings: Snapshot['meetings'] = data.schedule?.meetings.map((m, i) => {
    const program = meetingProgram(m)
    addCourse(m, program === 'cap')
    return {
      id: `${m.code}-${m.day}-${m.start}-${i}`, courseId: courseKey(m.code, program === 'cap'), periodId: activePeriodId, program,
      day: m.day, start: m.start, end: m.end, location: m.location, mode: m.online ? 'online' : 'in-person',
    }
  }) ?? []
  const attendanceCourses = data.attendance?.courses.length ? data.attendance.courses : data.schedule?.meetings ?? []
  attendanceCourses.forEach(c => { if (!courseMap.has(canonicalCode(c.code))) addCourse(c) })
  const attendance: Snapshot['attendance'] = [...new Map(attendanceCourses.map(c => [canonicalCode(c.code), c])).values()].map(c => ({
    courseId: canonicalCode(c.code), missed: 'missedHours' in c ? c.missedHours ?? 0 : 0,
    total: 'totalHours' in c ? c.totalHours ?? 0 : 0,
    allowed: 'totalHours' in c && 'maxRate' in c && c.totalHours !== null && c.maxRate !== null ? Math.round(c.totalHours * c.maxRate / 100) : 0,
    records: [],
  }))
  const names = profile?.name || 'Öğrenci'
  return {
    student: { name: names, initials: names.split(' ').map(x => x[0]).slice(0, 2).join(''),
      studentNo: profile?.studentNo || '', program: profile?.program || data.unit || '', school: profile?.school || profile?.program.split('/')[0]?.trim() || (data.unit?.includes('/') ? data.unit.split('/')[0]?.trim() : '') || '', level: profile?.level || profile?.program.split('/').at(-1)?.trim() || '',
      status: profile?.status || '', admission: profile?.admission || '' },
    hasCap, periods, activePeriodId, courses: [...courseMap.values()], meetings, attendance, grades,
    exams: [], announcements: data.announcements ?? [], officialGpa: data.transcript?.overallGpa ?? null,
    termGpas: Object.fromEntries(data.transcript?.terms.map(t => [periodKey(t), t.yano]) ?? []),
    officialEarned: data.transcript?.terms.filter(t=>!isCap(t)).at(-1)?.completedEcts ?? null,
    attendanceUnknown: !data.attendance?.courses.some(c => (c.totalHours ?? 0) > 0),
  }
}
