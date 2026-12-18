import { useEffect, useRef, useState } from 'react'
import { createDotField, type DotField } from './dataLoaderField'
import './dataLoader.css'

/* Veri yükleme ekranı: tüm sayfayı kaplayan noktalı ışık efekti + "Verilerin hazırlanıyor…".
 * Belli bir süresi yok; `ready` true olana kadar görünür.
 * ready true olunca ekran, panelin siyah "Sıradaki dersin" kartına (target) küçülerek dönüşür ve kaybolur.
 * Kart sayfada yoksa (başka bir sayfadaysa) yumuşakça söner. `failed` true olunca hiç animasyonsuz kapanır. */

const STEPS = ['OBS oturumu doğrulanıyor', 'Ders programın okunuyor', 'Notların okunuyor', 'Devamsızlık bilgilerin okunuyor', 'Sınav takvimi okunuyor']
const SLOW = 'OBS biraz yavaş yanıt veriyor, bekliyoruz'
const MORPH_MS = 950

type Phase = 'loading' | 'leaving' | 'gone'

export function DataLoader({ ready, failed = false, target = '.dash-next' }: { ready: boolean, failed?: boolean, target?: string }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fieldRef = useRef<DotField | null>(null)
  const [phase, setPhase] = useState<Phase>('loading')
  const [step, setStep] = useState(0)

  // Noktalı ışık efekti
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce'
    fieldRef.current = canvasRef.current ? createDotField(canvasRef.current, reduce) : null
    return () => { fieldRef.current?.destroy(); fieldRef.current = null }
  }, [])

  // Adım yazısı her 1,4 sn'de bir değişir; adımlar bitince "yavaş" mesajında kalır
  useEffect(() => {
    if (phase !== 'loading') return
    const id = setInterval(() => setStep(s => Math.min(s + 1, STEPS.length)), 1400)
    return () => clearInterval(id)
  }, [phase])

  // Hata: hemen kapan
  useEffect(() => { if (failed && phase === 'loading') setPhase('gone') }, [failed, phase])

  // Veri geldi: karta dönüş (bir kez çalışır; zamanlayıcılar yalnızca bileşen kaldırılınca iptal edilir)
  const started = useRef(false)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => {
    if (!ready || failed || started.current) return
    started.current = true
    const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
    requestAnimationFrame(() => requestAnimationFrame(() => {   // panel çizilsin, sonra kartı ölç
      const root = rootRef.current
      if (!root) return
      fieldRef.current?.resolve()
      setPhase('leaving')
      const card = document.querySelector<HTMLElement>(target)
      const r = card?.getBoundingClientRect()
      if (card && r && r.width > 0 && r.bottom > 0 && r.top < window.innerHeight) {
        card.classList.add('mo-dl-await')                    // kart, ekran üstüne oturana kadar gizli
        root.style.transition = `clip-path ${MORPH_MS}ms cubic-bezier(.65,0,.25,1)`
        void root.offsetWidth
        root.style.clipPath = `inset(${r.top}px ${window.innerWidth - r.right}px ${window.innerHeight - r.bottom}px ${r.left}px round 18px)`
        later(() => {
          card.classList.remove('mo-dl-await')
          card.classList.add('mo-dl-reveal')
          later(() => card.classList.remove('mo-dl-reveal'), 900)
          setPhase('gone')
        }, MORPH_MS + 30)
      } else {
        root.classList.add('mo-dl-fade')
        later(() => setPhase('gone'), 600)
      }
    }))
  }, [ready, failed, target])

  if (phase === 'gone') return null
  const text = step < STEPS.length ? STEPS[step] : SLOW
  return <div ref={rootRef} className={'mo-dl' + (phase === 'leaving' ? ' leaving' : '')}>
    <canvas ref={canvasRef} aria-hidden="true"/>
    <div className="mo-dl-status" role="status" aria-live="polite">
      <h2 className="mo-dl-title">
        <span className="mo-dl-grad">Verilerin </span>
        <span className="mo-dl-nw"><span className="mo-dl-grad">hazırlanıyor</span><span className="mo-dl-dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></span>
      </h2>
      <p className="mo-dl-step" key={text}>{text}</p>
    </div>
  </div>
}
