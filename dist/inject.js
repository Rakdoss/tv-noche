// Generado por scripts/build.js: no editar.
(function () {
// TizenBrew puede inyectar el script varias veces: solo debe actuar una.
if (window.__epTv) return;
window.__epTv = true;
var module; // evita que core.js exporte en el navegador
// Lógica pura (sin DOM): se prueba con node. ES5 porque las teles viejas usan Chromium 47.
var ORIGIN_HOST = /^([a-z]{2}\.|www\.)?eporner\.com$/i;
var MEDIA_URL = /^https:\/\/[a-z0-9.-]+\.eporner\.com\//i;
var VIDEO_ID = /^[A-Za-z0-9]{5,20}$/;

// La web pide el hash de la página convertido a base 36 en cuatro trozos (igual que yt-dlp).
function calcHash(hex) {
  var out = '';
  for (var i = 0; i < 32; i += 8) out += parseInt(hex.slice(i, i + 8), 16).toString(36);
  return out;
}

function extractHash(html) {
  var m = /hash\s*[:=]\s*["']([0-9a-f]{32})["']/.exec(html || '');
  return m ? m[1] : null;
}

function apiUrl(list) {
  return '/api/v2/video/search/?query=' + encodeURIComponent(list.query || 'all') +
    '&order=' + encodeURIComponent(list.order || 'latest') +
    '&page=' + (list.page || 1) + '&per_page=40&thumbsize=big&lq=0&format=json';
}

// Lo que llega de la red se valida: solo identificadores y direcciones del propio sitio.
function parseVideos(json) {
  var list = json && Array.isArray(json.videos) ? json.videos : [];
  return list.filter(function (v) { return v && VIDEO_ID.test(v.id || ''); }).map(function (v) {
    var thumb = v.default_thumb && v.default_thumb.src;
    return {
      id: v.id,
      title: String(v.title || ''),
      length: String(v.length_min || ''),
      thumb: MEDIA_URL.test(thumb || '') ? thumb : ''
    };
  });
}

// '2160p(4K)@60fps HD' -> {height: 2160, fps: 60}. De mayor a menor calidad.
function parseSources(json) {
  var mp4 = (json && json.sources && json.sources.mp4) || {};
  return Object.keys(mp4).map(function (key) {
    var h = /(\d{3,4})p/.exec(key);
    var fps = /(\d+)fps/.exec(key);
    return {
      height: h ? Number(h[1]) : 0,
      fps: fps ? Number(fps[1]) : 30,
      url: (mp4[key] && mp4[key].src) || ''
    };
  }).filter(function (s) { return s.height && MEDIA_URL.test(s.url); })
    .sort(function (a, b) { return b.height - a.height || b.fps - a.fps; });
}

function qualityName(source) {
  var name = source.height >= 2160 ? '4K' : source.height + 'p';
  return source.fps > 30 ? name + ' ' + source.fps + ' fps' : name;
}

// Vigila la reproducción una vez por segundo. "stuck" sube parado y baja despacio, para que
// también cuenten los cortes repetidos. Devuelve true cuando toca bajar de calidad.
function watchStep(state, sample) {
  var moved = sample.time !== state.time;
  state.time = sample.time;
  if (sample.paused || sample.seeking) return false;
  if (moved) state.stuck = Math.max(0, state.stuck - 0.2);
  else state.stuck += 1;
  // Suena pero no hay imagen: la tele no sabe descodificar esa resolución.
  state.blind = moved && !sample.width ? state.blind + 1 : 0;
  return state.stuck >= 15 || state.blind >= 5;
}

function newWatch() {
  return { time: -1, stuck: 0, blind: 0 };
}

// rects: {left, top, width, height}. Devuelve el índice del mejor vecino en esa dirección, o -1.
function pickNext(current, rects, dir) {
  var horizontal = dir === 'left' || dir === 'right';
  var sign = dir === 'left' || dir === 'up' ? -1 : 1;
  var best = -1;
  var bestScore = Infinity;
  var cx = current.left + current.width / 2;
  var cy = current.top + current.height / 2;
  for (var i = 0; i < rects.length; i++) {
    var r = rects[i];
    var dx = r.left + r.width / 2 - cx;
    var dy = r.top + r.height / 2 - cy;
    var main = (horizontal ? dx : dy) * sign;
    if (main <= 1) continue;
    // Hueco lateral entre bordes: 0 si se solapan en la otra dirección.
    var gap = horizontal
      ? Math.max(0, r.top - (current.top + current.height), current.top - (r.top + r.height))
      : Math.max(0, r.left - (current.left + current.width), current.left - (r.left + r.width));
    var off = Math.abs(horizontal ? dy : dx);
    var score = main + gap * 5 + off * 0.3;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

function formatTime(seconds) {
  if (!isFinite(seconds) || seconds < 0) return '--:--';
  var s = Math.floor(seconds);
  var h = Math.floor(s / 3600);
  var m = Math.floor((s % 3600) / 60);
  var two = function (n) { return (n < 10 ? '0' : '') + n; };
  return (h ? h + ':' + two(m) : m) + ':' + two(s % 60);
}

if (typeof module !== 'undefined') {
  module.exports = {
    ORIGIN_HOST: ORIGIN_HOST, calcHash: calcHash, extractHash: extractHash, apiUrl: apiUrl,
    parseVideos: parseVideos, parseSources: parseSources, qualityName: qualityName,
    watchStep: watchStep, newWatch: newWatch, pickNext: pickNext, formatTime: formatTime
  };
}

// Peticiones al propio sitio (mismo origen). XMLHttpRequest: manda las cookies también en teles viejas.
function get(url, done) {
  var xhr = new XMLHttpRequest();
  xhr.open('GET', url);
  xhr.timeout = 20000;
  xhr.onload = function () {
    if (xhr.status === 200) done(null, xhr.responseText);
    else done('error ' + xhr.status);
  };
  xhr.onerror = xhr.ontimeout = function () { done('sin conexión'); };
  xhr.send();
}

function getJson(url, done) {
  get(url, function (error, text) {
    if (error) return done(error);
    var json;
    try {
      json = JSON.parse(text);
    } catch (e) {
      return done('respuesta no válida');
    }
    if (!json || typeof json !== 'object') return done('respuesta no válida');
    done(null, json);
  });
}

function fetchVideos(list, done) {
  getJson(apiUrl(list), function (error, json) {
    if (error) return done(error);
    done(null, parseVideos(json), json.total_pages || 1);
  });
}

// Las direcciones de vídeo caducan y van ligadas a la IP: se piden justo antes de reproducir.
function fetchSources(id, done) {
  get('/video-' + id + '/x/', function (error, html) {
    if (error) return done(error);
    var hash = extractHash(html);
    if (!hash) return done('la web ha cambiado (sin hash)');
    getJson('/xhr/video/' + id + '?hash=' + calcHash(hash) + '&device=generic&domain=' +
      window.location.hostname + '&fallback=false', function (error2, json) {
      if (error2) return done(error2);
      var sources = parseSources(json);
      if (!sources.length) return done(json.message || 'vídeo no disponible');
      done(null, sources);
    });
  });
}

// Interfaz de tele: pestañas, categorías, buscador y rejilla, todo manejado con las flechas.
var KEY = {
  LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27,
  PLAYPAUSE: 10252, PLAY: 415, PAUSE: 19, STOP: 413, FF: 417, RW: 412,
  IME_DONE: 65376, IME_CANCEL: 65385
};
var ARROWS = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' };

var TABS = [
  { name: 'Top semana', order: 'top-weekly' },
  { name: 'Novedades', order: 'latest' },
  { name: 'Top mes', order: 'top-monthly' },
  { name: 'Más vistos', order: 'most-popular' },
  { name: 'Mejor valorados', order: 'top-rated' },
  { name: 'Más largos', order: 'longest' }
];
var CATEGORIES = [
  ['4K', '4k'], ['60 FPS', '60fps'], ['Española', 'spanish'], ['Latina', 'latina'], ['Amateur', 'amateur'],
  ['MILF', 'milf'], ['Morenas', 'brunette'], ['Rubias', 'blonde'], ['Asiáticas', 'asian'],
  ['Lesbianas', 'lesbian'], ['Tríos', 'threesome'], ['Anal', 'anal'], ['POV', 'pov'], ['Masajes', 'massage']
];

var UI_CSS = [
  'html,body{margin:0;padding:0;background:#0f0f12;color:#eee;font-family:sans-serif}',
  '*{box-sizing:border-box;outline:none}',
  '::-webkit-scrollbar{display:none}',
  '#tv-head{padding:1.4vw 2vw 0}',
  '.tv-row{display:flex;flex-wrap:wrap;align-items:center;margin-bottom:.6vw}',
  '.tv-chip{margin:0 .5vw .5vw 0;padding:.45vw .9vw;font-size:1.2vw;border:.2vw solid transparent;border-radius:2vw;background:#24242b;cursor:pointer}',
  '.tv-chip.on{background:#b0124a}',
  '#tv-search{width:24vw;margin:0 .6vw .6vw 0;padding:.5vw 1.1vw;font-size:1.25vw;color:#fff;background:#1b1b21;border:.2vw solid #444;border-radius:2vw}',
  '#tv-title{padding:0 2vw;font-size:1.5vw;margin:.4vw 0 1vw}',
  '#tv-grid{display:flex;flex-wrap:wrap;padding:0 1.5vw 4vw}',
  '.tv-card{width:25%;padding:.5vw;cursor:pointer}',
  '.tv-card>div{border:.3vw solid transparent;border-radius:.8vw;padding:.3vw;background:#18181d}',
  '.tv-thumb{position:relative;width:100%;padding-top:56.25%;background:#222;border-radius:.5vw;overflow:hidden}',
  '.tv-thumb img{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover}',
  '.tv-len{position:absolute;right:.4vw;bottom:.4vw;padding:.1vw .5vw;font-size:1.1vw;background:rgba(0,0,0,.8);border-radius:.3vw}',
  '.tv-name{height:2.8vw;margin-top:.4vw;font-size:1.15vw;line-height:1.4vw;overflow:hidden}',
  '.tv-chip:focus{border-color:#ffb300;background:#3a3a44}',
  '.tv-chip.on:focus{background:#d61b5e}',
  '#tv-search:focus{border-color:#ffb300}',
  '.tv-card:focus>div{border-color:#ffb300;background:#33333d}',
  '#tv-player{position:fixed;top:0;left:0;width:100vw;height:100vh;background:#000;z-index:10}',
  '#tv-player video{width:100%;height:100%}',
  '#tv-hud{position:absolute;left:4%;right:4%;bottom:6%;padding:1vw 1.5vw;font-size:1.5vw;text-align:center;background:rgba(0,0,0,.75);border-radius:.6vw}'
].join('\n');

var state = { list: { order: 'latest', query: '', page: 1 }, pages: 1, loading: false, request: 0 };
var ui = {};

function el(tag, id, className, text) {
  var node = document.createElement(tag);
  if (id) node.id = id;
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function chip(label, onClick) {
  var node = el('div', '', 'tv-chip', label);
  node.tabIndex = 0;
  node.onclick = onClick;
  return node;
}

function select(node, list, title) {
  var on = document.querySelector('.tv-chip.on');
  if (on) on.classList.remove('on');
  if (node) {
    node.classList.add('on');
    ui.search.value = ui.searched = '';
  }
  show(list, title);
}

function buildUi() {
  document.documentElement.lang = 'es';
  var head = document.head || document.documentElement.insertBefore(el('head'), document.body);
  var style = el('style');
  style.textContent = UI_CSS;
  head.appendChild(style);
  document.title = 'TV Noche';
  document.body.removeAttribute('style');
  document.body.textContent = '';

  var header = el('div', 'tv-head');
  var tabs = el('div', '', 'tv-row');
  var cats = el('div', '', 'tv-row');
  var search = el('input', 'tv-search');
  search.type = 'text';
  search.placeholder = 'Buscar…';
  search.setAttribute('autocomplete', 'off');
  tabs.appendChild(search);
  TABS.forEach(function (tab, i) {
    var node = chip(tab.name, function () { select(node, { order: tab.order }, tab.name); });
    if (i === 0) node.className += ' on';
    tabs.appendChild(node);
  });
  CATEGORIES.forEach(function (cat) {
    var node = chip(cat[0], function () { select(node, { order: 'top-monthly', query: cat[1] }, cat[0] + ' · top del mes'); });
    cats.appendChild(node);
  });
  header.appendChild(tabs);
  header.appendChild(cats);
  ui.title = el('div', 'tv-title');
  ui.grid = el('div', 'tv-grid');
  ui.search = search;
  document.body.appendChild(header);
  document.body.appendChild(ui.title);
  document.body.appendChild(ui.grid);
}

function show(list, title) {
  state.list = { order: list.order, query: list.query || '', page: 1 };
  state.pages = 1;
  state.title = title;
  ui.grid.textContent = '';
  load();
}

function load() {
  var request = ++state.request;
  var page = state.list.page;
  state.loading = true;
  ui.title.textContent = state.title + ' · cargando…';
  fetchVideos(state.list, function (error, videos, pages) {
    if (request !== state.request) return; // llegó tarde: ya se pidió otra lista
    state.loading = false;
    if (error) {
      state.list.page = Math.max(1, page - 1);
      ui.searched = ''; // que OK sobre el buscador pueda reintentar
      ui.title.textContent = state.title + ' · no se ha podido cargar (' + error + '). Pulsa otra vez para reintentar.';
      return;
    }
    state.pages = pages;
    ui.title.textContent = state.title + (videos.length || page > 1 ? '' : ' · sin resultados');
    var focusFirst = page === 1 && (!document.activeElement || document.activeElement === document.body);
    videos.forEach(function (video) { ui.grid.appendChild(card(video)); });
    if (focusFirst && ui.grid.firstChild) focusNode(ui.grid.firstChild);
  });
}

function card(video) {
  var node = el('div', '', 'tv-card');
  var inner = el('div');
  var thumb = el('div', '', 'tv-thumb');
  node.tabIndex = 0;
  if (video.thumb) {
    var image = el('img');
    image.alt = '';
    image.src = video.thumb;
    thumb.appendChild(image);
  }
  thumb.appendChild(el('span', '', 'tv-len', video.length));
  inner.appendChild(thumb);
  inner.appendChild(el('div', '', 'tv-name', video.title));
  node.appendChild(inner);
  node.onclick = function () {
    openPlayer(video, function () { focusNode(node); });
  };
  return node;
}

function loadMore() {
  if (state.loading || state.list.page >= state.pages) return;
  state.list.page++;
  load();
}

function focusNode(node) {
  node.focus();
  var r = node.getBoundingClientRect();
  // La primera fila de la rejilla sube hasta arriba del todo para que se vean las pestañas.
  if (node.parentNode === ui.grid && node.offsetTop < ui.grid.offsetTop + r.height) window.scrollTo(0, 0);
  else if (r.top < 40 || r.bottom > window.innerHeight - 40) window.scrollBy(0, r.top + r.height / 2 - window.innerHeight / 2);
  if (node.parentNode === ui.grid) {
    var index = Array.prototype.indexOf.call(ui.grid.children, node);
    if (index >= ui.grid.children.length - 8) loadMore();
  }
}

function moveFocus(dir) {
  var all = Array.prototype.slice.call(document.querySelectorAll('#tv-search, .tv-chip, .tv-card'));
  var active = document.activeElement;
  if (all.indexOf(active) === -1) {
    var first = ui.grid.firstChild || all[1];
    if (first) focusNode(first);
    return;
  }
  var others = all.filter(function (node) { return node !== active; });
  var index = pickNext(active.getBoundingClientRect(), others.map(function (node) {
    return node.getBoundingClientRect();
  }), dir);
  if (index >= 0) focusNode(others[index]);
  else if (dir === 'down') loadMore();
}

function submitSearch() {
  var query = ui.search.value.trim();
  ui.search.blur();
  ui.searched = query;
  if (query) select(null, { order: 'most-popular', query: query }, 'Resultados de «' + query + '»');
}

function onKey(e) {
  var code = e.keyCode;
  if (player) {
    e.preventDefault();
    onPlayerKey(code);
    return;
  }
  var active = document.activeElement;
  if (active === ui.search) {
    if (code === KEY.ENTER || code === KEY.IME_DONE) {
      // OK busca un texto nuevo; vacío o ya buscado, la tele abre el teclado para escribir.
      var query = ui.search.value.trim();
      if (query && (code === KEY.IME_DONE || query !== ui.searched)) {
        e.preventDefault();
        submitSearch();
      }
      return;
    }
    if (code === KEY.IME_CANCEL) return ui.search.blur();
    if ((code === KEY.LEFT || code === KEY.RIGHT) && ui.search.value) return;
  }
  if (ARROWS[code]) {
    e.preventDefault();
    moveFocus(ARROWS[code]);
  } else if (code === KEY.ENTER) {
    e.preventDefault();
    if (active && active.onclick) active.onclick();
    // Si la lista falló, OK la vuelve a pedir.
    if (!state.loading && !ui.grid.firstChild) load();
  } else if (code === KEY.BACK || code === KEY.ESC) {
    e.preventDefault();
    // Primero vuelve arriba; una segunda vez sale a TizenBrew.
    if (window.pageYOffset > 0 && ui.grid.firstChild) focusNode(ui.grid.firstChild);
    else window.history.back();
  }
}

function start() {
  buildUi();
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && player) player.video.pause();
  });
  show(TABS[0], TABS[0].name);
}

// Reproductor propio: un <video> a pantalla completa, siempre empezando por la calidad más alta.
var player = null;

function openPlayer(item, onClose) {
  var box = el('div', 'tv-player');
  var video = document.createElement('video');
  var hud = el('div', 'tv-hud');
  box.appendChild(video);
  box.appendChild(hud);
  document.body.appendChild(box);

  var p = player = {
    box: box, video: video, hud: hud, sources: [], index: 0, resume: 0, retriedAt: 0,
    watch: newWatch(), hudTimer: null, timer: null, closed: false, item: item, onClose: onClose
  };

  video.addEventListener('error', function () { if (!p.closed && p.sources.length) failed('error'); });
  video.addEventListener('loadedmetadata', function () {
    if (p.resume) video.currentTime = p.resume;
  });
  video.addEventListener('playing', function () {
    showHud(qualityName(p.sources[p.index]) + '  ·  OK: pausa  ·  ◀▶ 10 s  ·  ▲▼ calidad  ·  Atrás: salir');
  }, false);
  video.addEventListener('ended', closePlayer);
  p.timer = setInterval(function () {
    if (!p.sources.length) return;
    var slow = watchStep(p.watch, {
      time: video.currentTime, paused: video.paused, seeking: video.seeking, width: video.videoWidth
    });
    if (slow) lower('Va a trompicones');
  }, 1000);

  showHud('Cargando…', true);
  loadSources(p);
}

function loadSources(p) {
  fetchSources(p.item.id, function (error, sources) {
    if (p.closed) return;
    if (error) return showHud('No se puede ver: ' + error + '  ·  Atrás: volver', true);
    p.sources = sources;
    p.index = Math.min(p.index, sources.length - 1);
    playCurrent(p);
  });
}

function playCurrent(p) {
  p.watch = newWatch();
  p.video.src = p.sources[p.index].url;
  var promise = p.video.play();
  if (promise && promise.catch) promise.catch(function () {});
}

function setQuality(index) {
  var p = player;
  if (p.video.currentTime > 0) p.resume = p.video.currentTime;
  p.index = index;
  playCurrent(p);
  showHud('Cambiando a ' + qualityName(p.sources[index]) + '…', true);
}

// Un error a mitad suele ser la dirección caducada: primero se pide otra; después se baja.
function failed() {
  var p = player;
  if (p.video.currentTime > 0) p.resume = p.video.currentTime;
  if (p.resume > 0 && Date.now() - p.retriedAt > 60000) {
    p.retriedAt = Date.now();
    p.sources = [];
    return loadSources(p);
  }
  lower('No se puede en ' + qualityName(p.sources[p.index]));
}

function lower(reason) {
  var p = player;
  p.watch = newWatch();
  if (p.index >= p.sources.length - 1) {
    return showHud(reason + ' y no queda otra calidad  ·  Atrás: volver', true);
  }
  setQuality(p.index + 1);
  showHud(reason + ': bajo a ' + qualityName(p.sources[p.index]), true);
}

function showHud(text, keep) {
  var p = player;
  p.hud.textContent = text;
  p.hud.style.display = 'block';
  clearTimeout(p.hudTimer);
  if (!keep) p.hudTimer = setTimeout(function () { p.hud.style.display = 'none'; }, 4000);
}

function showStatus() {
  var v = player.video;
  showHud((v.paused ? '❚❚  ' : '▶  ') + formatTime(v.currentTime) + ' / ' + formatTime(v.duration) +
    '   ·   ' + qualityName(player.sources[player.index]), v.paused);
}

function seek(delta) {
  var v = player.video;
  if (!isFinite(v.duration)) return;
  v.currentTime = Math.max(0, Math.min(v.duration - 1, v.currentTime + delta));
}

function closePlayer() {
  var p = player;
  if (!p) return;
  p.closed = true;
  player = null;
  clearInterval(p.timer);
  clearTimeout(p.hudTimer);
  // Soltar la fuente libera el descodificador de la tele y corta la descarga.
  p.video.removeAttribute('src');
  p.video.load();
  document.body.removeChild(p.box);
  p.onClose();
}

function onPlayerKey(code) {
  if (code === KEY.BACK || code === KEY.STOP || code === KEY.ESC) return closePlayer();
  if (!player.sources.length) return;
  var v = player.video;
  if (code === KEY.ENTER || code === KEY.PLAYPAUSE) {
    if (v.paused) v.play();
    else v.pause();
  } else if (code === KEY.PLAY) v.play();
  else if (code === KEY.PAUSE) v.pause();
  else if (code === KEY.LEFT) seek(-10);
  else if (code === KEY.RIGHT) seek(10);
  else if (code === KEY.RW) seek(-60);
  else if (code === KEY.FF) seek(60);
  else if (code === KEY.UP && player.index > 0) return setQuality(player.index - 1);
  else if (code === KEY.DOWN && player.index < player.sources.length - 1) return setQuality(player.index + 1);
  showStatus();
}

// Solo actúa en la página vacía que abre el módulo (no en la interfaz de TizenBrew ni en iframes).
if (window === window.top && ORIGIN_HOST.test(window.location.hostname) && window.location.pathname === '/robots.txt') {
  // TizenBrew puede inyectar antes de que exista el documento.
  (function wait() {
    if (document.body && document.readyState !== 'loading') start();
    else setTimeout(wait, 50);
  })();
}

})();
