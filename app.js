'use strict';
/* =============================================================
   CASA · Tareas compartidas en tiempo real
   -------------------------------------------------------------
   1. Utilidades
   2. Almacenamiento: Firebase (real) o modo demo (este navegador)
   3. Estado y arranque
   4. Pantalla del código (PIN)
   5. Vistas: Tareas · Compra · Planning · Ajustes
   6. Diálogos: tarea, persona, reiniciar, historial
   Para añadir una sección nueva (Fase 2): crea su <section
   data-vista="..."> en index.html, un botón en la <nav> y una
   entrada en VISTAS (más abajo). Sus datos irán en casas/<casa>/<seccion>.
   ============================================================= */

const VERSION = '1.0.0';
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

const FRECUENCIAS = {
  diaria:    { nombre: 'Diaria',      plural: 'Diarias',      dias: 1 },
  cada2:     { nombre: 'Cada 2 días', plural: 'Cada 2 días',  dias: 2 },
  semanal:   { nombre: 'Semanal',     plural: 'Semanales',    dias: 7 },
  quincenal: { nombre: 'Quincenal',   plural: 'Quincenales',  dias: 14 },
  mensual:   { nombre: 'Mensual',     plural: 'Mensuales',    dias: 30 },
  puntual:   { nombre: 'Puntual',     plural: 'Puntuales',    dias: null },
};
const ORDEN_FREQ = Object.keys(FRECUENCIAS);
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

// ¿Una tarea hecha vuelve a tocar según su frecuencia?
function toca(t) {
  if (!t.hecha || !t.ultimaEn) return false;
  const f = FRECUENCIAS[t.frecuencia];
  return !!(f && f.dias) && diasDesde(t.ultimaEn) >= f.dias;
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
const S = {
  db: null,            // conexión Firebase (null = modo demo)
  store: null,
  meta: {}, miembros: {}, tareas: {},
  miembrosCargados: false,
  tareasCargadas: false,
  persona: LS.get('casa.persona') || '',
  filtro: 'Todas',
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
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
  }
}

function entrar(clave) {
  S.store = abrirStore(clave);
  LS.set('casa.clave', clave);
  $('#pantalla-pin').hidden = true;
  $('#pantalla-app').hidden = false;

  S.subs.push(S.store.escuchar('meta', v => { S.meta = v || {}; pintarCabecera(); pintarAjustes(); }));
  S.subs.push(S.store.escuchar('miembros', v => {
    S.miembros = v || {}; S.miembrosCargados = true;
    pintarCabecera(); pintarAjustes(); pintarPersonas();
    comprobarPersona();
  }));
  S.subs.push(S.store.escuchar('tareas', v => { S.tareas = v || {}; S.tareasCargadas = true; pintarTareas(); pintarAjustes(); }));
  S.store.conexion(c => { S.conectado = c; pintarCabecera(); });

  irA(location.hash.slice(1));
}

function salir() {
  S.subs.forEach(f => f());
  LS.del('casa.clave');
  LS.del('casa.persona');
  location.hash = '';
  location.reload();
}

const nombresMiembros = () => Object.values(S.miembros).map(m => m.nombre).filter(Boolean)
  .sort((a, b) => a.localeCompare(b, 'es'));

function comprobarPersona() {
  if (!S.miembrosCargados) return;
  if (!S.persona || !nombresMiembros().includes(S.persona)) {
    if (S.persona) { S.persona = ''; LS.del('casa.persona'); pintarCabecera(); }
    abrirPersona(true);
  }
}

function pintarCabecera() {
  $('#nombre-casa').textContent = S.meta.nombre || 'Casa';
  $('#persona-actual').textContent = S.persona || '¿Quién eres?';
  const s = $('#sync');
  if (!S.db) { s.className = 'sync'; s.textContent = 'modo demo'; }
  else if (S.conectado) { s.className = 'sync on'; s.textContent = 'en línea'; }
  else { s.className = 'sync off'; s.textContent = 'sin conexión'; }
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
      ? 'Firebase ha denegado el acceso. Revisa que hayas pegado las reglas (paso 4 de la guía).'
      : 'No se pudo comprobar el código. ¿Tienes conexión a internet?';
  } finally {
    boton.disabled = false; boton.textContent = 'Entrar';
  }
}

async function crearCasa(e) {
  e.preventDefault();
  const f = e.target;
  const store = abrirStore(claveNueva);
  const t0 = ahora();
  const cambios = { meta: { nombre: f.nombre.value.trim() || 'Nuestra casa', creada: t0 } };
  if (f.semilla.checked) Object.assign(cambios, cambiosTareasIniciales(store));
  await store.actualizar(cambios);
  entrar(claveNueva);
}

