import './loader.css'

/** Sayfa ya da veri hazırlanırken görünen dönen yükleme göstergesi.
 *  Hızlı açılışlarda hiç görünmez: 0,35 sn sonra yumuşakça belirir. */
export function Loader({ label, inline }: { label?: string, inline?: boolean }) {
  return <div className={'mo-loader' + (inline ? ' inline' : '')} role="status" aria-live="polite">
    <div className="mo-spin" aria-hidden="true">
      <svg viewBox="0 0 56 56"><circle className="mo-track" cx="28" cy="28" r="25"/><circle className="mo-arc" cx="28" cy="28" r="25"/></svg>
      <span>m</span>
    </div>
    {label && <p>{label}</p>}
    <span className="mo-sr">Yükleniyor</span>
  </div>
}
