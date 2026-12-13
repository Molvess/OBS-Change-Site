import { useEffect, useLayoutEffect, useMemo, useRef, useState, Children, isValidElement, type CSSProperties, type ReactNode } from 'react'
import { Check, ChevronDown, Moon, RotateCcw, Sun } from 'lucide-react'
import { getDensity, getMenuStart, getReduceMotion, getThemeMode, setDensity, setMenuStart, setReduceMotion, setThemeMode, showNotice, type Density, type MenuStart, type ThemeMode } from './preferences'

type SortValue = string | number | null | undefined
export function useTableSort<T>(rows: T[], values: Record<string, (row: T) => SortValue>) {
  const [sort, setSort] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null)
  const sorted = useMemo(() => {
    if (!sort || !values[sort.key]) return rows
    const selector = values[sort.key]
    return [...rows].sort((a, b) => {
      const left = selector(a), right = selector(b)
      if (left == null || left === '') return right == null || right === '' ? 0 : 1
      if (right == null || right === '') return -1
      const result = typeof left === 'number' && typeof right === 'number'
        ? left - right
        : String(left).localeCompare(String(right), 'tr', { numeric: true, sensitivity: 'base' })
      return sort.direction === 'asc' ? result : -result
    })
  }, [rows, sort, values])
  const toggle = (key: string) => setSort(previous => previous?.key === key
    ? { key, direction: previous.direction === 'asc' ? 'desc' : 'asc' }
    : { key, direction: 'asc' })
  return { sorted, sort, toggle }
}

export function SortTh({ id, sort, toggle, children }: {
  id: string, sort: { key: string, direction: 'asc' | 'desc' } | null,
  toggle: (key: string) => void, children: ReactNode
}) {
  const active = sort?.key === id
  return <th className={id === 'letter' ? 'grade-letter-heading' : undefined} aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
    <button type="button" className="sort-heading" onClick={() => toggle(id)} title={`${children} sütununu sırala`}>
      {children}
    </button>
  </th>
}

export function letterTone(letter: string | null | undefined) {
  if (!letter) return 'pending'
  const value = letter.trim().toLocaleUpperCase('tr-TR')
  if (['AA', 'BA', 'AB', 'A'].includes(value)) return 'letter-excellent'
  if (['BB', 'CB', 'BC', 'B'].includes(value)) return 'letter-good'
  if (['CC', 'DC', 'CD', 'C'].includes(value)) return 'letter-warning'
  return 'letter-other'
}

/** Seçim grubu: seçili öğenin arkasında, menüdeki damlacık gibi kayan tek bir zemin. Seçili düğme '.selected' veya '.on' sınıfı taşır. */
export function SlideGroup({ className, label, dep, children, keepMotion }: { className: string, label: string, dep: unknown, children: ReactNode, keepMotion?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<{ x: number, y: number, w: number, h: number } | null>(null)
  const [ready, setReady] = useState(false)
  const measure = () => {
    const el = ref.current?.querySelector<HTMLElement>('.selected,.on')
    setBox(el ? { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight } : null)
  }
  useLayoutEffect(measure, [dep])
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true))
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    if (ref.current) ro?.observe(ref.current)
    return () => { cancelAnimationFrame(frame); ro?.disconnect() }
  }, [])
  return <div ref={ref} className={className + ' slide-group'} role="group" aria-label={label} data-ready={ready} data-keep={keepMotion || undefined}>
    {box && <span className="slide-pill" aria-hidden="true" style={{ transform: `translate(${box.x}px,${box.y}px)`, width: box.w, height: box.h }} />}
    {children}
  </div>
}

function Choice<T extends string>({ label, hint, value, options, onChange, keepMotion }: { label: string, hint: string, value: T, options: { id: T, text: string }[], onChange: (v: T) => void, keepMotion?: boolean }) {
  return <div className="setting-row"><div className="setting-copy"><strong>{label}</strong><small>{hint}</small></div>
    <SlideGroup className="segmented" label={label} dep={value} keepMotion={keepMotion}>
      {options.map(o => <button key={o.id} type="button" className={value === o.id ? 'selected' : ''} aria-pressed={value === o.id} onClick={() => onChange(o.id)}>{o.text}</button>)}
    </SlideGroup></div>
}


function ThemeTile({ id, text, icon, active, onPick }: { id: ThemeMode, text: string, icon: ReactNode, active: boolean, onPick: (v: ThemeMode) => void }) {
  return <button type="button" className={'st-tile' + (active ? ' on' : '')} aria-pressed={active} onClick={() => onPick(id)}>
    <span className={'st-prev ' + id} aria-hidden="true"><i /><i /><i /></span>
    <span className="st-tile-label">{icon}{text}</span>
  </button>
}

