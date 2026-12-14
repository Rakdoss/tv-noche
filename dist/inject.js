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
var SLUG = /^[A-Za-z0-9-]{2,80}$/;
// Filtro de la portada: copas DD a I (el resto de filtros de la web van en su valor por defecto).
var ACTRESS_QUERY = '?' + ['DD', 'DDD', 'E', 'EE', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'I'].map(function (cup, i) {
  return 'cup%5B' + i + '%5D=' + cup;
}).join('&');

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
    '&page=' + (list.page || 1) + '&per_page=40&thumbsize=medium&lq=0&format=json';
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

function actressesUrl(page) {
  return '/pornstars/' + (page > 1 ? page + '/' : '') + ACTRESS_QUERY;
}

function actressUrl(slug, page) {
  return '/pornstar/' + slug + '/' + (page > 1 ? page + '/' : '');
}

var ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodeText(text) {
  return String(text || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (all, name) {
    if (name.charAt(0) !== '#') return ENTITIES[name.toLowerCase()] || all;
    var code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code < 65536 ? String.fromCharCode(code) : all;
  }).trim();
}

function first(text, pattern) {
  var m = pattern.exec(text);
  return m ? m[1] : '';
}

function media(url) {
  return MEDIA_URL.test(url || '') ? url : '';
}

// Las páginas de actrices no tienen API: se leen del HTML, sin ejecutar nada de la web.
function hasNextPage(html) {
  return /class=['"]nmnext['"]/.test(html || '');
}

function parseActresses(html) {
  return String(html || '').split('<div class="mbprofile">').slice(1).map(function (chunk) {
    return {
      slug: first(chunk, /href="\/pornstar\/([^"\/]+)\/"/),
      name: decodeText(first(chunk, /title="([^"]*)"/)),
      photo: media(first(chunk, /<img[^>]*?\ssrc="(https:[^"]+)"/)),
      videos: first(chunk, /class="mbtim">(?:<span>[^<]*<\/span>)?\s*([\d.,]+)/)
    };
  }).filter(function (a) { return SLUG.test(a.slug) && a.name; });
}

function parsePageVideos(html) {
  return String(html || '').split(/<div class="mb(?: [^"]*)?" data-id="/).slice(1).map(function (chunk) {
    return {
      id: first(chunk, /href="\/video-([^\/"]+)\//),
      title: decodeText(first(chunk, /class="mbtit"><a[^>]*>([^<]*)</)),
      length: first(chunk, /class="mbtim"[^>]*>([\d:]+)</),
      quality: decodeText(first(chunk, /class="mvhdico"[^>]*><span>([^<]*)</)),
      thumb: media(first(chunk, /<img[^>]*?\sdata-src="(https:[^"]+)"/) || first(chunk, /<img[^>]*?\ssrc="(https:[^"]+)"/))
    };
  }).filter(function (v) { return VIDEO_ID.test(v.id); });
}

// Actrices de un vídeo, según su página (la web las separa de los actores).
function parseCast(html) {
  var seen = {};
  var out = [];
  var item = /class="vit-pornstar starw"><a href="\/pornstar\/([^"\/]+)\/"[^>]*>([^<]+)</g;
  var m;
  while ((m = item.exec(html || ''))) {
    if (!SLUG.test(m[1]) || seen.hasOwnProperty(m[1])) continue;
    seen[m[1]] = true;
    out.push({ slug: m[1], name: decodeText(m[2]), photo: '' });
  }
  return out;
}

// Foto grande de una ficha, pedida en pequeño: sirve para guardarla en favoritas.
function parseProfilePhoto(html) {
  return media(first(String(html || ''), /<img src="(https:[^"]+)_880x660\.jpg"/).replace(/(.+)/, '$1_190x152.jpg'));
}

// Lo guardado en la tele también se valida antes de pintarlo.
function cleanFavorites(list) {
  return (Array.isArray(list) ? list : []).filter(function (a) {
    return a && SLUG.test(a.slug || '') && typeof a.name === 'string';
  }).map(function (a) {
    return { slug: a.slug, name: a.name, photo: media(a.photo) };
  });
}