function cambiosTareasIniciales(store) {
  const c = {};
  (window.TAREAS_INICIALES || []).forEach((t, i) => {
    c['tareas/' + store.clave()] = {
      titulo: t.titulo, zona: t.zona || 'General', frecuencia: FRECUENCIAS[t.frecuencia] ? t.frecuencia : 'semanal',
      nota: t.nota || '', hecha: false, creada: ahora() + i,
    };
  });
  return c;
}

/* ---------- 5. Vistas ---------- */
const VISTAS = {
  tareas:   { titulo: 'Tareas',   pintar: () => pintarTareas() },
  compra:   { titulo: 'Compra' },     // Fase 2
  planning: { titulo: 'Planning' },   // Fase 2
  ajustes:  { titulo: 'Ajustes',  pintar: () => pintarAjustes() },
};

function irA(vista) {
  if (!VISTAS[vista]) vista = 'tareas';
  S.vista = vista;
  $$('.vista').forEach(s => { s.hidden = s.dataset.vista !== vista; });
  $$('.nav button').forEach(b => b.setAttribute('aria-current', b.dataset.vista === vista ? 'page' : 'false'));
  $('#fab').hidden = vista !== 'tareas';
  $('#titulo').textContent = VISTAS[vista].titulo;
  VISTAS[vista].pintar && VISTAS[vista].pintar();
  window.scrollTo(0, 0);
}

/* ----- Tareas ----- */
const listaTareas = () => Object.entries(S.tareas).map(([id, t]) => ({ id, ...t })).filter(t => t.titulo);

function ordenPendientes(a, b) {
  const fa = ORDEN_FREQ.indexOf(a.frecuencia), fb = ORDEN_FREQ.indexOf(b.frecuencia);
  return (fa - fb) || a.titulo.localeCompare(b.titulo, 'es');
}

function htmlTarea(t) {
  const f = FRECUENCIAS[t.frecuencia];
  const partes = [`<span class="zona" style="--c:${esc(colorZona(t.zona))}">${esc(t.zona || 'General')}</span>`];
  if (f) partes.push(`<span>${f.nombre}</span>`);
  if (t.hecha) {
    partes.push(`<span>✓ ${esc(t.ultimaPor || '')} · ${cuando(t.ultimaEn)}</span>`);
    if (toca(t)) partes.push('<span class="badge">Toca</span>');
  } else if (t.ultimaEn) {
    partes.push(`<span>Última: ${esc(t.ultimaPor || '')}, ${cuando(t.ultimaEn)}</span>`);
  }
  return `<li class="tarea${t.hecha ? ' hecha' : ''}" data-id="${esc(t.id)}">
    <button class="tick" type="button" aria-label="${t.hecha ? 'Desmarcar' : 'Marcar como hecha'}: ${esc(t.titulo)}">
      <span><svg><use href="#i-check"/></svg></span></button>
    <button class="tarea-info" type="button">
      <span class="tarea-titulo">${esc(t.titulo)}</span>
      <span class="tarea-meta">${partes.join('')}</span>
    </button></li>`;
}

function pintarTareas() {
  if (!S.store) return;
  const todas = listaTareas();
  const visibles = S.filtro === 'Todas' ? todas : todas.filter(t => (t.zona || 'General') === S.filtro);
  const pendientes = visibles.filter(t => !t.hecha).sort(ordenPendientes);
  const hechas = visibles.filter(t => t.hecha).sort((a, b) => (b.ultimaEn || 0) - (a.ultimaEn || 0));

  // Filtros: "Todas" + zonas con tareas (y cuántas faltan)
  const zonasUsadas = [...new Set(todas.map(t => t.zona || 'General'))];
  const orden = ZONAS.map(z => z.nombre);
  zonasUsadas.sort((a, b) => ((orden.indexOf(a) + 1 || 99) - (orden.indexOf(b) + 1 || 99)) || a.localeCompare(b, 'es'));
  if (S.filtro !== 'Todas' && !zonasUsadas.includes(S.filtro)) S.filtro = 'Todas';
  const pend = z => todas.filter(t => !t.hecha && (z === 'Todas' || (t.zona || 'General') === z)).length;
  $('#filtros').innerHTML = ['Todas', ...zonasUsadas].map(z =>
    `<button class="filtro" role="tab" type="button" data-zona="${esc(z)}" aria-selected="${z === S.filtro}">${esc(z)}<b>${pend(z) || ''}</b></button>`
  ).join('');

  // Progreso
  $('#prog-txt').textContent = visibles.length ? `${hechas.length} de ${visibles.length} hechas` : '';
  $('#prog-bar').style.width = visibles.length ? (hechas.length / visibles.length * 100) + '%' : '0';

  // Aviso: tareas hechas que vuelven a tocar
  const tocan = todas.filter(toca);
  $('#aviso-toca').hidden = !tocan.length;
  $('#aviso-toca-txt').textContent = tocan.length === 1 ? '1 tarea vuelve a tocar' : `${tocan.length} tareas vuelven a tocar`;

  $('#lista-pendientes').innerHTML = pendientes.map(htmlTarea).join('');
  $('#lista-hechas').innerHTML = hechas.map(htmlTarea).join('');
  $('#bloque-hechas').hidden = !hechas.length;
  $('#hechas-titulo').textContent = `Hechas (${hechas.length})`;

  const vacio = $('#vacio');
  vacio.hidden = pendientes.length > 0;
  vacio.textContent = !S.tareasCargadas ? 'Cargando…'
    : !visibles.length ? 'No hay tareas aquí. Pulsa + para añadir una.' : '¡Todo hecho! 🎉';
}

