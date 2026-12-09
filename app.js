'use strict';
/* =============================================================
   CASA v4 · Tareas por días + comidas de la semana + lista de la compra, en tiempo real
   -------------------------------------------------------------
   1. Utilidades
   2. Almacenamiento: Firebase (real) o modo demo (este navegador)
   3. Estado y arranque
   4. Pantalla del código (PIN)
   5. Vistas: Tareas (días) · Comidas · Compra · Ajustes
   6. Diálogos: tarea, duplicar, eliminar, persona, historial

   Datos en Firebase (todo cuelga de casas/<clave>/):
     meta            nombre de la casa
     miembros/<id>   personas
     plan/<id>       tarea: titulo, zona, resp ('*' = ambos o nombre), min, nota,
                     tipo ('rec'|'pun'), dias{d0..d6}, hechos{dN:{por,en}}, mov{dN:dia}
     catalogo/<id>   tareas habituales (titulo, zona, min, nota)
     historial/<id>  quién hizo qué y cuándo
     compra/<id>     producto: nombre, por, en, carro (true = ya en el carro), carroPor, carroEn
     habituales/<k>  productos más añadidos: nombre, n (veces), ult
     comidas/<lunes AAAA-MM-DD>/dN/<a|c>   almuerzo / cena: plato, tipo (plato|sobras|fuera|libre), ing, por, en
     platos/<k>      recetario: nombre, ing (ingredientes separados por comas), n (veces planificado), ult
   (La v1 guardaba en tareas/: esos datos no se tocan.)
   ============================================================= */

const VERSION = '4.0.3';
const SDK_FIREBASE = 'https://www.gstatic.com/firebasejs/10.12.2/';

/* ---------- 1. Utilidades ---------- */
const $  = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ahora = () => Date.now();
const LS = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  del: k => { try { localStorage.removeItem(k); } catch {} },
};

const ZONAS = (window.ZONAS || []).filter(z => z && z.nombre);
const colorZona = n => (ZONAS.find(z => z.nombre === n) || {}).color || '#888';

// SHA-256 (para convertir el código de la casa en una clave privada)
function sha256Hex(texto) {
  const K = [];
  for (let n = 2; K.length < 64; n++) {
    let primo = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { primo = false; break; }
    if (primo) K.push((Math.pow(n, 1 / 3) % 1) * 4294967296 | 0);
  }
  const bytes = new TextEncoder().encode(texto);
  const largo = ((bytes.length + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(largo);
  buf.set(bytes); buf[bytes.length] = 0x80;
  const dv = new DataView(buf.buffer);
  const bits = bytes.length * 8;
  dv.setUint32(largo - 8, Math.floor(bits / 4294967296));
  dv.setUint32(largo - 4, bits >>> 0);
  let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const W = new Int32Array(64);
  const rot = (x, n) => (x >>> n) | (x << (32 - n));
  for (let i = 0; i < largo; i += 64) {
    for (let t = 0; t < 16; t++) W[t] = dv.getInt32(i + t * 4);
    for (let t = 16; t < 64; t++) {
      const s0 = rot(W[t - 15], 7) ^ rot(W[t - 15], 18) ^ (W[t - 15] >>> 3);
      const s1 = rot(W[t - 2], 17) ^ rot(W[t - 2], 19) ^ (W[t - 2] >>> 10);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[t] + W[t]) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H = H.map((x, j) => (x + [a, b, c, d, e, f, g, h][j]) | 0);
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
const normalizarCodigo = s => String(s || '').trim().toLowerCase().replace(/\s+/g, '');
const claveCasa = codigo => sha256Hex('casa-v1|' + normalizarCodigo(codigo));

// Fechas
const inicioDia = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
const diasDesde = ts => Math.round((inicioDia(ahora()) - inicioDia(ts)) / 864e5);
const fmtHora = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });
const fmtDia  = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'short' });
const fmtFecha = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });
function cuando(ts) {
  if (!ts) return '';
  const d = diasDesde(ts);
  if (d <= 0) return 'hoy ' + fmtHora.format(ts);
  if (d === 1) return 'ayer ' + fmtHora.format(ts);
  if (d < 7) return 'hace ' + d + ' días';
  return fmtFecha.format(ts);
}
function tituloDia(ts) {
  const d = diasDesde(ts);
  if (d <= 0) return 'Hoy';
  if (d === 1) return 'Ayer';
  const s = fmtDia.format(ts);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

let temporizadorToast;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('ver');
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => el.classList.remove('ver'), 2600);
}
const vibrar = () => { try { navigator.vibrate && navigator.vibrate(12); } catch {} };

/* ---------- 2. Almacenamiento ----------
   Las dos opciones ofrecen lo mismo:
   escuchar(ruta, cb, limite) · leer(ruta) · actualizar({ 'ruta/a': valor }) · clave() · conexion(cb)
   Todo cuelga de casas/<clave-de-la-casa>/ */

function configLista() {
  const c = window.FIREBASE_CONFIG || {};
  return !!(c.apiKey && c.databaseURL) && !/PEGA_AQUI/i.test(c.apiKey + c.databaseURL);
}

function cargarScript(src) {
  return new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => ko(new Error('No se pudo cargar ' + src));
    document.head.appendChild(s);
  });
}

async function iniciarFirebase() {
  await cargarScript(SDK_FIREBASE + 'firebase-app-compat.js');
  await cargarScript(SDK_FIREBASE + 'firebase-database-compat.js');
  firebase.initializeApp(window.FIREBASE_CONFIG);
  return firebase.database();
}

function storeFirebase(db, clave) {
  const base = db.ref('casas/' + clave);
  const ref = r => (r ? base.child(r) : base);
  return {
    modo: 'firebase',
    escuchar(r, cb, limite) {
      let q = ref(r);
      if (limite) q = q.limitToLast(limite);
      const h = s => cb(s.val());
      q.on('value', h, e => { console.error(e); toast('Sin permiso para leer. Revisa las reglas de Firebase.'); });
      return () => q.off('value', h);
    },
    leer: r => ref(r).get().then(s => s.val()),
    actualizar: cambios => base.update(cambios).catch(e => { console.error(e); toast('No se pudo guardar: ' + e.message); }),
    clave: () => base.push().key,
    conexion: cb => db.ref('.info/connected').on('value', s => cb(!!s.val())),
  };
}

function storeLocal(clave) {
  const K = 'casa.demo.' + clave;
  const cargar = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
  let datos = cargar();
  const subs = new Set();
  let n = 0;
  const copia = v => JSON.parse(JSON.stringify(v));
  const vacio = v => v == null || (typeof v === 'object' && Object.keys(v).length === 0);
  function obtener(r, limite) {
    let o = datos;
    if (r) for (const k of r.split('/')) { if (o == null || typeof o !== 'object') return null; o = o[k]; }
    if (vacio(o)) return null;
    o = copia(o);
    if (limite && typeof o === 'object') {
      const ks = Object.keys(o).sort().slice(-limite);
      o = Object.fromEntries(ks.map(k => [k, o[k]]));
    }
    return o;
  }
  function poner(r, v) {
    const ks = r.split('/');
    let o = datos;
    for (let i = 0; i < ks.length - 1; i++) {
      if (typeof o[ks[i]] !== 'object' || o[ks[i]] === null) o[ks[i]] = {};
      o = o[ks[i]];
    }
    const ult = ks[ks.length - 1];
    if (v === null || v === undefined) delete o[ult]; else o[ult] = copia(v);
  }
  const emitir = () => subs.forEach(s => s.cb(obtener(s.r, s.limite)));
  window.addEventListener('storage', e => { if (e.key === K) { datos = cargar(); emitir(); } });
  return {
    modo: 'demo',
    escuchar(r, cb, limite) {
      const s = { r, cb, limite };
      subs.add(s);
      setTimeout(() => subs.has(s) && cb(obtener(r, limite)), 0);
      return () => subs.delete(s);
    },
    leer: r => Promise.resolve(obtener(r)),
    actualizar(cambios) {
      for (const [r, v] of Object.entries(cambios)) poner(r, v);
      try { localStorage.setItem(K, JSON.stringify(datos)); } catch {}
      emitir();
      return Promise.resolve();
    },
    clave: () => ahora().toString(36) + (n++).toString(36).padStart(3, '0') + Math.random().toString(36).slice(2, 6),
    conexion: cb => cb(null),
  };
}

/* ---------- 3. Estado y arranque ---------- */
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const hoyIdx = () => (new Date().getDay() + 6) % 7;     // 0 = Lunes … 6 = Domingo
const fm = n => String(Math.round((n || 0) * 10) / 10).replace('.', ',');
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const S = {
  db: null, store: null,
  meta: {}, miembros: {}, plan: {}, catalogo: {}, compra: {}, habituales: {}, comidas: {}, platos: {},
  metaCargada: false, miembrosCargados: false, planCargado: false, catalogoCargado: false, sembrado: false,
  compraCargada: false, habitualesCargados: false, sembradoHab: false,
  comidasCargadas: false, platosCargados: false, sembradoPlatos: false,
  semana: '',               // semana que se ve en Comidas (fecha del lunes)
  semanaHoy: '',
  quienAuto: false,          // ya se ha puesto el filtro en la persona de este móvil
  persona: LS.get('casa.persona') || '',
  quien: '',                 // filtro: '' = todas, o nombre de una persona
  hoy: hoyIdx(),
  dia: hoyIdx(),             // día que se está viendo
  abierta: null,             // tarjeta desplegada ("id|dia")
  vista: 'tareas',
  conectado: null,
  subs: [],
};
const abrirStore = clave => (S.db ? storeFirebase(S.db, clave) : storeLocal(clave));

