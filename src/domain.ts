import { z } from 'zod'

export const periodSchema = z.object({ id: z.string(), label: z.string(), short: z.string(), semester: z.string().optional(), isCap: z.boolean().optional() })
export const courseSchema = z.object({ id: z.string(), code: z.string(), name: z.string(), instructor: z.string(), credits: z.number(), ects: z.number(), color: z.string() })
export const meetingSchema = z.object({ program: z.enum(['normal','cap','shared','unknown']).optional(), id: z.string(), courseId: z.string(), periodId: z.string().optional(), day: z.number().min(1).max(7), start: z.string(), end: z.string(), location: z.string().nullable(), mode: z.enum(['in-person','online']) })
export const attendanceSchema = z.object({ courseId: z.string(), missed: z.number().min(0), allowed: z.number().min(0), total: z.number().min(0), records: z.array(z.object({ date: z.string(), hours: z.number(), note: z.string() })) })
export const gradeSchema = z.object({ courseId: z.string(), periodId: z.string(), score: z.number().min(0).max(100).nullable(), letter: z.string().nullable(), points: z.number().min(0).max(4).nullable(), publishedAt: z.string().nullable(), inTermScore: z.number().min(0).max(100).nullable().optional(), midterm: z.number().min(0).max(100).nullable().optional(), activities: z.array(z.object({ label: z.string(), score: z.number().min(0).max(100).nullable() })).optional(), final: z.number().min(0).max(100).nullable().optional() })
export const examSchema = z.object({ id: z.string(), courseId: z.string(), periodId: z.string().optional(), title: z.string(), date: z.string(), start: z.string(), end: z.string(), location: z.string().nullable() })
export const announcementSchema = z.object({ id: z.string(), title: z.string(), body: z.string(), date: z.string(), important: z.boolean(), url: z.string().optional() })
export const snapshotSchema = z.object({
  student: z.object({ name: z.string(), initials: z.string(), studentNo: z.string(), program: z.string(), school: z.string(), level: z.string(), status: z.string(), admission: z.string() }),
  hasCap: z.boolean().optional(), periods: z.array(periodSchema), activePeriodId: z.string(), courses: z.array(courseSchema), meetings: z.array(meetingSchema), attendance: z.array(attendanceSchema), grades: z.array(gradeSchema), exams: z.array(examSchema),
  announcements: z.array(announcementSchema)
})
export type Snapshot = z.infer<typeof snapshotSchema>
export type Course = z.infer<typeof courseSchema>
export type Meeting = z.infer<typeof meetingSchema>
export type Attendance = z.infer<typeof attendanceSchema>
export interface AcademicProvider { getSnapshot(): Promise<Snapshot> }

export function activityAverage(grade: Snapshot['grades'][number]) {
  if (grade.inTermScore != null) return grade.inTermScore
  const activities = grade.activities ?? []
  if (!activities.length || activities.some(item => item.score == null)) return null
  return activities.reduce((sum, item) => sum + (item.score ?? 0), 0) / activities.length
}

export function gpa(grades: Snapshot['grades'], courses: Course[]): number | null {
  const scored = grades.filter(g => g.points !== null)
  const credits = scored.reduce((sum, grade) => sum + (courses.find(course => course.id === grade.courseId)?.credits ?? 0), 0)
  if (!credits) return null
  return scored.reduce((sum, grade) => sum + (grade.points ?? 0) * (courses.find(course => course.id === grade.courseId)?.credits ?? 0), 0) / credits
}
export function attendanceStatus(item: Attendance): 'good' | 'warning' | 'danger' {
  const remaining = item.allowed - item.missed
  return remaining <= 1 ? 'danger' : remaining <= 3 ? 'warning' : 'good'
}
export function courseFor(snapshot: Snapshot, id: string): Course | undefined { return snapshot.courses.find(course => course.id === id) }