function marcar(id) {
  const t = S.tareas[id];
  if (!t) return;
  if (!S.persona) { abrirPersona(true, () => marcar(id)); return; }
  const p = `tareas/${id}/`;
  const t0 = ahora();
  if (!t.hecha) {
    const logId = S.store.clave();
    S.store.actualizar({
      [p + 'hecha']: true,
      [p + 'ultimaPor']: S.persona, [p + 'ultimaEn']: t0,
      [p + 'prevPor']: t.ultimaPor ?? null, [p + 'prevEn']: t.ultimaEn ?? null,
      [p + 'logId']: logId,
      ['historial/' + logId]: { tareaId: id, titulo: t.titulo, zona: t.zona || '', por: S.persona, en: t0 },
    });
    vibrar();
  } else {
    // Desmarcar. Si se marcó hace menos de 1 hora, se entiende como "me he equivocado" y se borra del historial.
    const cambios = { [p + 'hecha']: false, [p + 'logId']: null };
    if (t.ultimaEn && t0 - t.ultimaEn < 3600e3) {
      cambios[p + 'ultimaPor'] = t.prevPor ?? null;
      cambios[p + 'ultimaEn'] = t.prevEn ?? null;
      if (t.logId) cambios['historial/' + t.logId] = null;
    }
    S.store.actualizar(cambios);
  }
}

