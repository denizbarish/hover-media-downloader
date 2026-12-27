// Chrome native messaging köprüsü: stdin/stdout üzerinden 4 bayt uzunluk + JSON.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eskiSurumleriSil, etkinYtdlp, guncelle } from './update.mjs';
import { BIN, eskiCerezleriSil, indir } from './download.mjs';

const KOK = path.dirname(fileURLToPath(import.meta.url));
const { folder: klasor } = JSON.parse(readFileSync(path.join(KOK, 'config.json'), 'utf8').replace(/^\uFEFF/, ''));
const GUNCELLEME_KAYDI = path.join(KOK, 'last-update.txt');
const GUNCELLEME_ARALIGI = 3 * 24 * 3600_000;

const BILDIRIM_ARALIGI = 400;

const isler = new Map();
let guncelleniyor = false;

// Chrome kapanınca boru kırılır; yakalanmazsa süreç, geçici dosyaları silmeden ölür.
process.stdout.on('error', () => {});

function gonder(mesaj) {
  const govde = Buffer.from(JSON.stringify(mesaj), 'utf8');
  const baslik = Buffer.alloc(4);
  baslik.writeUInt32LE(govde.length);
  process.stdout.write(Buffer.concat([baslik, govde]));
}

async function indirmeIsi(mesaj) {
  const { id } = mesaj;
  const denetim = new AbortController();
  isler.set(id, denetim);
  let sonAsama = null;
  let sonBildirim = 0;
  try {
    const dosyalar = await indir({ ...mesaj, klasor }, {
      sinyal: denetim.signal,
      ilerleme: (bilgi) => {
        if (bilgi.asama === sonAsama && Date.now() - sonBildirim < BILDIRIM_ARALIGI) return;
        sonAsama = bilgi.asama;
        sonBildirim = Date.now();
        gonder({ id, durum: 'iniyor', ...bilgi });
      },
    });
    gonder({ id, durum: 'bitti', dosya: dosyalar[0], adet: dosyalar.length });
  } catch (hata) {
    gonder({ id, durum: 'hata', kod: hata.kod ?? 'bilinmiyor', ayrinti: String(hata.message).slice(-600) });
  } finally {
    isler.delete(id);
    if (!isler.size) gerekirseGuncelle();
  }
}

// Siteler sık değiştiği için eski yt-dlp kısa sürede çalışmaz olur.
function gerekirseGuncelle() {
  const son = existsSync(GUNCELLEME_KAYDI) ? Number(readFileSync(GUNCELLEME_KAYDI, 'utf8')) : 0;
  if (guncelleniyor || (etkinYtdlp(BIN) && Date.now() - son < GUNCELLEME_ARALIGI)) return;
  guncelleniyor = true;
  guncelle(BIN)
    .then(() => writeFileSync(GUNCELLEME_KAYDI, String(Date.now())))
    .catch(() => {}) // Sonraki indirmeden sonra yeniden denenir.
    .finally(() => { guncelleniyor = false; });
}

function goster(dosya) {
  const tam = path.resolve(String(dosya));
  if (!tam.startsWith(path.resolve(klasor) + path.sep) || !existsSync(tam)) return;
  if (process.platform === 'darwin') spawn('/usr/bin/open', ['-R', tam], { detached: true, stdio: 'ignore' }).unref();
  else spawn('explorer.exe', [`/select,"${tam}"`], { windowsVerbatimArguments: true, detached: true, stdio: 'ignore' }).unref();
}

function isle(mesaj) {
  if (mesaj.tip === 'indir') indirmeIsi(mesaj);
  else if (mesaj.tip === 'iptal') isler.get(mesaj.id)?.abort();
  else if (mesaj.tip === 'goster') goster(mesaj.dosya);
}

let tampon = Buffer.alloc(0);
process.stdin.on('data', (parca) => {
  tampon = Buffer.concat([tampon, parca]);
  while (tampon.length >= 4) {
    const uzunluk = tampon.readUInt32LE(0);
    if (tampon.length < 4 + uzunluk) break;
    const govde = tampon.subarray(4, 4 + uzunluk);
    tampon = tampon.subarray(4 + uzunluk);
    isle(JSON.parse(govde.toString('utf8')));
  }
});
// Chrome kapandığında süren işler durur; çerez dosyaları indir() içinde silinir.
process.stdin.on('end', () => { for (const denetim of isler.values()) denetim.abort(); });

eskiCerezleriSil().catch(() => {});
eskiSurumleriSil(BIN).catch(() => {});
