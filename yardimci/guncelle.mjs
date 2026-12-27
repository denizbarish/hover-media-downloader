// yt-dlp'nin klasörlü sürümünü yönetir. Tek dosyalık sürüm kendini güncelleyebilir ama her
// açılışta kendini diske açtığı için yavaştır; klasörlü sürümde bu işi biz yaparız.
// Her sürüm kendi klasörüne iner (bin/yt-dlp-<sürüm>) ve en yenisi kullanılır: süren indirme
// ya da ikinci bir tarayıcının köprüsü, güncellemeden etkilenmez.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const calistir = promisify(execFile);
const DEPO = 'https://github.com/yt-dlp/yt-dlp/releases';
const PAKET = 'yt-dlp_win.zip';
const FFMPEG_DEPO = 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest';
const FFMPEG_PAKET = 'ffmpeg-master-latest-win64-gpl.zip';
const FFMPEG_ARACLARI = ['ffmpeg.exe', 'ffprobe.exe'];
const TAR = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
const EXE = 'yt-dlp.exe';

function surumler(bin) {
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

async function paketAl(adres, ozetAdresi, ad) {
  const [paket, liste] = await Promise.all([al(adres), al(ozetAdresi)]);
  if (createHash('sha256').update(paket).digest('hex') !== beklenenOzet(liste.toString('utf8'), ad)) {
    throw new Error(`${ad} paketinin özeti tutmuyor`);
  }
  return paket;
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

async function ffmpegKur(bin) {
  const paket = await paketAl(`${FFMPEG_DEPO}/${FFMPEG_PAKET}`, `${FFMPEG_DEPO}/checksums.sha256`, FFMPEG_PAKET);
  const gecici = path.join(bin, `gecici-ffmpeg-${process.pid}`);
  const zip = `${gecici}.zip`;
  try {
    await mkdir(gecici, { recursive: true });
    await writeFile(zip, paket);
    await calistir(TAR, ['-xf', zip, '-C', gecici, '--strip-components', '2', ...FFMPEG_ARACLARI.map((ad) => `*/bin/${ad}`)], { windowsHide: true });
    for (const ad of FFMPEG_ARACLARI) {
      await calistir(path.join(gecici, ad), ['-version'], { windowsHide: true, timeout: 120_000 });
      await yenidenAdlandir(path.join(gecici, ad), path.join(bin, ad));
    }
  } finally {
    await Promise.all([zip, gecici].map((yol) => rm(yol, { recursive: true, force: true }).catch(() => {})));
  }
}

// Eksik ya da çalışmayan araçları indirir; çalışanlara dokunmaz.
export async function araclariKur(bin, haber) {
  await mkdir(bin, { recursive: true });
  const etkin = etkinYtdlp(bin);
  const klasor = etkin && path.dirname(etkin);
  if (!klasor || !await calisiyor(klasor, path.basename(klasor).slice('yt-dlp-'.length))) {
    haber('yt-dlp indiriliyor (yaklaşık 25 MB)');
    await guncelle(bin);
  }
  if (!FFMPEG_ARACLARI.every((ad) => existsSync(path.join(bin, ad)))) {
    haber('ffmpeg indiriliyor (yaklaşık 210 MB), bağlantıya göre birkaç dakika sürebilir');
    await ffmpegKur(bin);
  }
}

// Kullanılan klasör Windows'ta yeniden adlandırılamaz; böylece çalışan sürüm yarım silinmez.
export async function eskiSurumleriSil(bin) {
  for (const ad of surumler(bin).filter((s) => existsSync(path.join(bin, s, EXE))).slice(1)) {
    const silinecek = path.join(bin, `silinecek-${ad}-${process.pid}`);
    await rename(path.join(bin, ad), silinecek)
      .then(() => rm(silinecek, { recursive: true, force: true }))
      .catch(() => {});
  }
}
