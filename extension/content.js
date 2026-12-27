// Sayfa: imlecin altındaki medyayı bulur, köşesine indirme düğmesi koyar, durumu bildirir.
(() => {
  globalThis.MedyaIndirici?.kapat();
  const { gorselIsi, videoIsi, ustOge } = globalThis.MedyaPlatform;
  const YOUTUBE_OYNATICI = '#movie_player, #shorts-player';
  const EN_KUCUK = 120;
  const DURGUN_SURE = 2500;
  const KAYDIRMA_ARASI = 300;
  // Metinler _locales klasöründedir; dil, tarayıcının dilinden gelir.
  const yazi = (anahtar, ...degerler) => chrome.i18n.getMessage(anahtar, degerler.map(String));
  const DIL = yazi('locale');
  const HATALAR = {
    'yardimci-yok': 'errorHelperMissing',
    'eksik-arac': 'errorToolMissing',
    'yardimci-kapandi': 'errorHelperClosed',
    'ses-yok': 'errorNoAudio',
    'giris-gerekli': 'errorLogin',
    'bicim-yok': 'errorFormat',
    bulunamadi: 'errorNotFound',
    kaldirilmis: 'errorRemoved',
    engelli: 'errorBlocked',
    baglanti: 'errorConnection',
    belirsiz: 'errorAmbiguous',
    drm: 'errorDrm',
    canli: 'errorLive',
    bilinmiyor: 'errorUnknown',
  };

  const STIL = `
    :host { all: initial; }
    /* all: initial, tarayıcının kapalı popover'ı gizleyen kuralını da siler. */
    :host(:not(:popover-open)) { display: none; }
    * { box-sizing: border-box; font: 500 14px/20px system-ui, "Segoe UI", sans-serif; }
    button { cursor: pointer; border: 0; }
    button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; box-shadow: 0 0 0 5px #0b57d0; }
    svg { display: block; width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .dugmeler { position: absolute; left: 0; top: 0; display: flex; gap: 8px; }
    .indir { width: 40px; height: 40px; padding: 10px; border-radius: 12px; background: #15181d; color: #fff;
      box-shadow: 0 0 0 1px rgb(255 255 255 / .28), 0 4px 14px rgb(0 0 0 / .35); transition: background-color .12s; pointer-events: auto; }
    .indir:hover { background: #0b57d0; }
    .bildirimler { position: fixed; left: 50%; bottom: 24px; translate: -50% 0; display: grid; gap: 8px; width: min(420px, calc(100vw - 32px)); }
    .bildirim { display: grid; grid-template-columns: 1fr auto auto; align-items: center; column-gap: 8px; min-height: 52px; padding: 8px 8px 8px 16px;
      border-radius: 14px; background: #15181d; color: #f3f5f8; box-shadow: 0 0 0 1px rgb(255 255 255 / .16), 0 10px 30px rgb(0 0 0 / .35); pointer-events: auto; }
    .bilgi { min-width: 0; font-variant-numeric: tabular-nums; }
    .ust { display: flex; justify-content: space-between; gap: 12px; }
    .metin { min-width: 0; overflow-wrap: anywhere; }
    .yuzde { flex: none; font-weight: 600; }
    .ayrinti { font-size: 13px; line-height: 18px; color: #aeb7c3; }
    .ayrinti:empty { display: none; }
    .eylem { min-height: 36px; padding: 0 12px; border-radius: 9px; background: #2b313a; color: #fff; }
    .eylem:hover { background: #3a424e; }
    .kapat { grid-column: 3; width: 36px; height: 36px; padding: 8px; border-radius: 9px; background: transparent; color: #aeb7c3; }
    .kapat:hover { background: #2b313a; color: #fff; }
    .cubuk { grid-column: 1 / -1; height: 6px; margin: 10px 8px 6px 0; overflow: hidden; border-radius: 3px; background: #2b313a; }
    .cubuk[hidden] { display: none; }
    .dolu { width: 100%; height: 100%; border-radius: 3px; background: #6ea8ff; transform: translateX(calc(var(--oran, 0) * 100% - 100%)); transition: transform .4s linear; }
    .belirsiz .dolu { width: 35%; transition: none; animation: kay 1.4s ease-in-out infinite; }
    @keyframes kay { from { transform: translateX(-100%); } to { transform: translateX(286%); } }
    @keyframes solukla { 50% { opacity: .4; } }
    @media (prefers-reduced-motion: reduce) { .dolu { transition: none; } .indir { transition: none; }
      .belirsiz .dolu { width: 100%; transform: none; background: #55698f; animation: solukla 2s ease-in-out infinite; } }`;
  const IKON_INDIR = 'M12 4v11m-5-5 5 5 5-5M5 20h14';
  const IKON_SES = 'M9 18V6l11-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z';
  const IKON_KAPAT = 'M6 6l12 12M18 6 6 18';

  /* Katman: sitenin tam ekran ve pencere katmanlarının üstünde durması için popover */

  function oge(ad, sinif, metin) {
    const yeni = document.createElement(ad);
    if (sinif) yeni.className = sinif;
    if (metin) yeni.textContent = metin;
    return yeni;
  }
  function ikon(yol) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const cizgi = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    cizgi.setAttribute('d', yol);
    svg.append(cizgi);
    return svg;
  }
  function katmanKur() {
    const kok = oge('div');
    kok.popover = 'manual';
    const stil = { position: 'fixed', inset: '0', width: '100vw', height: '100vh', 'max-width': 'none', 'max-height': 'none', margin: '0', padding: '0', border: '0', background: 'transparent', overflow: 'visible', 'pointer-events': 'none', opacity: '1', filter: 'none', transform: 'none', 'clip-path': 'none', mask: 'none', 'z-index': '2147483647' };
    for (const [ad, deger] of Object.entries(stil)) kok.style.setProperty(ad, deger, 'important');
    const golge = kok.attachShadow({ mode: 'closed' });
    const css = new CSSStyleSheet();
    css.replaceSync(STIL);
    golge.adoptedStyleSheets = [css];
    // Sitenin "dışarı tıklandı" dinleyicileri düğmeye basınca pencereyi kapatmasın.
    for (const tur of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick']) kok.addEventListener(tur, (e) => e.stopPropagation());
    return { kok, golge };
  }
  function oneGetir({ kok }) {
    if (!kok.isConnected) document.documentElement.append(kok);
    if (kok.matches(':popover-open')) kok.hidePopover();
    kok.showPopover();
  }

  // Düğme ekrana değil sayfaya bağlıdır: sayfa meşgulken kaydırma, düğmeyi kapatan koddan önce ekrana
  // yansır; ekrana sabit düğme o sırada medyadan kopup asılı görünür.
  const dugmeKatmani = katmanKur();
  for (const [ad, deger] of [['position', 'absolute'], ['inset', 'auto'], ['width', '0'], ['height', '0']]) dugmeKatmani.kok.style.setProperty(ad, deger, 'important');
  const dugmeler = oge('div', 'dugmeler');
  const dugmeYap = (yol, ses) => {
    const yeni = oge('button', 'indir');
    yeni.type = 'button';
    yeni.append(ikon(yol));
    yeni.addEventListener('click', (e) => {
      e.preventDefault();
      if (e.isTrusted && hedef) indir(hedef, ses);
    });
    return yeni;
  };
  const adlandir = (d, ad) => { d.title = ad; d.setAttribute('aria-label', ad); };
  const dugme = dugmeYap(IKON_INDIR, false);
  const sesDugmesi = dugmeYap(IKON_SES, true);
  adlandir(sesDugmesi, yazi('downloadAudio'));
  dugmeler.append(dugme, sesDugmesi);
  dugmeKatmani.golge.append(dugmeler);

  /* Medyayı bulma */

  const iceriyor = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  const yeterli = (r) => r.width >= EN_KUCUK && r.height >= EN_KUCUK * 0.6;
  const golgeKoku = (el) => { try { return chrome.dom.openOrClosedShadowRoot(el); } catch { return el.shadowRoot; } };

  function noktadakiler(x, y, kok = document) {
    return kok.elementsFromPoint(x, y).flatMap((el) => {
      if (el === dugmeKatmani.kok || el === bildirimKatmani?.kok) return [];
      const golge = el instanceof HTMLElement ? golgeKoku(el) : null;
      return golge && golge !== kok ? [...noktadakiler(x, y, golge).filter((i) => i !== el && golge.contains(i)), el] : [el];
    });
  }

  function medyaMi(el) {
    if (el instanceof HTMLVideoElement) return yeterli(el.getBoundingClientRect());
    if (el instanceof HTMLImageElement) return yeterli(el.getBoundingClientRect());
    if (!(el instanceof HTMLElement) || el === document.body || el === document.documentElement) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 200 && r.height >= 120 && getComputedStyle(el).backgroundImage.startsWith('url(');
  }

  // Tam ekranı kaplayan opak öğe: altındaki akış kullanıcıya görünmüyordur.
  function perdeMi(el) {
    const r = el.getBoundingClientRect();
    if (r.width < innerWidth * 0.95 || r.height < innerHeight * 0.95) return false;
    const stil = getComputedStyle(el);
    const alfa = /rgba\(.*,\s*([\d.]+)\)$/.exec(stil.backgroundColor);
    return stil.position === 'fixed' && (alfa ? Number(alfa[1]) > 0.3 : stil.backgroundColor.startsWith('rgb('));
  }

  // Medyanın üstünü örten sabit başlık ya da kenar çubuğu. Tam ekran katmanlara perdeMi bakar.
  function ortenKutu(el, x, y) {
    const atalar = new Set();
    for (let a = el; a; a = ustOge(a)) atalar.add(a);
    for (const e of noktadakiler(x, y)) {
      if (atalar.has(e)) return null;
      for (let a = e; a && !atalar.has(a); a = ustOge(a)) {
        if (!['fixed', 'sticky'].includes(getComputedStyle(a).position)) continue;
        const r = a.getBoundingClientRect();
        if (iceriyor(r, x, y) && (r.width < innerWidth * 0.95 || r.height < innerHeight * 0.95)) return r;
      }
    }
    return null;
  }

  function noktadakiMedya(x, y) {
    const medya = altindakiMedya(x, y);
    return medya && !ortenKutu(medya, x, y) ? medya : null;
  }
  function altindakiMedya(x, y) {
    const yigin = noktadakiler(x, y);
    // YouTube, oynatma başlamadan videoyu sıfır boyutta tutar ve üstüne kapak görseli koyar.
    const youtube = yigin[0]?.closest(YOUTUBE_OYNATICI)?.querySelector('video');
    if (youtube) return youtube;
    let bulunan = null;
    for (const el of yigin) {
      if (medyaMi(el)) { bulunan = el; break; }
      if (perdeMi(el)) break;
    }
    if (bulunan instanceof HTMLVideoElement) return bulunan;

    // pointer-events: none olan medya yığında görünmez; en üstteki öğenin yakın çevresine bakılır.
    let cevre = bulunan ?? yigin[0];
    for (let i = 0; cevre && i < 5; i += 1, cevre = ustOge(cevre)) {
      if (cevre === document.body) break;
      const adaylar = [...cevre.querySelectorAll(bulunan ? 'video' : 'video, img')].filter((m) => {
        const r = m.getBoundingClientRect();
        if (!medyaMi(m) || !iceriyor(r, x, y)) return false;
        // Görselin yerine video seçilecekse görsel o videonun kapağı olmalı: aynı alanı kaplar.
        if (!bulunan) return true;
        const g = bulunan.getBoundingClientRect();
        const ortak = Math.max(0, Math.min(g.right, r.right) - Math.max(g.left, r.left)) * Math.max(0, Math.min(g.bottom, r.bottom) - Math.max(g.top, r.top));
        return ortak > 0.6 * Math.max(g.width * g.height, r.width * r.height);
      });
      if (adaylar.length) return adaylar.find((m) => m instanceof HTMLVideoElement) ?? adaylar[0];
    }
    return bulunan;
  }

  function gorunenAlan(el) {
    const r = el.getBoundingClientRect();
    const en = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
    const boy = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    return en > 0 && boy > 0 && yeterli(r) ? en * boy : 0;
  }
  function tumMedya(kok = document) {
    return [...kok.querySelectorAll('*')].flatMap((el) => {
      const golge = el.shadowRoot;
      return [...(el instanceof HTMLVideoElement || el instanceof HTMLImageElement ? [el] : []), ...(golge ? tumMedya(golge) : [])];
    });
  }
  function puan(el) {
    const alan = gorunenAlan(el);
    if (!alan || !(el instanceof HTMLVideoElement)) return alan;
    return alan * (el.paused ? 5 : 50);
  }
  function enIyi() {
    if (imlec) {
      const alttaki = noktadakiMedya(imlec.x, imlec.y);
      if (alttaki) return { el: alttaki, puan: 1e12 };
    }
    return tumMedya().map((el) => ({ el, puan: puan(el) })).filter((a) => a.puan).sort((a, b) => b.puan - a.puan)[0];
  }

  /* Düğme */

  let imlec = null;
  let hedef = null;
  let sagTik = null;
  let durgunluk = null;
  let sonBakis = 0;
  let bakis = null;
  let kare = 0;
  let sonKaydirma = -Infinity;

  const kutu = (el) => (el.closest(YOUTUBE_OYNATICI) ?? el).getBoundingClientRect();
  // Medya, scroll olayı olmadan da kayabilir, silinebilir ya da başka karta taşınabilir (YouTube önizlemesi).
  // Düğme açıkken yeri her karede izlenir; imlecin altından çıkan medyanın düğmesi kapanır.
  function izle(onceki) {
    kare = requestAnimationFrame(() => {
      const r = kutu(hedef);
      const kaydi = ['left', 'top', 'width', 'height'].some((k) => Math.abs(r[k] - onceki[k]) > 1);
      if (kaydi) {
        if (!imlec || noktadakiMedya(imlec.x, imlec.y) !== hedef) return gizle();
        goster(hedef);
        if (!hedef) return;
      }
      izle(kaydi ? r : onceki);
    });
  }
  function gizle() {
    cancelAnimationFrame(kare);
    hedef = null;
    if (dugmeKatmani.kok.matches(':popover-open')) dugmeKatmani.kok.hidePopover();
  }
  // Medyanın görünen kısmının sol üst köşesi; düğme oraya sığmıyorsa null.
  function dugmeYeri(el, r, en, kaydir) {
    let x = Math.max(r.left, 0) + 12;
    let y = Math.max(r.top, 0) + 12 + kaydir;
    for (let i = 0; i < 4; i += 1) {
      if (x + en > Math.min(r.right, innerWidth) || y + 40 > Math.min(r.bottom, innerHeight)) return null;
      const orten = ortenKutu(el, x + 1, y + 1) ?? ortenKutu(el, x + en - 1, y + 39);
      if (!orten) return { x, y };
      if (orten.width >= orten.height) y = orten.bottom + 12;
      else x = orten.right + 12;
    }
    return null;
  }
  function goster(el) {
    const r = kutu(el);
    // TikTok sol üstte kendi ses düğmesini gösterir.
    const kaydir = /(^|\.)tiktok\.com$/.test(location.hostname) && el instanceof HTMLVideoElement ? 56 : 0;
    const video = el instanceof HTMLVideoElement;
    // X'teki GIF'ler sessiz videodur.
    const sesli = video && !videoIsi(el).gif;
    sesDugmesi.style.display = sesli ? '' : 'none';
    const yer = dugmeYeri(el, r, sesli ? 88 : 40, kaydir);
    if (!yer) return gizle();
    if (el !== hedef) {
      hedef = el;
      adlandir(dugme, yazi(video ? 'downloadVideo' : 'downloadImage'));
      oneGetir(dugmeKatmani);
      cancelAnimationFrame(kare);
      izle(r);
    }
    // Sayfanın kendi konumlandırması ne olursa olsun: katmanı ölç, farkı kapat.
    const { style } = dugmeKatmani.kok;
    style.setProperty('left', '0px', 'important');
    style.setProperty('top', '0px', 'important');
    const sifir = dugmeKatmani.kok.getBoundingClientRect();
    style.setProperty('left', `${yer.x - sifir.left}px`, 'important');
    style.setProperty('top', `${yer.y - sifir.top}px`, 'important');
  }

  // blob: adresi yalnız bu sayfada okunabilir, arka plana içerik olarak verilir.
  async function blobuAc(adres) {
    if (!adres.startsWith('blob:')) return adres;
    const veri = await (await fetch(adres)).blob();
    return new Promise((coz) => {
      const okuyucu = new FileReader();
      okuyucu.onload = () => coz(okuyucu.result);
      okuyucu.onerror = () => coz(null);
      okuyucu.readAsDataURL(veri);
    });
  }

  async function indir(el, ses = false) {
    const is = el && (el instanceof HTMLVideoElement ? videoIsi(el) : gorselIsi(el));
    if (!is || (is.tur === 'gorsel' && !is.adresler.length)) {
      chrome.runtime.sendMessage({ tip: 'indir', is: { tur: 'gorsel', adresler: [] } });
      return;
    }
    if (is.tur === 'gorsel') is.adresler = (await Promise.all(is.adresler.map((a) => blobuAc(a).catch(() => null)))).filter(Boolean);
    const aciklama = el instanceof HTMLImageElement && el.alt.length > 8 ? el.alt : document.title;
    chrome.runtime.sendMessage({ tip: 'indir', is: { ...is, ses, baslik: aciklama } });
  }

  const denetim = new AbortController();
  const dinle = (tur, islev) => addEventListener(tur, islev, { capture: true, passive: true, signal: denetim.signal });

  function kapat() {
    clearTimeout(bakis);
    clearTimeout(durgunluk);
    cancelAnimationFrame(kare);
    for (const k of acik.values()) { clearTimeout(k.sure); clearInterval(k.sayac); }
    denetim.abort();
    dugmeKatmani.kok.remove();
    bildirimKatmani?.kok.remove();
  }

  function bak(x, y) {
    sonBakis = performance.now();
    const medya = noktadakiMedya(x, y);
    clearTimeout(durgunluk);
    if (!medya) return gizle();
    goster(medya);
    // Gömülü çerçeve, imlecin dışarı çıktığını her zaman öğrenemez.
    if (medya instanceof HTMLVideoElement || window !== top) durgunluk = setTimeout(gizle, DURGUN_SURE);
  }

  dinle('pointermove', (e) => {
    if (!chrome.runtime?.id) return kapat(); // Eklenti yenilendi, bu kopya artık bağlı değil.
    if (!e.isTrusted || e.pointerType === 'touch') return;
    // Sayfa imlecin altında kayınca Chrome, fare oynamadan da pointermove gönderebilir. Bu olay düğmeyi
    // açamaz, yalnız altından medyası kaçan düğmeyi kapatır.
    if (imlec?.x === e.clientX && imlec.y === e.clientY) {
      if (hedef && e.composedPath()[0] !== dugmeKatmani.kok && noktadakiMedya(e.clientX, e.clientY) !== hedef) gizle();
      return;
    }
    imlec = { x: e.clientX, y: e.clientY };
    clearTimeout(bakis);
    if (e.timeStamp - sonKaydirma < KAYDIRMA_ARASI) return;
    if (e.composedPath()[0] === dugmeKatmani.kok) {
      clearTimeout(durgunluk);
      if (!hedef?.isConnected) gizle();
      return;
    }
    // Sık gelen hareketler seyreltilir ama sonuncusu atlanmaz; yoksa hızla ayrılınca düğme ekranda kalır.
    const kalan = 80 - (performance.now() - sonBakis);
    if (kalan > 0) bakis = setTimeout(bak, kalan, e.clientX, e.clientY);
    else bak(e.clientX, e.clientY);
  });
  // wheel: gömülü oynatıcı, kendisini taşıyan sayfanın scroll olayını görmez.
  for (const tur of ['scroll', 'wheel']) dinle(tur, (e) => {
    sonKaydirma = e.timeStamp;
    clearTimeout(bakis);
    clearTimeout(durgunluk);
    gizle();
  });
  dinle('contextmenu', (e) => { sagTik = { x: e.clientX, y: e.clientY }; });
  document.documentElement.addEventListener('pointerleave', () => { imlec = null; clearTimeout(bakis); gizle(); }, { signal: denetim.signal });

  /* Bildirimler: yalnız ana çerçevede */

  let bildirimKatmani = null;
  let liste = null;
  const acik = new Map();

  function bildirimAc(id) {
    if (!bildirimKatmani) {
      bildirimKatmani = katmanKur();
      liste = oge('div', 'bildirimler');
      bildirimKatmani.golge.append(liste);
    }
    const kutu = oge('div', 'bildirim');
    const bilgi = oge('div', 'bilgi');
    const ust = oge('div', 'ust');
    const metin = oge('span', 'metin');
    // Ekran okuyucu yalnız aşama değişimini duyurur; yüzde çubuğun kendi değerindedir.
    metin.setAttribute('role', 'status');
    const yuzde = oge('span', 'yuzde');
    const ayrinti = oge('div', 'ayrinti');
    const eylem = oge('button', 'eylem');
    const kapatma = oge('button', 'kapat');
    const cubuk = oge('div', 'cubuk');
    cubuk.setAttribute('role', 'progressbar');
    cubuk.append(oge('div', 'dolu'));
    ust.append(metin, yuzde);
    bilgi.append(ust, ayrinti);
    kapatma.append(ikon(IKON_KAPAT));
    kutu.append(bilgi, eylem, kapatma, cubuk);
    liste.append(kutu);
    const kayit = { metin, yuzde, ayrinti, eylem, cubuk, kapatma, sure: null, sayac: null, enYuksek: 0, belli: false };
    kayit.kaldir = () => {
      clearTimeout(kayit.sure);
      clearInterval(kayit.sayac);
      kutu.remove();
      acik.delete(id);
      if (!acik.size) bildirimKatmani.kok.hidePopover();
    };
    acik.set(id, kayit);
    oneGetir(bildirimKatmani);
    return kayit;
  }

  function boyut(bayt) {
    const [bolen, birim] = bayt >= 1e9 ? [1e9, 'GB'] : [1e6, 'MB'];
    return { sayi: (n) => (n / bolen).toLocaleString(DIL, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), birim };
  }
  function sureMetni(sn) {
    if (sn < 60) return yazi('seconds', sn);
    if (sn < 3600) return yazi('minutes', Math.floor(sn / 60), sn % 60);
    return yazi('hours', Math.floor(sn / 3600), Math.floor((sn % 3600) / 60));
  }
  function asamaAyrintisi({ inen, toplam, kalan }) {
    const { sayi, birim } = boyut(toplam ?? inen ?? 0);
    const miktar = inen !== undefined && (toplam ? `${sayi(inen)} / ${sayi(toplam)} ${birim}` : `${sayi(inen)} ${birim}`);
    return [miktar, kalan !== undefined && yazi('remaining', sureMetni(Math.max(1, kalan)))].filter(Boolean).join(', ');
  }

  // Yüzdesi bilinmeyen aşamada çubuk akar ve geçen süre sayılır.
  function asamaGoster(k, d, tur) {
    const asama = d.asama ?? 'hazirlik';
    if (asama !== k.asama) {
      k.asama = asama;
      clearInterval(k.sayac);
      k.enYuksek = 0;
      k.ayrinti.textContent = '';
      if (asama !== 'indirme') {
        const bas = Date.now();
        k.sayac = setInterval(() => { if (!k.belli) k.ayrinti.textContent = yazi('elapsed', sureMetni(Math.round((Date.now() - bas) / 1000))); }, 1000);
      }
    }
    const sira = d.adet > 1 ? ` (${d.sira}/${d.adet})` : '';
    const baslik = {
      hazirlik: yazi(tur === 'Image' ? 'downloadingImage' : `preparing${tur}`),
      indirme: yazi(`downloading${tur}`) + sira,
      birlestirme: yazi('merging'),
      mp3: yazi('convertingMp3') + sira,
      gif: yazi('convertingGif'),
    }[asama];
    if (k.metin.textContent !== baslik) k.metin.textContent = baslik;
    const belli = d.yuzde !== undefined;
    k.belli = belli;
    if (belli || asama === 'indirme') k.ayrinti.textContent = asamaAyrintisi(d);
    // Tahmini toplam büyüyebilir; çubuk aynı aşamada geri gitmez.
    if (belli) k.enYuksek = Math.max(k.enYuksek, d.yuzde);
    k.yuzde.textContent = belli ? (k.enYuksek / 100).toLocaleString(DIL, { style: 'percent' }) : '';
    k.cubuk.classList.toggle('belirsiz', !belli);
    k.cubuk.setAttribute('aria-label', baslik);
    if (belli) {
      k.cubuk.style.setProperty('--oran', k.enYuksek / 100);
      k.cubuk.setAttribute('aria-valuenow', k.enYuksek);
    } else k.cubuk.removeAttribute('aria-valuenow');
  }

  function durumGoster(d) {
    // Kullanıcının kapattığı bildirimi ilerleme mesajı yeniden açmaz, sonuç açar.
    if (!acik.has(d.id) && d.durum === 'iniyor' && d.asama) return;
    const k = acik.get(d.id) ?? bildirimAc(d.id);
    const tur = { gorsel: 'Image', ses: 'Audio' }[d.tur] ?? 'Video';
    const eylem = (etiket, islev) => { k.eylem.hidden = !etiket; k.eylem.style.display = etiket ? '' : 'none'; k.eylem.textContent = etiket ?? ''; k.eylem.onclick = islev ?? null; };
    k.cubuk.hidden = d.durum !== 'iniyor';
    k.kapatma.onclick = k.kaldir;
    k.kapatma.setAttribute('aria-label', yazi('close'));

    if (d.durum === 'iniyor') {
      asamaGoster(k, d, tur);
      if (d.tur !== 'gorsel') eylem(yazi('cancel'), () => chrome.runtime.sendMessage({ tip: 'iptal', id: d.id }));
      else eylem(null);
      return;
    }
    if (d.durum === 'hata' && d.kod === 'iptal') return k.kaldir();
    clearInterval(k.sayac);
    k.yuzde.textContent = '';
    k.ayrinti.textContent = '';
    if (d.durum === 'bitti') {
      k.metin.textContent = d.adet > 1 ? yazi(`done${tur}s`, d.adet) : yazi(`done${tur}`);
      eylem(yazi('showInFolder'), () => { chrome.runtime.sendMessage({ tip: 'goster', dosya: d.dosya, indirmeNo: d.indirmeNo }); k.kaldir(); });
    } else {
      k.metin.textContent = yazi(HATALAR[d.kod] ?? HATALAR.bilinmiyor);
      const denenebilir = !['drm', 'canli', 'bulunamadi', 'kaldirilmis', 'ses-yok'].includes(d.kod);
      eylem(denenebilir ? yazi('retry') : null, () => { chrome.runtime.sendMessage({ tip: 'tekrar', id: d.id }); k.kaldir(); });
    }
    clearTimeout(k.sure);
    k.sure = setTimeout(k.kaldir, d.durum === 'bitti' ? 6000 : 10_000);
  }

  function mesajGeldi(mesaj) {
    if (denetim.signal.aborted) return;
    if (mesaj.tip === 'durum') durumGoster(mesaj);
    else if (mesaj.tip === 'sag-tik') indir(sagTik && noktadakiMedya(sagTik.x, sagTik.y));
    else if (mesaj.tip === 'en-iyi') indir(enIyi()?.el);
  }
  chrome.runtime.onMessage.addListener(mesajGeldi);

  globalThis.MedyaIndirici = { kapat, enIyiPuan: () => enIyi()?.puan ?? 0 };
})();
