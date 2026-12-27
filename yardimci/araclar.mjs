// Kurulum betiği çağırır: eksik yt-dlp ve ffmpeg'i indirir.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { araclariKur } from './guncelle.mjs';

await araclariKur(path.join(path.dirname(fileURLToPath(import.meta.url)), 'bin'), (metin) => console.log(metin));
