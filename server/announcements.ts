import { createHash } from 'node:crypto'
import { load } from 'cheerio/slim'
import type { ObsAnnouncement } from '../src/obs'

export const BOZOK_ORIGIN = 'https://bozok.edu.tr'

export const DEPARTMENT_ANNOUNCEMENT_URLS: Record<string, string> = {
  'Bilgisayar Programcılığı': 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyobtb/duyurular',
  'BİLGİSAYAR PROGRAMCILIĞI (UZAKTAN ÖĞRETİM)': 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyobtb/duyurular',
  'Elektronik Teknolojisi Programı': 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyoevob/duyurular',
  'Gıda Teknolojisi Programı': 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyogib/duyurular',
  'Büyük Veri Analistliği Programı': 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyoisb/duyurular',
  'Mimari Restorasyon Programı': 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyomvspb/duyurular',
  'Ormancılık ve Orman Ürünleri Programı': 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyoob/duyurular',
  'Laborant ve Veteriner Sağlık Programı': 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyovb/duyurular',
}

const DISPLAY_LABELS: Record<string, string> = {
  'Bilgisayar Programcılığı': 'Bilgisayar Programcılığı',
  'BİLGİSAYAR PROGRAMCILIĞI (UZAKTAN ÖĞRETİM)': 'Bilgisayar Programcılığı (Uzaktan Öğretim)',
  'Elektronik Teknolojisi Programı': 'Elektronik Teknolojisi Programı',
  'Gıda Teknolojisi Programı': 'Gıda Teknolojisi Programı',
  'Büyük Veri Analistliği Programı': 'Büyük Veri Analistliği Programı',
  'Mimari Restorasyon Programı': 'Mimari Restorasyon Programı',
  'Ormancılık ve Orman Ürünleri Programı': 'Ormancılık ve Orman Ürünleri Programı',
  'Laborant ve Veteriner Sağlık Programı': 'Laborant ve Veteriner Sağlık Programı',
}

export const ALLOWED_ANNOUNCEMENT_URLS = new Set(Object.values(DEPARTMENT_ANNOUNCEMENT_URLS))

const clean = (value: string | undefined) => (value || '').replace(/\s+/g, ' ').trim()

