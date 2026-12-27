// yt-dlp'nin klasörlü sürümünü yönetir. Tek dosyalık sürüm kendini güncelleyebilir ama her
// açılışta kendini diske açtığı için yavaştır; klasörlü sürümde bu işi biz yaparız.
// Her sürüm kendi klasörüne iner (bin/yt-dlp-<sürüm>) ve en yenisi kullanılır: süren indirme
// ya da ikinci bir tarayıcının köprüsü, güncellemeden etkilenmez.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';

const calistir = promisify(execFile);
const DEPO = 'https://github.com/yt-dlp/yt-dlp/releases';
const MAC = process.platform === 'darwin';
const PAKET = MAC ? 'yt-dlp_macos.zip' : 'yt-dlp_win.zip';
export const EXE = MAC ? 'yt-dlp_macos' : 'yt-dlp.exe';
const FFMPEG_DEPO = 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest';
const FFMPEG_PAKET = 'ffmpeg-master-latest-win64-gpl.zip';
// Mac için resmi paket yok; sürüm ve özetler bu yüzden burada sabittir.
const FFMPEG_MAC_DEPO = 'https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1';
const FFMPEG_MAC_OZETLERI = {
  'ffmpeg-darwin-arm64.gz': '8923876afa8db5585022d7860ec7e589af192f441c56793971276d450ed3bbfa',
  'ffprobe-darwin-arm64.gz': 'd986a8ec7b030899fe66a8a288ed809a3543338705a3ce178cfb85869c5d80be',
  'ffmpeg-darwin-x64.gz': '929b375c1182d956c51f7ac25e0b2b0411fb01f6f407aa15c9758efeb4242106',
  'ffprobe-darwin-x64.gz': 'd4da574d6e2e197bd259b47d69cf262df9e312af24ad960444f6d806d3d4c186',
};
export const FFMPEG_ARACLARI = MAC ? ['ffmpeg', 'ffprobe'] : ['ffmpeg.exe', 'ffprobe.exe'];
// İkisi de zip açabilen bsdtar'dır.
const TAR = MAC ? '/usr/bin/tar' : path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');

function surumler(bin) {
  if (!existsSync(bin)) return [];
  return readdirSync(bin)
    .filter((ad) => /^yt-dlp-[\d.]+$/.test(ad))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
}

export function etkinYtdlp(bin) {
  const ad = surumler(bin).find((s) => existsSync(path.join(bin, s, EXE)));
  return ad ? path.join(bin, ad, EXE) : null;
}

export function beklenenOzet(liste, dosya) {
  return liste.split(/\r?\n/).map((satir) => satir.trim().split(/\s+/)).find(([, ad]) => ad === dosya)?.[0] ?? null;
}

async function calisiyor(klasor, surum) {
  try {
    const { stdout } = await calistir(path.join(klasor, EXE), ['--ignore-config', '--version'], { windowsHide: true, timeout: 120_000 });
    return stdout.trim() === surum;
  } catch {
    return false; // Dosya yok, bozuk ya da engellenmiş.
  }
}

async function al(adres) {
  const yanit = await fetch(adres, { signal: AbortSignal.timeout(30 * 60_000) });
  if (!yanit.ok) throw new Error(`${adres}: ${yanit.status}`);
  return Buffer.from(await yanit.arrayBuffer());
}

function denetle(paket, ozet, ad) {
  if (createHash('sha256').update(paket).digest('hex') !== ozet) throw new Error(`${ad} paketinin özeti tutmuyor`);
  return paket;
}

async function paketAl(adres, ozetAdresi, ad) {
  const [paket, liste] = await Promise.all([al(adres), al(ozetAdresi)]);
  return denetle(paket, beklenenOzet(liste.toString('utf8'), ad), ad);
}

// Virüs tarayıcısı, yeni çalıştırılmış dosyayı kısa süre açık tutabilir.
async function yenidenAdlandir(kaynak, hedef) {
  for (let deneme = 0; ; deneme += 1) {
    try {
      return await rename(kaynak, hedef);
    } catch (hata) {
      if (deneme === 20 || !['EPERM', 'EBUSY', 'EACCES'].includes(hata.code) || existsSync(hedef)) throw hata;
      await new Promise((coz) => { setTimeout(coz, 500); });
    }
  }
}

export async function sonSurum() {
  const yanit = await fetch(`${DEPO}/latest`, { redirect: 'manual', signal: AbortSignal.timeout(30_000) });
  const etiket = /\/tag\/([\d.]+)$/.exec(yanit.headers.get('location') ?? '')?.[1];
  if (!etiket) throw new Error('Son sürüm okunamadı');
  return etiket;
}

