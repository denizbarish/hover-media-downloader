# Hover Media Downloader

**İmlecin altındaki videoyu, görseli ya da GIF'i tek tıkla indiren Chrome eklentisi.** YouTube, TikTok (filigransız), Instagram, X ve çoğu sitede çalışır, istersen yalnız sesi MP3 olarak indirir. Windows ve macOS'te çalışır; yt-dlp ve ffmpeg kullanır.

[English](README.md)

![Videonun üstünde indirme düğmeleri, altta boyutu ve kalan süreyi gösteren ilerleme çubuğu](docs/screenshot-tr.jpg)

## Özellikler

- Video, H.264 öncelikli MP4 olarak eldeki en iyi kalitede iner; görselin en büyük sürümü seçilir.
- Yalnız sesi MP3 olarak indirme.
- TikTok'ta filigransız sürüm, X'te GIF'ler gerçek `.gif` olarak.
- İlerleme çubuğu, boyut, kalan süre ve iptal.
- Özel kuralı olmayan sitelerde (örneğin haber siteleri) sayfadaki HLS ve DASH yayınlarını bulur.
- Sunucu yok: indirme kendi bilgisayarında yapılır.
- Arayüz Türkçe ve İngilizce; dil tarayıcıdan gelir.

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

## Kurulum

[Node.js](https://nodejs.org/) 22 ya da üstü ve yaklaşık 400 MB boş alan gerekir. Yönetici izni gerekmez.

1. Depoyu indir (Code, Download ZIP) ve klasöre çıkar ya da `git clone` ile al.
2. Klasörde çalıştır:
   - Windows 10 ve 11: `powershell -ExecutionPolicy Bypass -File install.ps1`
   - macOS (Apple çipli ve Intel): `bash install.sh`
3. `chrome://extensions` sayfasında Geliştirici modu'nu aç.
4. "Paketlenmemiş öğe yükle" ile kullanıcı klasöründeki `HoverMediaDownloader` içinden `extension` klasörünü seç.

Betik dosyaları kullanıcı klasöründeki `HoverMediaDownloader` klasörüne kopyalar, [yt-dlp](https://github.com/yt-dlp/yt-dlp) ile ffmpeg'i ([Windows sürümü](https://github.com/BtbN/FFmpeg-Builds), [macOS sürümü](https://github.com/eugeneware/ffmpeg-static)) indirip SHA-256 özetlerini denetler ve yardımcı programı Chrome, Edge, Brave ve Chromium'a tanıtır. Eklenti yalnız Chrome ve Chromium'da denendi.

**macOS desteği deneysel:** kurulum, video ve MP3 indirme GitHub'ın Apple çipli ve Intel Mac'lerinde Chromium ile otomatik deneniyor, ama henüz kimse kendi Mac'indeki Chrome'da doğrulamadı. macOS, yardımcı program için (büyük olasılıkla "node" adıyla) İndirilenler klasörüne erişim izni isteyebilir; izin ver. Çalışmayan bir şey olursa issue aç.

**Güncelleme:** yeni sürümü indirip 2. adımı tekrarla, sonra eklentiyi yenile.
**Kaldırma:** Windows'ta `powershell -ExecutionPolicy Bypass -File install.ps1 -Uninstall`, macOS'te `bash install.sh --uninstall`

## Kullanım

- İmleci medyanın üstüne getir, sol üstte çıkan düğmeye bas. Nota düğmesi yalnız sesi indirir.
- Sağ tık, "Medyayı İndir".
- Alt+Shift+D (Mac'te Option+Shift+D) ya da araç çubuğu simgesi: imlecin altındaki, yoksa ekrandaki en büyük medya.

## Gizlilik ve izinler

- Eklenti her sitede çalıştığı için bütün sitelere erişim ister. Veri toplamaz, kendine ait bir sunucusu yoktur.
- Oturum çerezleri yalnız site giriş isterse ve yalnız o sayfanın sitesi için kullanılır; geçici dosyaya yazılır, iş bitince silinir.
- yt-dlp, indirmelerden sonra en sık üç günde bir resmi sürümünden güncellenir.

## Geliştirme

- `extension/platforms.js`: sitelerin gönderi adresi ve büyük görsel kuralları. Yeni site buraya eklenir.
- `extension/content.js`: düğmeler ve bildirimler.
- `extension/background.js`: görsel indirme, ağda video adresi yakalama, yardımcıyla iletişim.
- `extension/_locales/`: arayüz metinleri. Yeni dil için `en` klasörünü kopyala, `messages.json` dosyasını çevir, `locale` değerini dil koduna ayarla.
- `helper/bridge.mjs`: Chrome native messaging köprüsü.
- `helper/download.mjs`: yt-dlp ve ffmpeg çağrıları, ilerleme hesabı.
- `helper/update.mjs`: yt-dlp ve ffmpeg'in indirilmesi ve güncellenmesi.

Birim testleri: `node --test "tests/*.test.mjs"`. `tests/e2e.mjs` kurulu eklentiyi gerçek Chromium'da dener; GitHub Actions ikisini de Windows ve macOS'te çalıştırır.

## Sorumluluk

Yalnız indirme hakkın olan içerikler için kullan. Telif hakkına ve sitelerin kullanım koşullarına uymak kullanıcının sorumluluğundadır. Bu proje, adı geçen platformlarla bağlantılı değildir.

## Lisans

[MIT](LICENSE). yt-dlp ve ffmpeg bu depoda dağıtılmaz; kurulumda kendi lisanslarıyla indirilir. Ekran görüntülerindeki film: [Big Buck Bunny](https://peach.blender.org/), © Blender Foundation, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
