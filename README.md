# Yörünge — Kişisel Çalışma ve Öğrenme Planı

**Canlı Uygulama:** https://miragunesorhan.github.io/yorunge/

Yörünge; üniversite dersleri, yabancı dil, yazılım, sınav hazırlığı, kitap okuma veya kişisel gelişim için kullanabileceğin **ücretsiz, herkese açık, üyeliksiz ve tarayıcıda tamamen yerel çalışan** bir çalışma ve öğrenme planlayıcısıdır.

## Öne Çıkan Özellikler

- **Temiz başlangıç ve ilk kullanım rehberi:** Hiçbir kişisel veri veya sahte örnek kayıt olmadan boş ve sade bir çalışma alanıyla başlar; kapatılıp yeniden açılabilen adım adım başlangıç rehberi sunar.
- **Dinamik ders / öğrenme alanı yönetimi:** İstediğin kadar ders veya öğrenme alanı ekle, düzenle, önceliğe veya ada göre sırala, **arşivle** (geçmiş raporlarını koruyarak) veya sil.
- **Konu ve alt başlık takibi:** Her alan için konu/alt başlık ekle, ilerleme yüzdesi, hedef süre, hedef tarih ve not gir, yukarı/aşağı (`↑`/`↓`) düğmeleriyle sırala.
- **Canlı çalışma zamanlayıcısı ve kronometre:** İki modlu odak zamanlayıcısı (mola düşümlü oturum kaydı) ve 100ms hassasiyetli **Kronometre** (Başlat/Durdur/Devam et, Tur/Lap kaydı, sıfırlama ve ölçümü tek tıkla çalışma kaydına aktarma). Her iki sayaç da sayfa yenilense bile `localStorage` üzerinden korunur.
- **Türkçe / İngilizce dil desteği:** Üst çubuktan veya Ayarlar bölümünden tek tıkla Türkçe (`TR`) ve İngilizce (`EN`) arasında anlık geçiş yapılır; tercih tarayıcıda saklanır.
- **Haftalık çalışma planı:** Herhangi bir hafta/yıl arasında gezin, çakışma kontrollü çalışma blokları planla, blok durumunu (`Planlandı` / `Tamamlandı` / `Tamamlanmadı`) ve planlanan vs. gerçekleşen net süreyi ayrı takip et.
- **İlerleme, istatistik ve raporlar:** Günlük, haftalık, aylık ve tüm zamanlar net çalışma süreleri; **son 4 haftanın ayrı ayrı çubuk raporu**, arşivlenen dersleri de koruyan ders/alan süre dağılımı ve haftalık hedef takibi.
- **Okuma alışkanlığı ve günlük alışkanlıklar:** Kitap/okuma ekle, sayfa ve dakika kayıtlarıyla ilerleme çubuklarını izle, günlük alışkanlıklarda seri (streak) takip et.
- **Hedefler, yaklaşan sınavlar ve not takibi:** Geçmiş tarihler “Yaklaşan” listesinden otomatik ayrılır. Her ders için özel değerlendirme ağırlıkları tanımlanır; ağırlık toplamı `%100` değilse hesaplama öncesi açık uyarı gösterilir.
- **İsteğe bağlı cihaz içi AI yardımcısı:** Desteklenen tarayıcılarda yerel `LanguageModel` API’sini kullanır; desteklenmeyen tarayıcılarda dürüstçe bilgi verir. Hiçbir harici API anahtarı veya harici sohbet bağlantısı yoktur.
- **Gizlilik ve veri yönetimi:** Tüm veriler yalnızca kullandığın tarayıcının `localStorage` alanında saklanır; cihazlar arası otomatik senkronizasyon yoktur. Tek tıkla JSON yedeği dışa aktarabilir, şema doğrulamalı olarak içe aktarabilir veya tüm verilerini silebilirsin.

## Yerel Kullanım ve Geliştirme

Hiçbir derleme adımı veya sunucu gerekmez:

- Doğrudan [`index.html`](index.html) dosyasını modern bir tarayıcıda açabilirsin, veya
- Statik sunucu üzerinden (GitHub Pages vb.) yayınlayabilirsin.

Otomatik testleri çalıştırmak için Node.js 20+ yeterlidir:

```bash
node --test tests/*.test.mjs
```

## Lisans

[MIT](LICENSE)
