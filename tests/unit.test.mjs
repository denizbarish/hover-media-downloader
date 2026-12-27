// Çalıştırma: node --test "tests/*.test.mjs"
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { beklenenOzet, eskiSurumleriSil, etkinYtdlp, EXE } from '../helper/update.mjs';
import { dosyaSablonu, gecerliAdres, hataKodu, ilerlemeOlcer, indir, mp3Olcer, netscapeCerezleri, yonlendiren, ytdlpArgumanlari } from '../helper/download.mjs';

const ortam = vm.createContext({ URL, URLSearchParams });
vm.runInContext(readFileSync(new URL('../extension/platforms.js', import.meta.url), 'utf8'), ortam);
const { adrestenKalici, buyukSurumler, srcsetEnBuyuk } = ortam.MedyaPlatform;

test('gönderi adresleri sade kalıcı adrese çevrilir', () => {
  const beklenen = {
    'https://www.youtube.com/watch?list=PL1&v=jNQXAC9IVRw&t=5': 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
    'https://m.youtube.com/shorts/jNQXAC9IVRw?feature=share': 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
    'https://x.com/nasa/status/123/photo/1': 'https://x.com/nasa/status/123',
    'https://www.instagram.com/reels/CDUMkliABpa/': 'https://www.instagram.com/reel/CDUMkliABpa/',
    'https://www.instagram.com/nasa/p/aye83DjauH/?img_index=2': 'https://www.instagram.com/p/aye83DjauH/',
    'https://www.instagram.com/stories/nasa/123456/': 'https://www.instagram.com/stories/nasa/123456/',
    'https://www.tiktok.com/@a.b_c/video/123?x=1': 'https://www.tiktok.com/@a.b_c/video/123',
    'https://www.reddit.com/r/pics/comments/abc12/baslik/': 'https://www.reddit.com/r/pics/comments/abc12/',
    'https://www.facebook.com/watch/?v=123': 'https://www.facebook.com/watch/?v=123',
  };
  for (const [adres, sonuc] of Object.entries(beklenen)) assert.equal(adrestenKalici(adres), sonuc);
});

test('gönderi olmayan adres kalıcı sayılmaz', () => {
  for (const adres of ['https://x.com/nasa', 'https://www.instagram.com/reels/audio/123/', 'https://notyoutube.com/watch?v=jNQXAC9IVRw', 'javascript:alert(1)', '']) {
    assert.equal(adrestenKalici(adres), null);
  }
});

test('küçük görselden büyük sürüm türetilir', () => {
  const ilk = (adres) => buyukSurumler(adres)[0];
  assert.equal(ilk('https://pbs.twimg.com/media/Abc?format=jpg&name=small'), 'https://pbs.twimg.com/media/Abc?format=jpg&name=orig');
  assert.equal(ilk('https://i.pinimg.com/236x/aa/bb/c.jpg'), 'https://i.pinimg.com/originals/aa/bb/c.jpg');
  assert.equal(ilk('https://preview.redd.it/baslik-v0-abc123.jpeg?width=640&s=1'), 'https://i.redd.it/abc123.jpeg');
  assert.equal(ilk('https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg?sqp=1'), 'https://i.ytimg.com/vi/jNQXAC9IVRw/maxresdefault.jpg');
  assert.equal(ilk('https://haber.example/2026/afis-300x200.jpg'), 'https://haber.example/2026/afis.jpg');
  assert.equal(buyukSurumler('https://haber.example/afis.jpg').length, 0);
});

test('srcset içinden en geniş aday seçilir', () => {
  assert.equal(srcsetEnBuyuk('a.jpg 320w, b.jpg 1280w, c.jpg 640w'), 'b.jpg');
  assert.equal(srcsetEnBuyuk('a.jpg, b.jpg 2x'), 'b.jpg');
  assert.equal(srcsetEnBuyuk('https://x.example/w_100,h_50/a.jpg 100w, https://x.example/w_900,h_50/a.jpg 900w'), 'https://x.example/w_900,h_50/a.jpg');
  assert.equal(srcsetEnBuyuk(''), undefined);
});

test('yalnız http ve https adresleri yardımcıya geçer', () => {
  assert.ok(gecerliAdres('https://x.com/a'));
  for (const a of ['file:///C:/Windows/win.ini', '--exec=calc', 'ytsearch:abc', null]) assert.equal(gecerliAdres(a), false);
});

test('adres seçeneklerden -- ile ayrılır ve TikTok filigranlı biçime düşmez', () => {
  const args = ytdlpArgumanlari({ adres: 'https://www.tiktok.com/@_/video/1', klasor: 'C:\\x', gecici: 'C:\\t' });
  assert.deepEqual(args.slice(-2), ['--', 'https://www.tiktok.com/@_/video/1']);
  assert.equal(args[args.indexOf('-f') + 1], 'b[format_note!*=?watermark]');
});