async function iniciar() {
  registrarServiceWorker();
  prepararEventos();
  if (configLista()) {
    try { S.db = await iniciarFirebase(); }
    catch (e) {
      console.error(e);
      mostrarPin();
      $('#pin-error').textContent = 'No se pudo conectar. Comprueba tu conexión a internet y vuelve a abrir la app.';
      return;
    }
  }
  const clave = LS.get('casa.clave');
  if (clave) entrar(clave); else mostrarPin();
}

function registrarServiceWorker() {
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    // updateViaCache 'none': el móvil siempre pregunta a GitHub si hay versión nueva.
    // Cuando la hay, la app se recarga sola una vez para usarla.
    const habiaVersion = !!navigator.serviceWorker.controller;
    let recargada = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!habiaVersion || recargada) return;
      recargada = true;
      location.reload();
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then(r => r.update()).catch(e => console.warn('SW', e));
  }
}

function entrar(clave) {
  S.store = abrirStore(clave);
  LS.set('casa.clave', clave);
  $('#pantalla-pin').hidden = true;
  $('#pantalla-app').hidden = false;

  S.subs.push(S.store.escuchar('meta', v => {
    S.meta = v || {}; S.metaCargada = true;
    pintarCabecera(); pintarAjustes(); semillaCatalogo(); semillaHabituales(); semillaPlatos();
  }));
  S.subs.push(S.store.escuchar('miembros', v => {
    S.miembros = v || {}; S.miembrosCargados = true;
    filtroPersonaAuto();
    pintarCabecera(); pintarAjustes(); pintarPersonas(); pintarTareas();
    comprobarPersona();
  }));
  S.subs.push(S.store.escuchar('plan', v => { S.plan = v || {}; S.planCargado = true; pintarTareas(); }));
  S.subs.push(S.store.escuchar('catalogo', v => {
    S.catalogo = v || {}; S.catalogoCargado = true;
    pintarAjustes(); semillaCatalogo();
    if ($('#dlg-tarea').open) pintarCatalogoForm();
  }));
  S.subs.push(S.store.escuchar('compra', v => { S.compra = v || {}; S.compraCargada = true; pintarCompra(); pintarComidas(); }));
  S.subs.push(S.store.escuchar('comidas', v => { S.comidas = v || {}; S.comidasCargadas = true; pintarComidas(); pintarMenuDia(); }));
  S.subs.push(S.store.escuchar('platos', v => {
    S.platos = v || {}; S.platosCargados = true; semillaPlatos(); pintarAjustes();
    if ($('#dlg-comida').open) pintarHabitualesComida();
  }));
  S.subs.push(S.store.escuchar('habituales', v => {
    S.habituales = v || {}; S.habitualesCargados = true; semillaHabituales(); pintarCompra();
  }));
  S.store.conexion(c => { S.conectado = c; pintarCabecera(); });

  S.semana = S.semanaHoy = semanaActual();
  irA(location.hash.slice(1));
}

function salir() {
  S.subs.forEach(f => f());
  LS.del('casa.clave');
  LS.del('casa.persona');
  location.hash = '';
  location.reload();
}

// Personas en el orden en que se añadieron (así "Ella" sale antes que "Él" si se creó primero)
const nombresMiembros = () => Object.values(S.miembros).filter(m => m && m.nombre)
  .sort((a, b) => (a.creado || 0) - (b.creado || 0) || a.nombre.localeCompare(b.nombre, 'es'))
  .map(m => m.nombre);

function comprobarPersona() {
  if (!S.miembrosCargados) return;
  if (!S.persona || !nombresMiembros().includes(S.persona)) {
    if (S.persona) { S.persona = ''; LS.del('casa.persona'); pintarCabecera(); }
    abrirPersona(true);
  }
}

// Al abrir la app, el filtro de tareas se pone solo en la persona de este móvil (luego se puede cambiar)
function filtroPersonaAuto() {
  if (S.quienAuto || !S.persona || !nombresMiembros().includes(S.persona)) return;
  S.quien = S.persona;
  S.quienAuto = true;
}

function pintarCabecera() {
  $('#nombre-casa').textContent = S.meta.nombre || 'Casa';
  $('#persona-actual').textContent = S.persona || '¿Quién eres?';
  const s = $('#sync');
  if (!S.db) { s.className = 'sync'; s.textContent = 'modo demo'; }
  else if (S.conectado) { s.className = 'sync on'; s.textContent = 'en línea'; }
  else { s.className = 'sync off'; s.textContent = 'sin conexión'; }
}

// El catálogo se carga solo una vez (casas ya existentes de la v1, o vacías)
function catalogoInicial(store) {
  const c = {};
  (window.CATALOGO_INICIAL || []).forEach(t => {
    c['catalogo/' + store.clave()] = { titulo: t.titulo, zona: t.zona || '', min: t.min || 15, nota: t.nota || '' };
  });
  return c;
}
function semillaCatalogo() {
  if (!S.metaCargada || !S.catalogoCargado || S.sembrado) return;
  S.sembrado = true;
  if (S.meta.catalogoInicial || Object.keys(S.catalogo).length) return;
  S.store.actualizar({ ...catalogoInicial(S.store), 'meta/catalogoInicial': true });
}

/* ---------- 4. Pantalla del código ---------- */
let claveNueva = null;

function mostrarPin() {
  $('#pantalla-app').hidden = true;
  $('#pantalla-pin').hidden = false;
  $('#aviso-demo').hidden = !!S.db;
  setTimeout(() => $('#pin-input').focus(), 50);
}

async function enviarPin(e) {
  e.preventDefault();
  const err = $('#pin-error');
  err.textContent = '';
  const codigo = normalizarCodigo($('#pin-input').value);
  if (codigo.length < 4) { err.textContent = 'El código debe tener al menos 4 caracteres.'; return; }
  const clave = claveCasa(codigo);
  const boton = $('#form-pin button');
  boton.disabled = true; boton.textContent = 'Comprobando…';
  try {
    const meta = await abrirStore(clave).leer('meta');
    if (meta) { entrar(clave); return; }
    claveNueva = clave;
    $('#form-pin').hidden = true;
    $('#form-nueva').hidden = false;
    if (codigo.length < 6) err.textContent = 'Consejo: un código de 6 o más caracteres (mezclando letras y números) es más seguro.';
  } catch (ex) {
    console.error(ex);
    err.textContent = /permission/i.test(ex.message)
      ? 'Firebase ha denegado el acceso. Revisa que hayas pegado las reglas (paso 3 de la guía).'
      : 'No se pudo comprobar el código. ¿Tienes conexión a internet?';
  } finally {
    boton.disabled = false; boton.textContent = 'Entrar';
  }
}

async function crearCasa(e) {
  e.preventDefault();
  const f = e.target;
  const store = abrirStore(claveNueva);
  const cambios = { meta: { nombre: f.nombre.value.trim() || 'Nuestra casa', creada: ahora(), catalogoInicial: true } };
  if (f.semilla.checked) Object.assign(cambios, catalogoInicial(store));
  await store.actualizar(cambios);
  entrar(claveNueva);
}

/* ---------- 5. Vistas ---------- */
const VISTAS = {
  tareas:  { titulo: 'Tareas',  pintar: () => pintarTareas() },
  comidas: { titulo: 'Comidas', pintar: () => pintarComidas() },
  compra:  { titulo: 'Lista de la compra', pintar: () => pintarCompra() },
  ajustes: { titulo: 'Ajustes', pintar: () => pintarAjustes() },
};

function irA(vista) {
  if (!VISTAS[vista]) vista = 'tareas';
  S.vista = vista;
  $$('.vista').forEach(s => { s.hidden = s.dataset.vista !== vista; });
  $$('.nav button').forEach(b => b.setAttribute('aria-current', b.dataset.vista === vista ? 'page' : 'false'));
  $('#fab').hidden = vista !== 'tareas';
  VISTAS[vista].pintar && VISTAS[vista].pintar();
  pintarTitulo();
  window.scrollTo(0, 0);
  if (vista === 'comidas') requestAnimationFrame(irAHoyComidas);
}

function pintarTitulo() {
  $('#titulo').textContent = S.vista !== 'tareas' ? VISTAS[S.vista].titulo
    : (S.dia === S.hoy ? 'Hoy · ' : '') + DIAS[S.dia];
}

/* ----- Modelo: tareas del plan y sus "ocurrencias" (una por día) ----- */
const listaPlan = () => Object.entries(S.plan).map(([id, t]) => ({ id, ...t })).filter(t => t.titulo && t.dias);
const diasDe = t => Object.keys(t.dias || {}).filter(k => t.dias[k]).map(k => +k.slice(1))
  .filter(n => n >= 0 && n < 7).sort((a, b) => a - b);
const nPersonas = () => Math.max(1, nombresMiembros().length);

// Minutos que le tocan a una persona en esa tarea (si es de "Ambos", a partes iguales)
const minPara = (t, persona) => t.resp === '*' ? (t.min || 0) / nPersonas() : (t.resp === persona ? (t.min || 0) : 0);

function ocurrencias() {
  const out = [];
  for (const t of listaPlan()) {
    for (const d of diasDe(t)) {
      const k = 'd' + d;
      const mv = t.mov && t.mov[k];
      const h = t.hechos && t.hechos[k];
      out.push({ t, id: t.id, src: d, dia: mv != null ? +mv : d, movida: mv != null, hecha: !!h, h });
    }
  }
  return out;
}
const visible = o => !S.quien || o.t.resp === '*' || o.t.resp === S.quien;
const ordenZona = z => { const i = ZONAS.findIndex(x => x.nombre === z); return i < 0 ? 99 : i; };

