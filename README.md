# Yörünge — Çalışma Planı

Tarayıcıda tamamen yerel çalışan, döneme veya tek bir aya bağlı olmayan kişisel ders çalışma planlayıcısı, sınav takvimi, alışkanlık takibi ve not ortalaması hesaplayıcısı.

## Özellikler

- **Her dönem ve her tarih için genel kullanım:** Sabit bir aya veya sabit derslere bağlı değildir; istediğin kadar ders, sınav, ödev, proje ve hedef ekleyebilirsin.
- **Haftalık çalışma planı:** Haftalar ve yıllar arasında gezinme, çakışma kontrollü çalışma blokları, günlük yapılacaklar listesi ve plansız oturumlar için manuel süre kaydı.
- **Öncelik masası ve odak önerisi:** Yaklaşan sınav tarihlerine, ders önceliklerine ve kalan adımlara göre dinamik odak önerisi ve planlanan süre dağılımı.
- **Günlük alışkanlık takibi:** Birden fazla günlük alışkanlık tanımlama, haftalık ilerleme ve seri (streak) takibi.
- **Günlük çalışma süreleri:** Bu hafta, bu ay ve tüm zamanlar özeti ile aktif günlerin çalışma geçmişi.
- **Notlar ve ağırlıklı GNO hesaplayıcı:** Her ders için syllabus ağırlıkları (vize, final, quiz, ödev vb.) ve alınan notlarla canlı ders ortalaması ve AKTS ağırlıklı dönem ortalaması.
- **Tamamen gizli ve çevrimdışı dostu:** Sunucu, hesap veya harici sohbet bağlantısı yoktur. Tüm veriler tarayıcının `localStorage` alanında tutulur ve tek tıkla JSON olarak yedeklenip geri yüklenebilir.
- **Açık / koyu tema ve PWA desteği:** Sistem temasına uyumlu açık/koyu mod ve tarayıcıdan uygulama olarak yüklenebilir yapı.

## Kullanım

Herhangi bir kurulum veya derleme adımı gerekmez:

- Doğrudan [`index.html`](index.html) dosyasını modern bir tarayıcıda açabilirsin, veya
- Herhangi bir statik sunucu (ör. GitHub Pages, Cloudflare Pages, Netlify) ile yayınlayabilirsin.

## Geliştirme ve Testler

Birim testlerini çalıştırmak için Node.js 20+ yeterlidir:

```bash
node --test tests/*.test.mjs
```

## Lisans

[MIT](LICENSE)
