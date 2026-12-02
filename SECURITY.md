# Güvenlik ve kişisel veriler

Lütfen parola, öğrenci numarası, OBS çerezi, kimlik numarası veya kişisel not dökümünü GitHub issue/PR içine eklemeyin. Hataları bildirirken yalnızca hassas bilgi içermeyen hata kodunu ve tekrar adımlarını paylaşın.

## Oturum modeli

- OBS parolası giriş isteğinde backend üzerinden resmî HTTPS OBS adresine iletilir; uygulama parolayı diske veya loglara kaydetmez.
- Sunucu, her kullanıcı için ayrı bir bellekte çerez deposu ve veri önbelleği tutar. Bellek içinde bulunması, sunucunun bir güven sınırı olduğu anlamına gelir.
- Tarayıcıya rastgele `HttpOnly`, `SameSite=Strict` ve üretimde `Secure` oturum çerezi verilir.
- Oturum 20 dakika kullanılmadığında veya en geç iki saat sonunda sona erer. Süreç yeniden başlatılırsa yeniden giriş gerekir.
- Çıkış yerel oturumu siler; üniversitenin diğer cihazlardaki oturumlarını kapattığı iddia edilmez.
- Giriş otomatik tekrarlanmaz. CAPTCHA/MFA atlatılmaz. HTML doğrudan arayüze basılmaz; seçilmiş metin alanları ayrıştırılır.

Bu proje deneme aşamasındadır; bağımsız güvenlik denetiminden geçmemiştir. Açık kaynak olması tek başına barındırılan bir kopyanın güvenilir olduğunu göstermez. Tanımadığınız bir kopyaya üniversite parolanızı girmeyin.

## Yayın sınırları

Mevcut oturum deposu tek Node süreci içindir. Birden fazla instance, serverless fonksiyon veya kalıcı oturum gereksinimi için uygun, kullanıcılar arasında yalıtılmış bir depo tasarlanmalıdır. Render ücretsiz planının uyku/yeniden başlatma davranışı oturumları sonlandırabilir. Reverse proxy arkasındaki IP tabanlı giriş sınırı birden fazla kullanıcıyı birlikte etkileyebilir; mevcut yayın küçük ölçekli deneme içindir.

Güvenlik açığı şüphesinde ayrıntıları ve gerçek hesap bilgilerini herkese açık paylaşmayın. GitHub deposunun Security bölümünde özel bildirim açıksa onu kullanın. Proje için ayrıca bir güvenlik iletişim adresi henüz tanımlanmamıştır.
