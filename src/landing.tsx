import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { GraduationCap, Pause, Play, X } from 'lucide-react'
import { LoginSheet } from './loginSheet'
import './landing.css'

// Hero fotoğrafı: yüksek çözünürlüklü (en az 2400 px genişlik) bir Bozok Üniversitesi fotoğrafı
// public/ klasörüne konup buraya '/bozok-kampus.jpg' yazılırsa gökyüzü + tepe çizimi yerine o görünür.
const HERO_PHOTO: string | null = '/hero-bozok.jpg'

type Props = { onObs: () => void, onDemo: () => Promise<void>, demoBusy: boolean }

// Harf harf blur-in başlık: kelimeler bölünmez, her harf sırayla netleşir
function Split({ text, d = 0, className, trimEnd = false }: { text: string, d?: number, className?: string, trimEnd?: boolean }) {
  let n = 0
  const words = text.split(' ')
  return <span className={`lp-split ${className ?? ''}`} data-rv aria-label={text} style={{ '--d': `${d}ms` } as CSSProperties}>
    {words.map((w, wi) => <span key={wi} className="lp-w" aria-hidden>{[...w].map(c => <span key={n} className="lp-l" style={{ '--i': n++ } as CSSProperties}>{c}</span>)}{(!trimEnd || wi < words.length - 1) && ' '}</span>)}
  </span>
}

// Gerçek uygulamanın örnek verili önizlemesi (/onizleme-demo): gerçek kenar çubuğu ve sayfalar, giriş gerektirmez
const SCREENS = [{ name: 'Genel bakış', path: '/' }, { name: 'Notlarım', path: '/notlar' }, { name: 'Ders programı', path: '/ders-programi' }, { name: 'Sınavlar', path: '/sinavlar' }]
const FRAME_W = 1280, FRAME_H = 748
const OPEN_MS = 680, CLOSE_MS = 480
const EASE_OPEN = 'cubic-bezier(.22,1,.36,1)', EASE_CLOSE = 'cubic-bezier(.6,0,.25,1)'
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce'

