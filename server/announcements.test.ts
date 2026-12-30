import { describe, expect, it, vi } from 'vitest'
import {
  ALLOWED_ANNOUNCEMENT_URLS,
  createAnnouncementService,
  DEPARTMENT_ANNOUNCEMENT_URLS,
  isImportantAnnouncement,
  normalizeAnnouncementDate,
  parseDepartmentAnnouncements,
  resolveDepartment,
  sanitizeBozokUrl,
} from './announcements'

const BOZOK_BMYOBTB_HTML = `
<section class="section breadcrumb-classic context-dark">
  <div class="container">
    <h2><span id="lblbaslik"> Bilgisayar Teknolojileri Bölümü</span></h2>
  </div>
</section>
<div class="col-md-9 col-lg-9 text-left">
  <table class="table table-bordered" id="ContentPlaceHolder1_grdduyurular">
    <tr>
      <th class="text-center" scope="col">Tarih</th>
      <th class="text-center" scope="col">Başlık</th>
    </tr>
    <tr>
      <td><span id="ContentPlaceHolder1_grdduyurular_lbltarih_0">15.12.2026</span></td>
      <td><a href='/okul/bogazliyan-myo/bolum/bmyobtb/duyuru/final_2026_g%C3%BCz/59890'>2026-2027 GÜZ DÖNEMİ BİLGİSAYAR PROGRAMCILIĞI PROGRAMI FİNAL SINAVI TARİHLERİ</a></td>
    </tr>
    <tr>
      <td><span id="ContentPlaceHolder1_grdduyurular_lbltarih_1">21.10.2026</span></td>
      <td><a href='/okul/bogazliyan-myo/bolum/bmyobtb/duyuru/tesyev-bursu/56900'>YÜKSEK ÖĞRENİM ÖĞRENCİLERİ TESYEV BURSU DUYURUSU</a></td>
    </tr>
    <tr>
      <td><span id="ContentPlaceHolder1_grdduyurular_lbltarih_2">12.10.2026</span></td>
      <td><a href='https://evil.example/phish'>Azami Süresini Doldurup Ek Sınav Hakkı Olan Öğrencilerin Dikkatine</a></td>
    </tr>
    <tr class="cssPager" align="center">
      <td colspan="2">
        <table>
          <tr>
            <td><span>1</span></td>
            <td><a href="javascript:__doPostBack('ctl00$ContentPlaceHolder1$grdduyurular','Page$2')">2</a></td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</div>
`

