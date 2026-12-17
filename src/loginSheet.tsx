import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { ArrowRight, Eye, EyeOff, X } from 'lucide-react'
import { startObsSession } from './api'
import { errorText } from './liveObs'

type Props = {
  islandRef: RefObject<HTMLElement | null>
  onObs: () => void
  onDemo: () => Promise<void>
  demoBusy: boolean
  onClose: () => void
}

const OPEN_MS = 680
const CLOSE_MS = 480
const EASE_OPEN = 'cubic-bezier(.22,1.16,.36,1)'
const EASE_CLOSE = 'cubic-bezier(.6,0,.25,1)'

/**
 * Çentiğin içinden büyüyüp telefon ekranı gibi bir giriş paneline dönüşen sayfa.
 * Çentiğin o anki konumundan başlar, kapanırken aynı yere geri küçülür.
 * Giriş mantığı eski formla aynıdır (startObsSession); burada yalnızca arayüz vardır.
 */
type FxProps = {
  id: string; label: string; delay?: number; secret?: boolean; reveal?: boolean
  inputRef?: RefObject<HTMLInputElement | null>; onTyped?: () => void; extra?: React.ReactNode; suggest?: string
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id' | 'onInput'>

/** Yazdıkça her karakter kendi animasyonuyla belirir: parolada noktalar yavaşça büyür, numarada rakamlar bulanıktan netleşir. */
function Fx({ id, label, delay, secret, reveal, inputRef, onTyped, extra, suggest, ...rest }: FxProps) {
  type Item = { id: number; c: string; gone?: boolean }
  const [items, setItems] = useState<Item[]>([])
  const nextId = useRef(0)
  // Metin değişince karakterleri eşleştirir: yeni gelenler belirir, silinenler aşağı süzülüp kaybolur
  const setVal = useCallback((value: string) => {
    const now = Array.from(value)
    setItems(prev => {
      const live = prev.filter(item => !item.gone)
      let p = 0
      while (p < live.length && p < now.length && live[p].c === now[p]) p++
      let s = 0
      while (s < live.length - p && s < now.length - p && live[live.length - 1 - s].c === now[now.length - 1 - s]) s++
      const out: Item[] = live.slice(0, p)
      for (const item of live.slice(p, live.length - s)) out.push({ ...item, gone: true })
      for (const c of now.slice(p, now.length - s)) out.push({ id: nextId.current++, c })
      return out.concat(live.slice(live.length - s))
    })
  }, [])
  useEffect(() => {
    if (!items.some(item => item.gone)) return
    const timer = window.setTimeout(() => setItems(prev => prev.filter(item => !item.gone)), 170)
    return () => window.clearTimeout(timer)
  }, [items])
  const local = useRef<HTMLInputElement>(null)
  const ref = inputRef ?? local
  const [focus, setFocus] = useState(false)
  useEffect(() => {
    const form = ref.current?.form
    if (!form) return
    const clear = () => setVal('')
    form.addEventListener('reset', clear)
    return () => form.removeEventListener('reset', clear)
  }, [ref])
  const dots = secret && !reveal
  // Yalnızca rakam yazıldıysa, alanın üstünde okul uzantısı önerilir; dokununca tamamlanır
  const typed = items.filter(item => !item.gone).map(item => item.c).join('')
  const offer = !!suggest && focus && typed.length >= 8 && /^\d+$/.test(typed)
  const complete = () => {
    const el = ref.current
    if (!el || !suggest) return
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, el.value + suggest)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.focus()
  }
  return (
    <div className={`lp-sh-fld${delay === undefined ? '' : ' lp-sh-i'}`} style={delay === undefined ? undefined : ({ '--i': delay } as React.CSSProperties)} data-fx={dots ? 'dot' : 'chr'}>
      <input id={id} ref={ref} placeholder=" " {...rest}
        onInput={event => { event.currentTarget.removeAttribute('aria-invalid'); setVal(event.currentTarget.value); onTyped?.() }}
        onFocus={() => setFocus(true)} onBlur={event => { setFocus(false); setVal(event.currentTarget.value) }}/>
      <label htmlFor={id}>{label}</label>
      <div className={`lp-sh-mirror${focus ? ' on' : ''}`} aria-hidden="true">
        {(() => {
          let n = 0
          return items.map(item => {
            const cls = item.gone ? ' gone' : ''
            const delay = item.gone ? undefined : (secret ? ({ animationDelay: Math.min(n++, 12) * 16 + 'ms' } as React.CSSProperties) : undefined)
            return dots
              ? <span key={'d' + item.id} className={'lp-fx-dot' + cls}/>
              : <span key={'c' + (secret ? 'r' : '') + item.id} className={'lp-fx-chr' + cls} style={delay}>{item.c === ' ' ? '\u00a0' : item.c}</span>
          })
        })()}
        <i className="lp-fx-caret"/>
      </div>
      {offer && <button type="button" className="lp-sh-suggest" tabIndex={-1} onMouseDown={event => { event.preventDefault(); complete() }}>{suggest}</button>}
      {extra}
    </div>
  )
}