export function SettingsPage() {
  const [mode, setMode] = useState<ThemeMode>(getThemeMode)
  const [motion, setMotion] = useState(getReduceMotion)
  const [density, setDens] = useState<Density>(getDensity)
  const [menu, setMenu] = useState<MenuStart>(getMenuStart)
  const [spin, setSpin] = useState(0)
  const reset = () => {
    setMode('light'); setThemeMode('light'); setDens('comfortable'); setDensity('comfortable'); setMenu('last'); setMenuStart('last'); setMotion(false); setReduceMotion(false)
    setSpin(n => n + 1)
    showNotice({ title: 'Tercihler sıfırlandı', text: 'Ayarlar varsayılan değerlere döndürüldü.' })
  }
  return <div className="gr-page st-page">
    <div className="page-heading"><div><h1>Ayarlar</h1></div></div>
    <div className="st-grid">
      <section className="tr-term st-card" style={{ '--i': 0 } as CSSProperties}>
        <div className="tr-term-head pf-head"><h2>Görünüm</h2></div>
        <SlideGroup className="st-tiles" label="Görünüm" dep={mode}>
          <ThemeTile id="light" text="Açık" icon={<Sun size={15} />} active={mode === 'light'} onPick={v => { setMode(v); setThemeMode(v) }} />
          <ThemeTile id="dark" text="Koyu" icon={<Moon size={15} />} active={mode === 'dark'} onPick={v => { setMode(v); setThemeMode(v) }} />
        </SlideGroup>
        <Choice label="Tablo yoğunluğu" hint="Notlar, transkript, devamsızlık, sınavlar ve profildeki satır aralığı." value={density} onChange={v => { setDens(v); setDensity(v) }}
          options={[{ id: 'comfortable', text: 'Rahat' }, { id: 'compact', text: 'Sıkı' }]} />
      </section>
      <section className="tr-term st-card" style={{ '--i': 1 } as CSSProperties}>
        <div className="tr-term-head pf-head"><h2>Davranış</h2></div>
        <Choice label="Yan menü" hint="Sayfa açılırken menünün durumu." value={menu} onChange={v => { setMenu(v); setMenuStart(v) }}
          options={[{ id: 'last', text: 'Son bıraktığım' }, { id: 'open', text: 'Hep açık' }, { id: 'closed', text: 'Hep kapalı' }]} />
        <Choice label="Hareketi azalt" hint="Geçiş animasyonlarını kapatır." value={motion ? 'on' : 'off'} onChange={v => { setMotion(v === 'on'); setReduceMotion(v === 'on') }} keepMotion
          options={[{ id: 'off', text: 'Kapalı' }, { id: 'on', text: 'Açık' }]} />
        <div className="setting-row"><div className="setting-copy"><strong>Varsayılana dön</strong><small>Tüm tercihleri ilk haline getirir.</small></div>
          <button type="button" className="st-reset" onClick={reset}><RotateCcw key={spin} size={14} className={spin ? 'spin' : undefined} />Sıfırla</button></div>
      </section>
    </div>
  </div>
}

/** Tarayıcının açılır listesi yerine sitenin kendi listesi. <select> gibi kullanılır: <option> çocukları alır. */
export function Dropdown({ value, onChange, children, ...rest }: { value: string, onChange: (event: { target: { value: string } }) => void, children: ReactNode, 'aria-label': string }) {
  const options = Children.toArray(children).flatMap(child => isValidElement<{ value?: string | number, children?: ReactNode }>(child) ? [{ value: String(child.props.value), label: child.props.children }] : [])
  const current = Math.max(0, options.findIndex(o => o.value === String(value)))
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(current)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    window.addEventListener('pointerdown', outside)
    return () => window.removeEventListener('pointerdown', outside)
  }, [open])
  const show = () => { setActive(current); setOpen(true) }
  const pick = (next: string) => { setOpen(false); if (next !== String(value)) onChange({ target: { value: next } }) }
  return <div className="dd" ref={root} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
    <button type="button" className="dd-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={rest['aria-label']} onClick={() => open ? setOpen(false) : show()}
      onKeyDown={e => {
        if (e.key === 'Escape') setOpen(false)
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) show(); else setActive(v => (v + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length) }
        else if (open && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(options[active].value) }
      }}>
      <span>{options[current]?.label}</span><ChevronDown size={15} aria-hidden="true"/>
    </button>
    {open && <div className="dd-menu" role="listbox">
      <SlideGroup className="dd-list" label={rest['aria-label']} dep={active}>
        {options.map((o, i) => <button key={o.value} type="button" role="option" tabIndex={-1} aria-selected={i === current} className={i === active ? 'on' : ''} onPointerEnter={() => setActive(i)} onClick={() => pick(o.value)}>
          <span>{o.label}</span>{i === current && <Check size={14} aria-hidden="true"/>}
        </button>)}
      </SlideGroup>
    </div>}
  </div>
}
