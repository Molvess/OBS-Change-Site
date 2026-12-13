import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { getMenuStart, MENU_EVENT, NOTICE_EVENT, type MenuStart, type Notice } from './preferences'
import { LogOut, Settings, X, type LucideIcon } from 'lucide-react'

export type SidebarItem = { to: string; label: string; icon: LucideIcon }
type Pill = { y: number, h: number, g: 'nav' | 'bottom' }

type Props = {
  items: SidebarItem[]
  menu: boolean
  setMenu: (open: boolean) => void
  note?: ReactNode
  profile?: { name: string; initials: string }
  badges?: Record<string, number>
  onLogout: () => void
  logoutDisabled?: boolean
}

const STORAGE_KEY = 'modernobs.sidebar.collapsed'

/** Ters yön kartı gibi iki ok: üstteki sağa, alttaki sola. */
function SwapArrows() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 8H15" /><path d="M14.2 4.4 20.5 8l-6.3 3.6z" fill="currentColor" />
      <path d="M20.5 16H9" /><path d="M9.8 12.4 3.5 16l6.3 3.6z" fill="currentColor" />
    </svg>
  )
}

function readCollapsed() {
  const start = getMenuStart()
  if (start !== 'last') return start === 'closed'
  try { return localStorage.getItem(STORAGE_KEY) === '1' } catch { return false }
}

/**
 * Desktop: açılıp kapanan yan çubuk (ikon şeridi <-> geniş panel).
 * Mobil (<=900px): mevcut soldan kayan menü olarak çalışmaya devam eder.
 *
 * Damlacık yalnızca `transform` ile hareket eder (ekran kartında çalışır): sayfa içeriği
 * yeniden çizilirken bile kasmaz.
 */
