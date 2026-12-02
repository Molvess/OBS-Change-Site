# Form tabanlı bağlantı

## Seçilen model

ModernOBS backend'i her kullanıcı için ayrı, yalnızca bellekte yaşayan bir OBS çerez deposu açar. Giriş formu her denemede OBS'den yeniden alınır; VIEWSTATE ve EVENTVALIDATION aynı oturumda POST edilir. Parola sadece bu istek boyunca kullanılır. OBS çerezleri tarayıcıya, diske ve loglara çıkmaz. Tarayıcıya rastgele HttpOnly/SameSite oturum kimliği verilir.

| Risk | Uygulanan sınır |
|---|---|
| Hesaplar arası veri karışması | Her oturum için ayrı CookieJar ve veri önbelleği |
| Parola veya oturum sızması | Log/persist yok; URL'lerde parola yok; HTTPS OBS hedefi sabit |
| Yanlış sunucuya veri gönderme | Aynı OBS origin'i dışına yönlendirme ve form action engeli |
| Hesap kilitlenmesi | Otomatik giriş tekrarı yok; giriş denemelerinde hız sınırı |
| Sahte istek | Origin denetimi; JSON içerik türü; gövde boyut sınırı |
| Süresi biten OBS oturumu | Giriş sayfasına dönüşte yerel oturum sonlanır; tekrar giriş gerekir |
| HTML değişimi | Beklenen tablo yoksa boş başarı yerine açık hata; örnek veriye düşüş yok |
| HTML kaynaklı script | Yalnızca seçilmiş metin alanları JSON'a çevrilir; uzak HTML çalıştırılmaz |
| Üniversiteye yük | Sıralı sayfa okumaları, oturum başına kısa önbellek ve tek eşzamanlı yenileme |

Yerel deneme localhost üzerinden yapılır. Yayında HTTPS ve doğru APP_ORIGIN zorunludur. Sunucu belleği güven sınırıdır; bu prototip süreç yeniden başlatıldığında bütün oturumları kaybeder. CAPTCHA/MFA çıkarsa otomasyon durur; doğrulama atlanmaz. Çıkış yerel depo ve verileri siler; üniversitenin tüm cihazlardaki oturumlarını kapatma iddiası yoktur.

## Doğrulama sırası

1. Kamuya açık giriş formu alanları ve aynı-origin action doğrulaması.
2. Sahte yanıtlarla çerez yalıtımı, yönlendirme sınırı, hatalı parola, oturum süresi ve tablo ayrıştırma testleri.
3. Yerel giriş ekranında kullanıcının kendisinin girdiği bilgilerle tek canlı giriş.
4. Canlı yanıttan sayfa başına yalnızca veri sayısı/durum teşhisi; kişisel HTML test fixture'ı yapılmaz.
5. Yeni arayüzde gerçek veri, yenileme ve çıkış doğrulaması.