function htmlOcc(o) {
  const t = o.t, key = o.id + '|' + o.src, abierta = S.abierta === key;
  const comp = t.resp === '*';
  const etiqueta = comp ? (nPersonas() === 2 ? 'Ambos' : 'Todos') : esc(t.resp || '—');
  let mins;
  if (S.quien) mins = `${fm(minPara(t, S.quien))} min${comp ? ' (tu parte)' : ''}`;
  else mins = `${fm(t.min)} min${comp ? ` · ${fm(t.min / nPersonas())} c/u` : ''}`;
  const partes = [
    `<span class="zona" style="--c:${esc(colorZona(t.zona))}">${esc(t.zona || 'General')}</span>`,
    `<span>${etiqueta} · ${mins}</span>`,
  ];
  if (t.tipo === 'pun') partes.push('<span class="badge pun">Puntual</span>');
  if (o.movida) partes.push('<span class="badge">Pospuesta</span>');
  if (o.hecha) partes.push(`<span>✓ ${esc(o.h.por || '')} · ${fmtHora.format(o.h.en)}</span>`);

  const sig = (o.dia + 1) % 7;
  const botPos = o.hecha ? '' :
    `<button type="button" class="pos" data-acc="posponer">${o.dia === S.hoy ? 'Posponer a mañana' : 'Pasar al ' + DIAS[sig].toLowerCase()}</button>`;
  const panel = abierta ? `<div class="panel">
      ${t.nota ? `<p class="nota">${esc(t.nota)}</p>` : ''}
      <div class="acc">${botPos}
        <button type="button" data-acc="editar">Editar</button>
        <button type="button" data-acc="duplicar">Duplicar a otro día</button>
        <button type="button" data-acc="eliminar" class="peligro">Eliminar</button></div></div>` : '';

  return `<li class="tarea${o.hecha ? ' hecha' : ''}${abierta ? ' abierta' : ''}" data-id="${esc(o.id)}" data-src="${o.src}" data-dia="${o.dia}">
    <button class="tick" type="button" aria-label="${o.hecha ? 'Desmarcar' : 'Marcar como hecha'}: ${esc(t.titulo)}">
      <span><svg><use href="#i-check"/></svg></span></button>
    <button class="tarea-info" type="button" aria-expanded="${abierta}">
      <span class="tarea-titulo">${esc(t.titulo)}</span>
      <span class="tarea-meta">${partes.join('')}</span>
    </button>
    ${t.nota ? `<button class="info-btn${abierta ? ' on' : ''}" type="button" aria-label="Ver estándar / notas"><svg><use href="#i-info"/></svg></button>` : ''}
    ${panel}</li>`;
}

function pintarTareas() {
  if (!S.store) return;
  if (S.quien && !nombresMiembros().includes(S.quien)) S.quien = '';
  const todas = ocurrencias();

  // Barra de días con progreso
  $('#dias-barra').innerHTML = DIAS.map((_, d) => {
    const o = todas.filter(x => x.dia === d && visible(x));
    const hechas = o.filter(x => x.hecha).length;
    const n = !o.length ? '' : hechas === o.length ? '<i class="punto" title="Todo hecho"></i>' : `${hechas}/${o.length}`;
    return `<button class="dia${d === S.hoy ? ' hoy' : ''}" type="button" role="tab" data-dia="${d}" aria-selected="${d === S.dia}" aria-label="${DIAS[d]}">
      <span class="l">${LETRAS[d]}</span><span class="n">${n}</span></button>`;
  }).join('');

  // Filtro por persona
  const nombres = nombresMiembros();
  $('#quien-barra').hidden = nombres.length === 0;
  $('#quien-barra').innerHTML = ['', ...nombres].map(n =>
    `<button type="button" role="tab" data-quien="${esc(n)}" aria-selected="${n === S.quien}">${n ? esc(n) : 'Todas'}</button>`).join('');

  // Resumen de minutos del día (completados / programados) por persona
  const delDia = todas.filter(o => o.dia === S.dia);
  $('#resumen-dia').hidden = !delDia.length || !nombres.length;
  $('#resumen-dia').innerHTML = nombres.map(n => {
    let prog = 0, hecho = 0;
    delDia.forEach(o => { const m = minPara(o.t, n); prog += m; if (o.hecha) hecho += m; });
    return `<div class="rm${n === S.quien ? ' sel' : ''}"><span>${esc(n)}</span><b>${fm(hecho)}/${fm(prog)} min</b>
      <div class="bar"><i style="width:${prog ? Math.min(100, hecho / prog * 100) : 0}%"></i></div></div>`;
  }).join('');

  // Lista del día
  const visibles = delDia.filter(visible);
  const pend = visibles.filter(o => !o.hecha)
    .sort((a, b) => ordenZona(a.t.zona) - ordenZona(b.t.zona) || a.t.titulo.localeCompare(b.t.titulo, 'es'));
  const hechas = visibles.filter(o => o.hecha).sort((a, b) => (b.h.en || 0) - (a.h.en || 0));
  $('#lista-pendientes').innerHTML = pend.map(htmlOcc).join('');
  $('#lista-hechas').innerHTML = hechas.map(htmlOcc).join('');
  $('#bloque-hechas').hidden = !hechas.length;
  $('#hechas-titulo').textContent = `Hechas (${hechas.length})`;

  $('#prog-txt').textContent = visibles.length ? `${hechas.length} de ${visibles.length} hechas` : '';
  $('#prog-bar').style.width = visibles.length ? (hechas.length / visibles.length * 100) + '%' : '0';

  const vacio = $('#vacio');
  vacio.hidden = pend.length > 0;
  vacio.textContent = !S.planCargado ? 'Cargando…'
    : !todas.length ? 'Aún no hay tareas. Pulsa + y elige una del catálogo.'
    : !visibles.length ? `No hay tareas el ${DIAS[S.dia].toLowerCase()}${S.quien ? ' para ' + S.quien : ''}.`
    : '¡Todo hecho! 🎉';

  pintarBalance(todas);
  pintarMenuDia();
  pintarTitulo();
}

/* ----- Balance semanal ----- */
function pintarBalance(todas) {
  const nombres = nombresMiembros();
  const filas = nombres.map(n => {
    let asig = 0, hech = 0, m = 0, mh = 0;
    todas.forEach(o => {
      if (o.t.resp === '*' || o.t.resp === n) {
        const mm = minPara(o.t, n);
        asig++; m += mm;
        if (o.hecha) { hech++; mh += mm; }
      }
    });
    return { n, asig, hech, m, mh };
  });
  const total = filas.reduce((a, f) => a + f.m, 0);
  $('#balance-resumen').textContent = total ? filas.map(f => `${f.n} ${Math.round(f.m / total * 100)}%`).join(' · ') : '';
  if (!total) { $('#balance-cuerpo').innerHTML = '<p class="bal-nota">Cuando haya tareas asignadas verás aquí el reparto de la semana.</p>'; return; }
  let html = filas.map(f => `<div class="bal-fila">
      <h4><span>${esc(f.n)}</span><small>${Math.round(f.m / total * 100)}% del total</small></h4>
      <p>${f.hech}/${f.asig} tareas · ${fm(f.mh)}/${fm(f.m)} min hechos</p>
      <div class="bar"><i style="width:${f.m ? f.mh / f.m * 100 : 0}%"></i></div></div>`).join('');
  if (filas.length === 2) {
    const dif = Math.abs(filas[0].m - filas[1].m);
    html += `<p class="bal-nota">${dif < 1 ? '⚖️ Reparto equilibrado.' : `Diferencia: ${fm(dif)} min más para ${esc(filas[0].m > filas[1].m ? filas[0].n : filas[1].n)}.`}</p>`;
  }
  $('#balance-cuerpo').innerHTML = html;
}

/* ----- Acciones sobre las tareas ----- */
function marcar(id, src) {
  const t = S.plan[id];
  if (!t) return;
  if (!S.persona) { abrirPersona(true, () => marcar(id, src)); return; }
  const k = 'd' + src, p = `plan/${id}/hechos/${k}`;
  const h = t.hechos && t.hechos[k];
  const t0 = ahora();
  if (!h) {
    const logId = S.store.clave();
    S.store.actualizar({
      [p]: { por: S.persona, en: t0, logId },
      ['historial/' + logId]: { tareaId: id, titulo: t.titulo, zona: t.zona || '', por: S.persona, en: t0, dia: src },
    });
    vibrar();
  } else {
    // Si se marcó hace menos de 1 hora se entiende como "me he equivocado": también sale del historial
    const c = { [p]: null };
    if (h.logId && t0 - (h.en || 0) < 3600e3) c['historial/' + h.logId] = null;
    S.store.actualizar(c);
  }
}

function posponer(id, src, dia) {
  const sig = (dia + 1) % 7;
  S.store.actualizar({ [`plan/${id}/mov/d${src}`]: sig === src ? null : sig });
  S.abierta = null;
  toast('Movida al ' + DIAS[sig].toLowerCase());
}

function nuevaSemana() {
  const ts = listaPlan();
  if (!ts.length) { toast('Todavía no hay tareas'); return; }
  const pun = ts.filter(t => t.tipo === 'pun'), rec = ts.filter(t => t.tipo !== 'pun');
  if (!confirm(`¿Iniciar nueva semana?\n\n• Se desmarcan las tareas recurrentes (${rec.length}).\n• Se eliminan las puntuales (${pun.length}).\n• El reparto por días se mantiene.`)) return;
  const c = {};
  pun.forEach(t => { c['plan/' + t.id] = null; });
  rec.forEach(t => { c[`plan/${t.id}/hechos`] = null; c[`plan/${t.id}/mov`] = null; });
  S.store.actualizar(c);
  S.abierta = null; S.dia = hoyIdx(); S.hoy = S.dia;
  toast('Nueva semana lista');
  if (S.vista !== 'tareas') location.hash = 'tareas';
}