test('sayfa başlığı güvenli dosya adına çevrilir', () => {
  const a = 'https://a.example/ders1/master.m3u8';
  assert.match(dosyaSablonu('Haber: 50% / ..\\gizli', a), /^Haber 50%% \.\. gizli \[[0-9a-f]{8}\]\.%\(ext\)s$/);
  assert.match(dosyaSablonu('${APPDATA} ~ x', a), /^\{APPDATA\} x \[/);
  assert.notEqual(dosyaSablonu('Kurs', a), dosyaSablonu('Kurs', 'https://a.example/ders2/master.m3u8'));
  assert.equal(dosyaSablonu('...', a), '%(title).100B [%(id).40B].%(ext)s');
});

test('çerezler Netscape biçimine çevrilir, satır enjeksiyonu temizlenir', () => {
  const metin = netscapeCerezleri([{ domain: '.x.com', hostOnly: false, path: '/', secure: true, httpOnly: true, expirationDate: 99.7, name: 'a', value: 'b\n.evil.com\tTRUE' }], 'https://x.com/a');
  assert.equal(metin.split('\n')[1], '#HttpOnly_.x.com\tTRUE\t/\tTRUE\t99\ta\tb.evil.comTRUE');
});

test('yt-dlp hataları kullanıcı koduna çevrilir', () => {
  assert.equal(hataKodu('ERROR: Account authentication is required. Use --cookies'), 'giris-gerekli');
  assert.equal(hataKodu('ERROR: This video is DRM protected'), 'drm');
  assert.equal(hataKodu('[x] does not pass filter (!is_live), skipping'), 'canli');
  assert.equal(hataKodu('ERROR: Unsupported URL: https://a'), 'bulunamadi');
});

test('tek sunucuya ait çerez alt alan adına yazılmaz', () => {
  const cerez = [{ domain: 'site.com', hostOnly: true, path: '/', secure: true, name: 'oturum', value: 'SIR' }];
  assert.ok(netscapeCerezleri(cerez, 'https://site.com/v').includes('SIR'));
  assert.ok(!netscapeCerezleri(cerez, 'https://kotu.site.com/v').includes('SIR'));
});

test('sayfanın yolu ve sorgusu başka kökene gitmez', () => {
  assert.equal(yonlendiren('https://site.com/p?token=T#x', 'https://cdn.com/v.mp4'), 'https://site.com/');
  assert.equal(yonlendiren('https://site.com/p?a=1#x', 'https://site.com/v.mp4'), 'https://site.com/p?a=1');
});

test('önceden iptal edilen iş süreç başlatmaz', async () => {
  const istek = { adresler: ['https://a.example/v.mp4'], klasor: 'C:\\yok' };
  await assert.rejects(indir(istek, { sinyal: AbortSignal.abort() }), { kod: 'iptal' });
});

test('liste ve kanal sayfası tek video sayılmaz', () => {
  for (const a of ['https://vimeo.com/channels/staffpicks', 'https://rumble.com/c/kanal', 'https://www.twitch.tv/kanal']) assert.equal(adrestenKalici(a), null);
  for (const a of ['https://vimeo.com/76979871', 'https://player.vimeo.com/video/76979871?h=1', 'https://rumble.com/v4abc-baslik.html', 'https://www.twitch.tv/videos/123']) assert.equal(adrestenKalici(a), a);
});

test('ses istenince yalnız ses akışı iner, video birleştirilmez', () => {
  const args = ytdlpArgumanlari({ adres: 'https://a.example/v', klasor: 'C:\\x', gecici: 'C:\\t', ses: true });
  assert.equal(args[args.indexOf('-f') + 1], 'ba/b');
  assert.ok(!args.includes('--remux-video'));
});

test('özet listesinden yalnız tam adı tutan dosya okunur', () => {
  const liste = 'aa  yt-dlp.exe\nbb  yt-dlp_win.zip\ncc  yt-dlp_win_x86.zip\n';
  assert.equal(beklenenOzet(liste, 'yt-dlp_win.zip'), 'bb');
  assert.equal(beklenenOzet(liste, 'yok.zip'), null);
});

test('en yeni çalışır sürüm seçilir, eskisi silinir', async () => {
  const bin = mkdtempSync(path.join(tmpdir(), 'mi-test-'));
  assert.equal(etkinYtdlp(bin), null);
  for (const ad of ['yt-dlp-2026.9.30', 'yt-dlp-2026.12.12']) {
    mkdirSync(path.join(bin, ad));
    writeFileSync(path.join(bin, ad, EXE), '');
  }
  mkdirSync(path.join(bin, 'yt-dlp-2027.01.01')); // exe'si karantinaya alınmış sürüm
  mkdirSync(path.join(bin, 'gecici-1'));
  assert.equal(etkinYtdlp(bin), path.join(bin, 'yt-dlp-2026.12.12', EXE));
  const oncekiGun = new Date(Date.now() - 25 * 3600_000);
  mkdirSync(path.join(bin, 'gecici-2'));
  for (const ad of ['yt-dlp-2026.12.12', 'gecici-2']) utimesSync(path.join(bin, ad), oncekiGun, oncekiGun);
  await eskiSurumleriSil(bin);
  assert.ok(!existsSync(path.join(bin, 'gecici-2')));
  assert.ok(existsSync(path.join(bin, 'gecici-1'))); // Süren bir kurulum olabilir.
  assert.ok(!existsSync(path.join(bin, 'yt-dlp-2026.9.30')));
  assert.ok(existsSync(etkinYtdlp(bin)));
  rmSync(bin, { recursive: true });
});

test('görüntü ve sesin ilerlemesi tek yüzdede ve kalan sürede toplanır', () => {
  const gelen = [];
  const olc = ilerlemeOlcer((d) => gelen.push(d));
  olc('PLAN {"requested_formats": [{"format_id": "137", "filesize": 900}, {"format_id": "140", "filesize_approx": 100}]}');
  olc('ILERLEME "137" {"downloaded_bytes": 450, "total_bytes": 900, "speed": 50}');
  olc('ILERLEME "140" {"downloaded_bytes": 50, "total_bytes": 100, "speed": 50}');
  olc('ISLEM Merger started');
  assert.deepEqual([gelen[0].yuzde, gelen[0].toplam, gelen[0].kalan], [45, 1000, 11]);
  assert.equal(gelen[1].yuzde, 50);
  assert.equal(gelen[2].asama, 'birlestirme');
});

test('toplam bilinmiyorsa yüzde uydurulmaz, çoklu gönderide sıra bildirilir', () => {
  const gelen = [];
  const olc = ilerlemeOlcer((d) => gelen.push(d));
  olc('ILERLEME "0" {"downloaded_bytes": 450}');
  assert.equal(gelen[0].yuzde, undefined);
  olc('PLAN {"playlist_autonumber": 2, "n_entries": 4}');
  olc('ILERLEME "0" {"downloaded_bytes": 50, "total_bytes": 100}');
  assert.deepEqual([gelen[1].yuzde, gelen[1].sira, gelen[1].adet], [37, 2, 4]);
});

test('MP3 dönüştürmesinde yüzde ve kalan süre ffmpeg çıktısından hesaplanır', () => {
  const gelen = [];
  const olc = mp3Olcer((d) => gelen.push(d), { basla: Date.now() - 10_000 });
  olc('out_time_us=1000000');
  olc('  Duration: 00:01:40.00, start: 0.000000, bitrate: 128 kb/s');
  olc('out_time_us=25000000');
  assert.equal(gelen.length, 1);
  assert.equal(gelen[0].yuzde, 25);
  assert.ok(Math.abs(gelen[0].kalan - 30) <= 1);
  const ikinci = mp3Olcer((d) => gelen.push(d), { sira: 2, adet: 2 });
  ikinci('  Duration: 00:01:40.00, start: 0');
  ikinci('out_time_us=50000000');
  assert.deepEqual([gelen[1].yuzde, gelen[1].kalan], [75, undefined]);
});

test('her dilde aynı metinler vardır ve kodun istediği her metin tanımlıdır', () => {
  const oku = (yol) => readFileSync(new URL(`../extension/${yol}`, import.meta.url), 'utf8');
  const [en, tr] = ['en', 'tr'].map((dil) => JSON.parse(oku(`_locales/${dil}/messages.json`)));
  assert.deepEqual(Object.keys(tr), Object.keys(en));
  for (const anahtar of Object.keys(en)) {
    const yerler = (m) => (m[anahtar].message.match(/\$\d/g) ?? []).sort().join();
    assert.equal(yerler(tr), yerler(en), anahtar);
  }
  const kod = oku('content.js') + oku('background.js') + oku('manifest.json');
  const istenen = [...kod.matchAll(/yazi\('(\w+)'|getMessage\('(\w+)'|: '(error\w+)'|__MSG_(\w+)__/g)].map((e) => e.slice(1).find(Boolean));
  for (const anahtar of istenen) assert.ok(en[anahtar], anahtar);
});

test('yerel ağ denetimi IP adresleriyle benzer görünen alan adlarını ayırır', () => {
  const kod = readFileSync(new URL('../extension/background.js', import.meta.url), 'utf8');
  const { yerelAg, yerelSayfa } = vm.runInNewContext(`${/const YEREL_AD[\s\S]*?const yerelSayfa.*\n/.exec(kod)[0]}; ({ yerelAg, yerelSayfa })`);
  for (const ad of ['localhost', 'LOCALHOST.', 'router', 'nas.lan', 'fritz.box', '127.0.0.1', '10.0.0.1', '100.64.0.1', '172.16.0.1', '192.168.1.1', '169.254.1.1', '[::1]']) assert.ok(yerelAg(ad), ad);
  for (const ad of ['10.example.com', '127.example.com', '100.64.example.com', '192.168.example.com', '0.example.com', '100.63.0.1', '172.32.0.1', '8.8.8.8', 'example.com']) assert.ok(!yerelAg(ad), ad);
  for (const ad of ['[::1]', '[fd00::1]', '[fe80::1]', '127.0.0.1', 'nas.lan']) assert.ok(yerelSayfa(ad), ad);
  assert.ok(yerelAg('[2606:4700::1111]') && !yerelSayfa('[2606:4700::1111]'));
});
