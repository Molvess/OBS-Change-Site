// Kullanıcı tercihleri: yalnızca tarayıcıda (localStorage) saklanır, sunucuya gitmez.
export type ThemeMode = 'light' | 'dark' | 'system'
export type Density = 'comfortable' | 'compact'
export type MenuStart = 'last' | 'open' | 'closed'

const KEYS = {
  mode: 'modernobs-theme-mode',
  theme: 'modernobs-theme',
  motion: 'modernobs-reduce-motion',
  density: 'modernobs-density',
  menu: 'modernobs.sidebar.start'
}
export const THEME_EVENT = 'modernobs-theme-change'

function read(key: string) { try { return localStorage.getItem(key) } catch { return null } }
function write(key: string, value: string) { try { localStorage.setItem(key, value) } catch { /* özel mod vb. */ } }

const dark = () => window.matchMedia('(prefers-color-scheme: dark)')

export function getThemeMode(): ThemeMode {
  const saved = read(KEYS.mode)
  if (saved === 'light' || saved === 'dark') return saved
  if (saved === 'system') return dark().matches ? 'dark' : 'light' // "Sistemle aynı" seçeneği kaldırıldı
  return read(KEYS.theme) === 'dark' ? 'dark' : 'light' // eski sürümden gelen tek düğmeli seçim
}
export function resolveTheme(mode = getThemeMode()): 'light' | 'dark' {
  return mode === 'system' ? (dark().matches ? 'dark' : 'light') : mode
}
export function setThemeMode(mode: ThemeMode) {
  write(KEYS.mode, mode)
  const theme = resolveTheme(mode)
  write(KEYS.theme, theme)
  document.documentElement.dataset.theme = theme
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: theme }))
}

export function getReduceMotion() { return read(KEYS.motion) === '1' }
export function setReduceMotion(on: boolean) {
  write(KEYS.motion, on ? '1' : '0')
  document.documentElement.dataset.motion = on ? 'reduce' : 'full'
}

export function getDensity(): Density { return read(KEYS.density) === 'compact' ? 'compact' : 'comfortable' }
export function setDensity(value: Density) {
  write(KEYS.density, value)
  document.documentElement.dataset.density = value
}

export function getMenuStart(): MenuStart {
  const saved = read(KEYS.menu)
  return saved === 'open' || saved === 'closed' ? saved : 'last'
}
export const MENU_EVENT = 'modernobs-menu-start'
export function setMenuStart(value: MenuStart) {
  write(KEYS.menu, value)
  window.dispatchEvent(new CustomEvent(MENU_EVENT, { detail: value }))
}

/** Soldan gelen bildirim kartında kısa bir haber göster (ör. "Tercihler sıfırlandı"). */
export const NOTICE_EVENT = 'modernobs-notice'
export type Notice = { title: string, text: string }
export function showNotice(notice: Notice) {
  window.dispatchEvent(new CustomEvent<Notice>(NOTICE_EVENT, { detail: notice }))
}

/** Uygulama açılırken bir kez çağrılır. */
export function initPreferences() {
  try { localStorage.removeItem('modernobs-palette') } catch { /* eski renk teması seçimi artık yok */ }
  delete document.documentElement.dataset.palette
  setReduceMotion(getReduceMotion())
  setDensity(getDensity())
  setThemeMode(getThemeMode())
  // Sekme arka plandayken (görünmüyorken) çalışan animasyonlar durur, geri gelince kaldığı yerden sürer
  let frozen: Animation[] = []
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      frozen = document.getAnimations().filter(a => a.playState === 'running')
      frozen.forEach(a => a.pause())
    } else {
      frozen.forEach(a => { try { a.play() } catch { /* animasyon bu arada bitmiş olabilir */ } })
      frozen = []
    }
  })
  // "Sistemle aynı" seçiliyken işletim sistemi teması değişirse takip et
  dark().addEventListener('change', () => { if (getThemeMode() === 'system') setThemeMode('system') })
}
