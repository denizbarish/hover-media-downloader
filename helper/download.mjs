// yt-dlp ve ffmpeg'i çalıştırır. Chrome'dan bağımsızdır, doğrudan test edilebilir.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { etkinYtdlp, FFMPEG_ARACLARI } from './update.mjs';

export const BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), 'bin');
const FFMPEG = path.join(BIN, FFMPEG_ARACLARI[0]);
const WINDOWS = process.platform === 'win32';
const GECICI_ONEK = 'hover-media-';

export class IndirmeHatasi extends Error {
  constructor(kod, ayrinti = '') {
    super(ayrinti || kod);
    this.kod = kod;
  }
}

export function gecerliAdres(deger) {
  try {
    return ['http:', 'https:'].includes(new URL(deger).protocol);
  } catch {
    return false;
  }
}

export function hataKodu(metin) {
  if (/DRM/i.test(metin)) return 'drm';
  if (/does not pass filter/i.test(metin)) return 'canli';
  if (/blocked from accessing|not available in your country|geo.?restrict/i.test(metin)) return 'engelli';
  if (/log.?in|sign in|cookies|authenticat|private|registered users|age.?restricted|NSFW|empty media response/i.test(metin)) return 'giris-gerekli';
  if (/Requested format is not available/i.test(metin)) return 'bicim-yok';
  if (/Unsupported URL|No video|no media|There is no video/i.test(metin)) return 'bulunamadi';
  if (/unavailable|removed|deleted|HTTP Error 404/i.test(metin)) return 'kaldirilmis';
  if (/getaddrinfo|timed out|Connection|HTTP Error 5\d\d/i.test(metin)) return 'baglanti';
  return 'bilinmiyor';
}

// Chrome çerez nesnelerini yt-dlp'nin okuduğu Netscape biçimine çevirir.
// yt-dlp yalnız tek sunucuya ait çerezi alt alan adlarına da yollar; bu yüzden sunucu tutmuyorsa yazılmaz.
export function netscapeCerezleri(tumu, adres) {
  const sunucu = new URL(adres).hostname;
  const cerezler = tumu.filter((c) => !c.hostOnly || c.domain === sunucu);
  const temiz = (deger) => String(deger).replace(/[\t\r\n]/g, '');
  const satirlar = cerezler.map((c) =>
    [
      (c.httpOnly ? '#HttpOnly_' : '') + temiz(c.domain),
      c.hostOnly ? 'FALSE' : 'TRUE',
      temiz(c.path),
      c.secure ? 'TRUE' : 'FALSE',
      Math.floor(c.expirationDate ?? 0),
      temiz(c.name),
      temiz(c.value),
    ].join('\t'),
  );
  return ['# Netscape HTTP Cookie File', ...satirlar, ''].join('\n');
}

// Tarayıcının varsayılan kuralı: başka kökene sayfanın yolu ve sorgusu gitmez.
export function yonlendiren(sayfa, adres) {
  const s = new URL(sayfa);
  return s.origin === new URL(adres).origin ? s.origin + s.pathname + s.search : `${s.origin}/`;
}