/* ----- Ajustes ----- */
function pintarAjustes() {
  if (!S.store) return;
  const nombre = $('#aj-nombre');
  if (document.activeElement !== nombre) nombre.value = S.meta.nombre || '';
  $('#aj-estado').textContent = S.db
    ? 'Sincronizado con Firebase en tiempo real.'
    : 'Modo demo: los datos solo se guardan en este navegador. Pega tus claves en config.js para compartir.';
  $('#aj-personas').innerHTML = nombresMiembros().map(n =>
    `<li><span>${esc(n)}${n === S.persona ? ' <small class="sub">(tú)</small>' : ''}</span>
     <button type="button" data-borrar="${esc(n)}">Quitar</button></li>`).join('') || '<li class="sub">Aún no hay nadie.</li>';

  const cat = Object.entries(S.catalogo).map(([id, c]) => ({ id, ...c })).filter(c => c.titulo)
    .sort((a, b) => a.titulo.localeCompare(b.titulo, 'es'));
  $('#aj-cat-titulo').textContent = `Ver catálogo (${cat.length})`;
  $('#aj-catalogo').innerHTML = cat.map(c =>
    `<li><span>${esc(c.titulo)} <small class="sub">${fm(c.min)} min</small></span>
     <button type="button" data-quitar-cat="${esc(c.id)}">Quitar</button></li>`).join('') || '<li class="sub">El catálogo está vacío.</li>';
  $('#aj-cargar').hidden = cat.length > 0;
  const rec = listaPlatos().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  $('#aj-rec-titulo').textContent = `Ver platos (${rec.length})`;
  $('#aj-recetario').innerHTML = rec.map(p => {
    const ni = limpiarIng(p.ing).length;
    return `<li><span>${esc(p.nombre)}${ni ? ` <small class="sub">${ni} ingrediente${ni === 1 ? '' : 's'}</small>` : ''}</span>
     <button type="button" data-quitar-plato="${esc(p.k)}">Quitar</button></li>`;
  }).join('') || '<li class="sub">El recetario está vacío.</li>';
  $('#aj-cargar-platos').hidden = rec.length > 0;
  $('#aj-margen').checked = document.documentElement.classList.contains('margen-barras');
  $('#aj-version').textContent = 'Versión ' + VERSION;
}

function anadirMiembro(nombre) {
  nombre = String(nombre || '').trim().replace(/\s+/g, ' ');
  if (!nombre) return null;
  const existente = nombresMiembros().find(n => n.toLowerCase() === nombre.toLowerCase());
  if (existente) return existente;
  S.store.actualizar({ ['miembros/' + S.store.clave()]: { nombre, creado: ahora() } });
  return nombre;
}

function quitarMiembro(nombre) {
  if (!confirm(`¿Quitar a ${nombre} de la casa? Su historial se conserva.`)) return;
  const c = {};
  Object.entries(S.miembros).forEach(([id, m]) => { if (m.nombre === nombre) c['miembros/' + id] = null; });
  S.store.actualizar(c);
}

async function compartir() {
  const url = location.href.split('#')[0];
  const texto = `Nuestra app de tareas de casa: ${url}\n(El código de la casa te lo digo aparte.)`;
  try {
    if (navigator.share) { await navigator.share({ title: 'Casa', text: texto }); return; }
    await navigator.clipboard.writeText(url);
    toast('Enlace copiado');
  } catch (e) {
    if (e && e.name !== 'AbortError') prompt('Copia este enlace:', url);
  }
}

/* ----- Lista de la compra ----- */
const SECCIONES = (window.SECCIONES_COMPRA || []).filter(s => s && s.id);
// Palabras clave → sección. Gana la más larga; si empatan, la sección más específica (la de más abajo).
const CLAVES_COMPRA = SECCIONES.flatMap((s, i) => (s.palabras || []).map(p => ({ p: norm(p).trim(), i })))
  .filter(k => k.p).sort((a, b) => b.p.length - a.p.length || b.i - a.i);
const textoBusqueda = s => ' ' + norm(s).replace(/[^a-z0-9ñ]+/g, ' ').trim() + ' ';
function seccionDe(nombre) {
  const t = textoBusqueda(nombre);
  const k = CLAVES_COMPRA.find(k => t.includes(' ' + k.p));
  return k ? SECCIONES[k.i] : (SECCIONES.find(s => s.id === 'otros') || { id: 'otros', nombre: 'Otros', emoji: '📦' });
}
const claveProducto = s => norm(s).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60) || 'x';
const capitalizar = s => s.charAt(0).toUpperCase() + s.slice(1);
const listaCompra = () => Object.entries(S.compra).map(([id, p]) => ({ id, ...p })).filter(p => p.nombre);

function semillaHabituales() {
  if (!S.metaCargada || !S.habitualesCargados || S.sembradoHab) return;
  S.sembradoHab = true;
  if (S.meta.habitualesInicial || Object.keys(S.habituales).length) return;
  const c = { 'meta/habitualesInicial': true };
  (window.HABITUALES_INICIALES || []).forEach((n, i) => {
    c['habituales/' + claveProducto(n)] = { nombre: n, n: 0, ult: i };
  });
  S.store.actualizar(c);
}

// Añade uno o varios productos ("leche, pan, huevos")
// opciones: silencioso (sin avisos), saltarCarro (no devolver a la lista lo que ya está en el carro)
function anadirCompra(texto, op = {}) {
  const nombres = (Array.isArray(texto) ? texto : String(texto || '').split(/[,;\n]+/)).map(s => String(s).trim().replace(/\s+/g, ' ')).filter(Boolean);
  if (!nombres.length) return { nuevos: 0, ya: 0 };
  const todos = listaCompra(), c = {}, t0 = ahora();
  let nuevos = 0, ya = 0;
  nombres.forEach(n => {
    n = capitalizar(n.slice(0, 80));
    const k = claveProducto(n);
    const existe = todos.find(p => claveProducto(p.nombre) === k);
    if (existe && (!existe.carro || op.saltarCarro)) { ya++; return; }
    if (existe) {
      // Estaba en el carro: vuelve a la lista
      c[`compra/${existe.id}/carro`] = false; c[`compra/${existe.id}/carroPor`] = null; c[`compra/${existe.id}/carroEn`] = null;
    } else {
      c['compra/' + S.store.clave()] = { nombre: n, por: S.persona || '', en: t0 + nuevos, carro: false };
    }
    nuevos++;
    const h = S.habituales[k];
    c['habituales/' + k] = { nombre: h ? h.nombre : n, n: ((h && h.n) || 0) + 1, ult: t0 };
  });
  if (Object.keys(c).length) S.store.actualizar(c);
  if (!op.silencioso) {
    if (ya && !nuevos) toast(ya === 1 ? 'Ya está en la lista' : 'Ya están en la lista');
    else if (nuevos > 1) toast(`${nuevos} productos añadidos`);
  }
  vibrar();
  return { nuevos, ya };
}

function alCarro(id, si) {
  S.store.actualizar(si
    ? { [`compra/${id}/carro`]: true, [`compra/${id}/carroPor`]: S.persona || '', [`compra/${id}/carroEn`]: ahora() }
    : { [`compra/${id}/carro`]: false, [`compra/${id}/carroPor`]: null, [`compra/${id}/carroEn`]: null });
  vibrar();
}

function vaciarCarro() {
  const enCarro = listaCompra().filter(p => p.carro);
  if (!enCarro.length) return;
  if (!confirm(`¿Vaciar el carro?\n\nSe quitan los ${enCarro.length} productos ya comprados. Lo que siga pendiente se queda en la lista.`)) return;
  const c = {};
  enCarro.forEach(p => { c['compra/' + p.id] = null; });
  S.store.actualizar(c);
  $('#carro').open = false;
  toast('Carro vaciado');
}

function htmlProducto(p, enCarro) {
  return `<li class="prod" data-id="${esc(p.id)}">
    <button class="prod-btn" type="button" aria-label="${enCarro ? 'Devolver a la lista' : 'Al carro'}: ${esc(p.nombre)}">
      <span class="prod-check"><svg><use href="#i-check"/></svg></span>
      <span class="prod-nombre">${esc(p.nombre)}</span>
      ${enCarro && p.carroPor ? `<small>${esc(p.carroPor)}</small>` : ''}
    </button>
    ${enCarro ? '' : `<button class="prod-x" type="button" aria-label="Quitar ${esc(p.nombre)} de la lista">×</button>`}
  </li>`;
}

function pintarCompra() {
  if (!S.store) return;
  const todos = listaCompra();
  const pend = todos.filter(p => !p.carro);
  const carro = todos.filter(p => p.carro).sort((a, b) => (b.carroEn || 0) - (a.carroEn || 0));

  // Insignia en la barra inferior
  const badge = $('#compra-badge');
  badge.hidden = !pend.length;
  badge.textContent = pend.length > 99 ? '99+' : pend.length;

  // Habituales: los 15 más añadidos que no estén ya pendientes
  const pendK = new Set(pend.map(p => claveProducto(p.nombre)));
  const hab = Object.entries(S.habituales).map(([k, h]) => ({ k, ...h }))
    .filter(h => h.nombre && !pendK.has(claveProducto(h.nombre)))
    .sort((a, b) => (b.n || 0) - (a.n || 0) || (b.ult || 0) - (a.ult || 0)).slice(0, 15);
  $('#habituales').hidden = !hab.length;
  $('#habituales').innerHTML = hab.map(h => `<button type="button" data-hab="${esc(h.nombre)}">${esc(h.nombre)}</button>`).join('');

  // Pendientes agrupados por sección (solo las que tienen algo)
  const grupos = SECCIONES.map(s => ({ s, items: [] }));
  const otros = grupos.find(g => g.s.id === 'otros') || grupos[grupos.length - 1];
  pend.forEach(p => {
    const s = seccionDe(p.nombre);
    (grupos.find(g => g.s.id === s.id) || otros).items.push(p);
  });
  $('#compra-lista').innerHTML = grupos.filter(g => g.items.length).map(g => {
    g.items.sort((a, b) => (a.en || 0) - (b.en || 0));
    return `<section class="seccion-compra"><h3><span>${g.s.emoji || ''} ${esc(g.s.nombre)}</span><span>${g.items.length}</span></h3>
      <ul class="lista-compra">${g.items.map(p => htmlProducto(p, false)).join('')}</ul></section>`;
  }).join('');

  const vacio = $('#compra-vacio');
  vacio.hidden = pend.length > 0;
  vacio.textContent = !S.compraCargada ? 'Cargando…' : carro.length ? '¡Todo en el carro! 🛒' : 'No falta nada. Escribe arriba lo que se acabe.';

  // Carro
  $('#carro').hidden = !carro.length;
  $('#carro-titulo').textContent = `🛒 En el carro (${carro.length})`;
  $('#carro-lista').innerHTML = carro.map(p => htmlProducto(p, true)).join('');
  if (S.vista === 'compra') pintarTitulo();
}

