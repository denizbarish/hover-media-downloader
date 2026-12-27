# Medya İndirici

Gördüğün videoyu, görseli ya da GIF'i tek tıkla indiren Chrome eklentisi. İmleci medyanın üstüne getir, çıkan düğmeye bas; dosya İndirilenler klasörüne iner.

*A Chrome extension (Windows) that saves the video, image or GIF under your cursor with one click, powered by yt-dlp and ffmpeg. The interface is in Turkish.*

## Özellikler

- Video, H.264 MP4 olarak en iyi kalitede iner; görselin sayfadaki en büyük sürümü seçilir.
- Yalnız sesi MP3 olarak indirme.
- TikTok'ta filigransız sürüm, X'te GIF'ler gerçek `.gif` olarak.
- İlerleme çubuğu, boyut, kalan süre ve iptal.
- Özel kuralı olmayan sitelerde (örneğin haber siteleri) sayfadaki HLS ve DASH yayınlarını bulur.
- Sunucu yok: indirme kendi bilgisayarında yapılır.

DRM korumalı içerik ve süren canlı yayınlar indirilmez.

### Denenen siteler

| Site | Durum |
|---|---|
| YouTube | Video ve MP3 denendi |
| TikTok, Instagram | Video denendi |
| X | Video denendi, GIF gerçek sitede denenmedi |
| Bluesky, haber sitesi (AA) | Görsel denendi |
| Reddit, Vimeo | Denemede giriş istedi; giriş yapılmış hesapla denenmedi |
| Facebook, Pinterest, LinkedIn | Denenmedi |

## Kurulum (Windows 10 ve 11)

[Node.js](https://nodejs.org/) 22 ya da üstü ve yaklaşık 400 MB boş alan gerekir. Yönetici izni gerekmez.

1. Depoyu indir (Code, Download ZIP) ve klasöre çıkar ya da `git clone` ile al.
2. Klasörde çalıştır: `powershell -ExecutionPolicy Bypass -File kur.ps1`
3. `chrome://extensions` sayfasında Geliştirici modu'nu aç.
4. "Paketlenmemiş öğe yükle" ile `%USERPROFILE%\MedyaIndirici\eklenti` klasörünü seç.

Betik dosyaları `%USERPROFILE%\MedyaIndirici` klasörüne kopyalar, [yt-dlp](https://github.com/yt-dlp/yt-dlp) ile [ffmpeg](https://github.com/BtbN/FFmpeg-Builds)'i indirip SHA-256 özetlerini denetler ve yardımcı programı Chrome, Edge, Brave ve Chromium'a tanıtır. Eklenti yalnız Chrome'da denendi.

**Güncelleme:** yeni sürümü indirip 2. adımı tekrarla, sonra eklentiyi yenile.
**Kaldırma:** `powershell -ExecutionPolicy Bypass -File kur.ps1 -Kaldir`

## Kullanım

- İmleci medyanın üstüne getir, sol üstte çıkan düğmeye bas. Nota düğmesi yalnız sesi indirir.
- Sağ tık, "Medyayı İndir".
- Alt+Shift+D ya da araç çubuğu simgesi: imlecin altındaki, yoksa ekrandaki en büyük medya.

## Gizlilik ve izinler

- Eklenti her sitede çalıştığı için bütün sitelere erişim ister. Veri toplamaz, kendine ait bir sunucusu yoktur.
- Oturum çerezleri yalnız site giriş isterse ve yalnız o sayfanın sitesi için kullanılır; geçici dosyaya yazılır, iş bitince silinir.
- yt-dlp, indirmelerden sonra en sık üç günde bir resmi sürümünden güncellenir.

## Geliştirme

- `eklenti/platform.js`: sitelerin gönderi adresi ve büyük görsel kuralları. Yeni site buraya eklenir.
- `eklenti/icerik.js`: düğmeler ve bildirimler.
- `eklenti/arka.js`: görsel indirme, ağda video adresi yakalama, yardımcıyla iletişim.
- `yardimci/kopru.mjs`: Chrome native messaging köprüsü.
- `yardimci/indir.mjs`: yt-dlp ve ffmpeg çağrıları, ilerleme hesabı.
- `yardimci/guncelle.mjs`: yt-dlp ve ffmpeg'in indirilmesi ve güncellenmesi.

Test: `node --test "testler/*.test.mjs"`

## Sorumluluk

Yalnız indirme hakkın olan içerikler için kullan. Telif hakkına ve sitelerin kullanım koşullarına uymak kullanıcının sorumluluğundadır. Bu proje, adı geçen platformlarla bağlantılı değildir.

## Lisans

[MIT](LICENSE). yt-dlp ve ffmpeg bu depoda dağıtılmaz; kurulumda kendi lisanslarıyla indirilir.