// Genel sitelerde video adresinin kendi başlığı yoktur; sayfa başlığı kullanılır. Bu adreslerin
// kimliği çoğu zaman "master" gibi ortak bir addır, dosyaları adresin özeti ayırır.
export function dosyaSablonu(baslik, adres) {
  const temiz = String(baslik ?? '').replace(/[\\/:*?"<>|$~\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 100).replace(/^[. ]+|[. ]+$/g, '');
  if (!temiz) return '%(title).100B [%(id).40B].%(ext)s';
  const { origin, pathname } = new URL(adres);
  const ozet = createHash('sha256').update(origin + pathname).digest('hex').slice(0, 8);
  return `${temiz.replaceAll('%', '%%')} [${ozet}].%(ext)s`;
}

export function ytdlpArgumanlari({ adres, sayfa, klasor, gecici, cerezDosyasi, tekOge, baslik, ses }) {
  const tiktok = /(^|\.)tiktok\.com$/.test(new URL(adres).hostname);
  // TikTok'ta filigranlı sürüme sessizce düşülmez, biçim yoksa hata verilir.
  const bicim = tiktok ? 'b[format_note!*=?watermark]' : 'bv*+ba/b';
  return [
    '--ignore-config', '--no-playlist', '--newline', '--no-colors', '--progress', '--no-mtime',
    '--encoding', 'utf-8', '--windows-filenames',
    '--js-runtimes', `node:${process.execPath}`,
    '--ffmpeg-location', BIN,
    '--match-filters', '!is_live',
    '--playlist-items', tekOge ? '1' : `1:${EN_COK_OGE}`,
    ...(ses
      ? ['-f', 'ba/b']
      // Her oynatıcıda ve WhatsApp'ta açılan MP4 (H.264 + AAC).
      : ['-f', bicim, '-S', 'vcodec:h264,lang,quality,res,fps,hdr:12,acodec:aac', '--merge-output-format', 'mp4', '--remux-video', 'mp4']),
    '--extractor-args', 'generic:impersonate',
    '--print', 'before_dl:PLAN %(.{playlist_autonumber,n_entries,requested_formats})j',
    '--progress-template', 'download:ILERLEME %(info.format_id)j %(progress.{downloaded_bytes,total_bytes,total_bytes_estimate,speed})j',
    '--progress-template', 'postprocess:ISLEM %(progress.postprocessor)s %(progress.status)s',
    '--print', 'after_move:DOSYA %(filepath)s',
    ...(sayfa ? ['--add-headers', `Referer:${yonlendiren(sayfa, adres)}`] : []),
    ...(cerezDosyasi ? ['--cookies', cerezDosyasi] : []),
    '-P', klasor,
    '-P', `temp:${gecici}`,
    '-o', dosyaSablonu(baslik, adres),
    '--', adres,
  ];
}

const EN_COK_OGE = 20;

function jsonOku(metin) {
  try { return JSON.parse(metin); } catch { return null; }
}

// yt-dlp satırlarını bütün işin ilerlemesine çevirir. Görüntü ve ses ayrı dosyalar olarak iner;
// yüzde ve kalan süre ikisinin toplamı üzerinden hesaplanır.
export function ilerlemeOlcer(bildir) {
  let sira = 1;
  let adet = 1;
  let parcalar = new Map(); // biçim kimliği -> { inen, toplam }
  let hiz = 0;
  return (satir) => {
    if (satir.startsWith('PLAN ')) {
      const plan = jsonOku(satir.slice(5)) ?? {};
      adet = Math.min(plan.n_entries || 1, EN_COK_OGE);
      sira = Math.min(plan.playlist_autonumber || 1, adet);
      parcalar = new Map((plan.requested_formats ?? []).map((b) => [String(b.format_id), { inen: 0, toplam: b.filesize ?? b.filesize_approx ?? 0 }]));
      return;
    }
    if (satir === 'ISLEM Merger started') return bildir({ asama: 'birlestirme' });

    const [, bicim, olcum] = /^ILERLEME ("(?:[^"\\]|\\.)*"|\S+) (\{.*\})$/.exec(satir) ?? [];
    const p = olcum && jsonOku(olcum);
    if (!p) return;
    const inen = p.downloaded_bytes ?? 0;
    const kimlik = String(jsonOku(bicim) ?? bicim);
    parcalar.set(kimlik, { inen, toplam: p.total_bytes ?? p.total_bytes_estimate ?? parcalar.get(kimlik)?.toplam ?? 0 });
    if (p.speed) hiz = hiz ? hiz * 0.8 + p.speed * 0.2 : p.speed;

    const tumu = [...parcalar.values()];
    const topInen = tumu.reduce((t, b) => t + b.inen, 0);
    // Tek bir parçanın boyutu bile bilinmiyorsa toplam uydurulmaz.
    const toplam = tumu.every((b) => b.toplam) ? Math.round(tumu.reduce((t, b) => t + Math.max(b.toplam, b.inen), 0)) : undefined;
    bildir({
      asama: 'indirme',
      inen: topInen,
      toplam,
      yuzde: toplam && Math.floor(((sira - 1 + topInen / toplam) / adet) * 100),
      // Sonraki öğelerin boyutu henüz bilinmediği için çoklu gönderide süre söylenmez.
      kalan: toplam && hiz && adet === 1 ? Math.ceil((toplam - topInen) / hiz) : undefined,
      ...(adet > 1 && { sira, adet }),
    });
  };
}

function calistir(dosya, argumanlar, { sinyal, satir } = {}) {
  return new Promise((coz, reddet) => {
    if (sinyal?.aborted) return reddet(new IndirmeHatasi('iptal'));
    const surec = spawn(dosya, argumanlar, {
      windowsHide: true,
      detached: !WINDOWS, // Mac'te kendi süreç grubu olur, alt süreçleriyle birlikte öldürülebilir.
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    });
    let hata = '';
    let cikti = '';
    // yt-dlp, ffmpeg'i alt süreç olarak başlatır; yalnız üst süreci öldürmek yetmez.
    const durdur = () => {
      if (WINDOWS) return spawn('taskkill', ['/pid', String(surec.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
      try { process.kill(-surec.pid, 'SIGKILL'); } catch { /* Zaten bitmiş. */ }
    };
    sinyal?.addEventListener('abort', durdur, { once: true });

    // yt-dlp indirme satırlarını stdout'a, birleştirme satırlarını stderr'e yazar.
    const oku = (akis, ekle) => {
      let kalan = '';
      const isle = (s) => {
        if (!/^(ILERLEME|PLAN|ISLEM) /.test(s)) ekle(`${s}\n`);
        satir?.(s);
      };
      akis.setEncoding('utf8').on('data', (parca) => {
        const satirlar = (kalan + parca).split(/\r?\n/);
        kalan = satirlar.pop();
        satirlar.forEach(isle);
      }).on('end', () => { if (kalan) isle(kalan); });
    };
    oku(surec.stdout, (s) => { cikti = (cikti + s).slice(-8000); });
    oku(surec.stderr, (s) => { hata = (hata + s).slice(-8000); });
    surec.on('error', reddet);
    surec.on('close', (kod) => {
      sinyal?.removeEventListener('abort', durdur);
      if (sinyal?.aborted) reddet(new IndirmeHatasi('iptal'));
      else coz({ kod, hata, cikti });
    });
  });
}

async function gifYap(mp4, sinyal) {
  const gif = mp4.replace(/\.[^.]+$/, '.gif');
  const { kod, hata } = await calistir(FFMPEG, [
    '-y', '-v', 'error', '-i', mp4,
    '-filter_complex', 'fps=20,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
    '-loop', '0', gif,
  ], { sinyal });
  if (kod !== 0) throw new IndirmeHatasi('bilinmiyor', hata);
  return gif;
}

// Dönüştürme uzun videoda indirmeden çok sürer; ilerlemesini görebilmek için yt-dlp'ye bırakılmaz.
export function mp3Olcer(bildir, { sira = 1, adet = 1, basla = Date.now() } = {}) {
  let sure = 0;
  return (satir) => {
    const s = /^\s*Duration: (\d+):(\d+):([\d.]+)/.exec(satir);
    if (s) sure = s[1] * 3600 + s[2] * 60 + Number(s[3]);
    const islenen = Number(/^out_time_us=(\d+)/.exec(satir)?.[1] ?? 0) / 1e6;
    if (!sure || !islenen) return;
    const oran = Math.min(1, islenen / sure);
    const gecen = (Date.now() - basla) / 1000;
    bildir({
      asama: 'mp3',
      yuzde: Math.floor(((sira - 1 + oran) / adet) * 100),
      kalan: adet === 1 ? Math.ceil((gecen / oran) * (1 - oran)) : undefined,
      ...(adet > 1 && { sira, adet }),
    });
  };
}

async function mp3Yap(kaynak, sinyal, ilerleme, konum) {
  if (/\.mp3$/i.test(kaynak)) return kaynak;
  const mp3 = kaynak.replace(/\.[^.]+$/, '.mp3');
  if (konum.sira === 1) ilerleme?.({ asama: 'mp3' });
  const { kod, hata } = await calistir(FFMPEG, [
    '-y', '-nostdin', '-hide_banner', '-nostats', '-progress', 'pipe:1', '-i', kaynak, '-vn', '-c:a', 'libmp3lame', '-q:a', '0', mp3,
  ], { sinyal, satir: mp3Olcer((durum) => ilerleme?.(durum), konum) });
  if (kod !== 0) throw new IndirmeHatasi(/does not contain any stream/.test(hata) ? 'ses-yok' : 'bilinmiyor', hata);
  return mp3;
}

async function teslimEt(dosya, klasor) {
  const hedef = path.join(klasor, path.basename(dosya));
  await copyFile(dosya, hedef, constants.COPYFILE_EXCL).catch((e) => { if (e.code !== 'EEXIST') throw e; });
  return hedef;
}

export async function indir({ adresler, sayfa, klasor, cerezler, gif, tekOge, baslik, ses }, { sinyal, ilerleme } = {}) {
  const uygun = (adresler ?? []).filter(gecerliAdres);
  if (!uygun.length) throw new IndirmeHatasi('bulunamadi');
  if (sinyal?.aborted) throw new IndirmeHatasi('iptal');

  const ytdlp = etkinYtdlp(BIN);
  if (!ytdlp) throw new IndirmeHatasi('eksik-arac');

  // Yarım parçalar, çerez dosyası ve GIF'in kaynak videosu burada durur; her durumda silinir.
  const gecici = await mkdtemp(path.join(tmpdir(), `${GECICI_ONEK}${process.pid}-`));
  let ilkHata;
  try {
    for (const adres of uygun) {
      // Önceki aday yarıda kaldıysa onun yüzdesi ekranda donup kalmasın.
      ilerleme?.({ asama: 'hazirlik' });
      let cerezDosyasi;
      if (cerezler?.length) {
        cerezDosyasi = path.join(gecici, 'c.txt');
        await writeFile(cerezDosyasi, netscapeCerezleri(cerezler, adres), { mode: 0o600 });
      }
      // Sesin kaynağı da MP4 olabilir; kullanıcının indirdiği aynı adlı videoyla karışmasın diye klasöre yalnız MP3 konur.
      const hedef = gif || ses ? gecici : klasor;
      const dosyalar = [];
      const olc = ilerlemeOlcer((durum) => ilerleme?.(durum));
      const { kod, hata, cikti } = await calistir(
        ytdlp,
        ytdlpArgumanlari({ adres, sayfa: gecerliAdres(sayfa) ? sayfa : null, klasor: hedef, gecici, cerezDosyasi, tekOge, baslik, ses }),
        {
          sinyal,
          satir: (s) => {
            if (s.startsWith('DOSYA ')) dosyalar.push(s.slice(6));
            else olc(s);
          },
        },
      );
      if (dosyalar.length) {
        if (hedef === klasor) return dosyalar;
        const sonuclar = [];
        let donusumHatasi;
        if (gif) ilerleme?.({ asama: 'gif' });
        for (const [i, d] of dosyalar.entries()) {
          try {
            const cikan = gif ? await gifYap(d, sinyal) : await mp3Yap(d, sinyal, ilerleme, { sira: i + 1, adet: dosyalar.length });
            sonuclar.push(await teslimEt(cikan, klasor));
          } catch (e) {
            // Çoklu gönderide sessiz bir video, ötekilerin inmesini engellemez.
            if (e.kod === 'iptal') throw e;
            donusumHatasi ??= e;
          }
        }
        if (!sonuclar.length) throw donusumHatasi;
        return sonuclar;
      }
      const metin = `${hata}\n${cikti}`;
      let hataAdi = kod === 0 && !/does not pass filter/.test(metin) ? 'bulunamadi' : hataKodu(metin);
      if (ses && hataAdi === 'bicim-yok') hataAdi = 'ses-yok';
      const sonuc = new IndirmeHatasi(hataAdi, hata.trim());
      // Giriş ve DRM hatası, sonraki adayın "bulunamadı" hatasından daha açıklayıcıdır.
      if (!ilkHata || ilkHata.kod === 'bulunamadi' || ilkHata.kod === 'bilinmiyor') ilkHata = sonuc;
    }
    throw ilkHata;
  } finally {
    await rm(gecici, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
  }
}

function yasiyor(pid) {
  try { return process.kill(pid, 0); } catch (hata) { return hata.code === 'EPERM'; }
}

// Süreç aniden kapandıysa geride kalmış çerez dosyalarını siler.
export async function eskiCerezleriSil() {
  const kok = tmpdir();
  for (const ad of await readdir(kok)) {
    if (!ad.startsWith(GECICI_ONEK)) continue;
    const pid = Number(/^(\d+)-/.exec(ad.slice(GECICI_ONEK.length))?.[1]);
    if (pid && yasiyor(pid)) continue; // Başka bir köprünün uzun süren indirmesi.
    const yol = path.join(kok, ad);
    const bilgi = await stat(yol).catch(() => null);
    if (bilgi && Date.now() - bilgi.mtimeMs > 3600_000) await rm(yol, { recursive: true, force: true }).catch(() => {});
  }
}