export async function guncelle(bin) {
  const surum = await sonSurum();
  const hedef = path.join(bin, `yt-dlp-${surum}`);
  if (await calisiyor(hedef, surum)) return false;

  const paket = await paketAl(`${DEPO}/download/${surum}/${PAKET}`, `${DEPO}/download/${surum}/SHA2-256SUMS`, PAKET);
  const gecici = path.join(bin, `gecici-${process.pid}`);
  const zip = `${gecici}.zip`;
  try {
    await mkdir(gecici, { recursive: true });
    await writeFile(zip, paket);
    await calistir(TAR, ['-xf', zip, '-C', gecici], { windowsHide: true });
    // Chrome'un açtığı süreçlerin yazdığı dosyalar karantinaya girebilir; özeti az önce doğrulandı.
    if (MAC) await calistir('/usr/bin/xattr', ['-dr', 'com.apple.quarantine', gecici]).catch(() => {});
    if (!await calisiyor(gecici, surum)) throw new Error('Yeni yt-dlp çalışmadı');
    if (existsSync(hedef)) {
      if (await calisiyor(hedef, surum)) return false; // Başka bir köprü önce bitirdi.
      await rm(hedef, { recursive: true, force: true });
    }
    await yenidenAdlandir(gecici, hedef);
  } finally {
    await Promise.all([zip, gecici].map((yol) => rm(yol, { recursive: true, force: true }).catch(() => {})));
  }
  return true;
}

async function macFfmpegAc(gecici) {
  await Promise.all(FFMPEG_ARACLARI.map(async (arac) => {
    const ad = `${arac}-darwin-${process.arch}.gz`;
    const paket = denetle(await al(`${FFMPEG_MAC_DEPO}/${ad}`), FFMPEG_MAC_OZETLERI[ad], ad);
    await writeFile(path.join(gecici, arac), gunzipSync(paket), { mode: 0o755 });
  }));
}

async function winFfmpegAc(gecici, zip) {
  const paket = await paketAl(`${FFMPEG_DEPO}/${FFMPEG_PAKET}`, `${FFMPEG_DEPO}/checksums.sha256`, FFMPEG_PAKET);
  await writeFile(zip, paket);
  await calistir(TAR, ['-xf', zip, '-C', gecici, '--strip-components', '2', ...FFMPEG_ARACLARI.map((ad) => `*/bin/${ad}`)], { windowsHide: true });
}

async function ffmpegKur(bin) {
  const gecici = path.join(bin, `gecici-ffmpeg-${process.pid}`);
  const zip = `${gecici}.zip`;
  try {
    await mkdir(gecici, { recursive: true });
    await (MAC ? macFfmpegAc(gecici) : winFfmpegAc(gecici, zip));
    for (const ad of FFMPEG_ARACLARI) {
      await calistir(path.join(gecici, ad), ['-version'], { windowsHide: true, timeout: 120_000 });
      await yenidenAdlandir(path.join(gecici, ad), path.join(bin, ad));
    }
  } finally {
    await Promise.all([zip, gecici].map((yol) => rm(yol, { recursive: true, force: true }).catch(() => {})));
  }
}

// Eksik ya da çalışmayan araçları indirir; çalışanlara dokunmaz.
export async function araclariKur(bin) {
  await mkdir(bin, { recursive: true });
  const etkin = etkinYtdlp(bin);
  const klasor = etkin && path.dirname(etkin);
  if (!klasor || !await calisiyor(klasor, path.basename(klasor).slice('yt-dlp-'.length))) await guncelle(bin);
  if (!FFMPEG_ARACLARI.every((ad) => existsSync(path.join(bin, ad)))) await ffmpegKur(bin);
}

// Kullanılan klasör Windows'ta yeniden adlandırılamaz; böylece çalışan sürüm yarım silinmez. Mac buna
// izin verir; orada eski sürüm, yenisi kurulduktan bir gün sonra silinir.
export async function eskiSurumleriSil(bin) {
  if (!existsSync(bin)) return;
  const birGunluk = async (ad) => Date.now() - (await stat(path.join(bin, ad)).catch(() => null))?.mtimeMs > 24 * 3600_000;
  for (const ad of readdirSync(bin).filter((s) => /^(gecici|silinecek)-/.test(s))) { // Yarıda ölen süreçten kalan.
    if (await birGunluk(ad)) await rm(path.join(bin, ad), { recursive: true, force: true }).catch(() => {});
  }
  const [yeni, ...eskiler] = surumler(bin).filter((s) => existsSync(path.join(bin, s, EXE)));
  if (!yeni || (MAC && !await birGunluk(yeni))) return;
  for (const ad of eskiler) {
    const silinecek = path.join(bin, `silinecek-${ad}-${process.pid}`);
    await rename(path.join(bin, ad), silinecek)
      .then(() => rm(silinecek, { recursive: true, force: true }))
      .catch(() => {});
  }
}