export function LoginSheet({ islandRef, onObs, onDemo, demoBusy, onClose }: Props) {
  const sheet = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const ghost = useRef<HTMLDivElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  const closing = useRef(false)
  const opener = useRef<HTMLElement | null>(document.activeElement instanceof HTMLElement ? document.activeElement : null)
  const first = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reveal, setReveal] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const [shake, setShake] = useState(0)
  const clearInvalid = () => setInvalid(false)

  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce'

  const finalRect = useCallback(() => {
    const el = inner.current!
    const viewport = window.visualViewport
    const availableWidth = viewport?.width ?? window.innerWidth
    const availableHeight = viewport?.height ?? window.innerHeight
    const leftOffset = viewport?.offsetLeft ?? 0
    const topOffset = viewport?.offsetTop ?? 0
    const width = Math.min(420, availableWidth - 16)
    el.style.width = width + 'px'
    const natural = el.scrollHeight
    const height = Math.min(natural, availableHeight - 24)
    const top = topOffset + Math.max(12, Math.round((availableHeight - height) / 2))
    return { left: leftOffset + Math.round((availableWidth - width) / 2), top, width, height }
  }, [])

  // Açılış: çentiğin bulunduğu yerden son boyuta büyür
  useLayoutEffect(() => {
    const box = sheet.current!, isl = islandRef.current
    const to = finalRect()
    Object.assign(box.style, { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: to.height + 'px' })
    const body = document.body
    const gap = window.innerWidth - document.documentElement.clientWidth
    const prevOverflow = body.style.overflow, prevPad = body.style.paddingRight
    body.style.overflow = 'hidden'
    if (gap > 0) body.style.paddingRight = gap + 'px'

    if (!isl || reduced()) {
      setReveal(true)
      return () => { body.style.overflow = prevOverflow; body.style.paddingRight = prevPad }
    }
    const from = isl.getBoundingClientRect()
    const islOpacity = Number(getComputedStyle(isl).opacity) || 0
    const g = ghost.current!
    g.style.width = from.width + 'px'
    g.style.height = from.height + 'px'
    g.style.cssText += ';' + isl.style.cssText
    g.replaceChildren(); g.setAttribute('inert', '')
    const row = isl.querySelector('.lp-isl-row')
    if (row) g.appendChild(row.cloneNode(true))
    else {
      // Sayfadaki düğme: hayalet kopya düğmenin kendi rengi ve yazısıyla görünür, sonra panele erir
      const cs = getComputedStyle(isl)
      Object.assign(g.style, { opacity: '1', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', background: cs.backgroundColor, color: cs.color, borderRadius: cs.borderRadius, font: cs.font, fontWeight: cs.fontWeight, padding: '0' })
      g.append(...Array.from(isl.childNodes).map(node => node.cloneNode(true)))
    }
    const radius = getComputedStyle(isl).borderRadius
    isl.style.visibility = 'hidden' // çentiğin kendisi panele dönüşür; altında ikinci bir çentik kalmaz
    const anim = box.animate([
      { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px', borderRadius: radius, opacity: islOpacity, boxShadow: '0 10px 34px rgba(0,10,40,.28), 0 0 0 1px rgba(255,255,255,0) inset' },
      { opacity: 1, offset: .18 },
      { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: to.height + 'px', borderRadius: '40px', opacity: 1, boxShadow: '0 40px 90px rgba(0,0,0,.55), 0 0 0 1px rgba(255,255,255,.08) inset' }
    ], { duration: OPEN_MS, easing: EASE_OPEN })
    g.animate([{ opacity: 1, filter: 'blur(0px)' }, { opacity: 0, filter: 'blur(4px)' }], { duration: 120, easing: 'ease-out', fill: 'forwards' })
    scrim.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: OPEN_MS * .8, easing: 'ease-out' })
    const timer = window.setTimeout(() => setReveal(true), OPEN_MS * .3)
    anim.onfinish = () => (first.current ?? sheet.current?.querySelector<HTMLInputElement>('input'))?.focus({ preventScroll: true })
    return () => { window.clearTimeout(timer); anim.cancel(); isl.style.visibility = ''; body.style.overflow = prevOverflow; body.style.paddingRight = prevPad }
  }, [finalRect, islandRef])

  // Hata gelince panel yana titrer (telefondaki yanlış parola hissi), alanlar kırmızıya döner; yazmaya başlayınca söner
  useEffect(() => {
    if (!error) return
    setInvalid(true)
    const box = sheet.current
    if (!box || reduced()) return
    box.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-12px)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: 460, easing: 'cubic-bezier(.36,.07,.19,.97)' })
  }, [error, shake])

  // Hata kutusu eklenince ya da gidince panel yeni içeriğe göre uzar/kısalır, altta bir şey kalmaz
  useLayoutEffect(() => {
    const box = sheet.current
    if (!box || closing.current) return
    const to = finalRect()
    if (Math.abs(parseFloat(box.style.height) - to.height) < 1) return
    const from = box.getBoundingClientRect()
    Object.assign(box.style, { top: to.top + 'px', height: to.height + 'px' })
    if (!reduced()) box.animate([{ top: from.top + 'px', height: from.height + 'px' }, { top: to.top + 'px', height: to.height + 'px' }], { duration: 360, easing: EASE_OPEN })
  }, [error, finalRect])

  // Tarayıcının çirkin "bu alanı doldurun" balonu yerine kendi hata kutumuz
  const checkEmpty = (form: HTMLFormElement): boolean => {
    const labels: Record<string, string> = { username: 'Öğrenci numaranı ya da e-postanı yaz.', password: 'Parolanı yaz.' }
    for (const el of Array.from(form.elements)) {
      if (!(el instanceof HTMLInputElement) || !el.required || el.value.trim()) continue
      el.setAttribute('aria-invalid', 'true'); el.focus()
      setError(labels[el.name] ?? 'Bu alanı doldur.'); setShake(n => n + 1)
      return true
    }
    return false
  }

  const close = useCallback(() => {
    const box = sheet.current, isl = islandRef.current
    if (closing.current || !box) return
    closing.current = true
    setReveal(false)
    if (!isl || reduced()) { onClose(); opener.current?.focus({ preventScroll: true }); return }
    const to = isl.getBoundingClientRect()
    const islOpacity = Number(getComputedStyle(isl).opacity) || 0
    const cur = box.getBoundingClientRect()
    const radius = getComputedStyle(isl).borderRadius
    const anim = box.animate([
      { left: cur.left + 'px', top: cur.top + 'px', width: cur.width + 'px', height: cur.height + 'px', borderRadius: '40px', opacity: 1, boxShadow: '0 40px 90px rgba(0,0,0,.55), 0 0 0 1px rgba(255,255,255,.08) inset' },
      { opacity: 1, offset: .78 },
      { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: to.height + 'px', borderRadius: radius, opacity: islOpacity, boxShadow: '0 10px 34px rgba(0,10,40,.28), 0 0 0 1px rgba(255,255,255,0) inset' }
    ], { duration: CLOSE_MS, easing: EASE_CLOSE, fill: 'forwards' })
    ghost.current?.animate([{ opacity: 0 }, { opacity: 0, offset: .55 }, { opacity: 1 }], { duration: CLOSE_MS, easing: 'ease-in', fill: 'forwards' })
    scrim.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CLOSE_MS, easing: 'ease-in', fill: 'forwards' })
    anim.onfinish = () => { isl.style.visibility = ''; onClose(); opener.current?.focus({ preventScroll: true }) }
  }, [islandRef, onClose])

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { close(); return }
      if (event.key !== 'Tab') return
      // Odak panelin dışına kaçmasın (Tab ile sayfadaki gizli düğmelere gidilmesin)
      const items = Array.from(sheet.current?.querySelectorAll<HTMLElement>('input, button')  ?? []).filter(el => !(el as HTMLInputElement).disabled && el.tabIndex >= 0 && el.offsetParent !== null && !el.closest('.lp-ghost'))
      if (!items.length) return
      const first = items[0], last = items[items.length - 1], active = document.activeElement
      if (!sheet.current?.contains(active)) { event.preventDefault(); first.focus() }
      else if (event.shiftKey && active === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [close])

  // Pencere boyutu değişirse panel yeniden ortalanır
  useEffect(() => {
    const on = () => {
      const box = sheet.current
      if (!box || closing.current) return
      const to = finalRect()
      Object.assign(box.style, { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: to.height + 'px' })
    }
    window.addEventListener('resize', on)
    window.visualViewport?.addEventListener('resize', on)
    window.visualViewport?.addEventListener('scroll', on)
    return () => { window.removeEventListener('resize', on); window.visualViewport?.removeEventListener('resize', on); window.visualViewport?.removeEventListener('scroll', on) }
  }, [finalRect])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (checkEmpty(event.currentTarget)) return
    setBusy(true); setError('')
    const form = event.currentTarget, values = new FormData(form)
    let username = String(values.get('username') || '').trim()
    if (/^\d+$/.test(username)) username += '@ogr.bozok.edu.tr'
    let password = String(values.get('password') || ''); values.delete('password')
    try { await startObsSession(username, password); form.reset(); onObs() }
    catch (err) { setError(errorText(err)) }
    finally { password = ''; (form.elements.namedItem('password') as HTMLInputElement).value = ''; setBusy(false) }
  }

  return <>
    <div className="lp-scrim" ref={scrim} onClick={close} aria-hidden="true"/>
    <div className={`lp-sheet ${reveal ? 'in' : ''} ${invalid ? 'bad' : ''}`} ref={sheet} role="dialog" aria-modal="true" aria-label="Giriş yap">
      <div className="lp-island lp-ghost" ref={ghost} aria-hidden="true"/>
      <div className="lp-sheet-in" ref={inner}>
        <div className="lp-sh-top lp-sh-i" style={{ '--i': 0 } as React.CSSProperties}>
          <span className="lp-sh-mark" aria-hidden="true">m</span>
          <button type="button" className="lp-sh-x" onClick={close} aria-label="Kapat"><X size={18} strokeWidth={2.2}/></button>
        </div>
        <div className="lp-sh-body">
          <h2 className="lp-sh-i" style={{ '--i': 1 } as React.CSSProperties}>Hoş geldin.</h2>
          <p className="lp-sh-sub lp-sh-i" style={{ '--i': 2 } as React.CSSProperties}>Öğrenci hesabınla OBS’ye bağlan.</p>
          <form noValidate onSubmit={event => void submit(event)} className="lp-sh-form">
            <Fx id="lp-user" label="Öğrenci numarası veya e-posta" suggest="@ogr.bozok.edu.tr" delay={3} inputRef={first} onTyped={clearInvalid} name="username" autoComplete="username" required maxLength={80} disabled={busy}/>
            <Fx id="lp-pass" label="Merkezi hesap parolası" delay={4} secret reveal={showPassword} onTyped={clearInvalid} name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required maxLength={256} disabled={busy}
              extra={<button type="button" className="lp-sh-eye" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? 'Parolayı gizle' : 'Parolayı göster'}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button>}/>
            {error && <p className="lp-sh-error" role="alert">{error}</p>}
            <button type="submit" className="lp-sh-go lp-sh-i" style={{ '--i': 5 } as React.CSSProperties} disabled={busy || demoBusy} data-busy={busy || undefined}>{busy ? 'OBS hesabın doğrulanıyor…' : <>OBS hesabımla bağlan <ArrowRight size={17}/></>}</button>
          </form>
          <div className="lp-sh-or lp-sh-i" style={{ '--i': 6 } as React.CSSProperties}><span>ya da</span></div>
          <div className="lp-sh-pair lp-sh-i" style={{ '--i': 7, gridTemplateColumns: '1fr' } as React.CSSProperties}>
            <button type="button" className="lp-sh-alt" disabled={busy || demoBusy} onClick={() => void onDemo()}>{demoBusy ? 'Demo açılıyor…' : 'Örnek verilerle keşfet'}</button>
          </div>
          <p className="lp-sh-foot lp-sh-i" style={{ '--i': 8 } as React.CSSProperties}>Giriş bilgilerin bu uygulamanın backend’i üzerinden obs.bozok.edu.tr adresine gönderilir. Parolan kaydedilmez. Oturum geçici olarak sunucu belleğinde tutulur.</p>
        </div>
      </div>
    </div>
  </>
}