function desmarcar(lista) {
  if (!lista.length) return;
  const c = {};
  lista.forEach(t => { c[`tareas/${t.id}/hecha`] = false; c[`tareas/${t.id}/logId`] = null; });
  S.store.actualizar(c);
  toast(lista.length === 1 ? '1 tarea desmarcada' : `${lista.length} tareas desmarcadas`);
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
  $('#aj-cargar').hidden = listaTareas().length > 0;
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

/* ---------- 6. Diálogos ---------- */
function abrir(id) {
  const d = $(id);
  if (!d.open) d.showModal();
  return d;
}

/* ----- Tarea (crear / editar) ----- */
let tareaEditando = null;

function abrirTarea(id) {
  tareaEditando = id || null;
  const t = id ? S.tareas[id] : null;
  const f = $('#form-tarea');
  f.reset();
  $('#dt-titulo').textContent = t ? 'Editar tarea' : 'Nueva tarea';
  f.titulo.value = t ? t.titulo : '';
  f.nota.value = t ? (t.nota || '') : '';
  const zonaSel = t ? (t.zona || 'General') : (S.filtro !== 'Todas' ? S.filtro : (ZONAS[0] || {}).nombre || 'General');
  const zonas = ZONAS.map(z => z.nombre);
  if (!zonas.includes(zonaSel)) zonas.push(zonaSel);
  $('#dt-zonas').innerHTML = zonas.map(z =>
    `<label><input type="radio" name="zona" value="${esc(z)}" ${z === zonaSel ? 'checked' : ''}><span><i class="zona" style="--c:${esc(colorZona(z))}"></i>${esc(z)}</span></label>`).join('');
  const freqSel = t ? t.frecuencia : 'semanal';
  $('#dt-freq').innerHTML = ORDEN_FREQ.map(k =>
    `<label><input type="radio" name="frecuencia" value="${k}" ${k === freqSel ? 'checked' : ''}><span>${FRECUENCIAS[k].nombre}</span></label>`).join('');
  $('#dt-eliminar').hidden = !t;
  $('#dt-info').textContent = t && t.ultimaEn ? `Última vez: ${t.ultimaPor || '—'}, ${cuando(t.ultimaEn)}` : '';
  abrir('#dlg-tarea');
  if (!t) setTimeout(() => f.titulo.focus(), 60);
}

function guardarTarea(e) {
  e.preventDefault();
  const f = e.target;
  const titulo = f.titulo.value.trim();
  if (!titulo) { f.titulo.focus(); toast('Escribe el nombre de la tarea'); return; }
  const datos = {
    titulo,
    zona: (f.querySelector('input[name=zona]:checked') || {}).value || 'General',
    frecuencia: (f.querySelector('input[name=frecuencia]:checked') || {}).value || 'semanal',
    nota: f.nota.value.trim(),
  };
  if (tareaEditando && S.tareas[tareaEditando]) {
    const p = `tareas/${tareaEditando}/`;
    S.store.actualizar(Object.fromEntries(Object.entries(datos).map(([k, v]) => [p + k, v])));
  } else {
    S.store.actualizar({ ['tareas/' + S.store.clave()]: { ...datos, hecha: false, creada: ahora() } });
    toast('Tarea añadida');
  }
  $('#dlg-tarea').close();
}

function eliminarTarea() {
  const t = S.tareas[tareaEditando];
  if (!t || !confirm(`¿Eliminar "${t.titulo}"?`)) return;
  S.store.actualizar({ ['tareas/' + tareaEditando]: null });
  $('#dlg-tarea').close();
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
  pintarCabecera(); pintarAjustes();
  const f = trasElegirPersona; trasElegirPersona = null;
  if (f) f();
}

/* ----- Reiniciar ----- */
function abrirReiniciar() {
  const hechas = listaTareas().filter(t => t.hecha);
  const tocan = hechas.filter(toca);
  const grupos = ORDEN_FREQ.map(k => ({ k, n: FRECUENCIAS[k].plural, l: hechas.filter(t => t.frecuencia === k) }))
    .filter(g => g.l.length);
  const opciones = [
    { id: 'toca', txt: 'Las que ya vuelven a tocar', l: tocan, clase: 'destacada' },
    ...grupos.map(g => ({ id: g.k, txt: g.n, l: g.l })),
    { id: 'todas', txt: 'Todas las hechas', l: hechas },
  ];
  abrirReiniciar.opciones = opciones;
  $('#dr-opciones').innerHTML = opciones.map(o =>
    `<button type="button" class="${o.clase || ''}" data-op="${o.id}" ${o.l.length ? '' : 'disabled'}>${esc(o.txt)}<small>${o.l.length}</small></button>`).join('');
  abrir('#dlg-reiniciar');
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
  // Resumen de los últimos 7 días por persona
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

  // Lista de tareas
  $('#filtros').addEventListener('click', e => {
    const b = e.target.closest('[data-zona]');
    if (b) { S.filtro = b.dataset.zona; pintarTareas(); }
  });
  const clicLista = e => {
    const li = e.target.closest('.tarea');
    if (!li) return;
    if (e.target.closest('.tick')) marcar(li.dataset.id);
    else if (e.target.closest('.tarea-info')) abrirTarea(li.dataset.id);
  };
  $('#lista-pendientes').addEventListener('click', clicLista);
  $('#lista-hechas').addEventListener('click', clicLista);
  $('#fab').addEventListener('click', () => abrirTarea(null));
  $('#btn-reiniciar').addEventListener('click', abrirReiniciar);
  $('#btn-historial').addEventListener('click', abrirHistorial);
  $('#aviso-toca-btn').addEventListener('click', () => desmarcar(listaTareas().filter(toca)));
  $('#btn-persona').addEventListener('click', () => abrirPersona(false));

  // Diálogos
  $('#form-tarea').addEventListener('submit', guardarTarea);
  $('#dt-eliminar').addEventListener('click', eliminarTarea);
  $('#dr-opciones').addEventListener('click', e => {
    const b = e.target.closest('[data-op]');
    if (!b) return;
    const op = (abrirReiniciar.opciones || []).find(o => o.id === b.dataset.op);
    if (op) desmarcar(op.l);
    $('#dlg-reiniciar').close();
  });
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
    // Tocar fuera de la hoja la cierra (salvo que sea obligatorio elegir persona)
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
  $('#aj-compartir').addEventListener('click', compartir);
  $('#aj-cargar').addEventListener('click', () => {
    S.store.actualizar(cambiosTareasIniciales(S.store));
    toast('Tareas cargadas');
    location.hash = 'tareas';
  });
  $('#aj-salir').addEventListener('click', () => {
    if (confirm('Saldrás de la casa en este móvil (los datos no se borran). Para volver necesitarás el código. ¿Continuar?')) salir();
  });

  // Al volver a la app (p. ej. al día siguiente), refrescar "hoy/ayer" y lo que vuelve a tocar
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.store) pintarTareas(); });
}

iniciar();
