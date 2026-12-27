// Arka plan: görselleri doğrudan, videoları yardımcı program üzerinden indirir.
const YARDIMCI = 'com.hover_media_downloader.helper';
const GORSEL_KABUL = 'image/jpeg,image/png,image/gif,image/*;q=0.8';
const UZANTI = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif', 'image/svg+xml': 'svg', 'image/bmp': 'bmp' };

/* Yardımcı bağlantısı */

let kapi = null;
let kapanis = null;
const bekleyen = new Map();

function yardimci() {
  clearTimeout(kapanis);
  if (kapi) return kapi;
  const yeni = chrome.runtime.connectNative(YARDIMCI);
  yeni.onMessage.addListener((mesaj) => bekleyen.get(mesaj.id)?.(mesaj));
  yeni.onDisconnect.addListener(() => {
    const yok = /not found|forbidden/i.test(chrome.runtime.lastError?.message ?? '');
    if (kapi === yeni) kapi = null;
    for (const bildir of [...bekleyen.values()]) bildir({ durum: 'hata', kod: yok ? 'yardimci-yok' : 'yardimci-kapandi' });
  });
  kapi = yeni;
  return yeni;
}

// Açık bağlantı arka planı ayakta tutar; iş yoksa bırakılır.
function kapanisiPlanla() {
  clearTimeout(kapanis);
  if (!bekleyen.size) kapanis = setTimeout(() => { kapi?.disconnect(); kapi = null; }, 20_000);
}

function yardimciylaIndir(istek, ilerleme) {
  return new Promise((coz) => {
    bekleyen.set(istek.id, (mesaj) => {
      if (mesaj.durum === 'iniyor') return ilerleme(mesaj);
      bekleyen.delete(istek.id);
      kapanisiPlanla();
      coz(mesaj);
    });
    yardimci().postMessage({ tip: 'indir', ...istek });
  });
}

/* Ağda görülen video adresleri: HLS/DASH listeleri ve doğrudan dosyalar */

let kuyruk = Promise.resolve();
const sirayla = (is) => { kuyruk = kuyruk.then(is).catch(() => {}); return kuyruk; };
const agAnahtari = (sekme) => `ag-${sekme}`;

chrome.webRequest.onResponseStarted.addListener((yanit) => {
  if (yanit.tabId < 0 || yanit.statusCode >= 400) return;
  const tip = yanit.responseHeaders?.find((b) => b.name.toLowerCase() === 'content-type')?.value ?? '';
  const liste = /mpegurl|dash\+xml/i.test(tip) || /\.(m3u8|mpd)(\?|$)/i.test(yanit.url);
  const dosya = yanit.type === 'media' && /^video\//i.test(tip);
  if (!liste && !dosya) return;
  sirayla(async () => {
    const anahtar = agAnahtari(yanit.tabId);
    const kayitlar = (await chrome.storage.session.get(anahtar))[anahtar] ?? [];
    if (kayitlar.some((k) => k.url === yanit.url)) return;
    await chrome.storage.session.set({ [anahtar]: [...kayitlar, { url: yanit.url, kare: yanit.frameId, liste }].slice(-30) });
  });
}, { urls: ['<all_urls>'], types: ['media', 'xmlhttprequest', 'other'] }, ['responseHeaders']);

const agiUnut = (sekme) => sirayla(() => chrome.storage.session.remove(agAnahtari(sekme)));
// Yalnız yeni belge yüklenince: site, oynatma sürerken de adres çubuğunu değiştirebilir.
chrome.webRequest.onBeforeRequest.addListener((istek) => { agiUnut(istek.tabId); }, { urls: ['<all_urls>'], types: ['main_frame'] });
chrome.tabs.onRemoved.addListener(agiUnut);

/* Yerel ağ koruması */

