# Hover Media Downloader

**A Chrome extension that downloads the video, image or GIF under your cursor with one click.** Works on YouTube, TikTok (no watermark), Instagram, X (Twitter) and most other sites, and can save audio only as MP3. Runs on Windows and macOS, powered by [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [ffmpeg](https://ffmpeg.org/).

[Türkçe](README.tr.md)

![Download buttons on a video, with a progress bar showing size and time left](docs/screenshot-en.jpg)

## Features

- Saves video in the best available quality as an MP4 that prefers H.264, and picks the largest version of an image.
- Saves audio only as MP3.
- Gets the watermark-free version on TikTok, and saves GIFs from X as real `.gif` files.
- Shows progress, size and time left, and lets you cancel.
- Finds HLS and DASH streams on sites without special support, such as news sites.
- Has no server: everything is downloaded by your own computer.
- Interface in English and Turkish, following your browser language.

DRM-protected content and ongoing live streams are not supported.

### Tested sites

| Site | Status |
|---|---|
| YouTube | Video and MP3 tested |
| TikTok, Instagram | Video tested |
| X (Twitter) | Video tested, GIF not yet tested on the live site |
| Bluesky, a news site (AA) | Images tested |
| Reddit, Vimeo | Asked for a login in our test; not tested while logged in |
| Facebook, Pinterest, LinkedIn | Not tested |

## Install

You need [Node.js](https://nodejs.org/) 22 or later and about 400 MB of free space. Admin rights are not needed.

1. Download this repository (Code, Download ZIP) and extract it, or use `git clone`.
2. In that folder, run:
   - Windows 10 and 11: `powershell -ExecutionPolicy Bypass -File install.ps1`
   - macOS (Apple silicon and Intel): `bash install.sh`
3. Open `chrome://extensions` and turn on Developer mode.
4. Click "Load unpacked" and select the `extension` folder inside `HoverMediaDownloader` in your user folder.

The script copies the files to `HoverMediaDownloader` in your user folder, downloads [yt-dlp](https://github.com/yt-dlp/yt-dlp) and ffmpeg ([Windows build](https://github.com/BtbN/FFmpeg-Builds), [macOS build](https://github.com/eugeneware/ffmpeg-static)) and checks their SHA-256 hashes, then registers the helper program for Chrome, Edge, Brave and Chromium. The extension has been tested only in Chrome and Chromium.

**macOS support is experimental:** installing and downloading video and MP3 are tested automatically on GitHub's Apple silicon and Intel Macs with Chromium, but nobody has confirmed it in Chrome on a personal Mac yet. macOS may ask once whether the helper program (probably shown as "node") can access your Downloads folder; allow it. Please open an issue if something does not work.

**Update:** download the new version, repeat step 2, then reload the extension.
**Uninstall:** `powershell -ExecutionPolicy Bypass -File install.ps1 -Uninstall` on Windows, `bash install.sh --uninstall` on macOS.

## Usage

- Move the cursor over the media and click the button at its top left. The note button saves audio only.
- Or right-click and choose "Download Media".
- Or press Alt+Shift+D (Option+Shift+D on a Mac) or click the toolbar icon to save the media under the cursor, or the largest one on screen.

Files are saved to your Downloads folder.

## Privacy and permissions

- The extension asks for access to all sites because it works on all sites. It collects no data and has no server of its own.
- Your login cookies are used only when a site asks for a login, and only for the site of the page you are on. They are written to a temporary file that is deleted when the download ends.
- yt-dlp is updated from its official releases after a download, at most once every three days.

## Development

Code comments and internal names are in Turkish.

- `extension/platforms.js`: rules for post links and large images on each site. Add new sites here.
- `extension/content.js`: buttons and notifications.
- `extension/background.js`: image downloads, finding streams in network traffic, talking to the helper.
- `extension/_locales/`: interface text. To add a language, copy `en`, translate `messages.json` and set `locale` to your language code.
- `helper/bridge.mjs`: Chrome native messaging bridge.
- `helper/download.mjs`: runs yt-dlp and ffmpeg, calculates progress.
- `helper/update.mjs`: installs and updates yt-dlp and ffmpeg.

Run the unit tests with `node --test "tests/*.test.mjs"`. `tests/e2e.mjs` tries the installed extension in a real Chromium; GitHub Actions runs both on Windows and macOS.

## Responsible use

Only download content you have the right to download. You are responsible for following copyright law and each site's terms. This project is not affiliated with any of the platforms named here.

## License

[MIT](LICENSE). yt-dlp and ffmpeg are not included in this repository; they are downloaded during installation under their own licenses. Screenshots show [Big Buck Bunny](https://peach.blender.org/), © Blender Foundation, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