/** Karşılama: sayfada yer kaplamaz; sayfa her açıldığında bir kez menünün boş alanında sola'dan kayarak gelir, ~6 sn sonra sola geri gider. */
// Sayfa her açıldığında/yenilendiğinde bir kez; sayfalar arası gezintide tekrar çıkmaz
let greeted = false
function GreetToast({ name, collapsed }: { name: string, collapsed: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  // Daralmış menüde kart sayfa başlığına bağlı: sadece Genel bakış'ta görünür. Başka sayfada DOM'dan kalkmaz, sadece gizlenir; süre ve çubuk animasyonu arkada işlemeye devam eder.
  const { pathname } = useLocation()
  // Haber (ör. "Tercihler sıfırlandı") karşılamanın yerine geçer, bulunduğun sayfada 3 sn görünür
  const [notice, setNotice] = useState<Notice | null>(null)
  const [nonce, setNonce] = useState(0)
  const away = collapsed && pathname !== '/' && !notice
  const [at, setAt] = useState<{ left: number, top: number, height: number } | null>(null)
  const [phase, setPhase] = useState<'off' | 'in' | 'out'>(() => greeted ? 'off' : 'in')
  useEffect(() => {
    const on = (e: Event) => { setNotice((e as CustomEvent<Notice>).detail); setNonce(n => n + 1); setPhase('in') }
    window.addEventListener(NOTICE_EVENT, on)
    return () => window.removeEventListener(NOTICE_EVENT, on)
  }, [])
  useEffect(() => {
    if (phase !== 'in') return
    greeted = true
    const out = window.setTimeout(() => setPhase('out'), notice ? 3000 : 4000)
    return () => window.clearTimeout(out)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, nonce])
  useEffect(() => {
    if (phase !== 'out') return
    const gone = window.setTimeout(() => { setPhase('off'); setNotice(null) }, 600)
    return () => window.clearTimeout(gone)
  }, [phase])
  // Daralmış menüde: sayfa başlığının (ör. "Genel bakış") hemen sağında, dikeyde ortalı
  useLayoutEffect(() => {
    if (!collapsed || phase === 'off' || away) { setAt(null); return }
    const place = () => {
      const h1 = document.querySelector('.page-heading h1')
      const el = ref.current
      if (!h1 || !el) { setAt(null); return }
      const range = document.createRange()
      range.selectNodeContents(h1)
      const r = range.getBoundingClientRect()
      // Sayfa açılış animasyonunun (translate) etkisini çıkar: ölçüm baştan doğru olsun, sonradan zıplamasın
      let dx = 0, dy = 0
      for (let n: Element | null = h1; n; n = n.parentElement) {
        const m = getComputedStyle(n).transform
        if (m && m !== 'none') { const v = new DOMMatrixReadOnly(m); dx += v.e; dy += v.f }
      }
      // Yazının gerçek mürekkep kutusu (harflerin üstü–altı): hap tam bu aralığa oturur
      const cs = getComputedStyle(h1)
      const ctx = document.createElement('canvas').getContext('2d')
      let top = r.top - dy, height = Math.round(r.height)
      if (ctx) {
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
        const m = ctx.measureText(h1.textContent ?? '')
        const baseline = r.top - dy + m.fontBoundingBoxAscent + (r.height - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2
        top = baseline - m.actualBoundingBoxAscent
        height = Math.round(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent)
      }
      const left = r.right - dx + 20
      if (left + el.offsetWidth > window.innerWidth - 16) { setAt(null); return }
      setAt({ left, top, height })
    }
    place()
    const late = window.setTimeout(place, 700) // sayfa açılış animasyonu bitince bir kez daha ölç
    window.addEventListener('resize', place)
    return () => { window.clearTimeout(late); window.removeEventListener('resize', place) }
  }, [collapsed, phase, away])
  if (phase === 'off') return null
  const h = new Date().getHours()
  const hello = h < 11 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar'
  const day = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
  return <div ref={ref} className="greet-toast" data-phase={phase} data-kind={notice ? 'notice' : undefined} style={{ ...(at ? { left: at.left, top: at.top, height: at.height, right: 'auto' } : null), ...(away ? { visibility: 'hidden', pointerEvents: 'none' } : null) }} data-tone={h < 11 ? 'am' : h < 18 ? 'day' : 'pm'} role="status">
    <span className="greet-copy">{notice ? <><strong>{notice.title}</strong><small>{notice.text}</small></> : <><strong>{hello}, {name}</strong><small>{day}</small></>}</span>
  </div>
}

export function Sidebar({ items, menu, setMenu, note, profile, badges = {}, onLogout, logoutDisabled }: Props) {
  const { pathname } = useLocation()
  const [collapsed, setCollapsed] = useState(readCollapsed)
  // Ayarlar'dan "hep açık/kapalı" seçilince menü hemen uyum sağlasın
  useEffect(() => {
    const on = (e: Event) => { const v = (e as CustomEvent<MenuStart>).detail; if (v !== 'last') setCollapsed(v === 'closed') }
    window.addEventListener(MENU_EVENT, on)
    return () => window.removeEventListener(MENU_EVENT, on)
  }, [])
  const [spins, setSpins] = useState(0) // her açma/kapamada oklar bir yarım tur daha döner (hep aynı yöne, biter)
  const toggle = () => { setCollapsed(value => !value); setSpins(value => value + 1) }
  const [ready, setReady] = useState(false)
  // TEK damlacık: aktif satırın (ana menü, Profilim ya da Ayarlar) konumunu ölçer ve doğrudan oraya kayar.
  // Ara satırlarda durmaz; tek bir transform geçişidir.
  // Ana menü <-> Profilim/Ayarlar arası uzun mesafede kaymak yerine: bulunduğu yerde bulanıklaşıp söner, hedefte bulanıktan netleşir.
  // Aynı grup içinde (kısa mesafe) yine kayar. Tamamı opacity/filter/transform: ekran kartında çalışır, düzen hesabı yok.
  const scrollRef = useRef<HTMLDivElement>(null)
  const indRef = useRef<HTMLSpanElement>(null)
  const [pill, setPill] = useState<Pill | null>(null)
  const [snap, setSnap] = useState(false)
  const shown = useRef<Pill | null>(null)   // şu an hedeflenen konum
  const fade = useRef<Animation | null>(null)
  const [hopping, setHopping] = useState(false)
  const commit = useCallback((next: Pill | null) => {
    shown.current = next
    setPill(prev => prev && next && prev.y === next.y && prev.h === next.h && prev.g === next.g ? prev : next)
  }, [])
  // Gruplar arası geçişte damlacık yine KAYAR; ama aradaki boş mesafede bulanık ve görünmezdir:
  // çıkışta bulanıklaşarak solar, boşluğu görünmeden geçer, varışta bulanıktan netleşerek yerine oturur.
  const hop = useCallback((next: Pill) => {
    const el = indRef.current
    commit(next)
    if (!el || !el.animate) return
    fade.current?.cancel()
    setHopping(true)
    const a = el.animate([
      { opacity: 1, filter: 'blur(0px)', offset: 0 },
      { opacity: 0, filter: 'blur(8px)', offset: 0.28 },
      { opacity: 0, filter: 'blur(8px)', offset: 0.62 },
      { opacity: 1, filter: 'blur(0px)', offset: 1 },
    ], { duration: 440, easing: 'linear' })
    fade.current = a
    a.onfinish = a.oncancel = () => { if (fade.current === a) { fade.current = null; setHopping(false) } }
  }, [commit])
  const measurePill = useCallback(() => {
    const box = scrollRef.current
    const el = box?.querySelector<HTMLElement>('.nav-link.active')
    const next: Pill | null = box && el ? { y: Math.round(el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop), h: el.offsetHeight, g: el.closest('nav') ? 'nav' : 'bottom' } : null
    const prev = shown.current
    if (prev && next && prev.g !== next.g && document.documentElement.dataset.motion !== 'reduce') hop(next)
    else commit(next)
  }, [commit, hop])
  useLayoutEffect(measurePill, [measurePill, pathname, collapsed, profile, items.length])
  // Yerleşim sonradan değişebilir (menü açılıp kapanma, yazı tipi yüklenmesi, pencere boyu): damlacığı hep satırla hizalı tut
  useEffect(() => {
    const box = scrollRef.current
    if (!box) return
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measurePill)
    ro?.observe(box)
    box.querySelectorAll('nav, .sidebar-bottom, .nav-link').forEach(child => ro?.observe(child))
    box.addEventListener('transitionend', measurePill)
    window.addEventListener('resize', measurePill)
    return () => { ro?.disconnect(); box.removeEventListener('transitionend', measurePill); window.removeEventListener('resize', measurePill) }
  }, [measurePill, profile, items.length])
  // Damlacık yokken (ör. ilk açılış) belirdiyse kaymadan direkt yerine otursun
  const hadPill = useRef(false)
  if (!hadPill.current && pill && !snap) setSnap(true)
  useEffect(() => {
    hadPill.current = !!pill
    if (!snap) return
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setSnap(false)))
    return () => cancelAnimationFrame(frame)
  }, [pill, snap])

  useEffect(() => {
    // İlk açılışta damlacık yerine oturmuş olsun; geçişler sonra başlasın.
    const frame = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0') } catch { /* özel mod vb. */ }
  }, [collapsed])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'b') {
        event.preventDefault()
        toggle()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <aside className={`sidebar ${menu ? 'open' : ''}`} data-collapsed={collapsed} data-ready={ready}>
      <button
        type="button"
        className="sb-toggle"
        aria-label={collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'}
        aria-expanded={!collapsed}
        title={collapsed ? 'Genişlet (Ctrl+B)' : 'Daralt (Ctrl+B)'}
        onClick={toggle}
      ><span className="sb-arrows" style={{ '--spin': `${spins * 180}deg` } as CSSProperties}><SwapArrows /></span></button>

      <div className="sb-scroll" ref={scrollRef}>
        <span className="nav-indicator" ref={indRef} aria-hidden="true" data-hidden={!pill} data-snap={snap} data-hop={hopping || undefined} style={{ '--y': `${pill?.y ?? 0}px`, '--h': `${pill?.h ?? 44}px` } as CSSProperties}><i /></span>
        <div className="sidebar-top">
          <NavLink className="brand" to="/" aria-label="ModernOBS ana sayfa" onClick={event => { event.preventDefault(); window.location.assign("/") }}>
            <span className="brand-mark" aria-hidden="true">m</span>
            <span className="brand-name">modern <span className="brand-weight">obs</span></span>
          </NavLink>
          <button className="icon-button mobile-close" aria-label="Menüyü kapat" onClick={() => setMenu(false)}><X size={19} /></button>
        </div>

        <nav aria-label="Ana menü">
          {items.map((item, index) => {
            const badge = badges[item.to] ?? 0
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                data-label={item.label}
                style={{ '--i': index } as CSSProperties}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                <span className="nav-ico">
                  <item.icon size={19} strokeWidth={1.9} />
                  {badge > 0 && <b className="nav-dot">{badge > 99 ? '99+' : badge}</b>}
                </span>
                <span className="nav-text">{item.label}</span>
                {badge > 0 && <span className="nav-count">{badge > 99 ? '99+' : badge}</span>}
              </NavLink>
            )
          })}
        </nav>

        {profile && <GreetToast name={profile.name} collapsed={collapsed} />}

        <div className="sidebar-bottom">
          {note && <div className="sb-note"><div>{note}</div></div>}
          {profile && <NavLink to="/profil" data-label="Profilim" style={{ '--i': items.length } as CSSProperties} className={({ isActive }) => 'profile-link nav-link' + (isActive ? ' active' : '')}>
            <span className="nav-ico"><span className="sb-avatar">{profile.initials}</span></span>
            <span className="nav-text"><strong>{profile.name}</strong><small>Profilim</small></span>
          </NavLink>}
          <NavLink to="/ayarlar" className={({ isActive }) => 'settings-link nav-link' + (isActive ? ' active' : '')} data-label="Ayarlar" style={{ '--i': items.length } as CSSProperties}>
            <span className="nav-ico"><Settings size={18} strokeWidth={1.9} /></span>
            <span className="nav-text">Ayarlar</span>
          </NavLink>
          <button
            className="logout nav-link"
            style={{ '--i': items.length } as CSSProperties}
            data-label="Oturumdan çık"
            onClick={onLogout}
            disabled={logoutDisabled}
          >
            <span className="nav-ico"><LogOut size={18} strokeWidth={1.9} /></span>
            <span className="nav-text">Oturumdan çık</span>
          </button>
        </div>
      </div>
    </aside>
  )
}
