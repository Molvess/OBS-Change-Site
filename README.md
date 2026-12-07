<div align="center">
  <img src="public/icon.svg" width="76" height="76" alt="OBS-Change Site" />
  <h1>OBS-Change Site</h1>
  <p><strong>Akademik hayatın, daha anlaşılır bir arayüzde.</strong></p>
  <p>Mobil öğrenci paneli · Gerçek OBS bağlantısı · Açık / koyu tema</p>
  <img alt="React 19" src="https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" />
  <img alt="Node.js 24" src="https://img.shields.io/badge/Node.js-24-43853d?logo=nodedotjs&logoColor=white" />
</div>

OBS-Change Site, akademik kayıtları daha okunabilir bir web arayüzünde sunar. Arayüzün çalışma adı **ModernOBS**’dir. Mevcut bağlantı Yozgat Bozok Üniversitesi OBS sayfaları için geliştirilmiştir.

**Canlı site:** [obs-change-site.onrender.com](https://obs-change-site.onrender.com/) · [Kaynak kodu](https://github.com/Molvess/OBS-Change-Site)

> Bağımsız bir öğrenci projesidir; üniversitenin resmî uygulaması değildir. Form tabanlı bağlantı, resmî API/SSO entegrasyonu olarak sunulmaz. Proje deneme aşamasındadır.

## Özellikler

| Ekran | İşlev |
| --- | --- |
| Genel bakış | Akademik özet ve bugünün dersleri |
| Ders programı | Saat eksenli haftalık çizelge, süreye göre bloklar, çakışma yerleşimi ve ders detayları |
| Notlar | Ayrı akademik yıl ve Güz/Bahar seçimleri; yıl içi ve başarı notlarının ayrı gösterimi, renkli harfler ve sıralama |
| Transkript | Dönemler, dönem AKTS toplamı, kredi / AKTS, harf notları, sıralama ve OBS’nin yayımladığı ortalamalar |
| Devamsızlık | Seçili dönemin Listele sorgusu ve devam kayıtları |
| Profil | Temel öğrenci bilgileri |
| Demo | Gerçek hesap gerektirmeyen kurgusal kayıtlar |

Açık/koyu tema, profil sayfasından seçilebilen Klasik, Catppuccin ve Nord renk temaları, mobil alt gezinme, klavye erişimi ve azaltılmış hareket tercihi desteklenir. Geniş tablolar ve haftalık çizelge mobilde kendi alanında kaydırılır. OBS sayfası programları açıkça etiketliyorsa ÇAP/YAP kayıtları ayrı program sekmelerinde gösterilir; etiketsiz kaynakta program ayrımı tahmin edilmez.

Catppuccin ve Nord görünümleri, [Catppuccin](https://github.com/catppuccin/catppuccin) ve [Nord](https://github.com/nordtheme/nord) açık kaynak renk paletlerinden uyarlanmıştır (MIT lisansı). Her iki görünüm uygulamanın mevcut bileşenleriyle CSS değişkenleri üzerinden oluşturulur.

**Henüz yok:** gerçek sınav takvimi aktarımı, çevrimdışı kullanım, kalıcı oturum deposu ve çoklu instance desteği. Okunamayan gerçek kayıtların yerine demo veri konmaz.

## Nasıl çalışıyor?

```mermaid
flowchart LR
  A[Telefon veya masaüstü] -->|Aynı origin /api| B[Node backend]
  B -->|HTTPS form girişi| C[Resmî OBS]
  C -->|Akademik sayfalar| B
  B -->|Doğrulanmış JSON| A
  B --- D[Kullanıcıya özel geçici çerez deposu]
```

Backend, OBS’nin güncel form durumunu alıp giriş formunu gönderir. Her kullanıcı için ayrı OBS oturumu açılır. Akademik sayfalardan seçilmiş alanlar ayrıştırılır ve yeni arayüze JSON olarak aktarılır.

OBS parolası giriş sırasında uygulamanın backend’inden geçer. Parola uygulama tarafından diske veya loglara kaydedilmez. OBS çerezleri sunucu belleğinde kullanıcıya özel tutulur. [Güvenlik modeli](SECURITY.md) ve [bağlantı tasarımı](FORM-OBS.md) bu sınırları açıklar.

## Yerelde çalıştırma

**Gerekenler:** Node.js 24 ve pnpm 11.25.0.

```bash
git clone https://github.com/Molvess/OBS-Change-Site.git
cd OBS-Change-Site
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

[http://127.0.0.1:5173](http://127.0.0.1:5173) adresini aç. **Örnek verilerle keşfet**, gerçek hesap olmadan arayüzü incelemeyi sağlar. Canlı bağlantıyı yalnızca kendi hesabınla ve güvendiğin bir sunucuda kullan.

Geliştirmede Vite `5173`, backend `8787` portunu kullanır. `/api` istekleri Vite üzerinden backend’e yönlendirilir. Üniversite parolasını veya OBS çerezini `.env` içine koyma.

```bash
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
```

Testler gerçek hesap kullanmaz. Form durumu, yönlendirme sınırları, çerez yalıtımı, oturum süresi, hata davranışı, HTML eşlemesi ve takvim çakışmaları kurgusal verilerle sınanır.

## Render üzerinde yayınlama

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Molvess/OBS-Change-Site)

`render.yaml`, arayüzü ve API’yi **tek Node web servisi** olarak yayınlamaya hazırlar. Render’ın verdiği `onrender.com` adresi kullanılabilir; ayrıca domain satın almak zorunlu değildir. [Render web servisleri](https://render.com/docs/web-services)

Bu deponun canlı örneği Render'ın ücretsiz planında, Frankfurt bölgesinde çalışır. İlk açılış, servis uykuya geçmişse gecikebilir.

| Ayar | Değer |
| --- | --- |
| Runtime | Node.js 24 |
| Build | `corepack pnpm install --frozen-lockfile --prod=false && corepack pnpm build` |
| Start | `corepack pnpm start` |
| Health check | `/api/health` |
| Host | `0.0.0.0` |
| Origin | Render’ın sağladığı `RENDER_EXTERNAL_URL` |

Kendi domain’in bağlanırsa `APP_ORIGIN` değerini tam HTTPS origin’i olarak ayarla: örneğin `https://obs.example.org`. Sonuna yol veya `/` ekleme. Diğer sunucularda `NODE_ENV=production`, `APP_ORIGIN` ve gerektiğinde `PORT` / `HOST` ayarlanmalıdır. [.env.example](.env.example) örnekleri gösterir; uygulama `.env` dosyasını kendiliğinden yüklemez.

**Ücretsiz plan sınırı:** Render, 15 dakika boşta kalan ücretsiz web servisini uykuya alır ve yeniden başlatırken kendi yükleme ekranını gösterir. Bu ekran uygulamaya ulaşmadan gösterildiğinden uygulama koduyla değiştirilemez. Kesintisiz ilk açılış için uyumayan bir servis planı gerekir. Oturumlar bellekte olduğu için süreç yeniden başlatıldığında tekrar giriş gerekir. Bu yapı küçük ölçekli denemeler içindir. [Render ücretsiz plan sınırları](https://render.com/docs/free)

**Netlify:** Yalnızca `dist` klasörünü Netlify’a koymak canlı OBS bağlantısını çalıştırmaz. Backend bellekte oturum ve kalıcı Node süreci bekler. Netlify ön yüzü tercih edilirse ayrı backend veya oturum deposu tasarımı gerekir.

## Oturum ve gizlilik

- Kullanıcıya özel çerez deposu ve 60 saniyelik veri önbelleği.
- Rastgele `HttpOnly`, `SameSite=Strict`; üretimde `Secure` oturum çerezi.
- 20 dakika kullanılmayan oturum veya en geç iki saat sonunda yeniden giriş.
- Giriş denemelerinde hız sınırı; parolanın otomatik tekrar gönderilmemesi.
- Sabit OBS hedefi, aynı origin yönlendirme kontrolü ve HTTPS.
- CAPTCHA/MFA atlatılmaz; ek doğrulamada işlem durur.
- T.C. kimlik numarası, öğrenci fotoğrafı ve tam HTML API verisine dahil edilmez.

Açık kaynak olması, internetteki herhangi bir kopyaya parolanı güvenle girebileceğin anlamına gelmez. Gerçek hesap bilgilerini GitHub issue, PR, ekran görüntüsü veya test fixture’ı olarak paylaşma.

## Proje yapısı

```text
src/
  liveObs.tsx          # Canlı giriş ve öğrenci paneli
  obsViews.tsx         # Gerçek veri ekranları
  weeklyCalendar.tsx  # Saat eksenli ders çizelgesi
  calendarLayout.ts   # Dönem ve çakışma yerleşimi
  theme.css           # Ortak görsel tema
server/
  obsClient.ts        # HTTPS form ve OBS çerez deposu
  obsParser.ts        # HTML alan eşlemeleri
  obsRoutes.ts        # Oturum, önbellek ve canlı API
  app.ts              # Demo API ve statik dosya sunumu
  index.ts            # Sunucu başlangıcı
public/               # Simge ve web manifesti
render.yaml           # Tek servis yayın tanımı
```

## API özeti

| Uç | Amaç |
| --- | --- |
| `GET /api/health` | Servis sağlık durumu |
| `POST /api/obs/login` | Form tabanlı kullanıcı girişi |
| `GET /api/obs/session` | Canlı oturum durumu |
| `GET /api/obs/data` | Akademik kayıtlar ve alınamayan modüller |
| `DELETE /api/obs/session` | Canlı oturumu kapatma |
| `POST /api/session/demo` | Demo oturumu açma |
| `GET /api/snapshot` | Demo kayıtları |
| `DELETE /api/session` | Demo oturumunu kapatma |

## Katkı

Değişikliklerden sonra ilgili testleri ve derlemeyi çalıştır. OBS’nin HTML yapısı değiştiğinde ayrıştırıcıların güncellenmesi gerekebilir. Hata tekrar adımlarını gerçek kişi bilgileri içermeyen örneklerle paylaş.

Lisans henüz seçilmedi; depo otomatik olarak MIT veya başka bir açık kaynak lisansı verdiği anlamına gelmez.
