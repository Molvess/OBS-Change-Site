# ModernOBS

Yozgat Bozok Üniversitesi OBS kayıtlarını telefon ve bilgisayarda okunabilir bir arayüzde gösteren bağımsız öğrenci projesi. Üniversitenin resmî uygulaması değildir.

**Canlı adres** [modernobs.vercel.app](https://modernobs.vercel.app)

Genel bakış, haftalık ders programı, notlar, transkript, devamsızlık ve profil ekranları vardır. Örnek verilerle hesap açmadan arayüz incelenebilir. Gerçek hesapla girişte uygulamanın Node sunucusu üniversitenin form tabanlı OBS sayfalarını okur. Parola diske veya loglara kaydedilmez. OBS oturumu sunucu belleğinde geçici tutulur. Üniversitenin resmî API veya SSO entegrasyonu kullanılmaz. Daha fazla bilgi için [SECURITY.md](SECURITY.md) ve [FORM-OBS.md](FORM-OBS.md) dosyalarına bak.

## Teknolojiler

- React 19, TypeScript, React Router ve Vite ile arayüz
- Node.js 24, `tsx`, Cheerio, Tough Cookie ve Zod ile sunucu ve veri ayrıştırma
- Vitest ile testler, pnpm ile paket yönetimi
- Northflank üzerinde sürekli çalışan Node servisi, Vercel üzerinde sabit HTTPS adresi

## Yerelde çalıştırma

Node.js 24 ve pnpm 11.25.0 kurulu olmalı.

```bash
git clone https://github.com/Molvess/OBS-Change-Site.git
cd OBS-Change-Site
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

Arayüz `http://127.0.0.1:5173` adresinde açılır. Geliştirme sırasında `/api` istekleri yerel Node sunucusuna gider. Kontroller için `corepack pnpm test` ve `corepack pnpm build` çalıştır.

## Yayınlama

1. Repoyu Northflank'ta bir Node servisi olarak bağla. Kurulumda `corepack pnpm install --frozen-lockfile --prod=false && corepack pnpm build`, başlatmada `corepack pnpm start` kullan. Node.js 24 ve `NODE_ENV=production` ayarla. Sağlık adresi `/api/health`.
2. Servisin HTTPS `code.run` adresinin çalıştığını doğrula. `APP_ORIGIN` değerini kullanıcıların tarayıcıda göreceği tam HTTPS adresi olarak ayarla. Örnek değer `https://modernobs.vercel.app`. Bu değerin sonunda `/` bulunmamalı.
3. Vercel'de bir proje oluştur ve gelen tüm yolları Northflank adresine yönlendiren bir `vercel.json` ile yayınla. Yönlendirme için [Vercel rewrites belgelerine](https://vercel.com/docs/routing/rewrites) bak. Mevcut canlı kurulumda Vercel adresi tarayıcıda sabit kalır ve `/api` çağrıları dahil tüm istekleri Northflank'a iletir.

Vercel yönlendirmesi kendi başına OBS oturumlarını saklamaz. Node servisi tek instance çalışmalı, çünkü oturumlar bellekte tutulur. Sunucu yeniden başlarsa kullanıcı tekrar giriş yapar. Render için alternatif tek servis tanımı [render.yaml](render.yaml) dosyasında bulunur.

Gerçek hesap bilgilerini kaynak koda, `.env` dosyasına, issue'lara veya testlere ekleme. OBS HTML yapısı değişirse [server/obsParser.ts](server/obsParser.ts) alan eşlemesi güncellenmelidir.
