#!/bin/bash
# Hover Media Downloader installer for macOS. No admin rights needed. Run again to update.
# To uninstall: bash install.sh --uninstall
set -euo pipefail

HEDEF="$HOME/HoverMediaDownloader"
AD=com.hover_media_downloader.helper
DESTEK="$HOME/Library/Application Support"
TARAYICILAR=("Google/Chrome" "Microsoft Edge" "BraveSoftware/Brave-Browser" "Chromium")

TR=0
case "$(defaults read -g AppleLanguages 2>/dev/null | sed -n 2p)" in *'"tr'*|*' tr'*) TR=1 ;; esac
yaz() { if [ "$TR" = 1 ]; then echo "$2"; else echo "$1"; fi; }
dur() { yaz "$1" "$2" >&2; exit 1; }

[ "$(uname)" = Darwin ] || dur "This script is for macOS. On Windows run install.ps1." "Bu betik macOS içindir. Windows'ta install.ps1 çalıştırın."

if [ "${1:-}" = --uninstall ]; then
  for t in "${TARAYICILAR[@]}"; do rm -f "$DESTEK/$t/NativeMessagingHosts/$AD.json"; done
  yaz "Uninstalled. Remove the extension on chrome://extensions, then you can delete this folder: $HEDEF" \
      "Kayıtlar silindi. Eklentiyi chrome://extensions sayfasından kaldırın, sonra şu klasörü silebilirsiniz: $HEDEF"
  exit 0
fi

NODE="$(command -v node || true)"
[ -n "$NODE" ] || dur "Node.js was not found. Install Node.js 22 or later first: https://nodejs.org" \
                      "Node.js bulunamadı. Önce Node.js 22 ya da üstünü kurun: https://nodejs.org"
[ "$("$NODE" -p 'process.versions.node.split(".")[0]')" -ge 22 ] || dur "Node.js 22 or later is required." "Node.js 22 ya da üstü gerekiyor."

# Chrome, yardımcıyı kabuğun ortamı olmadan açar. asdf gibi ara betikler orada çalışmaz, fnm'nin yolu
# oturumla birlikte silinir; bunlarda gerçek yol yazılır. Homebrew'da yazılmaz: sürümlü yol yükseltmede kırılır.
yalin() { env -i HOME="$HOME" PATH=/usr/bin:/bin:/usr/sbin:/sbin "$1" --version >/dev/null 2>&1; }
case "$NODE" in *fnm_multishells*) NODE="$("$NODE" -p process.execPath)" ;; esac
yalin "$NODE" || NODE="$("$NODE" -p process.execPath)"
yalin "$NODE" || dur "Node.js does not run outside your terminal: $NODE" "Node.js terminal dışında çalışmıyor: $NODE"

KAYNAK="$(cd "$(dirname "$0")" && pwd -P)"
mkdir -p "$HEDEF/helper"
if [ "$KAYNAK" != "$(cd "$HEDEF" && pwd -P)" ]; then
  mkdir -p "$HEDEF/extension"
  cp -R "$KAYNAK/extension/." "$HEDEF/extension/"
  cp "$KAYNAK"/helper/*.mjs "$HEDEF/helper/"
fi

# yt-dlp ve ffmpeg depoda yoktur; eksikse indirilir, SHA-256 özetleri denetlenir.
yaz "Checking yt-dlp and ffmpeg (about 100 MB is downloaded the first time)..." \
    "yt-dlp ve ffmpeg denetleniyor (ilk kurulumda yaklaşık 100 MB indirilir)..."
"$NODE" "$HEDEF/helper/tools.mjs" || dur "Could not install yt-dlp or ffmpeg. Check your internet connection and try again." \
                                        "yt-dlp ya da ffmpeg kurulamadı. İnternet bağlantınızı denetleyip yeniden deneyin."

# exec yok: Chrome bağlantıyı kesince açtığı süreci öldürür. Ölen bu kabuk olur; Node, süren yt-dlp
# güncellemesini bitirip kendisi kapanır.
KOPRU="$HEDEF/helper/bridge.sh"
printf '#!/bin/bash\n%q "$(dirname "$0")/bridge.mjs"\n' "$NODE" > "$KOPRU"
chmod 755 "$KOPRU"

# Eklenti kimliği, manifest'teki açık anahtarın SHA-256 özetinden türetilir.
TANIM="$HEDEF/helper/$AD.json"
"$NODE" --input-type=module - "$HEDEF" "$KOPRU" "$TANIM" "$AD" "$HOME/Downloads" <<'JS'
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const [hedef, kopru, tanim, ad, folder] = process.argv.slice(2);
const { key } = JSON.parse(readFileSync(`${hedef}/extension/manifest.json`, 'utf8'));
const ozet = createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32);
const kimlik = [...ozet].map((h) => String.fromCharCode(97 + parseInt(h, 16))).join('');
writeFileSync(`${hedef}/helper/config.json`, JSON.stringify({ folder }, null, 2));
writeFileSync(tanim, JSON.stringify({
  name: ad, description: 'Hover Media Downloader helper', path: kopru, type: 'stdio',
  allowed_origins: [`chrome-extension://${kimlik}/`],
}, null, 2));
JS
for t in "${TARAYICILAR[@]}"; do
  mkdir -p "$DESTEK/$t/NativeMessagingHosts"
  cp "$TANIM" "$DESTEK/$t/NativeMessagingHosts/$AD.json"
done

yaz "Installed: $HEDEF" "Kuruldu: $HEDEF"
yaz "Open chrome://extensions, turn on Developer mode, click Load unpacked and select: $HEDEF/extension" \
    "chrome://extensions sayfasında Geliştirici modu'nu açın, Paketlenmemiş öğe yükle ile şu klasörü seçin: $HEDEF/extension"
