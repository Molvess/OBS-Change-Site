import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDown, ArrowUp } from 'lucide-react'

type Value = string | number | null | undefined
/** `first`: ilk tıkta kullanılan yön; `hints`: [ilk tık, ikinci tık] yazısı */
export type Column<T> = { value: (row: T) => Value, first: 'asc' | 'desc', hints: [string, string] }
type Sort = { key: string, step: 0 | 1 } | null
type Hint = { text: string, x: number, y: number, n: number } | null

/** Başlığa tıklayınca sıralar: 1. tık ilk yön, 2. tık tersi, 3. tık varsayılan sıra. Boş değerler hep sonda kalır. */
export function useColumnSort<T>(rows: T[], columns: Record<string, Column<T>>) {
  const [sort, setSort] = useState<Sort>(null)
  const column = sort ? columns[sort.key] : undefined
  let sorted = rows
  if (sort && column) {
    const dir = (column.first === 'asc') === (sort.step === 0) ? 1 : -1
    sorted = [...rows].sort((a, b) => {
      const l = column.value(a), r = column.value(b)
      if (l == null || l === '') return r == null || r === '' ? 0 : 1
      if (r == null || r === '') return -1
      return dir * (typeof l === 'number' && typeof r === 'number' ? l - r : String(l).localeCompare(String(r), 'tr', { numeric: true }))
    })
  }
  const toggle = (key: string) => {
    const next: Sort = sort?.key !== key ? { key, step: 0 } : sort.step === 0 ? { key, step: 1 } : null
    setSort(next)
    return next ? columns[key].hints[next.step] : 'Varsayılan sıra'
  }
  const arrow = (key: string) => sort?.key === key ? ((columns[key].first === 'asc') === (sort.step === 0) ? 'asc' : 'desc') : null
  return { sorted, toggle, arrow, reset: () => setSort(null) }
}

/** Liste başlığı. `cells` sırasıyla sütunlar; boş sütun için null. */
export function SortHead({ className, cells, toggle, arrow }: { className: string, cells: ([string, string] | null)[], toggle: (key: string) => string, arrow: (key: string) => 'asc' | 'desc' | null }) {
  const [hint, setHint] = useState<Hint>(null)
  useEffect(() => {
    if (!hint) return
    const hide = () => setHint(null)
    const timer = setTimeout(hide, 1600)
    window.addEventListener('scroll', hide, { passive: true, once: true })
    return () => { clearTimeout(timer); window.removeEventListener('scroll', hide) }
  }, [hint])
  return <div className={className}>
    {cells.map((cell, i) => {
      if (!cell) return <span key={i}/>
      const [key, label] = cell, dir = arrow(key)
      return <span key={key}><button type="button" className={`col-sort ${dir ? 'on' : ''}`} title={`${label} sütununa göre sırala`} onClick={e => {
        const r = e.currentTarget.getBoundingClientRect(), text = toggle(key)
        setHint(previous => ({ text, x: r.left + r.width / 2, y: r.top - 4, n: (previous?.n ?? 0) + 1 }))
      }}>{label}{dir === 'asc' && <ArrowUp size={11} aria-hidden="true"/>}{dir === 'desc' && <ArrowDown size={11} aria-hidden="true"/>}</button></span>
    })}
    {hint && createPortal(<div key={hint.n} className="col-hint" role="status" style={{ left: hint.x, top: hint.y }}>{hint.text}</div>, document.body)}
  </div>
}