function Preview({ ready }: { ready: boolean }) {
  const [loaded, setLoaded] = useState(false)
  const box = useRef<HTMLDivElement>(null), fr = useRef<HTMLIFrameElement>(null)
  const [{ i, prev }, setDot] = useState({ i: 0, prev: -1 })
  const setI = (k: number) => setDot(d => d.i === k ? d : { i: k, prev: d.i })
  const [paused, setPaused] = useState(false)
  const [scale, setScale] = useState(.5)
  useEffect(() => {
    const b = box.current!
    const ro = new ResizeObserver(() => setScale(b.clientWidth / FRAME_W)); ro.observe(b); return () => ro.disconnect()
  }, [])
  const send = () => fr.current?.contentWindow?.postMessage({ preview: SCREENS[i].path }, window.location.origin)
  // Geçiş: eski ekran yavaşça söner, görünmezken sayfa değişir, yenisi belirir
  const [fading, setFading] = useState(false)
  useEffect(() => {
    setFading(true)
    const change = setTimeout(send, 320), show = setTimeout(() => setFading(false), 460)
    return () => { clearTimeout(change); clearTimeout(show) }
  }, [i]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="lp-win"><div className="lp-win-in">
    <div className="lp-bar"><i/><i/><i/><span>modernobs.app</span></div>
    <div className="lp-frame" ref={box} style={{ height: FRAME_H * scale }}>
      {ready && <iframe ref={fr} data-fading={fading || !loaded || undefined} title="ModernOBS önizleme" src="/onizleme-demo" tabIndex={-1} aria-hidden onLoad={() => { send(); setLoaded(true) }} style={{ width: FRAME_W, height: FRAME_H, transform: `scale(${scale})` }}/>}
    </div>
    <div className="lp-dots" data-paused={paused || !loaded || undefined}>
      {SCREENS.map((s, k) => <button key={s.name} data-on={k === i} onClick={() => setI(k)} aria-label={s.name}>{k === i && <i className="lp-fill" onAnimationEnd={() => setI((k + 1) % SCREENS.length)}/>}{k === prev && k !== i && <i key="done" className="lp-done"/>}</button>)}
      <button className="lp-pause" onClick={() => setPaused(v => !v)} aria-label={paused ? 'Devam ettir' : 'Durdur'}>{paused ? <Play fill="currentColor"/> : <Pause fill="currentColor"/>}</button>
    </div>
  </div></div>
}

// Önizleme düğmesi büyüyüp tüm sayfayı kaplar; çarpı ile aynı yoldan düğmeye geri küçülür
function PreviewScreen({ button, onClose }: { button: RefObject<HTMLButtonElement | null>, onClose: () => void }) {
  const screen = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null), ghost = useRef<HTMLSpanElement>(null), x = useRef<HTMLButtonElement>(null)
  const closing = useRef(false)
  // Canlı uygulama ağır: büyüme bittikten sonra yüklenir, animasyon takılmaz
  const [ready, setReady] = useState(false)
  useEffect(() => { const t = setTimeout(() => setReady(true), OPEN_MS + 40); return () => clearTimeout(t) }, [])
  // Düğmenin şu anki yeri, tam ekran katmanın kırpması olarak
  const fromButton = () => {
    const r = button.current!.getBoundingClientRect(), s = screen.current!.getBoundingClientRect()
    Object.assign(ghost.current!.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' })
    return `inset(${r.top}px ${s.width - r.right}px ${s.height - r.bottom}px ${r.left}px round ${r.height / 2}px)`
  }
  useLayoutEffect(() => {
    const btn = button.current!
    x.current?.focus({ preventScroll: true })
    if (reducedMotion()) return
    const small = fromButton()
    btn.style.visibility = 'hidden'
    const anims = [
      screen.current!.animate([{ clipPath: small, background: '#0a0a0c' }, { background: '#f5f5f7', offset: .5 }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', background: '#f5f5f7' }], { duration: OPEN_MS, easing: EASE_OPEN }),
      body.current!.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 0, offset: .2 }, { opacity: 1, transform: 'scale(1)' }], { duration: OPEN_MS, easing: 'ease-out' }),
      ghost.current!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' })
    ]
    return () => { anims.forEach(a => a.cancel()); btn.style.visibility = '' }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => {
    if (closing.current) return
    closing.current = true
    const done = () => { button.current!.style.visibility = ''; onClose(); button.current?.focus({ preventScroll: true }) }
    if (reducedMotion()) { done(); return }
    const anim = screen.current!.animate([{ clipPath: 'inset(0px 0px 0px 0px round 0px)', background: '#f5f5f7' }, { background: '#f5f5f7', offset: .5 }, { clipPath: fromButton(), background: '#0a0a0c' }], { duration: CLOSE_MS, easing: EASE_CLOSE, fill: 'forwards' })
    body.current!.animate([{ opacity: 1 }, { opacity: 0, offset: .6 }, { opacity: 0 }], { duration: CLOSE_MS, fill: 'forwards' })
    ghost.current!.animate([{ opacity: 0 }, { opacity: 0, offset: .6 }, { opacity: 1 }], { duration: CLOSE_MS, fill: 'forwards' })
    anim.onfinish = done
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return <div className="lp-pv" ref={screen} role="dialog" aria-modal="true" aria-label="ModernOBS önizlemesi">
    <div className="lp-pv-body" ref={body}>
      <button ref={x} className="lp-pv-x" onClick={close} aria-label="Kapat"><X size={20} strokeWidth={2.2}/></button>
      <Preview ready={ready}/>
    </div>
    <span className="lp-pv-ghost" ref={ghost} aria-hidden>Önizleme</span>
  </div>
}

export function Landing({ onObs, onDemo, demoBusy }: Props) {
  return <Home onObs={onObs} onDemo={onDemo} demoBusy={demoBusy}/>
}

function Home({ onObs, onDemo, demoBusy }: Props) {
  const [sheet, setSheet] = useState(false)
  const [preview, setPreview] = useState(false)
  const previewBtn = useRef<HTMLButtonElement>(null)
  const root = useRef<HTMLDivElement>(null), islRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }))
    root.current!.querySelectorAll('[data-rv]').forEach(n => io.observe(n))
    return () => io.disconnect()
  }, [])
  return <div className="lp" ref={root}>
    <header className="lp-island" role="banner" ref={islRef}>
      <div className="lp-isl-row">
        <span className="lp-brand" aria-label="ModernOBS" role="img"><span className="lp-brand-letter" aria-hidden="true">m</span></span>
        <button className="lp-isl-btn" onClick={() => setSheet(true)}>Giriş yap</button>
      </div>
    </header>

    <section className="lp-hero">
      <div className="lp-sky">
        {HERO_PHOTO
          ? <img src={HERO_PHOTO} alt="Yozgat Bozok Üniversitesi kampüsü" decoding="async" fetchPriority="high"/>
          : <>
            <svg className="lp-hill far" viewBox="0 0 1440 360" preserveAspectRatio="none" aria-hidden><defs><linearGradient id="hf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9bc79a"/><stop offset="1" stopColor="#6f9f6a"/></linearGradient></defs><path fill="url(#hf)" d="M0 150C160 80 320 70 520 130S900 190 1100 120 1340 70 1440 110V360H0Z"/></svg>
            <svg className="lp-hill near" viewBox="0 0 1440 360" preserveAspectRatio="none" aria-hidden><defs><linearGradient id="hn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c9c453"/><stop offset=".55" stopColor="#8fa83f"/><stop offset="1" stopColor="#5f8433"/></linearGradient></defs><path fill="url(#hn)" d="M0 200C220 120 420 100 640 150S1040 230 1240 150 1390 110 1440 130V360H0Z"/></svg>
          </>}
        <div className="lp-fade"/>
      </div>
      <div className="lp-hero-in">
        <div className="lp-chip" data-rv style={{ '--d': '0ms' } as CSSProperties}><GraduationCap size={15}/> Yozgat Bozok Üniversitesi için</div>
        <h1><Split text="Modern OBS." d={80} className="lp-b" trimEnd/></h1>
        <p data-rv style={{ '--d': '420ms' } as CSSProperties}>Derslerini, notlarını, devamsızlığını ve sınavlarını tek ekrandan takip et.</p>
      </div>
      <div className="lp-cta lp-corner" data-rv>
        <button ref={previewBtn} className="lp-btn dark" onClick={() => setPreview(true)}>Önizleme</button>
      </div>
    </section>
    {preview && <PreviewScreen button={previewBtn} onClose={() => setPreview(false)}/>}
    {sheet && <LoginSheet islandRef={islRef} onObs={onObs} onDemo={onDemo} demoBusy={demoBusy} onClose={() => setSheet(false)}/>}
  </div>
}