const YEREL_AD = /^([^.]+|.*\.(localhost|local|lan|internal|home\.arpa)|(.*\.)?fritz\.box|\[.*\])$/;
const YEREL_IP = /^((0|10|127)\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/;
function yerelAg(host) {
  const ad = host.toLowerCase().replace(/\.+$/, '');
  // "10.ornek.com" bir IP değil, herkesin alabileceği bir alan adıdır.
  return /^\d+(\.\d+){3}$/.test(ad) ? YEREL_IP.test(ad) : YEREL_AD.test(ad);
}
// Hedefte bütün IPv6 adresleri engellenir; sayfa ise yalnız gerçekten yerel bir IPv6'daysa güvenilir sayılır.
const yerelSayfa = (host) => yerelAg(host) && (!host.startsWith('[') || /^\[(::1\]|f[cd][\da-f]{2}:|fe[89ab][\da-f]:)/i.test(host));

// Adres denetimi yönlendirmeleri göremez. Bu kurallar eklentinin kendi isteklerinde her adımda
// işler; yerel bir sayfadaki medya için istenen adrese ayrıca izin verilir.
const YEREL_KALIPLAR = [
  '^https?://[^./:]+\\.?(:[0-9]+)?/',
  '^https?://[^/]*\\.(localhost|local|lan|internal|home\\.arpa)\\.?(:[0-9]+)?/',
  '^https?://([^/]*\\.)?fritz\\.box\\.?(:[0-9]+)?/',
  '^https?://100\\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\\.[0-9.]+(:[0-9]+)?/',
  '^https?://(0|10|127)\\.[0-9.]+(:[0-9]+)?/',
  '^https?://(192\\.168|169\\.254)\\.[0-9.]+(:[0-9]+)?/',
  '^https?://172\\.(1[6-9]|2[0-9]|3[01])\\.[0-9.]+(:[0-9]+)?/',
  '^https?://\\[',
];
const korumaHazir = chrome.declarativeNetRequest.updateSessionRules({
  removeRuleIds: YEREL_KALIPLAR.map((_, i) => i + 1),
  addRules: YEREL_KALIPLAR.map((regexFilter, i) => ({
    id: i + 1,
    condition: { regexFilter, initiatorDomains: [chrome.runtime.id], resourceTypes: ['xmlhttprequest'] },
    action: { type: 'block' },
  })),
});

async function geciciKural(adres, kural, istek) {
  const id = 1000 + Math.floor(Math.random() * 1e9);
  await chrome.declarativeNetRequest.updateSessionRules({ addRules: [{
    id,
    condition: { urlFilter: `|${adres.split('#')[0]}`, initiatorDomains: [chrome.runtime.id], resourceTypes: ['xmlhttprequest'] },
    ...kural,
  }] });
  try {
    return await istek();
  } finally {
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [id] });
  }
}

async function guvenliFetch(adres, sayfa, secenekler) {
  await korumaHazir;
  if (!izinliAdres(adres, sayfa)) throw new Error('Yerel ağ adresi');
  const istek = () => fetch(adres, secenekler);
  const yerel = /^https?:/.test(adres) && yerelAg(new URL(adres).hostname);
  return yerel ? geciciKural(adres, { priority: 2, action: { type: 'allow' } }, istek) : istek();
}

const metinAl = async (adres, sayfa) => {
  const yanit = await guvenliFetch(adres, sayfa, { credentials: 'omit', signal: AbortSignal.timeout(5000) });
  return yanit.ok ? yanit.text() : '';
};