describe('department announcement resolution & scraping', () => {
  it('resolves all 8 exact department keys and smart Turkish variations', () => {
    for (const [key, expectedUrl] of Object.entries(DEPARTMENT_ANNOUNCEMENT_URLS)) {
      const exact = resolveDepartment([key])
      expect(exact?.url).toBe(expectedUrl)
      expect(ALLOWED_ANNOUNCEMENT_URLS.has(expectedUrl)).toBe(true)
    }

    // Turkish uppercase İ/I and Uzaktan Öğretim precedence over normal Bilgisayar Programcılığı
    expect(resolveDepartment(['Boğazlıyan Meslek Yüksekokulu / Bilgisayar Teknolojileri Bölümü / Bilgisayar Programcılığı'])).toMatchObject({
      key: 'Bilgisayar Programcılığı',
      url: 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyobtb/duyurular',
      displayLabel: 'Bilgisayar Programcılığı',
    })
    expect(resolveDepartment(['BİLGİSAYAR PROGRAMCILIĞI (NORMAL ÖĞRETİM)'])?.key).toBe('Bilgisayar Programcılığı')
    expect(resolveDepartment(['Bilgisayar Programcılığı Programı'])?.key).toBe('Bilgisayar Programcılığı')

    expect(resolveDepartment(['Boğazlıyan Meslek Yüksekokulu / bilgisayar programcılığı (uzaktan öğretim)'])).toMatchObject({
      key: 'BİLGİSAYAR PROGRAMCILIĞI (UZAKTAN ÖĞRETİM)',
      url: 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyobtb/duyurular',
      displayLabel: 'Bilgisayar Programcılığı (Uzaktan Öğretim)',
    })
    expect(resolveDepartment(['Bilgisayar Programcılığı Uzaktan Öğretim Programı'])?.key).toBe(
      'BİLGİSAYAR PROGRAMCILIĞI (UZAKTAN ÖĞRETİM)',
    )

    // Keys with "Programı" matched with or without "Programı", in uppercase, or after `/`
    expect(resolveDepartment(['Boğazlıyan MYO / Elektronik Teknolojisi'])?.url).toBe(
      'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyoevob/duyurular',
    )
    expect(resolveDepartment(['ELEKTRONİK TEKNOLOJİSİ PROGRAMI'])?.url).toBe(
      'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyoevob/duyurular',
    )
    expect(resolveDepartment(['Boğazlıyan Meslek Yüksekokulu / Gıda İşleme Bölümü / Gıda Teknolojisi'])?.url).toBe(
      'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyogib/duyurular',
    )
    expect(resolveDepartment(['BÜYÜK VERİ ANALİSTLİĞİ'])?.url).toBe(
      'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyoisb/duyurular',
    )
    expect(resolveDepartment(['Mimarlık ve Şehir Planlama Bölümü / Mimari Restorasyon'])?.url).toBe(
      'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyomvspb/duyurular',
    )
    expect(resolveDepartment(['Ormancılık Bölümü / Ormancılık ve Orman Ürünleri'])?.url).toBe(
      'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyoob/duyurular',
    )
    expect(resolveDepartment(['Veterinerlik Bölümü / Laborant ve Veteriner Sağlık'])?.url).toBe(
      'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyovb/duyurular',
    )
    expect(resolveDepartment(['Laborant ve Veteriner Sağlığı Programı'])?.url).toBe(
      'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyovb/duyurular',
    )

    // Primary program wins when ÇAP annotation is present or school-only candidate comes first
    expect(resolveDepartment(['Boğazlıyan Meslek Yüksekokulu', 'Bilgisayar Programcılığı (ÇAP: Elektronik Teknolojisi)'])?.key).toBe(
      'Bilgisayar Programcılığı',
    )

    // Unmapped department returns null
    expect(resolveDepartment(['Mühendislik-Mimarlık Fakültesi / İnşaat Mühendisliği'])).toBeNull()
  })

  it('normalizes Turkish announcement dates to ISO YYYY-MM-DD compatible with fmtDate', () => {
    expect(normalizeAnnouncementDate('15.12.2026')).toBe('2026-12-15')
    expect(normalizeAnnouncementDate('5/9/2026')).toBe('2026-09-05')
    expect(normalizeAnnouncementDate('2026-11-03')).toBe('2026-11-03')
    expect(normalizeAnnouncementDate('28 Ekim 2026')).toBe('2026-10-28')
    expect(normalizeAnnouncementDate('31.02.2026')).toBeNull()
    expect(normalizeAnnouncementDate('2')).toBeNull()

    const iso = normalizeAnnouncementDate('15.12.2026')!
    const formatted = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }).format(
      new Date(`${iso}T12:00:00`),
    )
    expect(formatted).toContain('2026')
  })

  it('parses Bozok GridView announcements, ignores cssPager rows, and validates bozok.edu.tr links', () => {
    const pageUrl = 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyobtb/duyurular'
    const items = parseDepartmentAnnouncements(BOZOK_BMYOBTB_HTML, pageUrl, 'Bilgisayar Programcılığı')
    expect(items).toHaveLength(3)
    expect(items[0]).toEqual({
      id: 'bozok-59890',
      title: '2026-2027 GÜZ DÖNEMİ BİLGİSAYAR PROGRAMCILIĞI PROGRAMI FİNAL SINAVI TARİHLERİ',
      body: 'Bilgisayar Programcılığı',
      date: '2026-12-15',
      important: true,
      url: 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyobtb/duyuru/final_2026_g%C3%BCz/59890',
    })
    expect(items[1]).toMatchObject({
      id: 'bozok-56900',
      date: '2026-10-21',
      important: false,
      url: 'https://bozok.edu.tr/okul/bogazliyan-myo/bolum/bmyobtb/duyuru/tesyev-bursu/56900',
    })
    // Off-origin link is stripped while keeping the announcement text
    expect(items[2]).toMatchObject({
      date: '2026-10-12',
      important: true,
    })
    expect(items[2]?.url).toBeUndefined()

    expect(sanitizeBozokUrl('http://bozok.edu.tr/okul/duyuru/1', pageUrl)).toBe('https://bozok.edu.tr/okul/duyuru/1')
    expect(sanitizeBozokUrl('javascript:__doPostBack()', pageUrl)).toBeUndefined()
    expect(sanitizeBozokUrl('https://attacker.example/bozok.edu.tr', pageUrl)).toBeUndefined()
    expect(isImportantAnnouncement('ÖNEMLİ DUYURU')).toBe(true)
    expect(isImportantAnnouncement('İşletmede Mesleki Eğitim (İME) Bilgilendirme Toplantısı')).toBe(true)
    expect(isImportantAnnouncement('2026-2027 Güz Dönemi Final Sınavları hk.')).toBe(true)
    expect(isImportantAnnouncement('Mezun - Öğrenci Buluşması')).toBe(false)
  })

  it('caches per department URL, coalesces concurrent requests, and degrades gracefully on failure', async () => {
    let clock = 1_000_000
    let shouldFail = false
    const transport = vi.fn(async () => {
      if (shouldFail) throw new Error('TimeoutError')
      return new Response(BOZOK_BMYOBTB_HTML, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      })
    })

    const service = createAnnouncementService({
      transport: transport as unknown as typeof fetch,
      ttlMs: 15 * 60_000,
      now: () => clock,
    })

    const orgun = resolveDepartment(['Bilgisayar Programcılığı'])!
    const uzaktan = resolveDepartment(['BİLGİSAYAR PROGRAMCILIĞI (UZAKTAN ÖĞRETİM)'])!

    // Concurrent reads for the same URL coalesce to a single upstream fetch
    const [first, second] = await Promise.all([service.forDepartment(orgun), service.forDepartment(uzaktan)])
    expect(transport).toHaveBeenCalledTimes(1)
    expect(first[0]?.body).toBe('Bilgisayar Programcılığı')
    expect(second[0]?.body).toBe('Bilgisayar Programcılığı (Uzaktan Öğretim)')

    // Within TTL: served from cache; if expired and upstream fails, falls back to stale cache without throwing
    clock += 16 * 60_000
    shouldFail = true
    const stale = await service.forDepartment(orgun)
    expect(stale).toHaveLength(3)
    expect(transport).toHaveBeenCalledTimes(2)

    // Cold cache failure or disallowed URL returns [] without throwing
    service.clearCache()
    expect(await service.forDepartment(orgun)).toEqual([])
    expect(await service.forDepartment({ url: 'https://evil.example/duyurular', displayLabel: 'Test' })).toEqual([])
  })
})
