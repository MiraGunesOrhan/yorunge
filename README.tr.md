# Yörünge — Kişisel Çalışma ve Öğrenme Planı

> **Dil / Language:** [English](README.md) · **Türkçe**

[![CI](https://github.com/MiraGunesOrhan/yorunge/actions/workflows/ci.yml/badge.svg)](https://github.com/MiraGunesOrhan/yorunge/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/MiraGunesOrhan/yorunge/actions/workflows/pages.yml/badge.svg)](https://github.com/MiraGunesOrhan/yorunge/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-17483f.svg)](LICENSE)
[![Languages](https://img.shields.io/badge/Lang-TR%20%7C%20EN-2e7d6b.svg)](#dil-desteği-tr--en)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-4f7fa3.svg)](#proje-mimarisi)

> **Canlı Uygulama / Live Demo:** https://miragunesorhan.github.io/yorunge/

**Yörünge**; üniversite dersleri, yabancı dil, yazılım, sınav hazırlığı, kitap okuma veya kişisel gelişim için tasarlanmış **ücretsiz, herkese açık, üyeliksiz ve tarayıcıda tamamen yerel çalışan** bir çalışma ve öğrenme alanıdır.

Hiçbir sunucuya veri göndermez, hesap oluşturma istemez ve sıfır bağımlılıkla doğrudan tarayıcıda (veya GitHub Pages üzerinde) çalışır.

---

## Temel Özellikler

| Alan | Özellikler |
| :--- | :--- |
| **Temiz Başlangıç & Rehber** | İlk açılışta hiçbir kişisel veri veya sahte örnek kayıt içermez. Kapatılıp istenildiğinde yeniden açılabilen adım adım ilk kullanım rehberi sunar. |
| **Dinamik Ders / Öğrenme Alanları** | İstediğin kadar ders veya öğrenme alanı oluştur (ör. İngilizce, Yazılım, ALES, Matematik, Kitap Okuma); öncelik/ada göre sırala, renk ve haftalık hedef ata, **arşivle** (geçmiş raporlar korunur) veya sil. |
| **Konu & Alt Başlık Yönetimi** | Her alan için konu ekle, ilerleme yüzdesi (`%0–100`), hedef süre, hedef tarih ve not gir; `↑`/`↓` düğmeleriyle sırala. |
| **Odak Zamanlayıcısı** | Ders/konu seçerek canlı odak oturumu başlat, mola ver, devam et, bitir ve kaydet veya iptal et. Mola süresi net çalışma süresinden otomatik ayrılır; sayfa yenilense bile devam eden oturum korunur ve çift kayıt engellenir. |
| **Kronometre (Stopwatch)** | `00:00:00.0` (100 ms) hassasiyetli kronometre; Başlat / Durdur / Devam et, ara süreli **Tur (Lap)** tablosu, sıfırlama, yenileme koruması ve ölçümü tek tıkla çalışma kaydına aktarma. |
| **Haftalık Çalışma Planı** | Herhangi bir hafta/yıl arasında gezin, çakışma kontrollü çalışma blokları ekle, durum (`Planlandı` / `Tamamlandı` / `Tamamlanmadı`) ve planlanan vs. gerçekleşen net süreyi ayrı takip et, günlük hızlı görevler ekle. |
| **İlerleme & Raporlar** | Günlük, haftalık, aylık ve tüm zamanlar net süre özetleri; **son 4 haftanın ayrı çubuk grafiği**, arşivli alanları koruyan süre dağılımı ve haftalık hedef gerçekleşme oranı. |
| **Okuma & Alışkanlık Takibi** | Kitap/okuma ekle, sayfa ve dakika kayıtlarıyla ilerleme çubuklarını izle; günlük alışkanlıklarda gelecek gün kilitli seri (streak) takibi yap. |
| **Hedefler, Sınavlar & Notlar** | Tarihli hedef ve sınavlarda otomatik gün sayacı (geçmiş tarihler “Yaklaşan” listesinden otomatik ayrılır). Her ders için özel değerlendirme ağırlıkları tanımlanır; ağırlık toplamı `%100` değilse hesaplama öncesi açık uyarı gösterilir. |
| **Dil Desteği (`TR / EN`)** | Üst çubuktan (`🌐 EN` / `🌐 TR`) veya Ayarlar bölümünden anlık Türkçe–İngilizce geçiş; tarih, süre, bildirim ve doğrulama mesajları dahil tam yerelleştirme. |
| **İsteğe Bağlı Cihaz İçi AI** | Desteklenen tarayıcılarda yerleşik `LanguageModel` API’sini kullanır; desteklenmeyen tarayıcılarda dürüstçe bilgi verir. Harici API anahtarı veya harici sohbet bağlantısı yoktur. |
| **Tema, PWA & Erişilebilirlik** | Sistem temasına duyarlı açık/koyu mod (WCAG AA kontrast), klavye/ekran okuyucu uyumlu erişilebilirlik, mobil duyarlı düzen ve PWA yükleme desteği. |

---

## Gizlilik ve Veri Yönetimi

- **Tamamen yerel saklama:** Tüm veriler yalnızca kullandığın tarayıcının `localStorage` alanında saklanır; hiçbir sunucuya veya üçüncü taraf servise gönderilmez.
- **Kullanılan tarayıcı anahtarları:**
  - `yorunge-workspace-v2` — Çalışma alanı verileri (`schemaVersion: 2`)
  - `yorunge-theme` — Açık/koyu tema tercihi (`light` / `dark`)
  - `yorunge-lang` — Arayüz dili tercihi (`tr` / `en`)
- **Senkronizasyon sınırı:** Cihazlar veya tarayıcılar arasında otomatik senkronizasyon yoktur. Tarayıcı verileri temizlenirse yerel kayıtlar silinebilir.
- **JSON Yedekleme & İçe Aktarma:** *Ayarlar ve Veri Yönetimi* bölümünden tüm verilerini tek tıkla JSON olarak dışa aktarabilir, şema doğrulamalı (`validateState`) içe aktarma ile başka bir cihaza taşıyabilir veya onaylı olarak tüm yerel verilerini silebilirsin. Bozuk/geçersiz bir dosya yüklendiğinde mevcut verilerin korunur.

---

## Proje Mimarisi

Yörünge derleme (build) adımı veya harici npm paketi gerektirmez; hem doğrudan `index.html` dosyası açılarak (`file://`) hem de herhangi bir statik barındırıcıda (GitHub Pages, Cloudflare Pages, Netlify) çalışır.

```text
yorunge/
├── index.html                        # Ana uygulama kabuğu, görünümler ve erişilebilir dialoglar
├── styles.css                        # Açık/koyu tema değişkenleri ve duyarlı (responsive) tasarım
├── icon.svg                          # Uygulama ikonu
├── manifest.webmanifest              # PWA manifest dosyası
├── .nojekyll                         # GitHub Pages statik yayın işareti
├── src/
│   ├── i18n.js                       # Türkçe / İngilizce sözlük, yer tutucu ve süre biçimlendirme
│   ├── model.js                      # Saf iş mantığı (zamanlayıcı, kronometre, raporlar, notlar, doğrulamalar)
│   ├── storage.js                    # localStorage kalıcılığı, şema göçü ve sıkı doğrulama
│   └── app.js                        # XSS-güvenli (innerHTML'siz) DOM oluşturma ve etkileşim katmanı
├── tests/
│   ├── model.test.mjs                # Model, kronometre, zamanlayıcı, rapor ve not birim testleri
│   ├── i18n.test.mjs                 # TR/EN anahtar eşitliği ve yer tutucu tutarlılık testleri
│   └── dom-ids.test.mjs              # DOM ID bütünlüğü, innerHTML yasağı ve gizlilik taraması
└── .github/
    ├── workflows/
    │   ├── ci.yml                    # Otomatik sözdizimi ve birim testi CI iş akışı
    │   └── pages.yml                 # GitHub Pages otomatik dağıtım iş akışı
    └── ISSUE_TEMPLATE/               # Hata bildirimi ve özellik önerisi şablonları
```

---

## Yerel Çalıştırma ve Testler

### 1. Doğrudan Tarayıcıda Açma

Depoyu klonla ve `index.html` dosyasını modern bir tarayıcıda aç:

```bash
git clone https://github.com/MiraGunesOrhan/yorunge.git
cd yorunge
```

İstersen basit bir yerel sunucu ile de açabilirsin:

```bash
npx serve .
# veya Python 3 ile:
python -m http.server 8080
```

### 2. Otomatik Testleri Çalıştırma

Node.js 20+ yeterlidir (`npm install` gerekmez):

```bash
node --check src/i18n.js
node --check src/model.js
node --check src/storage.js
node --check src/app.js
node --test tests/*.test.mjs
```

---

## Kendi GitHub Pages Yayının

1. Bu depoyu kendi GitHub hesabına **Fork** et.
2. **Settings → Pages** bölümünde **Source** seçeneğini **GitHub Actions** olarak ayarla.
3. `main` dalına her gönderimde `.github/workflows/pages.yml` iş akışı uygulamanı otomatik olarak yayınlar.

---

## Dil Desteği (TR / EN)

- Varsayılan arayüz dili **Türkçe**dir.
- Üst çubuktaki **`🌐 EN` / `🌐 TR`** düğmesi veya *Ayarlar ve Veri Yönetimi* panelinden tek tıkla İngilizce ve Türkçe arasında geçiş yapılabilir.
- Yeni bir metin eklendiğinde `src/i18n.js` içinde hem `tr` hem `en` anahtarlarının eklenmesi `tests/i18n.test.mjs` tarafından zorunlu tutulur.

---

## Katkıda Bulunma ve Lisans

- Katkı kuralları için [CONTRIBUTING.md](CONTRIBUTING.md) dosyasına göz atabilirsin.
- Sürüm geçmişi için [CHANGELOG.md](CHANGELOG.md) dosyasına bakabilirsin.
- Bu proje [MIT Lisansı](LICENSE) altında açık kaynak olarak sunulmaktadır.
