// Sayfadaki bir görselin ya da videonun hangi adresten indirileceğini bulur.
(() => {
  // once: kalıcı bağlantı önce adres çubuğundan mı, medyanın çevresindeki bağlantılardan mı okunur.
  const PLATFORMLAR = [
    { host: /(^|\.)youtube(-nocookie)?\.com$/, desen: /\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/)([\w-]{11})/, kur: (m) => `https://www.youtube.com/watch?v=${m[1]}`, once: 'konum' },
    { host: /(^|\.)tiktok\.com$/, desen: /\/@[\w.-]*\/video\/\d+/, kur: (m) => `https://www.tiktok.com${m[0]}`, once: 'cevre' },
    { host: /(^|\.)(x|twitter)\.com$/, desen: /\/\w+\/status\/\d+/, kur: (m) => `https://x.com${m[0]}`, once: 'cevre' },
    { host: /(^|\.)instagram\.com$/, desen: /\/(?:(p|tv|reels?)\/(?!audio\b)([\w-]+)|stories\/[\w.]+\/\d+)/, kur: (m) => `https://www.instagram.com${m[2] ? `/${m[1] === 'reels' ? 'reel' : m[1]}/${m[2]}` : m[0]}/`, once: 'konum' },
    { host: /(^|\.)facebook\.com$/, desen: /\/(?:reel\/\d+|watch\/?\?(?:[^#]*&)?v=\d+|[^/?]+\/videos\/(?:[^/?]+\/)?\d+)/, kur: (m) => `https://www.facebook.com${m[0]}`, once: 'konum' },
    { host: /(^|\.)reddit\.com$/, desen: /\/(?:r|user)\/[\w-]+\/comments\/\w+/, kur: (m) => `https://www.reddit.com${m[0]}/`, once: 'cevre' },
    { host: /(^|\.)pinterest\.[a-z.]+$/, desen: /\/pin\/[\w-]+/, kur: (m) => `https://www.pinterest.com${m[0]}/`, once: 'cevre' },
    { host: /(^|\.)linkedin\.com$/, desen: /\/(?:feed\/update\/urn:li:\w+:\d+|posts\/[^/?]+)/, kur: (m) => `https://www.linkedin.com${m[0]}`, once: 'cevre' },
    { host: /(^|\.)bsky\.app$/, desen: /\/profile\/[^/]+\/post\/\w+/, kur: (m) => `https://bsky.app${m[0]}`, once: 'cevre' },
    // Tek sayfada tek video sunan siteler: yalnız video sayfasının kendi adresi kullanılır.
    ...Object.entries({
      'vimeo.com': /\/(?:channels\/[^/]+\/|groups\/[^/]+\/videos\/|video\/)?\d+(?:\/\w+)?\/?(?:[?#]|$)/,
      'dailymotion.com': /\/(?:embed\/)?video\/\w+/,
      'twitch.tv': /\/(?:videos\/\d+|[^/]+\/clip\/[\w-]+)|\/\/clips\.twitch\.tv\/[\w-]{8,}/,
      'kick.com': /\/[^/]+\/(?:videos|clips)\/[\w-]+/,
      'streamable.com': /streamable\.com\/(?:e\/)?\w+\/?(?:[?#]|$)/,
      'rumble.com': /\/(?:embed\/)?v\w+(?:-|\/|$)/,
      'ted.com': /\/talks\/\w+/,
      'bilibili.com': /\/video\/\w+/,
      'odysee.com': /\/@[^/]+\/[^/?#]+/,
    }).map(([alan, desen]) => ({
      host: new RegExp(`(^|\\.)${alan.replace('.', '\\.')}$`), desen, kur: (m) => m.input.split('#')[0], once: 'yalnizKonum',
    })),
  ];

  const http = (adres) => /^https?:/.test(adres ?? '');
  const platform = (host) => PLATFORMLAR.find((p) => p.host.test(host));

  function adrestenKalici(adres) {
    if (!http(adres)) return null;
    const p = platform(new URL(adres).hostname);
    const eslesme = p?.desen.exec(adres);
    return eslesme ? p.kur(eslesme) : null;
  }

  // Shadow DOM sınırını da aşan üst öğe.
  const ustOge = (oge) => oge.parentElement ?? oge.getRootNode()?.host ?? null;

  function cevredenKalici(medya) {
    for (let oge = medya; oge; oge = ustOge(oge)) {
      const oznitelik = oge.getAttribute('permalink');
      const adresler = [
        ...(oznitelik ? [new URL(oznitelik, location.href).href] : []),
        ...(oge.matches('a[href]') ? [oge.href] : []),
        ...[...oge.querySelectorAll('a[href]')].map((a) => a.href),
      ];
      const bulunan = new Set(adresler.map(adrestenKalici).filter(Boolean));
      // Çok sayıda farklı gönderi varsa medyanın kendi kabı aşılmış, listeye çıkılmıştır.
      if (bulunan.size > 3) return null;
      if (bulunan.size) return [...bulunan][0];
    }
    return null;
  }

  function kaliciAdres(video) {
    const p = platform(location.hostname);
    if (!p) return null;
    const tiktokId = /-(\d{15,})$/.exec(video.closest('[id^="xgwrapper-"]')?.id ?? '')?.[1];
    if (tiktokId) return `https://www.tiktok.com/@_/video/${tiktokId}`;
    const urn = video.closest('[data-urn^="urn:li:"]')?.dataset.urn;
    if (urn && p.host.test('linkedin.com')) return `https://www.linkedin.com/feed/update/${urn}`;
    const konum = () => adrestenKalici(location.href);
    if (p.once === 'yalnizKonum') return konum();
    // YouTube listelerindeki önizleme, sayfada açık olan videoya ait değildir.
    const onizleme = video.closest('ytd-video-preview, #inline-preview-player');
    if (p.once === 'konum' && !onizleme) return konum() ?? cevredenKalici(video);
    return cevredenKalici(video) ?? (onizleme ? null : konum());
  }

  function videoIsi(video) {
    const kaynaklar = [video.currentSrc, video.src, ...[...video.querySelectorAll('source')].map((s) => s.src)];
    // Reddit, HLS adresini oynatıcı öğesinin src özniteliğinde tutar.
    for (let oge = video; oge; oge = ustOge(oge)) {
      if (oge.matches('shreddit-player, shreddit-player-2')) kaynaklar.unshift(oge.getAttribute('src'));
    }
    const dogrudan = [...new Set(kaynaklar.filter(http))];
    const gif = dogrudan.find((a) => /^https:\/\/video\.twimg\.com\/tweet_video\//.test(a));
    if (gif) return { tur: 'video', gif: true, adresler: [gif], tekOge: true };

    const kalici = kaliciAdres(video);
    const sosyal = kalici && platform(location.hostname).once !== 'yalnizKonum';
    return {
      tur: 'video',
      drm: Boolean(video.mediaKeys),
      adresler: kalici ? [kalici, ...dogrudan] : dogrudan,
      // Akış listesindeki ağ kayıtları başka gönderiye ait olabilir; yalnız tek videolu sayfada kullanılır.
      agdanBul: !sosyal,
      sayfa: !platform(location.hostname),
      sure: Number.isFinite(video.duration) ? video.duration : null,
      tekOge: !sosyal,
    };
  }

  // Küçük kopyanın adresinden özgün boyutun adresini türetir. Tutmayan aday arka planda elenir.
  function buyukSurumler(adres) {
    const u = new URL(adres);
    if (u.hostname === 'pbs.twimg.com') {
      if (u.pathname.startsWith('/media/')) {
        u.searchParams.set('name', 'orig');
        return [u.href];
      }
      return [adres.replace(/_(normal|bigger|mini|\d+x\d+)(\.\w+)$/, '$2')];
    }
    if (/(^|\.)ytimg\.com$/.test(u.hostname)) {
      const id = /\/vi(?:_webp)?\/([\w-]{11})\//.exec(u.pathname)?.[1];
      return id ? [`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`, `https://i.ytimg.com/vi/${id}/hqdefault.jpg`] : [];
    }
    if (u.hostname === 'cdn.bsky.app') return [adres.replace('/feed_thumbnail/', '/feed_fullsize/')];
    if (u.hostname === 'i.pinimg.com') {
      return ['originals', '736x'].map((boy) => adres.replace(/\/\d+x\d*(_RS)?\//, `/${boy}/`));
    }
    if (u.hostname === 'preview.redd.it') {
      const dosya = /([a-z0-9]+\.(?:jpe?g|png|gif))$/i.exec(u.pathname)?.[1];
      return dosya ? [`https://i.redd.it/${dosya}`] : [];
    }
    // WordPress küçük kopyaları: afis-300x200.jpg
    const wordpress = adres.replace(/-\d{2,4}x\d{2,4}(\.(?:jpe?g|png|webp))/i, '$1');
    return wordpress === adres ? [] : [wordpress];
  }

  function srcsetEnBuyuk(srcset) {
    const adaylar = [...(srcset ?? '').matchAll(/(\S*[^,\s])(?:\s+([\d.]+)[wx])?\s*(?:,|$)/g)];
    return adaylar.sort((a, b) => Number(b[2] ?? 1) - Number(a[2] ?? 1))[0]?.[1];
  }

  function gorselAdresleri(oge) {
    const ham = [];
    if (oge instanceof HTMLImageElement) {
      const bag = oge.closest('a[href]')?.href;
      if (/\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(bag ?? '')) ham.push(bag);
      ham.push(srcsetEnBuyuk(oge.srcset));
      for (const kaynak of oge.closest('picture')?.querySelectorAll('source') ?? []) {
        // Karanlık tema ya da mobil kırpımı, ekranda görünen sürüm değilse alınmaz.
        if (!kaynak.media || matchMedia(kaynak.media).matches) ham.push(srcsetEnBuyuk(kaynak.srcset));
      }
      ham.push(oge.currentSrc, oge.src);
    } else {
      ham.push(/url\(["']?(.*?)["']?\)/.exec(getComputedStyle(oge).backgroundImage)?.[1]);
    }
    const adresler = ham.filter(Boolean).map((a) => new URL(a, document.baseURI).href);
    return [...new Set(adresler.flatMap((a) => (http(a) ? [...buyukSurumler(a), a] : /^(data:image\/|blob:)/.test(a) ? [a] : [])))];
  }

  globalThis.MedyaPlatform = {
    adrestenKalici, buyukSurumler, srcsetEnBuyuk, gorselAdresleri, videoIsi, ustOge,
    gorselIsi: (oge) => ({ tur: 'gorsel', adresler: gorselAdresleri(oge) }),
  };
})();