export function normTr(value: string): string {
  return value
    .normalize('NFC')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLocaleLowerCase('tr-TR')
    .replace(/\u0307/g, '')
    .replace(/[’'`´]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const stripProgramSuffix = (value: string) =>
  value
    .replace(/\s*\((?:normal\s*öğretim|örgün(?:\s*öğretim)?|ikinci\s*öğretim|[12]\.\s*öğretim|n\.?\s*ö\.?|i\.?\s*ö\.?|ön\s*lisans|önlisans)\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s+(?:programı|programi|program|pr\.?)$/i, '')
    .trim()

type DepartmentRule = {
  key: string
  url: string
  displayLabel: string
  normKey: string
  baseKey: string
  aliases: string[]
  requiresUzaktan: boolean
}

const EXTRA_ALIASES: Record<string, string[]> = {
  'Laborant ve Veteriner Sağlık Programı': ['laborant ve veteriner sağlığı', 'laborant ve veteriner sağlığı programı'],
}

const DEPARTMENT_RULES: DepartmentRule[] = Object.entries(DEPARTMENT_ANNOUNCEMENT_URLS)
  .map(([key, url]) => {
    const normKey = normTr(key)
    const requiresUzaktan = normKey.includes('uzaktan')
    const withoutUzaktan = normKey.replace(/\s*\(\s*uzaktan\s*öğretim\s*\)\s*/g, ' ').replace(/\s*uzaktan\s*öğretim\s*/g, ' ').replace(/\s+/g, ' ').trim()
    const baseKey = stripProgramSuffix(requiresUzaktan ? withoutUzaktan : normKey)
    const aliases = (EXTRA_ALIASES[key] ?? []).map(normTr)
    return {
      key,
      url,
      displayLabel: DISPLAY_LABELS[key] ?? key,
      normKey,
      baseKey,
      aliases,
      requiresUzaktan,
    }
  })
  .sort((a, b) => Number(b.requiresUzaktan) - Number(a.requiresUzaktan) || b.normKey.length - a.normKey.length)

export type ResolvedDepartment = {
  key: string
  url: string
  displayLabel: string
  matchedCandidate: string
}

const UZAKTAN_PATTERN = /(?:^|[^a-z0-9çğıöşü])uzaktan\s*(?:öğretim|eğitim)(?:$|[^a-z0-9çğıöşü])|\(\s*uzaktan\s*\)/

function matchSingleSegment(rawSegment: string): DepartmentRule | undefined {
  // Strip trailing ÇAP / Yan Dal annotations attached to a primary program summary
  const withoutCap = rawSegment.replace(/\s*\(\s*(?:çap|ç\.?\s*a\.?\s*p\.?|ç[iİ]ft\s*ana\s*dal|yap|yan\s*dal)\s*[:–-][^)]*\)\s*$/i, '')
  const norm = normTr(withoutCap)
    .replace(/^(?:kayıtlı\s+olduğu\s+)?(?:birim(?:i)?|program(?:ı)?|bölüm(?:ü)?|anadal|ana\s*dal)\s*[:–-]\s*/, '')
    .trim()
  if (!norm) return undefined
  const hasUzaktan = UZAKTAN_PATTERN.test(norm)
  const stripped = stripProgramSuffix(
    hasUzaktan
      ? norm.replace(/\s*\(\s*uzaktan\s*(?:öğretim|eğitim)?\s*\)\s*/g, ' ').replace(/\s*uzaktan\s*(?:öğretim|eğitim)\s*/g, ' ')
      : norm,
  )

  for (const rule of DEPARTMENT_RULES) {
    if (rule.requiresUzaktan !== hasUzaktan) continue
    if (norm === rule.normKey || stripped === rule.baseKey) return rule
    if (rule.aliases.some(alias => norm === alias || stripped === stripProgramSuffix(alias))) return rule
  }
  return undefined
}

function matchCandidateString(candidate: string): DepartmentRule | undefined {
  const direct = matchSingleSegment(candidate)
  if (direct) return direct

  if (candidate.includes('/')) {
    const parts = candidate.split('/').map(part => part.trim()).filter(Boolean)
    // Check right-to-left because Proliz hierarchies place Program after Okul / Bölüm
    for (let i = parts.length - 1; i >= 0; i--) {
      const hit = matchSingleSegment(parts[i]!)
      if (hit) return hit
    }
  }

  // Phrase match fallback inside compound strings
  const withoutCap = candidate.replace(/\(\s*(?:çap|ç\.?\s*a\.?\s*p\.?|ç[iİ]ft\s*ana\s*dal|yap|yan\s*dal)\s*[:–-][^)]*\)/gi, ' ')
  const norm = normTr(withoutCap)
  if (!norm) return undefined
  const hasUzaktan = UZAKTAN_PATTERN.test(norm)
  for (const rule of DEPARTMENT_RULES) {
    if (rule.requiresUzaktan && !hasUzaktan) continue
    if (!rule.requiresUzaktan && hasUzaktan && rule.baseKey === 'bilgisayar programcılığı') continue
    const needles = [rule.normKey, rule.baseKey, ...rule.aliases]
    for (const needle of needles) {
      if (!needle) continue
      const idx = norm.indexOf(needle)
      if (idx === -1) continue
      const before = idx === 0 ? ' ' : norm[idx - 1]!
      const after = idx + needle.length >= norm.length ? ' ' : norm[idx + needle.length]!
      if (!/[a-z0-9çğıöşü]/i.test(before) && !/[a-z0-9çğıöşü]/i.test(after)) return rule
    }
  }
  return undefined
}

export function resolveDepartment(candidates: ReadonlyArray<string | null | undefined>): ResolvedDepartment | null {
  for (const raw of candidates) {
    const cleaned = clean(raw ?? undefined)
    if (!cleaned) continue
    const rule = matchCandidateString(cleaned)
    if (rule) {
      return {
        key: rule.key,
        url: rule.url,
        displayLabel: rule.displayLabel,
        matchedCandidate: cleaned,
      }
    }
  }
  return null
}

const TR_MONTHS: Record<string, number> = {
  ocak: 1,
  şubat: 2,
  subat: 2,
  mart: 3,
  nisan: 4,
  mayıs: 5,
  mayis: 5,
  haziran: 6,
  temmuz: 7,
  ağustos: 8,
  agustos: 8,
  eylül: 9,
  eylul: 9,
  ekim: 10,
  kasım: 11,
  kasim: 11,
  aralık: 12,
  aralik: 12,
}

function validIsoDate(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null
  const utc = new Date(Date.UTC(year, month - 1, day))
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) return null
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  return Number.isNaN(new Date(`${iso}T12:00:00`).getTime()) ? null : iso
}

export function normalizeAnnouncementDate(raw: string | undefined): string | null {
  const text = clean(raw)
  if (!text) return null

  const dmy = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/)
  if (dmy) return validIsoDate(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]))

  const ymd = text.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:[T\s]\d{1,2}:\d{2}.*)?$/)
  if (ymd) return validIsoDate(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]))

  const named = normTr(text).match(/^(\d{1,2})\s+([a-zçğıöşü]+)\s+(\d{4})$/)
  if (named) {
    const month = TR_MONTHS[named[2]!]
    if (month) return validIsoDate(Number(named[3]), month, Number(named[1]))
  }
  return null
}

