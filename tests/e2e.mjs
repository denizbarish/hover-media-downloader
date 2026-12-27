// Kurulu eklentiyi gerçek Chromium'da dener: düğmeye basar, video ve MP3 indirir, indirmeyi iptal eder.
// Önce kurulum betiği çalışmış olmalı. Gerekir: npm install --no-save playwright
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import http from 'node:http';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const MAC = process.platform === 'darwin';
const KURULUM = path.join(homedir(), 'HoverMediaDownloader');
const YARDIMCI = path.join(KURULUM, 'helper');
const arac = (ad) => path.join(YARDIMCI, 'bin', MAC ? ad : `${ad}.exe`);
const gecici = mkdtempSync(path.join(tmpdir(), 'hmd-e2e-'));
const zaman = setTimeout(() => { console.error('Süre doldu'); process.exit(1); }, 240_000);

const film = path.join(gecici, 'film.mp4');
execFileSync(arac('ffmpeg'), ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=1280x720:d=6', '-f', 'lavfi', '-i', 'sine=d=6',
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', film]);
const veri = readFileSync(film);

const sunucu = http.createServer((istek, yanit) => {
  if (istek.url === '/yavas.mp4') { // Hiç bitmez; iptal bununla denenir.
    yanit.writeHead(200, { 'content-type': 'video/mp4', 'content-length': 500_000_000 });
    if (istek.method === 'HEAD') return yanit.end();
    const t = setInterval(() => yanit.write(Buffer.alloc(50_000)), 100);
    return yanit.on('close', () => clearInterval(t));
  }
  if (istek.url !== '/film.mp4') {
    yanit.setHeader('content-type', 'text/html');
    return yanit.end('<!doctype html><title>Deneme Videosu</title><body style="margin:0"><video src="/film.mp4" muted autoplay loop style="width:960px;height:540px;display:block"></video>');
  }
  const [, a = 0, z = veri.length - 1] = (/bytes=(\d+)-(\d+)?/.exec(istek.headers.range ?? '') ?? []).map(Number).map((n) => (Number.isNaN(n) ? undefined : n));
  yanit.writeHead(istek.headers.range ? 206 : 200, {
    'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-length': z - a + 1,
    ...(istek.headers.range && { 'content-range': `bytes ${a}-${z}/${veri.length}` }),
  });
  return yanit.end(istek.method === 'HEAD' ? undefined : veri.subarray(a, z + 1));
});
await new Promise((coz) => { sunucu.listen(0, '127.0.0.1', coz); });
const adres = `http://127.0.0.1:${sunucu.address().port}`;

const profil = path.join(gecici, 'profil');
if (MAC) { // Mac'te kayıt profil klasöründen okunur.
  mkdirSync(profil);
  cpSync(path.join(homedir(), 'Library/Application Support/Chromium/NativeMessagingHosts'), path.join(profil, 'NativeMessagingHosts'), { recursive: true });
}
const eklenti = path.join(KURULUM, 'extension');
const tarayici = await chromium.launchPersistentContext(profil, {
  channel: 'chromium',
  viewport: { width: 1100, height: 700 },
  args: [`--disable-extensions-except=${eklenti}`, `--load-extension=${eklenti}`],
});
const arka = tarayici.serviceWorkers()[0] ?? await tarayici.waitForEvent('serviceworker');
await arka.evaluate(() => {
  globalThis.durumlar = [];
  const asil = chrome.tabs.sendMessage.bind(chrome.tabs);
  chrome.tabs.sendMessage = (sekme, mesaj, ayar) => { globalThis.durumlar.push(mesaj); return asil(sekme, mesaj, ayar); };
});

const olcum = (dosya, alan) => execFileSync(arac('ffprobe'), ['-v', 'error', '-show_entries', alan, '-of', 'csv=p=0', dosya], { encoding: 'utf8' }).trim();
async function dugmeyeBas(x) {
  const sayfa = await tarayici.newPage();
  await sayfa.goto(adres);
  await sayfa.waitForTimeout(1500);
  await arka.evaluate(() => { globalThis.durumlar.length = 0; });
  await sayfa.mouse.move(400, 300);
  await sayfa.waitForTimeout(200);
  await sayfa.mouse.move(x, 32, { steps: 5 });
  await sayfa.waitForTimeout(200);
  await sayfa.mouse.click(x, 32);
  for (let i = 0; i < 300; i += 1) {
    const son = await arka.evaluate(() => globalThis.durumlar.findLast((d) => ['bitti', 'hata'].includes(d.durum)));
    if (son) { await sayfa.close(); return son; }
    await sayfa.waitForTimeout(250);
  }
  throw new Error('Durum gelmedi');
}

const video = await dugmeyeBas(32);
assert.equal(video.durum, 'bitti', JSON.stringify(video));
assert.match(video.dosya, /Deneme Videosu.*\.mp4$/);
assert.match(olcum(video.dosya, 'stream=codec_name'), /h264\s+aac/);
console.log('video', statSync(video.dosya).size);

const ses = await dugmeyeBas(80);
assert.equal(ses.durum, 'bitti', JSON.stringify(ses));
assert.match(ses.dosya, /\.mp3$/);
assert.equal(olcum(ses.dosya, 'stream=codec_name'), 'mp3');
assert.ok(Math.abs(Number(olcum(ses.dosya, 'format=duration')) - 6) < 0.5);
console.log('mp3', statSync(ses.dosya).size);
await tarayici.close();

// Köprü: Finder ya da Gezgin'de gösterme köprüyü düşürmez, iptal alt süreçleri de durdurur.
const kopru = spawn(path.join(YARDIMCI, MAC ? 'bridge.sh' : 'bridge.bat'), [], { shell: !MAC, stdio: ['pipe', 'pipe', 'inherit'] });
const gonder = (mesaj) => {
  const govde = Buffer.from(JSON.stringify(mesaj));
  const boy = Buffer.alloc(4);
  boy.writeUInt32LE(govde.length);
  kopru.stdin.write(Buffer.concat([boy, govde]));
};
const guncellemeKaydi = path.join(YARDIMCI, 'last-update.txt');
rmSync(guncellemeKaydi, { force: true });
gonder({ tip: 'goster', dosya: video.dosya });
gonder({ tip: 'indir', id: 'yavas', adresler: [`${adres}/yavas.mp4`], sayfa: adres });
let tampon = Buffer.alloc(0);
const sonuc = await new Promise((coz) => {
  kopru.stdout.on('data', (parca) => {
    tampon = Buffer.concat([tampon, parca]);
    while (tampon.length >= 4 && tampon.length >= 4 + tampon.readUInt32LE(0)) {
      const boy = tampon.readUInt32LE(0);
      const m = JSON.parse(tampon.subarray(4, 4 + boy));
      tampon = tampon.subarray(4 + boy);
      if (m.durum === 'iniyor' && m.inen > 0) gonder({ tip: 'iptal', id: 'yavas' });
      if (m.durum !== 'iniyor') coz(m);
    }
  });
});
assert.equal(sonuc.kod, 'iptal', JSON.stringify(sonuc));
if (MAC) { // Chrome bağlantıyı kesip açtığı süreci öldürür; başlamış güncelleme yine de biter.
  assert.ok(!existsSync(guncellemeKaydi));
  kopru.stdin.end();
  kopru.kill('SIGKILL');
  for (let i = 0; i < 120 && !existsSync(guncellemeKaydi); i += 1) await new Promise((coz) => { setTimeout(coz, 500); });
  assert.ok(existsSync(guncellemeKaydi), 'güncelleme yarıda kaldı');
  console.log('guncelleme tamam');
}
await new Promise((coz) => { setTimeout(coz, 3000); });
const surecler = MAC ? execFileSync('ps', ['-Ao', 'args'], { encoding: 'utf8' }) : execFileSync('tasklist', { encoding: 'utf8' });
assert.doesNotMatch(surecler, /yt-dlp(_macos|\.exe)|HoverMediaDownloader\/helper\/bridge/);
console.log('iptal tamam');

kopru.stdin.end();
for (const d of [video.dosya, ses.dosya]) rmSync(d, { force: true });
sunucu.closeAllConnections();
sunucu.close();
rmSync(gecici, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
clearTimeout(zaman);
process.exit(0);
