import { useMemo, useState, type ReactNode } from 'react'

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

export const palettes = [
  { id: 'navy', label: 'Klasik', description: 'ModernOBS görünümü' },
  { id: 'catppuccin', label: 'Catppuccin', description: 'Yumuşak pastel renkler' },
  { id: 'nord', label: 'Nord', description: 'Buz mavisi ve sakin tonlar' }
] as const

export function ThemePicker() {
  const [palette, setPalette] = useState(() => {
    const saved = localStorage.getItem('modernobs-palette')
    return palettes.some(item => item.id === saved) ? saved : 'navy'
  })
  return <section className="panel theme-picker"><div className="panel-heading"><h2>Görünüm teması</h2></div>
    <div className="theme-options" role="group" aria-label="Renk teması">
      {palettes.map(item => <button key={item.id} type="button" className={`theme-option theme-option-${item.id} ${palette === item.id ? 'selected' : ''}`}
        aria-pressed={palette === item.id} onClick={() => { setPalette(item.id); document.documentElement.dataset.palette = item.id; localStorage.setItem('modernobs-palette', item.id) }}>
        <span className="theme-swatch" aria-hidden="true"/><span className="theme-option-copy"><strong>{item.label}</strong><small>{item.description}</small></span>
      </button>)}
    </div>
    <p className="theme-credit">Catppuccin ve Nord açık kaynak renk paletlerinden uyarlanmıştır. Açık/koyu görünümü üst menüden değiştirebilirsin.</p>
  </section>
}