/* ----- Planificador de comidas ----- */
const MOMENTOS = [
  { k: 'a', nombre: 'Almuerzo', emoji: '☀️' },
  { k: 'c', nombre: 'Cena',     emoji: '🌙' },
];
const MOMENTO = Object.fromEntries(MOMENTOS.map(m => [m.k, m]));
const ETIQUETAS = {
  sobras: { txt: 'Sobras',        emoji: '🍲' },
  fuera:  { txt: 'Comemos fuera', emoji: '🍽️' },
  libre:  { txt: 'Libre',         emoji: '🙌' },
};
const HUECOS_SEMANA = 7 * MOMENTOS.length;

// Semanas: se identifican por la fecha de su lunes (AAAA-MM-DD). Se usa el mediodía para evitar líos con el cambio de hora.
const pad2 = n => String(n).padStart(2, '0');
const claveFecha = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const fechaDeClave = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const sumarDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
function lunesDe(d = new Date()) { const x = new Date(d); x.setHours(12, 0, 0, 0); return sumarDias(x, -((x.getDay() + 6) % 7)); }
const semanaActual = () => claveFecha(lunesDe());
const moverSemana = (k, n) => claveFecha(sumarDias(fechaDeClave(k), 7 * n));
const semanasEntre = (a, b) => Math.round((fechaDeClave(b) - fechaDeClave(a)) / (7 * 864e5));
const fmtDM = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });
const fmtMes = new Intl.DateTimeFormat('es-ES', { month: 'short' });
const sinPunto = s => s.replace('.', '');
function rangoSemana(k) {
  const a = fechaDeClave(k), b = sumarDias(a, 6);
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${b.getDate()} ${sinPunto(fmtMes.format(b))}`
    : `${sinPunto(fmtDM.format(a))} – ${sinPunto(fmtDM.format(b))}`;
}
function relSemana(k) {
  const n = semanasEntre(semanaActual(), k);
  return n === 0 ? 'Esta semana' : n === 1 ? 'Semana que viene' : n === -1 ? 'Semana pasada'
    : n < 0 ? `Hace ${-n} semanas` : `Dentro de ${n} semanas`;
}

const hueco = (sem, d, m) => (((S.comidas[sem] || {})['d' + d] || {})[m]) || null;
const rutaHueco = (sem, d, m) => `comidas/${sem}/d${d}/${m}`;
function contarSemana(sem) {
  let n = 0;
  for (let d = 0; d < 7; d++) for (const m of MOMENTOS) if (hueco(sem, d, m.k)) n++;
  return n;
}
const limpiarIng = s => String(s || '').split(/[,;\n]+/).map(x => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
const textoHueco = h => h.tipo && ETIQUETAS[h.tipo] ? `${ETIQUETAS[h.tipo].emoji} ${ETIQUETAS[h.tipo].txt}` : h.plato;
const listaPlatos = () => Object.entries(S.platos).map(([k, p]) => ({ k, ...p })).filter(p => p.nombre);

function semillaPlatos() {
  if (!S.metaCargada || !S.platosCargados || S.sembradoPlatos) return;
  S.sembradoPlatos = true;
  if (S.meta.platosInicial || Object.keys(S.platos).length) return;
  S.store.actualizar({ ...platosIniciales(), 'meta/platosInicial': true });
}
function platosIniciales() {
  const c = {};
  (window.PLATOS_INICIALES || []).forEach((p, i) => {
    c['platos/' + claveProducto(p.nombre)] = { nombre: p.nombre, ing: limpiarIng(p.ing).join(', '), n: 0, ult: i };
  });
  return c;
}

// Ingredientes de la semana que aún hacen falta: de hoy en adelante (o toda la semana si es futura),
// sin repetir y sin los que ya están pendientes en la lista de la compra
function ingredientesSemana(sem) {
  const cur = semanaActual();
  if (sem < cur) return [];
  const desde = sem === cur ? hoyIdx() : 0;
  const vistos = new Map();
  for (let d = desde; d < 7; d++) for (const m of MOMENTOS) {
    const h = hueco(sem, d, m.k);
    if (h) limpiarIng(h.ing).forEach(i => { const k = claveProducto(i); if (!vistos.has(k)) vistos.set(k, i); });
  }
  const pend = new Set(listaCompra().filter(p => !p.carro).map(p => claveProducto(p.nombre)));
  return [...vistos].filter(([k]) => !pend.has(k)).map(([, n]) => n);
}

function pintarComidas() {
  if (!S.store) return;
  const cur = semanaActual();
  if (!S.semana) S.semana = cur;
  const sem = S.semana, lunes = fechaDeClave(sem), esActual = sem === cur;

  $('#sem-rango').textContent = rangoSemana(sem);
  $('#sem-rel').textContent = relSemana(sem);
  $('#sem-titulo').classList.toggle('actual', esActual);

  const n = contarSemana(sem);
  $('#com-prog').textContent = `${n} de ${HUECOS_SEMANA} comidas planificadas`;
  $('#com-bar').style.width = (n / HUECOS_SEMANA * 100) + '%';

  const ing = ingredientesSemana(sem);
  const bIng = $('#btn-ing-compra');
  bIng.hidden = !ing.length;
  bIng.textContent = `🛒 Añadir ${ing.length} ingrediente${ing.length === 1 ? '' : 's'} a la compra`;

  const pasada = moverSemana(sem, -1);
  $('#sem-vacia').hidden = n > 0 || !S.comidasCargadas;
  $('#btn-copiar-pasada').hidden = !contarSemana(pasada);
  $('#btn-copiar-otra').hidden = !Object.keys(S.comidas).some(k => k !== sem && contarSemana(k));
  $('#sem-acciones').hidden = n === 0;

  const hoy = hoyIdx();
  $('#sem-dias').innerHTML = DIAS.map((nom, d) => {
    const fecha = sumarDias(lunes, d);
    const esHoy = esActual && d === hoy, pasado = esActual && d < hoy;
    const filas = MOMENTOS.map(m => {
      const h = hueco(sem, d, m.k);
      const txt = h ? esc(textoHueco(h)) : '+ Añadir';
      const cls = !h ? ' vacio-com' : (h.tipo && ETIQUETAS[h.tipo] ? ' etiqueta' : '');
      return `<button class="hueco-com" type="button" data-d="${d}" data-m="${m.k}" aria-label="${m.nombre} del ${nom.toLowerCase()}: ${h ? esc(textoHueco(h)) : 'sin planificar'}">
        <span class="momento">${m.emoji} ${m.nombre}</span><span class="plato${cls}">${txt}</span></button>`;
    }).join('');
    return `<div class="dia-com${esHoy ? ' hoy' : ''}${pasado ? ' pasado' : ''}" data-dia-com="${d}">
      <h3>${nom.slice(0, 3)} ${fecha.getDate()}${esHoy ? ' <span class="hoy-badge">HOY</span>' : ''}</h3>${filas}</div>`;
  }).join('');
}

// Al abrir Comidas en la semana actual, salta al día de hoy (o al que se pidió desde Tareas)
function irAHoyComidas() {
  const d = S.irDiaCom != null ? S.irDiaCom : hoyIdx();
  S.irDiaCom = null;
  if (S.semana !== semanaActual()) return;
  const el = $(`.dia-com[data-dia-com="${d}"]`);
  if (el && d > 0) el.scrollIntoView({ block: 'start' });
}

// Línea "Hoy: ☀️ Lentejas · 🌙 Pizza" en la pestaña Tareas (sigue al día que se esté viendo)
function pintarMenuDia() {
  const el = $('#menu-hoy');
  if (!S.store || !S.comidasCargadas) { el.hidden = true; return; }
  const sem = semanaActual(), d = S.dia;
  const partes = MOMENTOS.map(m => { const h = hueco(sem, d, m.k); return h ? `${m.emoji} ${esc(textoHueco(h))}` : ''; }).filter(Boolean);
  el.hidden = false;
  el.innerHTML = `<span class="mh-dia">${d === hoyIdx() ? 'Hoy' : DIAS[d]}</span>
    <span class="mh-txt${partes.length ? '' : ' mh-vacio'}">${partes.length ? partes.join(' · ') : 'Sin comidas planificadas'}</span>
    <svg><use href="#i-der"/></svg>`;
}

/* Hoja para editar una comida */
let huecoEditando = null, ingAuto = false;

function abrirComida(sem, d, m) {
  huecoEditando = { sem, d, m };
  const h = hueco(sem, d, m);
  const f = $('#form-comida');
  f.reset();
  const fecha = sumarDias(fechaDeClave(sem), d);
  $('#dc-titulo').textContent = `${MOMENTO[m].emoji} ${MOMENTO[m].nombre} · ${DIAS[d].toLowerCase()} ${fecha.getDate()}`;
  f.plato.value = h && !(h.tipo && ETIQUETAS[h.tipo]) ? h.plato : '';
  f.ing.value = h ? (h.ing || '') : '';
  ingAuto = false;
  $$('#dc-rapidos button').forEach(b => b.classList.toggle('on', !!h && h.tipo === b.dataset.tipo));
  $('#dc-quitar').hidden = !h;
  pintarHabitualesComida();
  actualizarBotonIngComida();
  abrir('#dlg-comida');
}

function pintarHabitualesComida() {
  const q = norm($('#form-comida').plato.value.trim());
  let lista = listaPlatos();
  if (q) lista = lista.filter(p => norm(p.nombre).includes(q));
  lista.sort((a, b) => (b.n || 0) - (a.n || 0) || (b.ult || 0) - (a.ult || 0) || a.nombre.localeCompare(b.nombre, 'es'));
  lista = lista.slice(0, 20);
  $('#dc-hab-bloque').hidden = !listaPlatos().length;
  $('#dc-hab-titulo').textContent = q ? 'Del recetario · un toque y listo' : 'Habituales · un toque y listo';
  $('#dc-habituales').innerHTML = lista.map(p =>
    `<button type="button" data-plato="${esc(p.k)}">${esc(p.nombre)}</button>`).join('')
    || '<span class="sub">Plato nuevo: se guardará en el recetario.</span>';
}

function actualizarBotonIngComida() {
  $('#dc-a-compra').hidden = !limpiarIng($('#form-comida').ing.value).length;
}

function guardarComida(datos) {
  const { sem, d, m } = huecoEditando;
  const tipo = datos.tipo || 'plato';
  const ing = tipo === 'plato' ? limpiarIng(datos.ing).join(', ') : '';
  const c = { [rutaHueco(sem, d, m)]: { plato: datos.plato, tipo, ing, por: S.persona || '', en: ahora() } };
  if (tipo === 'plato') {
    const k = claveProducto(datos.plato), r = S.platos[k], prev = hueco(sem, d, m);
    const nuevo = !prev || claveProducto(prev.plato) !== k;
    c['platos/' + k] = { nombre: r ? r.nombre : datos.plato, ing, n: ((r && r.n) || 0) + (nuevo ? 1 : 0), ult: ahora() };
  }
  S.store.actualizar(c);
  $('#dlg-comida').close();
  vibrar();
}

function enviarComida(e) {
  e.preventDefault();
  const f = e.target;
  const plato = capitalizar(f.plato.value.trim().replace(/\s+/g, ' '));
  if (!plato) {
    if (!f.ing.value.trim() && huecoEditando && hueco(huecoEditando.sem, huecoEditando.d, huecoEditando.m)) return quitarComida();
    f.plato.focus(); toast('Escribe el plato o elige uno'); return;
  }
  guardarComida({ plato, ing: f.ing.value });
}

function quitarComida() {
  const { sem, d, m } = huecoEditando;
  S.store.actualizar({ [rutaHueco(sem, d, m)]: null });
  $('#dlg-comida').close();
}

function copiarSemana(origen, destino) {
  const c = {};
  let n = 0;
  for (let d = 0; d < 7; d++) for (const m of MOMENTOS) {
    const h = hueco(origen, d, m.k);
    if (h && !hueco(destino, d, m.k)) {
      c[rutaHueco(destino, d, m.k)] = { plato: h.plato, tipo: h.tipo || 'plato', ing: h.ing || '', por: S.persona || '', en: ahora() };
      n++;
    }
  }
  if (n) S.store.actualizar(c);
  toast(n ? `${n} comida${n === 1 ? '' : 's'} copiada${n === 1 ? '' : 's'}` : 'No quedaban huecos libres');
}

function vaciarSemana() {
  const n = contarSemana(S.semana);
  if (!n || !confirm(`¿Vaciar la semana del ${rangoSemana(S.semana)}?\n\nSe quitan sus ${n} comidas. El recetario no se toca.`)) return;
  S.store.actualizar({ ['comidas/' + S.semana]: null });
  toast('Semana vaciada');
}

function anadirIngredientesSemana() {
  const ing = ingredientesSemana(S.semana);
  if (!ing.length) return;
  if (!confirm(`¿Añadir ${ing.length} ingrediente${ing.length === 1 ? '' : 's'} a la compra?\n\n${ing.join(', ')}`)) return;
  const r = anadirCompra(ing, { silencioso: true, saltarCarro: true });
  toast(`${r.nuevos} añadido${r.nuevos === 1 ? '' : 's'} a la compra`);
}

/* Lista de semanas: para ir a una o para copiarla */
let modoSemanas = 'ir';

function abrirSemanas(modo) {
  modoSemanas = modo;
  const cur = semanaActual();
  const claves = new Set(Object.keys(S.comidas).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k) && contarSemana(k)));
  if (modo === 'ir') { claves.add(cur); claves.add(S.semana); } else claves.delete(S.semana);
  const lista = [...claves].sort().reverse();
  $('#ds-titulo').textContent = modo === 'ir' ? 'Semanas' : 'Copiar de otra semana';
  $('#ds-sub').textContent = modo === 'ir' ? 'Toca una semana para verla o editarla.'
    : `Se copian sus comidas en los huecos libres de la semana del ${rangoSemana(S.semana)}.`;
  $('#ds-lista').innerHTML = lista.map(k => {
    const n = contarSemana(k);
    const platos = [];
    for (let d = 0; d < 7 && platos.length < 4; d++) for (const m of MOMENTOS) {
      const h = hueco(k, d, m.k);
      if (h && !(h.tipo && ETIQUETAS[h.tipo]) && !platos.includes(h.plato)) platos.push(h.plato);
    }
    return `<button type="button" data-sem="${k}" class="${modo === 'ir' && k === S.semana ? 'destacada' : ''}">
      <strong>${rangoSemana(k)} · ${relSemana(k)}</strong>
      <span>${n}/${HUECOS_SEMANA}${platos.length ? ' · ' + esc(platos.join(', ')) : ''}</span></button>`;
  }).join('') || '<p class="sub">Todavía no hay otras semanas planificadas.</p>';
  abrir('#dlg-semanas');
}

/* ---------- 6. Diálogos ---------- */
function abrir(id) {
  const d = $(id);
  if (!d.open) d.showModal();
  return d;
}

/* ----- Tarea (crear / editar) ----- */
let tareaEditando = null;

function marcarDias(lista) {
  $$('#dt-dias input').forEach(i => { i.checked = lista.includes(+i.value); });
}

function abrirTarea(id) {
  tareaEditando = id || null;
  const t = id ? S.plan[id] : null;
  const f = $('#form-tarea');
  f.reset();
  $('#dt-titulo').textContent = t ? 'Editar tarea' : 'Nueva tarea';
  f.titulo.value = t ? t.titulo : '';
  f.nota.value = t ? (t.nota || '') : '';
  f.min.value = t ? (t.min || 15) : 15;

  $('#dt-dias').innerHTML = DIAS.map((d, i) =>
    `<label><input type="checkbox" name="dia" value="${i}" aria-label="${d}"><span>${LETRAS[i]}</span></label>`).join('');
  marcarDias(t ? diasDe(t) : [S.dia]);

  const nombres = nombresMiembros();
  const respSel = t ? (t.resp || '*') : (S.quien || (nombres.includes(S.persona) ? S.persona : '*'));
  const opciones = nombres.map(n => ({ v: n, txt: n }));
  if (t && t.resp && t.resp !== '*' && !nombres.includes(t.resp)) opciones.push({ v: t.resp, txt: t.resp });
  opciones.push({ v: '*', txt: nombres.length === 2 ? 'Ambos (50/50)' : 'Todos (a partes iguales)' });
  $('#dt-resp').innerHTML = opciones.map(o =>
    `<label><input type="radio" name="resp" value="${esc(o.v)}" ${o.v === respSel ? 'checked' : ''}><span>${esc(o.txt)}</span></label>`).join('');

  const zonas = ZONAS.map(z => z.nombre);
  const zonaSel = t ? (t.zona || zonas[0]) : zonas[0];
  if (zonaSel && !zonas.includes(zonaSel)) zonas.push(zonaSel);
  $('#dt-zonas').innerHTML = zonas.map(z =>
    `<label><input type="radio" name="zona" value="${esc(z)}" ${z === zonaSel ? 'checked' : ''}><span><i class="zona" style="--c:${esc(colorZona(z))}"></i>${esc(z)}</span></label>`).join('');

  $$('#dt-tipo input').forEach(i => { i.checked = i.value === (t && t.tipo === 'pun' ? 'pun' : 'rec'); });

  $('#dt-info').textContent = t ? 'Los cambios se aplican a todos los días de esta tarea.' : '';
  pintarCatalogoForm();
  actualizarReparto();
  abrir('#dlg-tarea');
  if (!t) setTimeout(() => f.titulo.focus(), 60);
}

function pintarCatalogoForm() {
  const f = $('#form-tarea');
  const q = norm(f.titulo.value);
  const items = Object.entries(S.catalogo).map(([id, c]) => ({ id, ...c })).filter(c => c.titulo && (!q || norm(c.titulo).includes(q)))
    .sort((a, b) => a.titulo.localeCompare(b.titulo, 'es'));
  $('#dt-catalogo').hidden = !!tareaEditando || !Object.keys(S.catalogo).length;
  $('#dt-cat-lista').innerHTML = items.map(c =>
    `<button type="button" data-cat="${esc(c.id)}">${esc(c.titulo)}<small>${fm(c.min)}′</small></button>`).join('')
    || '<span class="sub">Sin coincidencias: se creará una tarea nueva.</span>';
}

function actualizarReparto() {
  const f = $('#form-tarea');
  const min = +f.min.value || 0;
  const resp = (f.querySelector('input[name=resp]:checked') || {}).value;
  $('#dt-reparto').textContent = resp === '*' && min ? `${fm(min / nPersonas())} min para cada uno` : '';
  $$('#dt-min-rapidos button').forEach(b => b.classList.toggle('on', +b.dataset.min === min));
}

function elegirDelCatalogo(id) {
  const c = S.catalogo[id];
  if (!c) return;
  const f = $('#form-tarea');
  f.titulo.value = c.titulo;
  f.min.value = c.min || 15;
  f.nota.value = c.nota || '';
  const r = f.querySelector(`input[name=zona][value="${CSS.escape(c.zona || '')}"]`);
  if (r) r.checked = true;
  actualizarReparto();
  pintarCatalogoForm();
}

function guardarTarea(e) {
  e.preventDefault();
  const f = e.target;
  const titulo = f.titulo.value.trim();
  const dias = $$('#dt-dias input:checked').map(i => +i.value);
  const min = Math.round(+f.min.value);
  if (!titulo) { f.titulo.focus(); toast('Escribe el nombre de la tarea'); return; }
  if (!dias.length) { toast('Elige al menos un día'); return; }
  if (!(min >= 1)) { f.min.focus(); toast('Indica los minutos'); return; }
  const datos = {
    titulo, min,
    zona: (f.querySelector('input[name=zona]:checked') || {}).value || 'General',
    resp: (f.querySelector('input[name=resp]:checked') || {}).value || '*',
    tipo: (f.querySelector('input[name=tipo]:checked') || {}).value || 'rec',
    nota: f.nota.value.trim(),
  };

  if (tareaEditando && S.plan[tareaEditando]) {
    const p = `plan/${tareaEditando}/`, c = {};
    Object.entries(datos).forEach(([k, v]) => { c[p + k] = v; });
    for (let d = 0; d < 7; d++) {
      if (dias.includes(d)) c[p + 'dias/d' + d] = true;
      else { c[p + 'dias/d' + d] = null; c[p + 'hechos/d' + d] = null; c[p + 'mov/d' + d] = null; }
    }
    S.store.actualizar(c);
    toast('Tarea actualizada');
  } else {
    const c = {};
    c['plan/' + S.store.clave()] = { ...datos, dias: Object.fromEntries(dias.map(d => ['d' + d, true])), creada: ahora() };
    // Se guarda también en el catálogo (si no estaba ya)
    const yaEsta = Object.values(S.catalogo).some(x => norm(x.titulo) === norm(titulo));
    if (!yaEsta) c['catalogo/' + S.store.clave()] = { titulo, zona: datos.zona, min, nota: datos.nota };
    S.store.actualizar(c);
    if (!dias.includes(S.dia)) S.dia = dias[0];
    toast(dias.length === 1 ? `Añadida el ${DIAS[dias[0]].toLowerCase()}` : `Añadida a ${dias.length} días`);
  }
  $('#dlg-tarea').close();
}

/* ----- Duplicar / eliminar ----- */
let ctx = null;   // tarea sobre la que se está actuando { id, src, dia }

function abrirDuplicar(id, src, dia) {
  ctx = { id, src, dia };
  $('#dd-sub').textContent = `«${S.plan[id].titulo}» — se crea una copia en el día que elijas.`;
  $('#dd-dias').className = 'opciones dias-dup';
  $('#dd-dias').innerHTML = DIAS.map((d, i) => `<button type="button" data-d="${i}" ${i === dia ? 'class="destacada"' : ''}>${d}</button>`).join('');
  abrir('#dlg-duplicar');
}

function duplicar(dia) {
  const t = ctx && S.plan[ctx.id];
  if (!t) return;
  S.store.actualizar({ ['plan/' + S.store.clave()]: {
    titulo: t.titulo, zona: t.zona || '', resp: t.resp || '*', min: t.min || 15, nota: t.nota || '',
    tipo: t.tipo || 'rec', dias: { ['d' + dia]: true }, creada: ahora(),
  } });
  $('#dlg-duplicar').close();
  S.abierta = null;
  toast('Duplicada en ' + DIAS[dia].toLowerCase());
}

function pedirEliminar(id, src) {
  const t = S.plan[id];
  if (!t) return;
  ctx = { id, src };
  if (diasDe(t).length <= 1) {
    if (confirm(`¿Eliminar "${t.titulo}"?`)) borrar(true);
    return;
  }
  $('#de-sub').textContent = `«${t.titulo}» está en ${diasDe(t).length} días.`;
  $('#de-uno').textContent = `Quitarla solo del ${DIAS[src].toLowerCase()}`;
  abrir('#dlg-eliminar');
}

function borrar(todos) {
  const t = ctx && S.plan[ctx.id];
  if (!t) return;
  if (todos) S.store.actualizar({ ['plan/' + ctx.id]: null });
  else S.store.actualizar({
    [`plan/${ctx.id}/dias/d${ctx.src}`]: null, [`plan/${ctx.id}/hechos/d${ctx.src}`]: null, [`plan/${ctx.id}/mov/d${ctx.src}`]: null,
  });
  if ($('#dlg-eliminar').open) $('#dlg-eliminar').close();
  S.abierta = null;
  toast('Tarea eliminada');
}

/* ----- Persona ----- */
let trasElegirPersona = null;

function abrirPersona(obligatorio, despues) {
  if (despues) trasElegirPersona = despues;
  const d = $('#dlg-persona');
  d.dataset.obligatorio = obligatorio && !S.persona ? '1' : '';
  pintarPersonas();
  abrir('#dlg-persona');
}

function pintarPersonas() {
  const nombres = nombresMiembros();
  $('#dp-lista').innerHTML = nombres.map(n =>
    `<button type="button" data-nombre="${esc(n)}" aria-pressed="${n === S.persona}">${esc(n)}</button>`).join('');
  $('#dp-form input').placeholder = nombres.length ? 'Otra persona…' : 'Escribe tu nombre';
}

function elegirPersona(nombre) {
  S.persona = nombre;
  LS.set('casa.persona', nombre);
  const d = $('#dlg-persona');
  d.dataset.obligatorio = '';
  d.close();
  S.quien = nombre; S.quienAuto = true;
  pintarCabecera(); pintarAjustes(); pintarTareas();
  const f = trasElegirPersona; trasElegirPersona = null;
  if (f) f();
}

/* ----- Historial ----- */
let dejarHistorial = null;

function abrirHistorial() {
  $('#dh-lista').innerHTML = '<p class="sub">Cargando…</p>';
  $('#dh-resumen').innerHTML = '';
  abrir('#dlg-historial');
  dejarHistorial && dejarHistorial();
  dejarHistorial = S.store.escuchar('historial', v => pintarHistorial(v || {}), 150);
}

function pintarHistorial(datos) {
  const lista = Object.values(datos).filter(h => h && h.en).sort((a, b) => b.en - a.en);
  const cuenta = {};
  lista.filter(h => diasDesde(h.en) < 7).forEach(h => { cuenta[h.por] = (cuenta[h.por] || 0) + 1; });
  const resumen = Object.entries(cuenta).sort((a, b) => b[1] - a[1]);
  $('#dh-resumen').innerHTML = resumen.length
    ? '<p class="sub" style="width:100%;margin:0">Últimos 7 días</p>' + resumen.map(([p, n]) => `<span>${esc(p)} · ${n}</span>`).join('')
    : '';
  if (!lista.length) { $('#dh-lista').innerHTML = '<p class="sub">Todavía no se ha hecho ninguna tarea.</p>'; return; }
  let html = '', dia = '';
  lista.forEach(h => {
    const td = tituloDia(h.en);
    if (td !== dia) { html += `<h4>${esc(td)}</h4>`; dia = td; }
    html += `<p><span>${esc(h.titulo)}</span><small>${esc(h.por)} · ${fmtHora.format(h.en)}</small></p>`;
  });
  $('#dh-lista').innerHTML = html;
}

/* ---------- Eventos ---------- */
function prepararEventos() {
  $('#form-pin').addEventListener('submit', enviarPin);
  $('#form-nueva').addEventListener('submit', crearCasa);
  $('#btn-otra-vez').addEventListener('click', () => {
    $('#form-nueva').hidden = true; $('#form-pin').hidden = false;
    $('#pin-error').textContent = ''; $('#pin-input').select();
  });

  // Navegación (con #hash, así el botón "atrás" del móvil funciona)
  $$('.nav button').forEach(b => b.addEventListener('click', () => { location.hash = b.dataset.vista; }));
  window.addEventListener('hashchange', () => S.store && irA(location.hash.slice(1)));

  // Días y filtro por persona
  $('#dias-barra').addEventListener('click', e => {
    const b = e.target.closest('[data-dia]');
    if (b) { S.dia = +b.dataset.dia; S.abierta = null; pintarTareas(); }
  });
  $('#quien-barra').addEventListener('click', e => {
    const b = e.target.closest('[data-quien]');
    if (b) { S.quien = b.dataset.quien; pintarTareas(); }
  });

  // Tarjetas
  const clicLista = e => {
    const li = e.target.closest('.tarea');
    if (!li) return;
    const id = li.dataset.id, src = +li.dataset.src, dia = +li.dataset.dia;
    const acc = e.target.closest('[data-acc]');
    if (acc) {
      const a = acc.dataset.acc;
      if (a === 'posponer') posponer(id, src, dia);
      else if (a === 'editar') abrirTarea(id);
      else if (a === 'duplicar') abrirDuplicar(id, src, dia);
      else if (a === 'eliminar') pedirEliminar(id, src);
    } else if (e.target.closest('.tick')) marcar(id, src);
    else if (e.target.closest('.tarea-info, .info-btn')) {
      const key = id + '|' + src;
      S.abierta = S.abierta === key ? null : key;
      pintarTareas();
    }
  };
  $('#lista-pendientes').addEventListener('click', clicLista);
  $('#lista-hechas').addEventListener('click', clicLista);
  $('#fab').addEventListener('click', () => abrirTarea(null));
  $('#btn-historial').addEventListener('click', abrirHistorial);
  $('#btn-semana').addEventListener('click', nuevaSemana);
  $('#btn-persona').addEventListener('click', () => abrirPersona(false));

  // Compra
  $('#compra-form').addEventListener('submit', e => {
    e.preventDefault();
    const inp = $('#compra-input');
    anadirCompra(inp.value);
    inp.value = '';
    inp.focus();
  });
  $('#habituales').addEventListener('click', e => {
    const b = e.target.closest('[data-hab]');
    if (b) anadirCompra(b.dataset.hab);
  });
  const clicCompra = enCarro => e => {
    const li = e.target.closest('.prod');
    if (!li) return;
    const id = li.dataset.id;
    if (e.target.closest('.prod-x')) { S.store.actualizar({ ['compra/' + id]: null }); return; }
    if (!e.target.closest('.prod-btn')) return;
    li.classList.add('saliendo');               // se desliza suavemente antes de moverse
    setTimeout(() => alCarro(id, !enCarro), 170);
  };
  $('#compra-lista').addEventListener('click', clicCompra(false));
  $('#carro-lista').addEventListener('click', clicCompra(true));
  $('#btn-vaciar').addEventListener('click', vaciarCarro);

  // Comidas
  $('#menu-hoy').addEventListener('click', () => {
    S.semana = semanaActual(); S.irDiaCom = S.dia; location.hash = 'comidas';
  });
  $('#sem-prev').addEventListener('click', () => { S.semana = moverSemana(S.semana, -1); pintarComidas(); });
  $('#sem-next').addEventListener('click', () => { S.semana = moverSemana(S.semana, 1); pintarComidas(); });
  $('#sem-titulo').addEventListener('click', () => {
    S.semana = semanaActual(); pintarComidas(); requestAnimationFrame(irAHoyComidas);
  });
  $('#sem-dias').addEventListener('click', e => {
    const b = e.target.closest('.hueco-com');
    if (b) abrirComida(S.semana, +b.dataset.d, b.dataset.m);
  });
  $('#btn-semanas').addEventListener('click', () => abrirSemanas('ir'));
  $('#btn-copiar-sem').addEventListener('click', () => abrirSemanas('copiar'));
  $('#btn-copiar-otra').addEventListener('click', () => abrirSemanas('copiar'));
  $('#btn-copiar-pasada').addEventListener('click', () => copiarSemana(moverSemana(S.semana, -1), S.semana));
  $('#btn-vaciar-sem').addEventListener('click', vaciarSemana);
  $('#btn-ing-compra').addEventListener('click', anadirIngredientesSemana);
  $('#ds-lista').addEventListener('click', e => {
    const b = e.target.closest('[data-sem]');
    if (!b) return;
    $('#dlg-semanas').close();
    if (modoSemanas === 'ir') { S.semana = b.dataset.sem; pintarComidas(); window.scrollTo(0, 0); }
    else copiarSemana(b.dataset.sem, S.semana);
  });
  const fc = $('#form-comida');
  fc.addEventListener('submit', enviarComida);
  fc.plato.addEventListener('input', () => {
    pintarHabitualesComida();
    // Si el plato ya está en el recetario, se rellenan sus ingredientes
    const r = S.platos[claveProducto(fc.plato.value.trim())];
    if (r && r.ing && (!fc.ing.value.trim() || ingAuto)) { fc.ing.value = r.ing; ingAuto = true; }
    else if (!r && ingAuto) { fc.ing.value = ''; ingAuto = false; }
    actualizarBotonIngComida();
  });
  fc.ing.addEventListener('input', () => { ingAuto = false; actualizarBotonIngComida(); });
  $('#dc-habituales').addEventListener('click', e => {
    const b = e.target.closest('[data-plato]');
    const p = b && S.platos[b.dataset.plato];
    if (p) { guardarComida({ plato: p.nombre, ing: p.ing || '' }); toast(p.nombre); }
  });
  $('#dc-rapidos').addEventListener('click', e => {
    const b = e.target.closest('[data-tipo]');
    if (b) guardarComida({ plato: ETIQUETAS[b.dataset.tipo].txt, tipo: b.dataset.tipo });
  });
  $('#dc-quitar').addEventListener('click', quitarComida);
  $('#dc-a-compra').addEventListener('click', () => {
    const r = anadirCompra(limpiarIng(fc.ing.value), { silencioso: true, saltarCarro: true });
    toast(r.nuevos ? `${r.nuevos} añadido${r.nuevos === 1 ? '' : 's'} a la compra` : 'Ya estaban en la lista');
  });

  // Formulario de tarea
  const ft = $('#form-tarea');
  ft.addEventListener('submit', guardarTarea);
  ft.titulo.addEventListener('input', pintarCatalogoForm);
  ft.min.addEventListener('input', actualizarReparto);
  ft.addEventListener('change', e => { if (e.target.name === 'resp') actualizarReparto(); });
  $('#dt-cat-lista').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]');
    if (b) elegirDelCatalogo(b.dataset.cat);
  });
  $('#dt-min-rapidos').addEventListener('click', e => {
    const b = e.target.closest('[data-min]');
    if (b) { ft.min.value = b.dataset.min; actualizarReparto(); }
  });
  $('#dt-dias').closest('fieldset').addEventListener('click', e => {
    const b = e.target.closest('[data-rapido]');
    if (!b) return;
    marcarDias(b.dataset.rapido === 'lv' ? [0, 1, 2, 3, 4] : b.dataset.rapido === 'fin' ? [5, 6] : [0, 1, 2, 3, 4, 5, 6]);
  });

  // Duplicar / eliminar
  $('#dd-dias').addEventListener('click', e => {
    const b = e.target.closest('[data-d]');
    if (b) duplicar(+b.dataset.d);
  });
  $('#de-uno').addEventListener('click', () => borrar(false));
  $('#de-todos').addEventListener('click', () => borrar(true));

  // Persona e historial
  $('#dp-lista').addEventListener('click', e => {
    const b = e.target.closest('[data-nombre]');
    if (b) elegirPersona(b.dataset.nombre);
  });
  $('#dp-form').addEventListener('submit', e => {
    e.preventDefault();
    const n = anadirMiembro(e.target.nombre.value);
    e.target.reset();
    if (n) elegirPersona(n);
  });
  $('#dlg-historial').addEventListener('close', () => { dejarHistorial && dejarHistorial(); dejarHistorial = null; });
  $$('dialog').forEach(d => {
    d.addEventListener('click', e => { if (e.target === d && !d.dataset.obligatorio) d.close(); });
    d.addEventListener('cancel', e => { if (d.dataset.obligatorio) e.preventDefault(); });
    $$('[data-cerrar]', d).forEach(b => b.addEventListener('click', () => d.close()));
  });

  // Ajustes
  $('#aj-nombre').addEventListener('change', e => {
    const v = e.target.value.trim();
    if (v) S.store.actualizar({ 'meta/nombre': v });
  });
  $('#aj-form-persona').addEventListener('submit', e => {
    e.preventDefault();
    anadirMiembro(e.target.nombre.value);
    e.target.reset();
  });
  $('#aj-personas').addEventListener('click', e => {
    const b = e.target.closest('[data-borrar]');
    if (b) quitarMiembro(b.dataset.borrar);
  });
  $('#aj-catalogo').addEventListener('click', e => {
    const b = e.target.closest('[data-quitar-cat]');
    if (b) S.store.actualizar({ ['catalogo/' + b.dataset.quitarCat]: null });
  });
  $('#aj-semana').addEventListener('click', nuevaSemana);
  $('#aj-recetario').addEventListener('click', e => {
    const b = e.target.closest('[data-quitar-plato]');
    if (b) S.store.actualizar({ ['platos/' + b.dataset.quitarPlato]: null });
  });
  $('#aj-cargar-platos').addEventListener('click', () => {
    S.store.actualizar({ ...platosIniciales(), 'meta/platosInicial': true });
    toast('Platos cargados');
  });
  $('#aj-compartir').addEventListener('click', compartir);
  $('#aj-margen').addEventListener('change', e => {
    LS.set('casa.margen', e.target.checked ? '1' : '0');
    document.documentElement.classList.toggle('margen-barras', e.target.checked);
  });
  $('#aj-cargar').addEventListener('click', () => {
    S.store.actualizar({ ...catalogoInicial(S.store), 'meta/catalogoInicial': true });
    toast('Catálogo cargado');
  });
  $('#aj-salir').addEventListener('click', () => {
    if (confirm('Saldrás de la casa en este móvil (los datos no se borran). Para volver necesitarás el código. ¿Continuar?')) salir();
  });

  // Al volver a la app (p. ej. al día siguiente), saltar al día de hoy si ha cambiado la fecha
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !S.store) return;
    const h = hoyIdx();
    if (h !== S.hoy) { S.hoy = h; S.dia = h; S.abierta = null; }
    const sa = semanaActual();
    if (S.semanaHoy && S.semanaHoy !== sa && S.semana === S.semanaHoy) S.semana = sa;
    S.semanaHoy = sa;
    pintarTareas(); pintarComidas();
  });
}

iniciar();
