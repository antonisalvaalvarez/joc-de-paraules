// Funcions sense React: adreces permeses, temps restant i codi que s'injecta al joc.

export const URL_JOC = 'https://antonisalvaalvarez.github.io/joc-de-paraules/';
export const URL_YOUTUBE = 'https://m.youtube.com';
export const CLAU = 'sessio-youtube';
export const MINUTS_PER_DEFECTE = 8;

const HOSTS_JOC = ['antonisalvaalvarez.github.io'];
const HOSTS_YOUTUBE = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'consent.youtube.com'];

// Només https i només els dominis de la llista (sense trucs amb "@" o "\").
function permesa(url, hosts) {
  if (url === 'about:blank') return true;
  const m = /^https:\/\/([^/?#:@\\]+)(?::443)?(?:[/?#]|$)/i.exec(url || '');
  return !!m && hosts.includes(m[1].toLowerCase());
}
export const permesaJoc = (url) => permesa(url, HOSTS_JOC);
export const permesaYouTube = (url) => permesa(url, HOSTS_YOUTUBE);

export function novaSessio(minuts, ara = Date.now()) {
  const n = Number(minuts);
  const total = (n > 0 ? n : MINUTS_PER_DEFECTE) * 60000;
  return { final: ara + total, total };
}

// Temps restant calculat sempre com a final - ara.
export const restant = (sessio, ara = Date.now()) => Math.max(0, sessio.final - ara);

// El WebView d'Android no té veu. Posem un "speechSynthesis" propi que demana
// a l'app que parli, així el joc funciona sense canviar-lo.
const JS_VEU = `
(function () {
  if (window.__veuApp) return;
  window.__veuApp = true;
  function envia(dades) { window.ReactNativeWebView.postMessage(JSON.stringify(dades)); }
  window.__veus = window.__veus || [];
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
    onvoiceschanged: null,
    getVoices: function () { return window.__veus; },
    cancel: function () { envia({ tipus: 'calla' }); },
    speak: function (u) {
      envia({ tipus: 'parla', text: u.text, lang: u.lang, veu: u.voice && u.voice.id, rate: u.rate });
    }
  } });
})();
`;

// Passa al joc les veus del mòbil en català i castellà (primer les que no necessiten xarxa).
export function jsVeus(veus) {
  const llista = veus
    .map((v) => ({ id: v.identifier, lang: String(v.language).replace('_', '-') }))
    .filter((v) => /^(ca|es)(-|$)/i.test(v.lang))
    .sort((a, b) => /local/i.test(b.id) - /local/i.test(a.id));
  return `
    window.__veus = ${JSON.stringify(llista)};
    if (window.speechSynthesis) {
      if (window.speechSynthesis.onvoiceschanged) window.speechSynthesis.onvoiceschanged();
      else {
        // El joc s'ha carregat abans que la veu: el fem redibuixar.
        var d = document.getElementById('dset');
        if (d) d.dispatchEvent(new Event('close'));
      }
    }
    true;`;
}

// S'executa dins del joc. Es pot injectar dues vegades sense duplicar res.
export const JS_JOC = `${JS_VEU}
(function () {
  try {
    var s = {};
    try { s = JSON.parse(localStorage.getItem('tele-set')) || {}; } catch (e) {}
    s.v = 4;
    s.dest = 'yt';
    localStorage.setItem('tele-set', JSON.stringify(s));
  } catch (e) {}
  if (window.__jocApp) return;
  window.__jocApp = true;
  // Fase de captura: arribem abans que el codi del joc.
  document.addEventListener('click', function (e) {
    var boto = e.target && e.target.closest && e.target.closest('#yt');
    if (!boto) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    var mins = ${MINUTS_PER_DEFECTE};
    try { mins = Number(JSON.parse(localStorage.getItem('tele-set')).mins) || mins; } catch (err) {}
    window.ReactNativeWebView.postMessage(JSON.stringify({ tipus: 'youtube', mins: mins }));
  }, true);
})();
true;
`;

export const JS_PARTIDA_NOVA = `var b = document.getElementById('more'); if (b) b.click(); true;`;
// Avisa l'app quan un vídeo entra o surt de pantalla completa, i si és apaïsat.
export const JS_YOUTUBE = `
(function () {
  if (window.__granApp) return;
  window.__granApp = true;
  document.addEventListener('fullscreenchange', function () {
    var el = document.fullscreenElement;
    var v = el && (el.tagName === 'VIDEO' ? el : el.querySelector('video'));
    window.ReactNativeWebView.postMessage(JSON.stringify({
      tipus: 'gran', si: !!el, apaisat: !v || !v.videoWidth || v.videoWidth >= v.videoHeight
    }));
  });
})();
true;
`;
export const JS_SURT_GRAN = `if (document.fullscreenElement) document.exitFullscreen(); true;`;
export const JS_PAUSA = `document.querySelectorAll('video, audio').forEach(function (v) { v.pause(); }); true;`;
