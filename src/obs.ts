import { z } from 'zod'

const profile = z.object({ name: z.string(), studentNo: z.string(), program: z.string(), status: z.string(), school: z.string().optional(), level: z.string().optional(), admission: z.string().optional() })
const course = z.object({ code: z.string(), name: z.string() })
const programFields = { track: z.string().optional(), programKind: z.enum(['normal','cap','minor']).optional() }
const grades = z.object({ capturedAt: z.string(), terms: z.array(z.object({ label: z.string(), ...programFields, courses: z.array(course.extend({ instructor: z.string(), inTermScore: z.string().nullable(), activities: z.array(z.object({ label: z.string(), score: z.string().nullable() })).optional(), finalScore: z.string().nullable().optional(), successScore: z.string().nullable(), letter: z.string().nullable() })) })) })
const transcript = z.object({ capturedAt: z.string(), profile, overallGpa: z.number().nullable(), terms: z.array(z.object({ label: z.string(), ...programFields, yano: z.number().nullable(), gano: z.number().nullable(), completedEcts: z.number().nullable(), courses: z.array(course.extend({ credits: z.number().nullable(), ects: z.number().nullable(), score: z.number().nullable(), letter: z.string().nullable(), category: z.string(), note: z.string() })) })) })
const schedule = z.object({ capturedAt: z.string(), period: z.string(), profile, meetings: z.array(course.extend({ ...programFields, day: z.number().min(1).max(7), start: z.string(), end: z.string(), location: z.string().nullable(), online: z.boolean(), instructor: z.string() })) })
const attendance = z.object({ capturedAt: z.string(), period: z.string(), courses: z.array(course.extend({ totalHours: z.number().nullable(), missedHours: z.number().nullable(), maxRate: z.number().nullable(), rate: z.number().nullable() })) })
const announcement = z.object({ id: z.string(), title: z.string(), body: z.string(), date: z.string(), important: z.boolean(), url: z.string().optional() })

export const bundleSchema = z.object({ grades: grades.optional(), transcript: transcript.optional(), schedule: schedule.optional(), attendance: attendance.optional(), unit: z.string().optional(), announcements: z.array(announcement).optional() })
export type ObsBundle = z.infer<typeof bundleSchema>
export type ObsAnnouncement = z.infer<typeof announcement>
