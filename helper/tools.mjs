// Kurulum betiği çağırır: eksik yt-dlp ve ffmpeg'i indirir.
import { BIN } from './download.mjs';
import { araclariKur } from './update.mjs';

await araclariKur(BIN);
