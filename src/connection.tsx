import { useState } from 'react'
import { getObsConnection, type ObsConnection } from './api'

export function ConnectionStatus() {
  const [result,setResult] = useState<ObsConnection | null>(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState(false)
  const check = async () => {
    setBusy(true); setError(false)
    try { setResult(await getObsConnection()) }
    catch { setError(true) }
    finally { setBusy(false) }
  }
  return <section className="panel connection-panel"><div className="panel-heading"><h2>Üniversite bağlantısı</h2><button className="select" disabled={busy} onClick={()=>void check()}>{busy?'Kontrol ediliyor…':'Bağlantıyı kontrol et'}</button></div><div className="connection-body">
    <p>ModernOBS şu anda örnek verilerle çalışıyor. Gerçek hesaba giriş ve akademik veri bağlantısı henüz etkin değil.</p>
    {error&&<p role="alert">Kontrol tamamlanamadı. Daha sonra tekrar deneyebilirsin.</p>}
    {result&&<div role="status"><strong>{result.status==='reachable'?'OBS giriş sayfasına erişilebiliyor':result.status==='unexpected_page'?'OBS beklenenden farklı bir sayfa döndürdü':'OBS’ye şu anda ulaşılamıyor'}</strong><p>Bu kontrol yalnızca giriş sayfasının erişilebilirliğini ölçer. Hesabına giriş yapmaz.</p><small>Son kontrol: {new Date(result.checkedAt).toLocaleString('tr-TR')}</small></div>}
    <a className="text-link" href="https://obs.bozok.edu.tr/login.aspx" target="_blank" rel="noopener noreferrer">Resmî OBS’yi aç ↗</a>
  </div></section>
}