export function sanitizeBozokUrl(href: string | undefined, baseUrl: string): string | undefined {
  const trimmed = clean(href)
  if (!trimmed || trimmed.startsWith('#') || /^(?:javascript|mailto|tel|data|vbscript):/i.test(trimmed)) return undefined
  try {
    const target = new URL(trimmed, baseUrl)
    if (target.protocol === 'http:' && (target.hostname === 'bozok.edu.tr' || target.hostname.endsWith('.bozok.edu.tr')) && !target.port) {
      target.protocol = 'https:'
    }
    if (target.protocol !== 'https:') return undefined
    if (target.hostname !== 'bozok.edu.tr' && !target.hostname.endsWith('.bozok.edu.tr')) return undefined
    if (target.username || target.password) return undefined
    return target.href
  } catch {
    return undefined
  }
}

const IMPORTANT_PATTERN =
  /(?:^|[^a-z0-9çğıöşü])(?:sınav|sinav|final|vize|ara\s*sınav|bütünleme|butunleme|mazeret|tek\s*ders|muafiyet|dikkat|önemli|onemli|acil|ders\s*program|kayıt|kayit|telafi|staj)|(?:^|[^a-z0-9çğıöşü])ime(?:$|[^a-z0-9çğıöşü])/

export function isImportantAnnouncement(title: string): boolean {
  return IMPORTANT_PATTERN.test(normTr(title))
}

type RawAnnouncementItem = {
  id: string
  title: string
  excerpt: string
  date: string
  important: boolean
  url?: string
}

type ParsedDepartmentPage = {
  pageHeading: string
  items: RawAnnouncementItem[]
}

function makeAnnouncementId(url: string | undefined, pageUrl: string, date: string, title: string): string {
  if (url) {
    try {
      const idMatch = new URL(url).pathname.match(/\/(\d+)\/?$/)
      if (idMatch) return `bozok-${idMatch[1]}`
    } catch {
      // fall through to deterministic hash
    }
  }
  const digest = createHash('sha256').update(`${pageUrl}|${date}|${title}`).digest('hex').slice(0, 12)
  return `bozok-${digest}`
}