// Listenin toplam süresi ve kalite seçeneklerini içeren ana liste olup olmadığı.
async function listeBilgisi(url, sayfa) {
  try {
    const metin = await metinAl(url, sayfa);
    const dash = /mediaPresentationDuration="PT(?:([\d.]+)H)?(?:([\d.]+)M)?(?:([\d.]+)S)?"/.exec(metin);
    if (dash) return { url, ana: true, sure: Number(dash[1] ?? 0) * 3600 + Number(dash[2] ?? 0) * 60 + Number(dash[3] ?? 0) };
    const alt = /#EXT-X-STREAM-INF[^\n]*\n\s*([^#\s]\S*)/.exec(metin)?.[1];
    const govde = alt ? await metinAl(new URL(alt, url).href, sayfa) : metin;
    const sure = [...govde.matchAll(/#EXTINF:([\d.]+)/g)].reduce((t, m) => t + Number(m[1]), 0);
    return { url, ana: Boolean(alt), sure: sure || null };
  } catch {
    return { url, ana: false, sure: null };
  }
}

// Sayfada reklam ya da başka oynatıcı da olabilir: liste, videonun süresiyle eşleştirilir.
async function agdanBul(sekme, kare, sure, sayfa) {
  await kuyruk;
  const anahtar = agAnahtari(sekme);
  const kayitlar = ((await chrome.storage.session.get(anahtar))[anahtar] ?? []).filter((k) => k.kare === kare);
  const listeler = await Promise.all(kayitlar.filter((k) => k.liste).slice(-12).map((k) => listeBilgisi(k.url, sayfa)));
  const analar = listeler.filter((l) => l.ana);
  const adaylar = analar.length ? analar : listeler;
  if (sure) {
    const tutan = adaylar.filter((l) => l.sure && Math.abs(l.sure - sure) <= Math.max(2, sure * 0.02));
    if (tutan.length) return { adresler: tutan.slice(0, 2).map((l) => l.url) };
  }
  if (adaylar.length === 1) return { adresler: [adaylar[0].url] };
  if (adaylar.length > 1) return { adresler: [], belirsiz: true };
  const dosyalar = kayitlar.filter((k) => !k.liste);
  return { adresler: dosyalar.length === 1 ? [dosyalar[0].url] : [], belirsiz: dosyalar.length > 1 };
}

/* İndirme */

const dosyaAdi = (metin) =>
  (metin ?? '').replace(/[\\/:*?"<>|~\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 90).replace(/^[. ]+|[. ]+$/g, '') || 'image';

// İnternetteki bir sayfa, tıklama üzerinden kullanıcının modemine ya da yerel ağına istek attıramaz.
function izinliAdres(adres, sayfa) {
  if (adres.startsWith('data:image/')) return true;
  return /^https?:/.test(adres) && (!yerelAg(new URL(adres).hostname) || yerelSayfa(new URL(sayfa).hostname));
}

function icerikTuru(tip, bayt) {
  if (tip.startsWith('image/')) return tip;
  // Bazı depolar görseli genel ikili türle sunar.
  if (tip && tip !== 'application/octet-stream' && tip !== 'binary/octet-stream') return null;
  const bas = String.fromCharCode(...bayt.subarray(0, 12));
  if (bas.startsWith('\xFF\xD8\xFF')) return 'image/jpeg';
  if (bas.startsWith('\x89PNG')) return 'image/png';
  if (bas.startsWith('GIF8')) return 'image/gif';
  if (bas.startsWith('RIFF') && bas.endsWith('WEBP')) return 'image/webp';
  if (/^.{4}ftypavi/s.test(bas)) return 'image/avif';
  return null;
}

// Doğrudan bağlantıyı kapatan siteler, görseli kendi sayfalarından istenince verir.
const kaynakSayfayla = (adres, sayfa, istek) => geciciKural(adres, {
  action: { type: 'modifyHeaders', requestHeaders: [{ header: 'referer', operation: 'set', value: `${new URL(sayfa).origin}/` }] },
}, istek);

async function gorselAl(adres, sayfa) {
  // Çerez yalnız sayfanın kendi kökenine gider; başka siteye oturumlu istek atılmaz.
  const ayniKoken = new URL(adres).origin === new URL(sayfa).origin;
  const istek = () => guvenliFetch(adres, sayfa, { headers: { Accept: GORSEL_KABUL }, credentials: ayniKoken ? 'include' : 'omit' });
  let yanit = await istek();
  if (yanit.status === 401 || yanit.status === 403) yanit = await kaynakSayfayla(adres, sayfa, istek);
  if (!yanit.ok) return null;
  const bayt = new Uint8Array(await yanit.arrayBuffer());
  const tip = icerikTuru((yanit.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase(), bayt);
  return tip && bayt.length ? { tip, bayt } : null;
}

function veriAdresi({ tip, bayt }) {
  let ikili = '';
  for (let i = 0; i < bayt.length; i += 0x8000) ikili += String.fromCharCode(...bayt.subarray(i, i + 0x8000));
  return `data:${tip};base64,${btoa(ikili)}`;
}

const inenAnahtari = (no) => `inen-${no}`;

// Sonucu indirmeBitti bildirir: arka plan bu arada kapanıp yeniden açılabilir.
async function gorselIndir(id, { adresler, baslik }, gonderen) {
  for (const adres of adresler.filter((a) => izinliAdres(a, gonderen.url))) {
    const gorsel = await gorselAl(adres, gonderen.url).catch(() => null);
    if (!gorsel) continue;
    const no = await chrome.downloads.download({
      url: veriAdresi(gorsel),
      filename: `${dosyaAdi(baslik)}.${UZANTI[gorsel.tip] ?? 'jpg'}`,
      conflictAction: 'uniquify',
    });
    await chrome.storage.session.set({ [inenAnahtari(no)]: { id, sekme: gonderen.tab.id } });
    await indirmeBitti(no);
    return null;
  }
  return { durum: 'hata', kod: 'bulunamadi' };
}

async function indirmeBitti(no) {
  const anahtar = inenAnahtari(no);
  const is = (await chrome.storage.session.get(anahtar))[anahtar];
  const [kayit] = await chrome.downloads.search({ id: no });
  if (!is || kayit?.state === 'in_progress') return;
  await chrome.storage.session.remove(anahtar);
  const sonuc = kayit?.state === 'complete'
    ? { durum: 'bitti', indirmeNo: no }
    : { durum: 'hata', kod: kayit?.error === 'USER_CANCELED' ? 'iptal' : 'baglanti' };
  bildir(is.sekme, { id: is.id, tur: 'gorsel', ...sonuc });
}
chrome.downloads.onChanged.addListener((degisim) => { if (degisim.state) indirmeBitti(degisim.id); });

async function videoIndir(id, is, gonderen, ilerleme) {
  if (is.drm) return { durum: 'hata', kod: 'drm' };
  const adresler = [...is.adresler];
  if (is.agdanBul) {
    const ag = await agdanBul(gonderen.tab.id, gonderen.frameId, is.sure, gonderen.url);
    if (!adresler.length && ag.belirsiz) return { durum: 'hata', kod: 'belirsiz' };
    adresler.push(...ag.adresler);
  }
  if (is.sayfa) adresler.push(gonderen.url);
  const istek = { id, adresler: [...new Set(adresler)].filter((a) => izinliAdres(a, gonderen.url)), sayfa: gonderen.url, gif: is.gif, ses: is.ses, tekOge: is.tekOge, baslik: is.sayfa ? is.baslik : undefined };
  const sonuc = await yardimciylaIndir(istek, ilerleme);
  if (sonuc.kod !== 'giris-gerekli') return sonuc;
  // Çerez yalnız site giriş istediğinde ve yalnız açık sayfanın sitesi için verilir.
  const cerezler = await chrome.cookies.getAll({ url: gonderen.url });
  return cerezler.length ? yardimciylaIndir({ ...istek, cerezler }, ilerleme) : sonuc;
}

const bildir = (sekme, durum) =>
  chrome.tabs.sendMessage(sekme, { tip: 'durum', ...durum }, { frameId: 0 }).catch(() => {});

const tekrarAnahtari = (id) => `tekrar-${id}`;

async function indir(is, gonderen) {
  const id = crypto.randomUUID();
  const sekme = gonderen.tab.id;
  const haber = (durum) => bildir(sekme, { id, tur: is.ses ? 'ses' : is.tur, ...durum });
  haber({ durum: 'iniyor' });
  let sonuc;
  try {
    sonuc = is.tur === 'gorsel' ? await gorselIndir(id, is, gonderen) : await videoIndir(id, is, gonderen, haber);
  } catch (hata) {
    sonuc = { durum: 'hata', kod: 'bilinmiyor', ayrinti: String(hata) };
  }
  if (!sonuc) return;
  // Ayrıntı, oturuma özel adres içerebilir; sayfaya gönderilmez.
  const { ayrinti, ...acik } = sonuc;
  if (sonuc.durum === 'hata') {
    console.warn('İndirilemedi', sonuc.kod, ayrinti ?? '');
    // Yeniden deneme bilgisi burada tutulur: sayfadan gelen adrese güvenilmez.
    const kayit = { is, sekme, kare: gonderen.frameId, url: gonderen.url };
    await chrome.storage.session.set({ [tekrarAnahtari(id)]: kayit }).catch(() => {});
  }
  haber(acik);
}

async function yenidenDene(id, sekme) {
  const anahtar = tekrarAnahtari(id);
  const kayit = (await chrome.storage.session.get(anahtar))[anahtar];
  if (kayit?.sekme !== sekme.id) return;
  await chrome.storage.session.remove(anahtar);
  indir(kayit.is, { tab: sekme, frameId: kayit.kare, url: kayit.url });
}

chrome.runtime.onMessage.addListener((mesaj, gonderen) => {
  if (!gonderen.tab) return;
  if (mesaj.tip === 'indir') indir(mesaj.is, gonderen);
  else if (mesaj.tip === 'tekrar') yenidenDene(mesaj.id, gonderen.tab);
  else if (mesaj.tip === 'iptal') kapi?.postMessage({ tip: 'iptal', id: mesaj.id });
  else if (mesaj.tip === 'goster' && mesaj.indirmeNo) chrome.downloads.show(mesaj.indirmeNo);
  else if (mesaj.tip === 'goster') {
    yardimci().postMessage({ tip: 'goster', dosya: mesaj.dosya });
    kapanisiPlanla();
  }
});

/* Sağ tık, kısayol ve araç çubuğu */

chrome.contextMenus.onClicked.addListener((bilgi, sekme) => {
  chrome.tabs.sendMessage(sekme.id, { tip: 'sag-tik' }, { frameId: bilgi.frameId }).catch(() => {});
});

// Video gömülü çerçevede olabilir: her çerçeve en iyi adayını puanlar, kazanan indirir.
async function enIyisiniIndir(sekme) {
  const sonuclar = await chrome.scripting.executeScript({
    target: { tabId: sekme.id, allFrames: true },
    func: () => globalThis.MedyaIndirici?.enIyiPuan() ?? 0,
  }).catch(() => []);
  const kazanan = sonuclar.sort((a, b) => (b.result ?? 0) - (a.result ?? 0))[0];
  if (!kazanan) return;
  const kare = kazanan.result ? kazanan.frameId : 0;
  chrome.tabs.sendMessage(sekme.id, { tip: 'en-iyi' }, { frameId: kare }).catch(() => {});
}
chrome.action.onClicked.addListener(enIyisiniIndir);
chrome.commands.onCommand.addListener((komut, sekme) => { if (komut === 'download' && sekme) enIyisiniIndir(sekme); });

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: 'indir', title: chrome.i18n.getMessage('downloadMedia'), contexts: ['page', 'image', 'video', 'link'], documentUrlPatterns: ['http://*/*', 'https://*/*'] });
  // Kurulumdan önce açık olan sekmeler yenilenmeden çalışsın.
  for (const sekme of await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] })) {
    chrome.scripting.executeScript({ target: { tabId: sekme.id, allFrames: true }, files: ['platforms.js', 'content.js'] }).catch(() => {});
  }
});