function toggleFavorite(list, actress) {
  var rest = list.filter(function (a) { return a.slug !== actress.slug; });
  if (rest.length !== list.length) return rest;
  return [{ slug: actress.slug, name: actress.name, photo: actress.photo }].concat(rest);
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

// Calidad con la que empezar: la mayor que no pasa del tope elegido.
function startIndex(sources, cap) {
  for (var i = 0; i < sources.length; i++) {
    if (sources[i].height <= cap) return i;
  }
  return Math.max(0, sources.length - 1);
}

// Si la tele pierde muchos fotogramas, esa calidad le viene grande aunque el reloj avance.
function dropsTooMany(state, sample) {
  if (sample.seeking || sample.paused || !(sample.frames >= state.frames) || state.frames < 0) {
    state.frames = sample.frames >= 0 ? sample.frames : -1;
    state.dropped = sample.dropped || 0;
    return false;
  }
  var frames = sample.frames - state.frames;
  if (frames < 240) return false;
  var ratio = (sample.dropped - state.dropped) / frames;
  state.frames = sample.frames;
  state.dropped = sample.dropped;
  return ratio > 0.15;
}

// Vigila la reproducción una vez por segundo. "stuck" sube parado y baja despacio, para que
// también cuenten los cortes repetidos. Devuelve '' o lo que toca: primero 'reconnect' (una
// conexión colgada se arregla pidiendo otra) y, si vuelve a pasar, 'lower'.
function watchStep(state, sample) {
  var moved = sample.time !== state.time;
  var playedBefore = state.time >= 0;
  state.time = sample.time;
  if (dropsTooMany(state, sample)) return 'lower';
  if (sample.paused) return '';
  if (moved && !sample.seeking) {
    if (playedBefore) state.started = true;
    state.stuck = Math.max(0, state.stuck - 0.2);
  } else state.stuck += 1;
  // Suena pero no hay imagen: la tele no sabe descodificar esa resolución.
  state.blind = moved && !sample.width && !sample.seeking ? state.blind + 1 : 0;
  if (state.blind >= 5) return 'lower';
  // Al empezar o tras un salto hay que traer el índice del vídeo: se le da más margen.
  var limit = sample.seeking ? 20 : state.started ? 8 : 15;
  if (state.stuck < limit) return '';
  state.stuck = 0;
  if (state.reconnected) return 'lower';
  state.reconnected = true;
  return 'reconnect';
}

function newWatch(reconnected) {
  return { time: -1, stuck: 0, blind: 0, frames: -1, dropped: 0, started: false, reconnected: !!reconnected };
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
    watchStep: watchStep, newWatch: newWatch, startIndex: startIndex,
    actressesUrl: actressesUrl, actressUrl: actressUrl, decodeText: decodeText, hasNextPage: hasNextPage,
    parseActresses: parseActresses, parsePageVideos: parsePageVideos, parseCast: parseCast,
    parseProfilePhoto: parseProfilePhoto,
    cleanFavorites: cleanFavorites, toggleFavorite: toggleFavorite, pickNext: pickNext, formatTime: formatTime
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

// Cada lista entrega (error, elementos, hayMás).
function fetchVideos(list, page, done) {
  getJson(apiUrl({ query: list.query, order: list.order, page: page }), function (error, json) {
    if (error) return done(error);
    done(null, parseVideos(json), page < (json.total_pages || 1));
  });
}

function fetchHtmlList(url, parse, page, done) {
  get(url, function (error, html) {
    if (error) return done(error);
    var items = parse(html);
    // Una primera página sin nada es que la web ha cambiado su forma.
    if (!items.length && page === 1) return done('la web ha cambiado o no hay nada');
    done(null, items, items.length > 0 && hasNextPage(html), html);
  });
}

function fetchActresses(page, done) {
  fetchHtmlList(actressesUrl(page), parseActresses, page, done);
}

function fetchActressVideos(slug, page, done) {
  fetchHtmlList(actressUrl(slug, page), parsePageVideos, page, done);
}

function fetchCast(id, done) {
  get('/video-' + id + '/x/', function (error, html) {
    if (error) return done(error);
    done(null, parseCast(html));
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

// Lo que se recuerda en la tele: favoritas y tope de calidad. Si el almacenamiento falla, sigue sin él.
var store = {
  read: function (key) {
    try {
      return JSON.parse(window.localStorage.getItem('tvnoche.' + key));
    } catch (e) {
      return null;
    }
  },
  write: function (key, value) {
    try {
      window.localStorage.setItem('tvnoche.' + key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  },
  favorites: function () {
    return cleanFavorites(store.read('favs'));
  },
  isFavorite: function (slug) {
    return store.favorites().some(function (a) { return a.slug === slug; });
  },
  toggle: function (actress) {
    return store.write('favs', toggleFavorite(store.favorites(), actress));
  },
  // Altura máxima con la que empezar un vídeo.
  cap: function () {
    var cap = store.read('cap');
    return typeof cap === 'number' && cap >= 720 ? cap : 2160;
  },
  setCap: function (cap) {
    store.write('cap', cap);
  }
};

// Interfaz de tele: actrices, favoritas y vídeos en rejillas que se manejan con el mando.
var KEY = {
  LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27,
  PLAYPAUSE: 10252, PLAY: 415, PAUSE: 19, STOP: 413, FF: 417, RW: 412, CH_UP: 427, CH_DOWN: 428,
  IME_DONE: 65376, IME_CANCEL: 65385
};
var ARROWS = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' };

var TABS = [
  { name: 'Actrices', kind: 'actresses' },
  { name: '★ Favoritas', kind: 'favorites' },
  { name: 'Top semana', kind: 'videos', order: 'top-weekly' },
  { name: 'Novedades', kind: 'videos', order: 'latest' },
  { name: 'Top mes', kind: 'videos', order: 'top-monthly' },
  { name: 'Más vistos', kind: 'videos', order: 'most-popular' },
  { name: 'Mejor valorados', kind: 'videos', order: 'top-rated' },
  { name: 'Más largos', kind: 'videos', order: 'longest' }
];
var CATEGORIES = [
  ['4K', '4k'], ['60 FPS', '60fps'], ['Española', 'spanish'], ['Latina', 'latina'], ['Amateur', 'amateur'],
  ['MILF', 'milf'], ['Morenas', 'brunette'], ['Rubias', 'blonde'], ['Asiáticas', 'asian'],
  ['Lesbianas', 'lesbian'], ['Tríos', 'threesome'], ['Anal', 'anal'], ['POV', 'pov'], ['Masajes', 'massage']
];
var CAPS = [[2160, 'Máxima'], [1440, '1440p'], [1080, '1080p'], [720, '720p']];
// Solo tienen imagen las tarjetas cercanas a la elegida: la tele tiene poca memoria.
var IMAGE_ROWS = 3;

var UI_CSS = [
  'html,body{margin:0;padding:0;background:#0f0f12;color:#eee;font-family:sans-serif}',
  '*{box-sizing:border-box;outline:none}',
  '::-webkit-scrollbar{display:none}',
  '#tv-head{padding:1.4vw 2vw 0}',
  '.tv-row{display:flex;flex-wrap:wrap;align-items:center;margin-bottom:.4vw}',
  '.tv-chip{margin:0 .5vw .5vw 0;padding:.4vw .85vw;font-size:1.15vw;border:.2vw solid transparent;border-radius:2vw;background:#24242b;cursor:pointer}',
  '.tv-chip.on{background:#b0124a}',
  '#tv-search{width:18vw;margin:0 .6vw .5vw 0;padding:.45vw 1vw;font-size:1.15vw;color:#fff;background:#1b1b21;border:.2vw solid #444;border-radius:2vw}',
  '#tv-bar{display:flex;align-items:center;padding:0;margin:.3vw 0 .6vw}',
  '#tv-title{font-size:1.5vw;margin-right:1.2vw}',
  '#tv-fav{display:none;margin-bottom:0}',
  '.tv-grid{display:flex;flex-wrap:wrap;padding:0 1.5vw 4vw}',
  '.tv-card{width:25%;padding:.5vw;cursor:pointer}',
  '.tv-card>div{border:.3vw solid transparent;border-radius:.8vw;padding:.3vw;background:#18181d}',
  '.tv-thumb{position:relative;width:100%;padding-top:56.25%;background:#222;border-radius:.5vw;overflow:hidden}',
  '.tv-thumb img{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover}',
  '.tv-person{width:20%}',
  '.tv-person .tv-thumb{padding-top:75%}',
  '.tv-tag{position:absolute;right:.4vw;bottom:.4vw;padding:.1vw .5vw;font-size:1.1vw;background:rgba(0,0,0,.8);border-radius:.3vw}',
  '.tv-quality{right:auto;left:.4vw}',
  '.tv-star{position:absolute;left:.4vw;top:.2vw;font-size:2.2vw;color:#ffb300;text-shadow:0 0 .3vw #000}',
  '.tv-name{height:2.8vw;margin-top:.4vw;font-size:1.15vw;line-height:1.4vw;overflow:hidden}',
  '.tv-person .tv-name{height:1.4vw;white-space:nowrap;text-align:center}',
  '.tv-chip:focus{border-color:#ffb300;background:#3a3a44}',
  '.tv-chip.on:focus{background:#d61b5e}',
  '#tv-search:focus{border-color:#ffb300}',
  '.tv-card:focus>div{border-color:#ffb300;background:#33333d}',
  '#tv-player{position:fixed;top:0;left:0;width:100vw;height:100vh;background:#000;z-index:10}',
  '#tv-player video{width:100%;height:100%}',
  '#tv-pick{position:fixed;top:0;left:0;width:100vw;height:100vh;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6);z-index:20}',
  '#tv-pick>div{min-width:30vw;max-width:80vw;max-height:90vh;overflow:hidden;padding:1.5vw;text-align:center;background:#18181d;border-radius:.8vw}',
  '.tv-pick-title{font-size:1.6vw;margin-bottom:1vw}',
  '#tv-pick .tv-chip{margin:0 0 .5vw;font-size:1.4vw}',
  '#tv-pick .tv-chip.on{border-color:#ffb300}',
  '#tv-hud{position:absolute;left:4%;right:4%;bottom:6%;padding:1vw 1.5vw;font-size:1.5vw;text-align:center;background:rgba(0,0,0,.75);border-radius:.6vw}'
].join('\n');

var ui = {};
// Pila de pantallas: la de abajo es una pestaña; encima, la ficha de una actriz. Atrás quita una.
var views = [];

function view() {
  return views[views.length - 1];
}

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

function buildUi() {
  document.documentElement.lang = 'es';
  var head = document.head || document.documentElement.insertBefore(el('head'), document.body);
  var style = el('style');
  style.textContent = UI_CSS;
  head.appendChild(style);
  document.title = 'TV Noche';
  document.body.removeAttribute('style');
  document.body.textContent = '';

  ui.header = el('div', 'tv-head');
  var tabs = el('div', '', 'tv-row');
  var cats = el('div', '', 'tv-row');
  ui.search = el('input', 'tv-search');
  ui.search.type = 'text';
  ui.search.placeholder = 'Buscar vídeos…';
  ui.search.setAttribute('autocomplete', 'off');
  tabs.appendChild(ui.search);
  TABS.forEach(function (tab, i) {
    var node = chip(tab.name, function () { openTab(node, tab); });
    if (i === 0) ui.home = node;
    tabs.appendChild(node);
  });
  CATEGORIES.forEach(function (cat) {
    var node = chip(cat[0], function () {
      openTab(node, { name: cat[0] + ' · top del mes', kind: 'videos', order: 'top-monthly', query: cat[1] });
    });
    cats.appendChild(node);
  });
  var cap = chip('', function () {
    var i = 0;
    while (i < CAPS.length - 1 && CAPS[i][0] !== store.cap()) i++;
    store.setCap(CAPS[(i + 1) % CAPS.length][0]);
    sessionCap = 0;
    capLabel();
  });
  function capLabel() {
    CAPS.forEach(function (c) { if (c[0] === store.cap()) cap.textContent = 'Calidad: ' + c[1]; });
  }
  capLabel();
  cats.appendChild(cap);
  ui.header.appendChild(tabs);
  ui.header.appendChild(cats);

  var bar = el('div', 'tv-bar');
  ui.title = el('div', 'tv-title');
  ui.fav = chip('', function () { toggle(view().actress); });
  ui.fav.id = 'tv-fav';
  bar.appendChild(ui.title);
  bar.appendChild(ui.fav);
  ui.header.appendChild(bar);
  document.body.appendChild(ui.header);
}

function openTab(node, tab) {
  var on = document.querySelector('.tv-chip.on');
  if (on) on.classList.remove('on');
  if (node) {
    node.classList.add('on');
    ui.search.value = ui.searched = '';
  }
  views.forEach(removeGrid);
  views = [];
  push({ kind: tab.kind, title: tab.name, list: { order: tab.order, query: tab.query || '' } });
}

function removeGrid(v) {
  v.closed = true;
  images(v, -1);
  document.body.removeChild(v.grid);
}

function push(v) {
  if (view()) {
    // La tele (Chromium 63) deja el foco en lo que se oculta: hay que soltarlo.
    if (document.activeElement) document.activeElement.blur();
    view().scroll = window.pageYOffset;
    view().grid.style.display = 'none';
    images(view(), -1);
  }
  v.cols = v.kind === 'actresses' || v.kind === 'favorites' ? 5 : 4;
  v.grid = el('div', '', 'tv-grid');
  v.index = 0;
  views.push(v);
  document.body.appendChild(v.grid);
  window.scrollTo(0, 0);
  refreshBar();
  reload(v, 1);
}

function pop() {
  removeGrid(views.pop());
  var v = view();
  v.grid.style.display = '';
  var index = v.index;
  // Las favoritas pueden haber cambiado mientras se miraba la ficha.
  if (v.kind === 'favorites') reload(v, 1);
  else paintStars(v);
  refreshBar();
  var node = v.grid.children[Math.min(index, v.grid.children.length - 1)];
  if (node) {
    window.scrollTo(0, v.scroll);
    focusNode(node);
  } else focusNode(ui.home);
}

// Vacía la pantalla y la llena desde una página concreta.
function reload(v, page) {
  v.request = (v.request || 0) + 1;
  images(v, -1);
  v.grid.textContent = '';
  v.first = v.last = page;
  v.index = 0;
  v.more = false;
  v.loading = false;
  v.error = '';
  load(v, page);
}

function load(v, page) {
  var request = ++v.request;
  v.loading = true;
  v.error = '';
  refreshBar();
  var done = function (error, items, more, html) {
    if (v.closed || request !== v.request) return; // llegó tarde: ya se pidió otra cosa
    v.loading = false;
    if (error) {
      v.error = error;
      ui.searched = ''; // que OK sobre el buscador pueda reintentar
      return refreshBar();
    }
    var focusFirst = !v.grid.firstChild && (!document.activeElement || document.activeElement === document.body);
    var box = document.createDocumentFragment();
    items.forEach(function (item) { box.appendChild(item.slug ? personCard(item, page) : videoCard(item, page)); });
    v.grid.appendChild(box);
    v.last = page;
    v.more = more;
    // A una ficha abierta desde un vídeo le falta la foto: sale de su propia página.
    if (v.kind === 'actress' && !v.actress.photo) v.actress.photo = parseProfilePhoto(html);
    refreshBar();
    // Con un vídeo abierto no se piden fotos: se reponen al cerrarlo.
    if (view() !== v || player) return;
    images(v, v.index);
    if (focusFirst && v.grid.firstChild) focusNode(v.grid.firstChild);
  };
  if (v.kind === 'favorites') {
    var favorites = store.favorites();
    done(null, favorites, false);
    if (!favorites.length && view() === v) focusNode(document.querySelector('.tv-chip.on'));
  } else if (v.kind === 'actresses') fetchActresses(page, done);
  else if (v.kind === 'actress') fetchActressVideos(v.actress.slug, page, done);
  else fetchVideos(v.list, page, done);
}

function loadMore() {
  var v = view();
  if (v.loading) return;
  if (v.error) return load(v, v.grid.firstChild ? v.last + 1 : v.first);
  if (v.more) load(v, v.last + 1);
}

// CH▲▼ (o ⏪⏩): saltar a la página siguiente o anterior sin recorrerla entera.
function jumpPage(delta) {
  var v = view();
  if (v.kind === 'favorites') return;
  var node = v.grid.children[v.index];
  var page = (node ? node.page : v.first) + delta;
  if (page < 1 || (delta > 0 && page > v.last && !v.more)) return;
  window.scrollTo(0, 0);
  if (document.activeElement) document.activeElement.blur();
  reload(v, page);
}

function refreshBar() {
  var v = view();
  var text = v.title;
  if (v.loading) text += ' · cargando…';
  else if (v.error) text += ' · no se ha podido cargar (' + v.error + '). Pulsa OK para reintentar.';
  else if (v.kind === 'favorites') {
    if (!v.grid.firstChild) text += ' · aún no hay ninguna: en una actriz, pulsa ⏯ o «Añadir a favoritas»';
  } else if (!v.grid.firstChild) text += ' · sin resultados';
  else {
    var node = v.grid.children[v.index];
    text += ' · página ' + (node ? node.page : v.first) + '  ·  CH▲▼ cambia de página';
    text += v.kind === 'actresses' ? '  ·  ⏯ favorita' : '  ·  mantén OK: ver actriz';
  }
  ui.title.textContent = text;
  if (v.kind === 'actress') {
    ui.fav.style.display = 'block';
    ui.fav.textContent = store.isFavorite(v.actress.slug) ? '★ En favoritas (quitar)' : '☆ Añadir a favoritas';
  } else ui.fav.style.display = 'none';
}

function baseCard(className, src, page) {
  var node = el('div', '', 'tv-card' + className);
  var inner = el('div');
  var thumb = el('div', '', 'tv-thumb');
  node.tabIndex = 0;
  node.page = page;
  if (src) {
    node.image = el('img');
    node.image.alt = '';
    node.src = src;
    thumb.appendChild(node.image);
  }
  inner.appendChild(thumb);
  node.appendChild(inner);
  node.thumb = thumb;
  return node;
}

function videoCard(video, page) {
  var node = baseCard('', video.thumb, page);
  if (video.length) node.thumb.appendChild(el('span', '', 'tv-tag', video.length));
  if (video.quality) node.thumb.appendChild(el('span', '', 'tv-tag tv-quality', video.quality));
  node.firstChild.appendChild(el('div', '', 'tv-name', video.title));
  node.video = video;
  node.onclick = function () {
    var v = view();
    // Sin fotos mientras se ve: la red y la memoria son para el vídeo.
    images(v, -1);
    openPlayer(video, function () {
      images(v, v.index);
      focusNode(node);
    });
  };
  return node;
}

function personCard(actress, page) {
  var node = baseCard(' tv-person', actress.photo, page);
  node.actress = actress;
  if (actress.videos) node.thumb.appendChild(el('span', '', 'tv-tag', actress.videos + ' vídeos'));
  node.star = el('span', '', 'tv-star', store.isFavorite(actress.slug) ? '★' : '');
  node.thumb.appendChild(node.star);
  node.firstChild.appendChild(el('div', '', 'tv-name', actress.name));
  node.onclick = function () {
    push({ kind: 'actress', title: actress.name, actress: actress });
  };
  return node;
}

function paintStars(v) {
  Array.prototype.forEach.call(v.grid.children, function (node) {
    if (node.star) node.star.textContent = store.isFavorite(node.actress.slug) ? '★' : '';
  });
}

function toggle(actress) {
  if (!store.toggle(actress)) {
    ui.title.textContent = 'La tele no ha dejado guardar la favorita.';
    return;
  }
  paintStars(view());
  refreshBar();
}

// Pone imagen a las tarjetas cercanas a «index» y se la quita al resto; -1 las quita todas.
function images(v, index) {
  var nodes = v.grid.children;
  var row = Math.floor(index / v.cols);
  for (var i = 0; i < nodes.length; i++) {
    var node = nodes[i];
    if (!node.image) continue;
    var near = index >= 0 && Math.abs(Math.floor(i / v.cols) - row) <= IMAGE_ROWS;
    if (near && !node.image.getAttribute('src')) node.image.src = node.src;
    else if (!near && node.image.getAttribute('src')) node.image.removeAttribute('src');
  }
}

function gridIndex(node) {
  return node && node.parentNode === view().grid ?
    Array.prototype.indexOf.call(node.parentNode.children, node) : -1;
}

function focusNode(node) {
  if (!node) return;
  var v = view();
  var index = gridIndex(node);
  if (index >= 0) v.index = index;
  node.focus();
  var r = node.getBoundingClientRect();
  if (index < 0 || index < v.cols) window.scrollTo(0, 0);
  else if (r.top < 40 || r.bottom > window.innerHeight - 40) window.scrollBy(0, r.top + r.height / 2 - window.innerHeight / 2);
  if (index < 0) return;
  refreshBar();
  images(v, index);
  if (index >= v.grid.children.length - v.cols * 2 && !v.error) loadMore();
}

function headerNodes() {
  return Array.prototype.filter.call(ui.header.querySelectorAll('#tv-search, .tv-chip'), function (node) {
    return node.offsetWidth > 0;
  });
}

function moveFocus(dir) {
  var v = view();
  var cards = v.grid.children;
  var active = document.activeElement;
  var i = gridIndex(active);
  // En la rejilla se calcula por posición en la lista: no hay que medir cientos de tarjetas.
  if (i >= 0) {
    var col = i % v.cols;
    if (dir === 'left' && col > 0) focusNode(cards[i - 1]);
    if (dir === 'right' && col < v.cols - 1) focusNode(cards[i + 1]);
    if (dir === 'down') {
      var last = cards.length - 1;
      if (i + v.cols <= last) focusNode(cards[i + v.cols]);
      else if (Math.floor(i / v.cols) < Math.floor(last / v.cols)) focusNode(cards[last]);
      else loadMore();
    }
    if (dir === 'up') {
      if (i >= v.cols) focusNode(cards[i - v.cols]);
      else {
        window.scrollTo(0, 0);
        nearest(active, headerNodes(), dir);
      }
    }
    return;
  }
  var nodes = headerNodes();
  if (nodes.indexOf(active) === -1) return focusNode(cards[0] || ui.home);
  nearest(active, nodes.concat(Array.prototype.slice.call(cards, 0, v.cols)), dir);
}

function nearest(from, nodes, dir) {
  var others = nodes.filter(function (node) { return node !== from; });
  var index = pickNext(from.getBoundingClientRect(), others.map(function (node) {
    return node.getBoundingClientRect();
  }), dir);
  if (index >= 0) focusNode(others[index]);
}

function submitSearch() {
  var query = ui.search.value.trim();
  ui.search.blur();
  ui.searched = query;
  if (query) openTab(null, { name: 'Resultados de «' + query + '»', kind: 'videos', order: 'most-popular', query: query });
}

function goBack() {
  if (views.length > 1) return pop();
  // Primero vuelve arriba; una segunda vez sale a TizenBrew.
  var v = view();
  if (window.pageYOffset > 0 && v.grid.firstChild) focusNode(v.grid.firstChild);
  else window.history.back();
}

function onKey(e) {
  var code = e.keyCode;
  if (code === KEY.ENTER && (hold || e.repeat)) return e.preventDefault(); // OK sigue pulsado
  cancelHold();
  if (picker) {
    e.preventDefault();
    onPickerKey(code);
    return;
  }
  if (player) {
    e.preventDefault();
    // OK corto pausa al soltar; mantenido, busca a la actriz.
    if (code === KEY.ENTER) startHold(player.item, function () { onPlayerKey(code); });
    else onPlayerKey(code);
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
    var v = view();
    // Si una carga falló, OK la vuelve a pedir.
    var onList = gridIndex(active) >= 0 || !active || active === document.body;
    if (v.error && onList) loadMore();
    else if (active && active.video) startHold(active.video, active.onclick);
    else if (active && active.onclick) active.onclick();
  } else if (code === KEY.PLAYPAUSE || code === KEY.PLAY) {
    e.preventDefault();
    var actress = active && active.actress || view().actress;
    if (actress) toggle(actress);
  } else if (code === KEY.CH_UP || code === KEY.FF) {
    e.preventDefault();
    jumpPage(1);
  } else if (code === KEY.CH_DOWN || code === KEY.RW) {
    e.preventDefault();
    jumpPage(-1);
  } else if (code === KEY.BACK || code === KEY.ESC) {
    e.preventDefault();
    goBack();
  }
}

function start() {
  buildUi();
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('keyup', function (e) {
    if (e.keyCode === KEY.ENTER) endHold();
  }, true);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) cancelHold();
    if (document.hidden && player) player.video.pause();
  });
  openTab(ui.home, TABS[0]);
}

// Mantener OK sobre un vídeo (o mientras se ve) lleva a la ficha de su actriz.
var HOLD_MS = 2000;
var hold = null; // OK pulsado y todavía sin soltar
var picker = null; // ventana encima de todo: buscando, aviso o elegir entre varias

function startHold(video, shortPress) {
  var current = hold = { shortPress: shortPress };
  current.timer = setTimeout(function () {
    current.timer = null; // hasta soltar, las repeticiones de OK no hacen nada
    showCast(video);
  }, HOLD_MS);
}

function cancelHold() {
  if (hold) clearTimeout(hold.timer);
  hold = null;
}

function endHold() {
  var current = hold;
  if (!current) return;
  cancelHold();
  if (current.timer) current.shortPress();
}

function showCast(video) {
  var p = openPicker('Buscando la actriz…');
  fetchCast(video.id, function (error, cast) {
    if (picker !== p) return; // cerrada con Atrás
    if (error) return message('No se ha podido mirar: ' + error);
    if (!cast.length) return message('Este vídeo no dice qué actriz sale');
    if (cast.length > 1) return choose(cast);
    if (!player && isOpen(cast[0])) return message('Ya estás en la ficha de ' + cast[0].name);
    goToActress(cast[0]);
  });
}

function openPicker(text) {
  closePicker();
  var box = el('div', 'tv-pick');
  var panel = el('div');
  var title = el('div', '', 'tv-pick-title', text);
  panel.appendChild(title);
  box.appendChild(panel);
  document.body.appendChild(box);
  picker = { box: box, panel: panel, title: title, cast: [], nodes: [], index: 0 };
  return picker;
}

function closePicker() {
  if (!picker) return;
  document.body.removeChild(picker.box);
  picker = null;
}

function message(text) {
  picker.title.textContent = text + '  ·  Atrás: cerrar';
}

function choose(cast) {
  picker.title.textContent = '¿Qué actriz?';
  picker.cast = cast;
  picker.nodes = cast.map(function (actress) {
    var node = el('div', '', 'tv-chip', actress.name);
    node.onclick = function () { goToActress(actress); };
    picker.panel.appendChild(node);
    return node;
  });
  mark(0);
}

function mark(index) {
  if (index < 0 || index >= picker.nodes.length) return;
  picker.nodes[picker.index].classList.remove('on');
  picker.nodes[index].classList.add('on');
  picker.index = index;
}

function isOpen(actress) {
  var v = view();
  return v.kind === 'actress' && v.actress.slug === actress.slug;
}

function goToActress(actress) {
  closePicker();
  closePlayer();
  if (!isOpen(actress)) push({ kind: 'actress', title: actress.name, actress: actress });
}

function onPickerKey(code) {
  if (code === KEY.BACK || code === KEY.ESC || code === KEY.STOP) closePicker();
  else if (code === KEY.UP || code === KEY.LEFT) mark(picker.index - 1);
  else if (code === KEY.DOWN || code === KEY.RIGHT) mark(picker.index + 1);
  else if (code === KEY.ENTER && picker.nodes.length) goToActress(picker.cast[picker.index]);
}

// Reproductor propio: un <video> a pantalla completa, empezando por la calidad más alta.
var player = null;
// Si un vídeo tuvo que bajar por cortes, los siguientes empiezan ahí (hasta cerrar la app).
var sessionCap = 0;

function openPlayer(item, onClose) {
  var box = el('div', 'tv-player');
  var video = document.createElement('video');
  var hud = el('div', 'tv-hud');
  box.appendChild(video);
  box.appendChild(hud);
  document.body.appendChild(box);

  var p = player = {
    box: box, video: video, hud: hud, sources: [], index: -1, resume: 0, retriedAt: 0,
    watch: newWatch(), hudTimer: null, timer: null, seekTimer: null, target: null, waiting: false,
    closed: false, item: item, onClose: onClose
  };

  video.addEventListener('error', function () { if (!p.closed && p.sources.length) failed('error'); });
  video.addEventListener('loadedmetadata', function () {
    if (p.resume) video.currentTime = p.resume;
  });
  video.addEventListener('waiting', function () { p.waiting = true; });
  video.addEventListener('playing', function () {
    p.waiting = false;
    showHud(qualityName(p.sources[p.index]) + '  ·  OK: pausa  ·  ◀▶ 10 s  ·  ▲▼ calidad  ·  Atrás: salir');
  }, false);
  video.addEventListener('ended', closePlayer);
  p.timer = setInterval(function () {
    if (!p.sources.length) return;
    var action = watchStep(p.watch, {
      time: video.currentTime, paused: video.paused, seeking: video.seeking, width: video.videoWidth,
      frames: video.webkitDecodedFrameCount, dropped: video.webkitDroppedFrameCount
    });
    if (action === 'reconnect') reconnect();
    else if (action === 'lower') {
      lower('Va a trompicones');
      sessionCap = p.sources[p.index].height;
    } else if (p.waiting && !video.paused) {
      showHud('Cargando…  ' + qualityName(p.sources[p.index]) + '  ·  ' + bufferedAhead(video) + ' s en reserva', true);
    } else if (p.hud.textContent.indexOf('Cargando…') === 0) p.hud.style.display = 'none';
  }, 1000);

  showHud('Cargando…', true);
  loadSources(p);
}

function loadSources(p) {
  fetchSources(p.item.id, function (error, sources) {
    if (p.closed) return;
    if (error) return showHud('No se puede ver: ' + error + '  ·  Atrás: volver', true);
    p.sources = sources;
    p.index = p.index < 0 ? startIndex(sources, Math.min(store.cap(), sessionCap || 9999)) :
      Math.min(p.index, sources.length - 1);
    playCurrent(p);
  });
}

function bufferedAhead(video) {
  var b = video.buffered;
  for (var i = 0; i < b.length; i++) {
    if (video.currentTime >= b.start(i) - 1 && video.currentTime <= b.end(i)) return Math.round(b.end(i) - video.currentTime);
  }
  return 0;
}

function playCurrent(p, reconnected) {
  p.watch = newWatch(reconnected);
  p.waiting = true;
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

// Una descarga colgada: misma calidad y mismo minuto con una conexión nueva.
function reconnect() {
  var p = player;
  if (p.video.currentTime > 0) p.resume = p.video.currentTime;
  playCurrent(p, true);
  showHud('Atascado: vuelvo a conectar…', true);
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
  p.watch = newWatch(true);
  if (p.index >= p.sources.length - 1) {
    // Si aun así avanza, se avisa una vez y el cartel se quita solo.
    var playing = p.video.currentTime > 0 && !p.video.error;
    if (playing && p.warned) return;
    p.warned = true;
    return showHud(reason + ' y no queda otra calidad  ·  Atrás: volver', !playing);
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

// Varias pulsaciones seguidas se suman y se pide un solo salto: cada salto es otra descarga.
function seek(delta) {
  var p = player;
  var v = p.video;
  if (!isFinite(v.duration)) return;
  var from = p.target === null ? v.currentTime : p.target;
  p.target = Math.max(0, Math.min(v.duration - 1, from + delta));
  showHud((delta > 0 ? '▶▶  ' : '◀◀  ') + formatTime(p.target) + ' / ' + formatTime(v.duration), true);
  clearTimeout(p.seekTimer);
  p.seekTimer = setTimeout(function () {
    v.currentTime = p.target;
    p.target = null;
    p.watch.stuck = 0;
    showStatus();
  }, 600);
}

function closePlayer() {
  var p = player;
  if (!p) return;
  p.closed = true;
  player = null;
  cancelHold();
  closePicker();
  clearInterval(p.timer);
  clearTimeout(p.hudTimer);
  clearTimeout(p.seekTimer);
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
  else if (code === KEY.LEFT) return seek(-10);
  else if (code === KEY.RIGHT) return seek(10);
  else if (code === KEY.RW || code === KEY.CH_DOWN) return seek(-60);
  else if (code === KEY.FF || code === KEY.CH_UP) return seek(60);
  else if (code === KEY.UP && player.index > 0) {
    sessionCap = 0;
    return setQuality(player.index - 1);
  } else if (code === KEY.DOWN && player.index < player.sources.length - 1) return setQuality(player.index + 1);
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