function parseDepartmentPage(html: string, pageUrl: string, limit: number): ParsedDepartmentPage {
  const $ = load(html)
  $('script,style').remove()
  const pageHeading = clean($('#lblbaslik, [id$="_lblbaslik"], [id$="lblbaslik"]').first().text())

  let table = $('#ContentPlaceHolder1_grdduyurular, [id$="_grdduyurular"]').first()
  if (!table.length) {
    table = $('.col-md-9 table, main table, table.table')
      .filter((_, el) => !$(el).closest('.cssPager').length && $(el).find('tr').length > 0)
      .first()
  }

  const items: RawAnnouncementItem[] = []
  const seen = new Set<string>()
  const pushItem = (date: string, title: string, url: string | undefined, excerpt = '') => {
    if (!title || items.length >= limit) return
    const id = makeAnnouncementId(url, pageUrl, date, title)
    const dedupeKey = url || `${date}|${title}`
    if (seen.has(id) || seen.has(dedupeKey)) return
    seen.add(id)
    seen.add(dedupeKey)
    items.push({
      id,
      title,
      excerpt,
      date,
      important: isImportantAnnouncement(title),
      ...(url ? { url } : {}),
    })
  }

  if (table.length) {
    const rows = table.children('tbody').addBack().children('tr').not('.cssPager').toArray()
    for (const row of rows) {
      if (items.length >= limit) break
      const tr = $(row)
      if (tr.hasClass('cssPager') || tr.children('th').length > 0) continue
      const cells = tr.children('td').toArray()
      if (cells.length < 2) continue
      const rawDate = clean($(cells[0]).find('[id*="lbltarih" i]').first().text()) || clean($(cells[0]).text())
      const date = normalizeAnnouncementDate(rawDate)
      if (!date) continue

      const contentCell = $(cells[1])
      const anchor = contentCell
        .find('a[href]')
        .filter((_, el) => !/^(?:javascript|#)/i.test(clean($(el).attr('href'))))
        .first()
      const title = clean(anchor.length ? anchor.text() : contentCell.text())
      if (!title) continue
      const url = anchor.length ? sanitizeBozokUrl(anchor.attr('href'), pageUrl) : undefined

      let excerpt = ''
      if (anchor.length) {
        const clone = contentCell.clone()
        clone.find('a').first().remove()
        const rest = clean(clone.text())
        if (rest && rest !== title) excerpt = rest.slice(0, 200)
      }
      pushItem(date, title, url, excerpt)
    }
  }

  // Fallback for card/accordion-based Bozok department announcement templates
  if (!items.length) {
    $('.col-md-9 a[href*="/duyuru/"], #accordion a[href*="/duyuru/"]').each((_, el) => {
      if (items.length >= limit) return
      const anchor = $(el)
      const title = clean(anchor.text())
      if (!title) return
      const url = sanitizeBozokUrl(anchor.attr('href'), pageUrl)
      const containerText = clean(anchor.closest('tr,li,.card,.panel,div').text())
      const dateToken = containerText.match(/\b(\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{4}-\d{2}-\d{2})\b/)?.[1]
      const date = normalizeAnnouncementDate(dateToken)
      if (!date) return
      pushItem(date, title, url)
    })
  }

  return { pageHeading, items }
}

export function parseDepartmentAnnouncements(
  html: string,
  pageUrl: string,
  departmentLabel?: string,
  limit = 8,
): ObsAnnouncement[] {
  const parsed = parseDepartmentPage(html, pageUrl, limit)
  const fallbackBody = clean(departmentLabel) || parsed.pageHeading || 'Bölüm duyurusu'
  return parsed.items.map(item => ({
    id: item.id,
    title: item.title,
    body: item.excerpt || fallbackBody,
    date: item.date,
    important: item.important,
    ...(item.url ? { url: item.url } : {}),
  }))
}

export type AnnouncementServiceOptions = {
  transport?: typeof fetch
  ttlMs?: number
  timeoutMs?: number
  limit?: number
  now?: () => number
}

export type AnnouncementService = {
  forDepartment(department: Pick<ResolvedDepartment, 'url' | 'displayLabel'>): Promise<ObsAnnouncement[]>
  clearCache(): void
}

async function fetchBozokHtml(url: string, transport: typeof fetch, timeoutMs: number): Promise<string> {
  if (!ALLOWED_ANNOUNCEMENT_URLS.has(url)) throw new Error('disallowed_announcement_url')
  const parsedUrl = new URL(url)
  if (parsedUrl.origin !== BOZOK_ORIGIN) throw new Error('disallowed_announcement_origin')

  const response = await transport(parsedUrl.href, {
    method: 'GET',
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'tr-TR,tr;q=0.9',
    },
  })
  if (!response.ok) {
    await response.body?.cancel()
    throw new Error(`announcement_http_${response.status}`)
  }
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
  if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
    await response.body?.cancel()
    throw new Error('announcement_content_type')
  }
  const reader = response.body?.getReader()
  if (!reader) return await response.text()
  const chunks: Uint8Array[] = []
  let bytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.length
      if (bytes > 2_000_000) throw new Error('announcement_response_too_large')
      chunks.push(value)
    }
  } finally {
    await reader.cancel()
  }
  return Buffer.concat(chunks).toString('utf8')
}

export function createAnnouncementService(options: AnnouncementServiceOptions = {}): AnnouncementService {
  const transport = options.transport ?? fetch
  const ttlMs = options.ttlMs ?? 15 * 60_000
  const timeoutMs = options.timeoutMs ?? 8_000
  const limit = options.limit ?? 8
  const now = options.now ?? Date.now

  const cache = new Map<string, { page: ParsedDepartmentPage; expiresAt: number }>()
  const inFlight = new Map<string, Promise<ParsedDepartmentPage | null>>()

  const toAnnouncements = (page: ParsedDepartmentPage, displayLabel: string): ObsAnnouncement[] => {
    const fallbackBody = clean(displayLabel) || page.pageHeading || 'Bölüm duyurusu'
    return page.items.map(item => ({
      id: item.id,
      title: item.title,
      body: item.excerpt || fallbackBody,
      date: item.date,
      important: item.important,
      ...(item.url ? { url: item.url } : {}),
    }))
  }

  async function loadPage(url: string): Promise<ParsedDepartmentPage | null> {
    if (!ALLOWED_ANNOUNCEMENT_URLS.has(url)) return null
    const timestamp = now()
    const cached = cache.get(url)
    if (cached && cached.expiresAt > timestamp) return cached.page

    let pending = inFlight.get(url)
    if (!pending) {
      pending = (async () => {
        try {
          const html = await fetchBozokHtml(url, transport, timeoutMs)
          const parsed = parseDepartmentPage(html, url, limit)
          cache.set(url, { page: parsed, expiresAt: now() + ttlMs })
          return parsed
        } catch {
          return cache.get(url)?.page ?? null
        } finally {
          inFlight.delete(url)
        }
      })()
      inFlight.set(url, pending)
    }
    return pending
  }

  return {
    async forDepartment(department) {
      const page = await loadPage(department.url)
      if (!page) return []
      return toAnnouncements(page, department.displayLabel)
    },
    clearCache() {
      cache.clear()
      inFlight.clear()
    },
  }
}
