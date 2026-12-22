/* ÉBANO · App — etapa 1: pedidos, producción y entregas.
   Los datos viven en la planilla "ÉBANO - Control de gastos". La app los lee y escribe con el Apps Script
   (Codigo-planilla-EBANO.gs). En el celu queda una copia para abrir sin señal.
   Fechas en formato AAAA-MM-DD. */
'use strict';

/* ============ Utilidades ============ */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const hoy = () => iso(new Date());
const addDias = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const diasEntre = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const esFecha = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const DIAS_C = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const DIAS_L = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const fCorta = s => esFecha(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '';
const fDia = s => esFecha(s) ? `${DIAS_C[parse(s).getDay()]} ${fCorta(s)}` : 'Sin fecha';
const fRel = s => { if (!esFecha(s)) return 'Sin fecha'; const d = diasEntre(hoy(), s); return d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : d === -1 ? 'Ayer' : cap(fDia(s)); };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const plata = n => (n < 0 ? '−' : '') + '$' + Math.round(Math.abs(n)).toLocaleString('es-AR');
const numero = v => { if (typeof v === 'number') return v; const s = String(v ?? '').trim().replace(/\$|\s/g, ''); if (!s) return 0; return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : (s.split('.').length > 2 || /\.\d{3}$/.test(s) ? s.replace(/\./g, '') : s)) || 0; };
const bloqueTxt = b => String(b || '').replace(/\s*hs$/i, ' h');
const leerLS = (k, def) => { try { const t = localStorage.getItem(k); return t ? JSON.parse(t) : def; } catch (e) { return def; } };
const guardarLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const sinDomingo = s => parse(s).getDay() === 0 ? addDias(s, -1) : s;

/* ============ Datos fijos del negocio ============ */
// Los pedidos con entrega anterior a este día se toman como entregados (son de antes de la app).
const INICIO_APP = '2026-12-18';
const BLOQUES = ['10 a 11hs', '11 a 12hs', '12 a 13hs', '13 a 14hs', '14 a 15hs', '15 a 16hs', '16 a 17hs'];
const MODOS = [['Retira en persona', 'Retira'], ['Manda transporte', 'Transporte'], ['Envío yo', 'Envío']];
const MODO_CORTO = { 'Retira en persona': 'Retira', 'Manda transporte': 'Manda transporte', 'Envío yo': 'Envío' };
const PRECIO_COMERCIO = { 10: 11900, 20: 38000 }; // D-049
const SABORES = {
  'clasica citrica': ['Clásica cítrica', '#F2C230'],
  'avellanas': ['Avellanas', '#8A9A3B'],
  'mani': ['Maní', '#C8403A'],
  'chocolate y naranja': ['Chocolate y naranja', '#E8742C'],
  'cafe': ['Café', '#6A3F28'],
  'especial navidad': ['Navidad', '#C79A2E'],
  'golden milk': ['Golden Milk', '#C79A2E'],
  'caja surtida': ['Caja surtida', '#667f99']
};
const sab = s => { const k = String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); const x = SABORES[k]; return x ? { n: x[0], c: x[1] } : { n: s, c: '#667f99' }; };
/* Tarta de Navidad: cualquier sabor con la decoración navideña (D-076). En la planilla va en la columna «Especial Navidad»,
   que tiene el precio con decoración; el sabor de cada una queda en la pestaña App (dato «sabores navidad»). */
const NAV_SABORES = ['Golden Milk', 'Clásica cítrica', 'Avellanas', 'Maní', 'Chocolate y naranja', 'Café'];
const NAV_PATRONES = [[/golden/, 'Golden Milk'], [/\bcafe\b/, 'Café'], [/avellana/, 'Avellanas'], [/chocolate/, 'Chocolate y naranja'], [/\bmani\b/, 'Maní'], [/citric|clasica/, 'Clásica cítrica']];
const esNav = h => !!(PROD[h] && PROD[h].tipo === 'tarta' && /navidad/i.test(PROD[h].sabor));
// Si la nota nombra un solo sabor, ese (para pedidos cargados antes de poder elegir el sabor).
function saborEnNota(nota) {
  const k = String(nota || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const hay = NAV_PATRONES.filter(([re]) => re.test(k)).map(x => x[1]);
  return hay.length === 1 ? hay[0] : null;
}
function leerNav(txt) { try { const o = JSON.parse(txt || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
// "Café" o "Golden Milk ×1 · Café ×2"
function navTxt(p, h) {
  const o = (p.navSab || {})[h]; if (!o) return '';
  const l = Object.entries(o).filter(x => x[1] > 0);
  return l.length === 1 ? l[0][0] : l.map(([s, n]) => `${s} ×${n}`).join(' · ');
}
const PASOS = [
  { id: 'empaque', t: 'Empaque', cuando: 'A la mañana', d: 'Montaje en la caja' },
  { id: 'relleno', t: 'Relleno', cuando: 'A la mañana', d: 'Después, a la heladera' },
  { id: 'horno', t: 'Horno', cuando: 'A la tarde', d: '' },
  { id: 'base', t: 'Tanda de bases', cuando: 'Cuando puedas', d: '' }
];

/* ============ Estado ============ */
const K_CONF = 'ebano-conf', K_DATOS = 'ebano-datos', K_COLA = 'ebano-cola';
let CONF = leerLS(K_CONF, {});
let D = leerLS(K_DATOS, null);
let COLA = leerLS(K_COLA, []); // cambios chicos (pasos, entregado...) que todavía no llegaron a la planilla
let PROD = {};
const UI = { tab: 'inicio', dia: hoy(), filtro: 'proximos', buscar: '', sheet: null, mes: hoy().slice(0, 7) };
// Las mismas opciones que el formulario de gastos y la pestaña Resumen.
const CATEGORIAS = ['Materia prima', 'Packaging', 'Equipamiento y utensilios', 'Combustible y envíos', 'Marketing y redes', 'Servicios y suscripciones', 'Otros'];
const MEDIOS_GASTO = ['Efectivo', 'Transferencia', 'Tarjeta', 'MercadoPago'];
const COMPROBANTES = ['Sin comprobante', 'Ticket', 'Factura'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const sumarMes = (k, n) => { let [y, m] = k.split('-').map(Number); m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return `${y}-${pad(m)}`; };
const nombreMes = k => MESES[Number(k.slice(5, 7)) - 1];
let NP = null; // pedido nuevo en curso

// Pasa cualquier fecha que mande la planilla (AAAA-MM-DD, DD/MM/AAAA, ISO o texto de fecha) a AAAA-MM-DD.
function normFecha(s) {
  if (s == null || s === '') return '';
  s = String(s).trim();
  if (esFecha(s)) return s;
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  const d = new Date(s.replace(/\s*\(.*\)\s*$/, ''));
  if (!isNaN(d)) return iso(d);
  m = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  return m ? m[1] : '';
}
function indexar() {
  PROD = {}; for (const p of (D && D.productos) || []) PROD[p.h] = p;
  // Golden Milk sin decoración: no tiene columna en la planilla. Se guarda en la de Clásica cítrica del mismo tamaño
  // (mismo precio) y la pestaña App anota cuántas de esas son Golden Milk (dato «golden milk»).
  for (const p of Object.values(PROD)) {
    if (p.tipo !== 'tarta' || sab(p.sabor).n !== 'Clásica cítrica') continue;
    const v = `Tartas de ${p.tam}cm [Golden Milk]`; if (PROD[v]) continue;
    PROD[v] = { h: v, tipo: 'tarta', tam: p.tam, sabor: 'Golden Milk', base: p.h };
    if (D.precios && typeof D.precios[p.h] === 'number') D.precios[v] = D.precios[p.h];
  }
  for (const p of (D && D.pedidos) || []) { p.retiro = normFecha(p.retiro); p.fechaPedido = normFecha(p.fechaPedido); }
  for (const c of (D && D.cobros) || []) c.fecha = normFecha(c.fecha);
  for (const g of (D && D.gastos) || []) { g.fecha = normFecha(g.fecha); g.cuotas = Math.max(1, Math.round(Number(g.cuotas) || 1)); }
}
indexar();

const nombreItem = h => { const p = PROD[h]; if (!p) return h; const s = sab(p.sabor); return p.tipo === 'tarta' ? `${s.n} ${p.tam}` : (s.n === 'Caja surtida' ? 'Caja surtida' : `Porción ${s.n}`); };
const colorItem = h => { const p = PROD[h]; return p ? sab(p.sabor).c : '#667f99'; };

// Separa las Golden Milk sin decoración de las cítricas de la planilla.
function separarGolden(items, golden) {
  return items.flatMap(i => {
    const v = Object.values(PROD).find(x => x.base === i.h), q = v ? Math.min(i.n, Number(golden[v.h]) || 0) : 0;
    return q > 0 ? [{ h: i.h, n: i.n - q }, { h: v.h, n: q }].filter(x => x.n > 0) : [i];
  });
}
// Al revés, para guardar: junta las Golden Milk en la columna de la cítrica.
function juntarGolden(items) {
  const out = {}, golden = {};
  for (const i of items) { const b = PROD[i.h] && PROD[i.h].base; if (b) golden[i.h] = i.n; out[b || i.h] = (out[b || i.h] || 0) + i.n; }
  return { items: Object.entries(out).map(([h, n]) => ({ h, n })), golden };
}
function modelo() {
  if (!D) return [];
  const A = {};
  for (const x of D.app || []) A[x.pedido + '|' + x.dato] = x.valor;
  for (const x of COLA) A[x.pedido + '|' + x.dato] = x.valor;
  const cob = {};
  for (const c of D.cobros || []) (cob[c.num] = cob[c.num] || []).push(c);
  return (D.pedidos || []).map(p => {
    const g = k => A[p.num + '|' + k] || '';
    const cobros = cob[p.num] || [];
    const cobradoTot = p.cobrado + cobros.reduce((a, c) => a + c.monto, 0);
    const marca = g('entregado');
    const entregado = marca === 'no' ? '' : marca || (esFecha(p.retiro) && p.retiro < INICIO_APP ? p.retiro : '');
    return Object.assign({}, p, {
      items: separarGolden(p.items, leerNav(g('golden milk'))),
      g, cobros, cobradoTot,
      saldo: p.tipo === 'Venta' ? Math.max(0, p.total - cobradoTot) : 0,
      tel: g('tel'), envio: Number(g('envio')) || 0, cancelado: g('cancelado'), entregado,
      cambios: g('cambios de fecha'), navSab: leerNav(g('sabores navidad'))
    });
  });
}
const activos = M => M.filter(p => !p.cancelado);
const porBloque = (a, b) => (a.retiro + a.bloque).localeCompare(b.retiro + b.bloque) || a.num - b.num;
const tartasDe = p => p.items.filter(i => PROD[i.h] && PROD[i.h].tipo === 'tarta').reduce((a, i) => a + i.n, 0);

function diaPlan(p, it, paso) {
  const ent = sinDomingo(p.retiro);
  if (paso === 'empaque') return ent;
  const ant = sinDomingo(addDias(p.retiro, -1));
  if (paso === 'relleno' || paso === 'horno') return ant;
  const mov = p.g('base:' + (it.clave || it.h)) || p.g('base:' + it.h);
  return esFecha(mov) ? mov : sinDomingo(addDias(ant, -1));
}
// Cada tarta por separado, para tacharlas de a una. «clave» es el nombre con el que se guarda su avance en la pestaña App.
// La primera usa el nombre de siempre, así lo que ya estaba tachado sigue tachado.
function unidades(p, it) {
  const nav = esNav(it.h) ? Object.entries(p.navSab[it.h] || {}).filter(x => x[1] > 0) : [];
  const conSabor = nav.length && nav.reduce((a, x) => a + x[1], 0) === it.n;
  const grupos = conSabor ? nav : [['', it.n]], out = [];
  for (const [sabor, n] of grupos) for (let k = 1; k <= n; k++) {
    const clave = it.n === 1 || (!sabor && k === 1) ? it.h : `${it.h}#${sabor ? sabor + '#' : ''}${k}`;
    out.push({ h: it.h, n: 1, sabor, k, de: n, clave, primera: !out.length });
  }
  return out;
}
// Fecha en que se tachó, o '' si falta. «no» = destachada a mano.
function hechoDe(p, paso, u) {
  const v = p.g(`paso:${paso}:${u.clave}`) || (u.primera ? p.g(`paso:${paso}:${u.h}`) : '');
  return v === 'no' ? '' : v;
}
// Todas las tareas de cocina de los pedidos pendientes. dia = en qué día se muestran.
function tareas(M) {
  const out = [], h = hoy();
  for (const p of M) {
    if (p.cancelado || p.entregado || !esFecha(p.retiro)) continue;
    for (const it of p.items.flatMap(i => unidades(p, i))) {
      const pr = PROD[it.h];
      if (!pr || pr.tipo !== 'tarta') continue;
      for (const ps of PASOS) {
        const plan = diaPlan(p, it, ps.id);
        const hecho = hechoDe(p, ps.id, it);
        const dia = hecho ? (esFecha(hecho) && hecho > plan ? hecho : plan) : (plan < h ? h : plan);
        out.push({ p, it, paso: ps.id, plan, dia, hecho: !!hecho, atrasado: !hecho && plan < h });
      }
    }
  }
  return out;
}

/* ============ Conexión con la planilla ============ */
let ocupado = false, otraVez = false, timer;
function estado(t) { const el = $('#estado'); if (el) el.textContent = t; }
function msgError(e) {
  const m = e && e.message;
  if (m === 'clave') return 'La clave no coincide con la de la planilla.';
  if (m === 'sin-clave') return 'Falta la CLAVE en el Apps Script de la planilla.';
  if (m === 'sin-url') return 'Falta conectar la planilla (engranaje de arriba).';
  if (!navigator.onLine || (e instanceof TypeError)) return 'Sin conexión.';
  return 'Error de la planilla: ' + m;
}
async function llamar(accion, extra = {}) {
  if (!CONF.url) throw new Error('sin-url');
  const r = await fetch(CONF.url, { method: 'POST', body: JSON.stringify(Object.assign({ accion, clave: CONF.clave }, extra)) });
  const j = await r.json();
  if (j.error) throw new Error(j.error === 'servidor' ? (j.detalle || 'servidor') : j.error);
  return j;
}
function aplicar(d) {
  if (!d) return;
  D = d; guardarLS(K_DATOS, D); indexar();
  const a = document.activeElement;
  if (a && /INPUT|TEXTAREA/.test(a.tagName)) return; // no cortar lo que se está escribiendo
  render();
}
async function sincronizar() {
  if (!CONF.url) return;
  if (ocupado) { otraVez = true; return; }
  ocupado = true; estado('Actualizando…'); $('[data-act="refrescar"]').classList.add('girando');
  try {
    const enviados = COLA.slice();
    const j = enviados.length ? await llamar('datos', { datos: enviados }) : await llamar('leer');
    COLA = COLA.slice(enviados.length); guardarLS(K_COLA, COLA);
    aplicar(j.datos);
    estado(COLA.length ? 'Cambios por subir' : '');
  } catch (e) {
    estado(COLA.length ? 'Cambios por subir · ' + msgError(e) : msgError(e));
  } finally {
    ocupado = false; $('[data-act="refrescar"]').classList.remove('girando');
    if (otraVez) { otraVez = false; sincronizar(); }
  }
}
// Cambio chico: se ve al instante y se sube a la planilla apenas se pueda.
// Deja un solo cambio por dato (el último): tachar y destachar antes de que suba manda solo lo final.
function compactarCola() {
  const visto = new Set(), out = [];
  for (let i = COLA.length - 1; i >= 0; i--) { const k = COLA[i].pedido + '|' + COLA[i].dato; if (!visto.has(k)) { visto.add(k); out.unshift(COLA[i]); } }
  COLA = out; guardarLS(K_COLA, COLA);
}
function marcar(lista) {
  for (const x of lista) COLA.push({ pedido: String(x[0]), dato: x[1], valor: String(x[2] ?? '') });
  compactarCola(); render();
  clearTimeout(timer); timer = setTimeout(sincronizar, 700);
}
// Cambio que necesita la planilla (pedido nuevo, cobro, cambio de fecha): espera la respuesta.
async function enviar(accion, extra) {
  if (!CONF.url) { toast(msgError(new Error('sin-url'))); return null; }
  if (!navigator.onLine) { toast('Sin señal: probá de nuevo en un rato. No se guardó nada.'); return null; }
  const b = document.createElement('div'); b.className = 'bloqueo'; b.textContent = 'Guardando en la planilla…'; document.body.appendChild(b);
  try {
    if (COLA.length) { const enviados = COLA.slice(); await llamar('datos', { datos: enviados }); COLA = COLA.slice(enviados.length); guardarLS(K_COLA, COLA); }
    const j = await llamar(accion, extra);
    D = j.datos; guardarLS(K_DATOS, D); indexar();
    return j;
  } catch (e) { toast(msgError(e) + ' No se guardó.'); return null; }
  finally { b.remove(); }
}

let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('ver'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('ver'), 3800); }

/* ============ Piezas comunes ============ */
const ICONOS = {
  inicio: '<path d="M4 10.5 12 4l8 6.5V20h-5v-6H9v6H4z"/>',
  produccion: '<path d="M3 11h18a9 7 0 0 1-18 0z"/><path d="M9 7.5c0-1.4 1-2 1-3.5M14 7.5c0-1.4 1-2 1-3.5"/>',
  entregas: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
  pedidos: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  plata: '<path d="M4 20h16"/><path d="M7 16v-5M12 16V6M17 16v-8"/>'
};
const BAJA = '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', SUBE = '<path d="M12 15V4M7 9l5-5 5 5M5 20h14"/>';
const svg = (d, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const MAS = '<path d="M12 5v14M5 12h14"/>';
const X = '<path d="M6 6l12 12M18 6 6 18"/>';
const chipTarta = it => `<span class="tarta"><span class="dot" style="background:${colorItem(it.h)}"></span>${esc(nombreItem(it.h))}${it.n > 1 ? ' ×' + it.n : ''}</span>`;
function pillCobro(p) {
  if (p.cancelado) return '<span class="pill roj">Cancelado</span>';
  if (p.tipo === 'Regalo') return '<span class="pill">Regalo</span>';
  return p.saldo > 0 ? `<span class="pill amb">Debe ${plata(p.saldo)}</span>` : '<span class="pill ok">Pagado</span>';
}
const wa = tel => { let d = String(tel || '').replace(/\D/g, ''); if (!d) return ''; if (d.startsWith('0')) d = d.slice(1); if (!d.startsWith('54')) d = '549' + d; return 'https://wa.me/' + d; };

/* ============ Pantallas ============ */
function render() {
  const M = modelo();
  const main = $('#main'), y = window.scrollY;
  const v = { inicio: vInicio, produccion: vProduccion, calculo: vCalculo, entregas: vEntregas, pedidos: vPedidos, plata: vPlata, nuevo: vNuevo }[UI.tab] || vInicio;
  main.innerHTML = !D && UI.tab !== 'nuevo' ? vSinDatos() : v(M);
  $('#nav').innerHTML = UI.tab === 'nuevo' ? '' : `<div>${[['inicio', 'Inicio'], ['produccion', 'Producción'], ['entregas', 'Entregas'], ['pedidos', 'Pedidos'], ['plata', 'Plata']].map(([k, t]) =>
    `<button type="button" data-act="tab" data-v="${k}" class="${UI.tab === k || (k === 'produccion' && UI.tab === 'calculo') ? 'sel' : ''}" ${UI.tab === k ? 'aria-current="page"' : ''}><span>${svg(ICONOS[k])}</span>${t}</button>`).join('')}</div>`;
  $('#barra').innerHTML = UI.tab === 'nuevo' ? barraNuevo() : '';
  renderSheet(M);
  window.scrollTo(0, y);
}

function vSinDatos() {
  return `<div class="card"><h1 class="titulo">Hola, Marco</h1>
    <p class="bajada">${CONF.url ? 'Trayendo los pedidos de la planilla…' : 'Para empezar, conectá la app con la planilla de ÉBANO.'}</p>
    ${CONF.url ? '' : '<button type="button" class="btn pri" data-act="config">Conectar la planilla</button>'}</div>`;
}

function vInicio(M) {
  const h = hoy(), A = activos(M), T = tareas(M).filter(t => t.dia === h);
  const hechas = T.filter(t => t.hecho).length;
  const hora = new Date().getHours();
  const saludo = hora < 13 ? 'Buen día' : hora < 20 ? 'Buenas tardes' : 'Buenas noches';
  const entHoy = A.filter(p => p.retiro === h).sort(porBloque);
  const atras = A.filter(p => !p.entregado && esFecha(p.retiro) && p.retiro < h);
  const prox = [];
  for (let i = 1; prox.length < 4 && i < 15; i++) {
    const d = addDias(h, i); if (parse(d).getDay() === 0) continue;
    const ps = A.filter(p => p.retiro === d);
    prox.push({ d, n: ps.reduce((a, p) => a + tartasDe(p), 0), ped: ps.length });
  }
  const porCobrar = A.filter(p => p.saldo > 0);
  const resumenPasos = PASOS.map(ps => { const l = T.filter(t => t.paso === ps.id); return l.length ? `<div class="fila entre"><span>${ps.t}</span><span class="pill ${l.every(t => t.hecho) ? 'ok' : ''}">${l.filter(t => t.hecho).length} de ${l.length}</span></div>` : ''; }).join('');
  return `
  <div><h1 class="titulo">${saludo}, Marco</h1><p class="bajada">${cap(DIAS_L[new Date().getDay()])} ${fCorta(h)}</p></div>
  <div class="rapidos tres">
    <button type="button" class="btn pri" data-act="nuevo">${svg(MAS, 20)}Pedido</button>
    <button type="button" class="btn" data-act="elegirCobro">${svg(BAJA, 20)}Cobro</button>
    <button type="button" class="btn" data-act="gasto"><span style="color:#b5654a;display:flex">${svg(SUBE, 20)}</span>Gasto</button>
  </div>
  <button type="button" class="card link" data-act="tab" data-v="produccion">
    <div class="fila entre"><span class="eti">En la cocina hoy</span><span class="chico">${T.length ? `${hechas} de ${T.length} listas` : ''}</span></div>
    ${T.length ? `<div class="progreso"><span style="width:${Math.round(hechas / T.length * 100)}%"></span></div>${resumenPasos}` : '<p class="chico">Hoy no hay tareas de cocina.</p>'}
  </button>
  ${atras.length ? `<div class="aviso">${atras.length === 1 ? 'Hay 1 entrega pasada' : `Hay ${atras.length} entregas pasadas`} sin marcar como entregada. Revisalas en Entregas.</div>` : ''}
  <div class="card">
    <span class="eti">Entregas de hoy</span>
    ${entHoy.length ? entHoy.map(p => `<button type="button" class="ped" style="box-shadow:none;padding:6px 0" data-act="ver" data-f="${p.fila}">
      <div class="fila entre"><b>${esc(bloqueTxt(p.bloque) || 'Sin horario')} · #${p.num} ${esc(p.cliente)}</b>${p.entregado ? '<span class="pill ok">Entregada</span>' : pillCobro(p)}</div>
      <div class="tartas">${p.items.map(chipTarta).join('')}</div></button>`).join('') : '<p class="chico">Hoy no hay entregas.</p>'}
  </div>
  <div class="card">
    <span class="eti">Próximos días</span>
    ${prox.map(x => `<button type="button" class="fila entre" style="border:0;background:none;padding:6px 0;min-height:40px;font-size:16px" data-act="irDia" data-v="${x.d}">
      <span>${cap(fDia(x.d))}</span><span class="${x.n ? 'pill' : 'chico'}">${x.n ? `${x.n} ${x.n === 1 ? 'tarta' : 'tartas'} · ${x.ped} ${x.ped === 1 ? 'pedido' : 'pedidos'}` : 'Libre'}</span></button>`).join('')}
  </div>
  <button type="button" class="card link" data-act="filtro" data-v="cobrar">
    <span class="eti">Por cobrar</span>
    <div class="fila entre"><span class="titulo" style="font-size:26px">${plata(porCobrar.reduce((a, p) => a + p.saldo, 0))}</span><span class="chico">${porCobrar.length} ${porCobrar.length === 1 ? 'pedido' : 'pedidos'} con saldo</span></div>
  </button>`;
}

function vProduccion(M) {
  const h = hoy(), T = tareas(M);
  if (UI.dia < h) UI.dia = h;
  const dias = []; for (let i = 0; i < 8; i++) dias.push(addDias(h, i));
  const chips = dias.map(d => {
    const dom = parse(d).getDay() === 0, pend = T.filter(t => t.dia === d && !t.hecho).length;
    return `<button type="button" class="dia ${UI.dia === d ? 'sel' : ''}" data-act="dia" data-v="${d}" aria-pressed="${UI.dia === d}">
      <small>${d === h ? 'Hoy' : DIAS_C[parse(d).getDay()]}</small><b>${d.slice(8, 10)}</b><span class="n">${pend ? pend + ' por hacer' : dom ? 'cerrado' : '—'}</span></button>`;
  }).join('');
  const del = T.filter(t => t.dia === UI.dia);
  const dom = parse(UI.dia).getDay() === 0, esSab = parse(UI.dia).getDay() === 6;
  const secciones = PASOS.map(ps => {
    const l = del.filter(t => t.paso === ps.id).sort((a, b) => porBloque(a.p, b.p));
    if (!l.length) return '';
    const pend = l.filter(t => !t.hecho);
    let extra = '';
    if (ps.id === 'relleno') {
      const porSabor = {};
      for (const t of l) { const pr = PROD[t.it.h], s = t.it.sabor || sab_(pr.sabor); porSabor[s] = (porSabor[s] || 0) + t.it.n / (pr.tam <= 10 ? 4 : pr.tam <= 16 ? 2 : 1); }
      extra = `<div class="tandas"><b>Licuadora:</b> ${Object.entries(porSabor).map(([s, x]) => `${esc(s)} ${Math.ceil(x - 1e-9)} ${Math.ceil(x - 1e-9) === 1 ? 'tanda' : 'tandas'}`).join(' · ')}</div>`;
    }
    const n = l.reduce((a, t) => a + t.it.n, 0);
    return `<section class="card">
      <div class="paso-cab"><div><h2 class="h2">${ps.t}</h2><p class="chico">${ps.cuando}${ps.d ? ' · ' + ps.d : ''} · ${n} ${n === 1 ? 'tarta' : 'tartas'}</p></div>
        ${pend.length > 1 ? `<button type="button" class="btn chico-b" data-act="todas" data-v="${ps.id}">Marcar todas</button>` : ''}</div>
      ${extra}
      <div>${l.map(t => `<label class="tarea ${t.hecho ? 'ok' : ''}">
        <input type="checkbox" data-act="paso" data-num="${t.p.num}" data-paso="${t.paso}" data-h="${esc(t.it.clave)}" ${t.hecho ? 'checked' : ''}>
        <span class="dot" style="background:${colorItem(t.it.h)}"></span>
        <span class="tx"><b>${esc(nombreItem(t.it.h))}${t.it.sabor ? ' · ' + esc(t.it.sabor) : ''}${t.it.de > 1 ? ` (${t.it.k} de ${t.it.de})` : ''}</b><small>#${t.p.num} · ${esc(t.p.cliente)} · entrega ${fDia(t.p.retiro)}</small></span>
        ${t.atrasado ? '<span class="pill amb">Atrasado</span>' : ''}</label>`).join('')}</div>
      ${ps.id === 'base' && pend.length ? `<button type="button" class="btn chico-b" data-act="moverBases">Pasar la tanda a otro día</button>` : ''}
    </section>`;
  }).join('');
  return `
  <div><h1 class="titulo">Producción</h1><p class="bajada">${UI.dia === h ? 'Lo de hoy' : cap(DIAS_L[parse(UI.dia).getDay()]) + ' ' + fCorta(UI.dia)}, paso por paso.</p></div>
  <button type="button" class="card link fila entre" data-act="tab" data-v="calculo"><span><b>Calcular materia prima</b><br><small class="chico">Insumos, crumble, pastas y café para lo que vas a hacer</small></span><span aria-hidden="true">${svg('<path d="M9 5l7 7-7 7"/>', 20)}</span></button>
  <div class="dias">${chips}</div>
  ${esSab ? '<div class="aviso">El domingo no se elabora: lo que se entrega el lunes se rellena y se hornea hoy.</div>' : ''}
  ${dom && secciones ? '<div class="aviso">Domingo: normalmente no se elabora, pero hay tareas cargadas para este día.</div>' : ''}
  ${secciones || `<div class="card"><p class="vacio">${dom ? 'Domingo: cocina cerrada.' : 'No hay tareas para este día.'}</p></div>`}`;
}
const sab_ = s => sab(s).n;

const vistaEnt = () => `<div class="chips seg">${[['lista', 'Lista'], ['cal', 'Calendario']].map(([k, t]) =>
  `<button type="button" class="chip ${UI.vistaEnt === k ? 'sel' : ''}" data-act="vistaEnt" data-v="${k}" aria-pressed="${UI.vistaEnt === k}">${t}</button>`).join('')}</div>`;

// Calendario del mes: cuántas tartas se entregan cada día; tocás un día y abajo ves sus entregas.
function vCalendario(M) {
  const h = hoy(), A = activos(M).filter(p => esFecha(p.retiro));
  if (!UI.calDia) UI.calDia = h;
  if (!UI.calMes) UI.calMes = UI.calDia.slice(0, 7);
  const k = UI.calMes, ini = parse(k + '-01'), corrida = (ini.getDay() + 6) % 7; // semana de lunes a domingo
  const diasMes = new Date(ini.getFullYear(), ini.getMonth() + 1, 0).getDate();
  const porDia = {};
  for (const p of A) if (p.retiro.slice(0, 7) === k) (porDia[p.retiro] = porDia[p.retiro] || []).push(p);
  let celdas = '';
  for (let i = 0; i < corrida; i++) celdas += '<span></span>';
  for (let n = 1; n <= diasMes; n++) {
    const d = `${k}-${pad(n)}`, l = porDia[d] || [], t = l.reduce((a, p) => a + tartasDe(p), 0);
    const colores = [...new Set(l.flatMap(p => p.items.filter(i => PROD[i.h] && PROD[i.h].tipo === 'tarta').map(i => colorItem(i.h))))].slice(0, 4);
    const falta = l.some(p => !p.entregado);
    celdas += `<button type="button" class="cd ${d === UI.calDia ? 'sel' : ''} ${d === h ? 'hoy' : ''} ${d < h ? 'pasado' : ''} ${parse(d).getDay() === 0 ? 'dom' : ''}" data-act="calDia" data-v="${d}" aria-pressed="${d === UI.calDia}" aria-label="${fDia(d)}: ${l.length ? `${t} ${t === 1 ? 'tarta' : 'tartas'}, ${l.length} ${l.length === 1 ? 'pedido' : 'pedidos'}` : 'sin entregas'}">
      <b>${n}</b>${l.length ? `<span class="ct ${falta ? '' : 'ok'}">${t || l.length}</span><span class="pts">${colores.map(c => `<i style="background:${c}"></i>`).join('')}</span>` : ''}</button>`;
  }
  const delMes = Object.values(porDia).flat();
  const tMes = delMes.reduce((a, p) => a + tartasDe(p), 0);
  const sel = (A.filter(p => p.retiro === UI.calDia)).sort(porBloque);
  const tSel = sel.reduce((a, p) => a + tartasDe(p), 0);
  const nombre = `${cap(nombreMes(k))} ${k.slice(0, 4)}`;
  return `
  <section class="card cal">
    <div class="fila entre">
      <button type="button" class="btn icono" data-act="calMes" data-v="-1" aria-label="Mes anterior">${svg('<path d="M15 5l-7 7 7 7"/>', 20)}</button>
      <div style="text-align:center"><h2 class="h2">${nombre}</h2><span class="chico">${tMes} ${tMes === 1 ? 'tarta' : 'tartas'} · ${delMes.length} ${delMes.length === 1 ? 'pedido' : 'pedidos'}</span></div>
      <button type="button" class="btn icono" data-act="calMes" data-v="1" aria-label="Mes siguiente">${svg('<path d="M9 5l7 7-7 7"/>', 20)}</button>
    </div>
    <div class="cg" aria-hidden="true">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<span class="cab">${x}</span>`).join('')}</div>
    <div class="cg">${celdas}</div>
    ${k !== h.slice(0, 7) || UI.calDia !== h ? `<button type="button" class="btn chico-b" data-act="calHoy">Volver a hoy</button>` : ''}
  </section>
  <div class="fila entre"><h2 class="h2">${cap(DIAS_L[parse(UI.calDia).getDay()])} ${fCorta(UI.calDia)}</h2><span class="chico">${sel.length ? `${tSel} ${tSel === 1 ? 'tarta' : 'tartas'}` : ''}</span></div>
  ${sel.length ? sel.map(p => tarjetaEnt(p)).join('') : '<div class="card"><p class="vacio">No hay entregas este día.</p></div>'}
  ${UI.calDia >= h ? `<button type="button" class="btn" data-act="nuevoDia" data-v="${UI.calDia}">${svg(MAS, 20)}Nuevo pedido para el ${fDia(UI.calDia)}</button>` : ''}`;
}

const tarjetaEnt = p => `<article class="card">
    <div class="fila entre"><span class="eti">${esc(bloqueTxt(p.bloque) || 'Sin horario')} · ${esc(MODO_CORTO[p.modalidad] || p.modalidad)}</span>${p.entregado ? '<span class="pill ok">Entregada</span>' : pillCobro(p)}</div>
    <button type="button" class="fila" style="border:0;background:none;padding:0;text-align:left" data-act="ver" data-f="${p.fila}"><h3 style="font-size:18px">#${p.num} · ${esc(p.cliente)}</h3></button>
    <div class="tartas">${p.items.map(chipTarta).join('')}</div>
    ${p.nota ? `<p class="chico">${esc(p.nota)}</p>` : ''}
    <div class="acciones">
      ${p.saldo > 0 ? `<button type="button" class="btn chico-b pri" data-act="cobrar" data-f="${p.fila}">Cobré ${plata(p.saldo)}</button>` : ''}
      ${p.entregado ? `<button type="button" class="btn chico-b" data-act="entregada" data-f="${p.fila}" data-v="no">Deshacer entregada</button>` : `<button type="button" class="btn chico-b" data-act="entregada" data-f="${p.fila}">Entregada</button>`}
      ${p.tel ? `<a class="btn chico-b" href="${wa(p.tel)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
    </div></article>`;

function vEntregas(M) {
  if (UI.vistaEnt === 'cal') return `<div><h1 class="titulo">Entregas</h1><p class="bajada">El mes de un vistazo.</p></div>${vistaEnt()}${vCalendario(M)}`;
  const h = hoy(), A = activos(M);
  const lista = A.filter(p => esFecha(p.retiro) && (!p.entregado || p.entregado === h || p.retiro >= h)).filter(p => p.retiro >= h || !p.entregado || p.entregado === h).sort(porBloque);
  const atras = lista.filter(p => p.retiro < h && !p.entregado);
  const grupos = {};
  for (const p of lista) { if (p.retiro < h && !p.entregado) continue; const k = p.retiro < h ? h : p.retiro; (grupos[k] = grupos[k] || []).push(p); }
  const total = lista.filter(p => !p.entregado).reduce((a, p) => a + p.saldo, 0);
  const tarjeta = p => tarjetaEnt(p);
  const dias = Object.keys(grupos).sort();
  return `
  <div><h1 class="titulo">Entregas</h1><p class="bajada">${total ? `Por cobrar al entregar: <b>${plata(total)}</b>` : 'Todo lo que se entrega, por día.'}</p></div>
  ${vistaEnt()}
  ${atras.length ? `<h2 class="h2">Pasadas sin marcar</h2>${atras.map(tarjeta).join('')}` : ''}
  ${dias.length ? dias.map(d => `<h2 class="h2">${fRel(d)}${diasEntre(h, d) < 2 ? ' · ' + fDia(d) : ''}</h2>${grupos[d].map(tarjeta).join('')}`).join('') : (atras.length ? '' : '<div class="card"><p class="vacio">No hay entregas pendientes.</p></div>')}`;
}

/* ---------- Clientes ----------
   Salen de los pedidos: se agrupan por nombre (sin mayúsculas, acentos ni espacios de más).
   Dos personas con el mismo nombre quedan juntas; un mismo cliente escrito distinto queda separado. */
const claveCliente = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
function clientes(M) {
  const C = {};
  for (const p of M) {
    if (p.cancelado) continue;
    const k = claveCliente(p.cliente); if (!k) continue;
    const c = C[k] = C[k] || { k, nombre: p.cliente.trim(), tel: '', pedidos: [], gastado: 0, tartas: 0, porciones: 0, saldo: 0, regalos: 0, sabores: {}, tam: {}, primero: '', ultimo: '' };
    c.pedidos.push(p);
    if (p.tel) c.tel = p.tel;
    if (p.tipo === 'Venta') c.gastado += p.total; else c.regalos++;
    c.saldo += p.saldo;
    for (const it of p.items) {
      const pr = PROD[it.h]; if (!pr) continue;
      if (pr.tipo !== 'tarta') { c.porciones += it.n; continue; }
      c.tartas += it.n;
      const s = sab(pr.sabor); c.sabores[s.n] = c.sabores[s.n] || { n: 0, c: s.c }; c.sabores[s.n].n += it.n;
      c.tam[pr.tam] = (c.tam[pr.tam] || 0) + it.n;
    }
    const f = esFecha(p.retiro) ? p.retiro : p.fechaPedido;
    if (esFecha(f)) { if (!c.primero || f < c.primero) c.primero = f; if (!c.ultimo || f > c.ultimo) { c.ultimo = f; c.nombre = p.cliente.trim(); } }
  }
  return Object.values(C);
}
const favorito = c => Object.entries(c.sabores).sort((a, b) => b[1].n - a[1].n)[0];
const ORDEN_CLI = [['gastado', 'Más compraron'], ['pedidos', 'Más pedidos'], ['recientes', 'Recientes'], ['az', 'A-Z']];
function vClientes(M) {
  const q = claveCliente(UI.buscar), todos = clientes(M);
  let l = todos.filter(c => !q || c.k.includes(q) || (c.tel && c.tel.includes(q)));
  const o = UI.ordenCli || 'gastado';
  l.sort(o === 'pedidos' ? (a, b) => b.pedidos.length - a.pedidos.length || b.gastado - a.gastado
    : o === 'recientes' ? (a, b) => b.ultimo.localeCompare(a.ultimo)
    : o === 'az' ? (a, b) => a.k.localeCompare(b.k) : (a, b) => b.gastado - a.gastado);
  const repiten = todos.filter(c => c.pedidos.length > 1).length;
  const mostrar = l.slice(0, 100);
  return `
  <input class="buscar" type="search" placeholder="Buscar cliente por nombre o teléfono" value="${esc(UI.buscar)}" data-campo="buscar" aria-label="Buscar cliente">
  <p class="chico">${todos.length} clientes · ${repiten} ${repiten === 1 ? 'volvió' : 'volvieron'} a pedir</p>
  <div class="chips">${ORDEN_CLI.map(([k, t]) => `<button type="button" class="chip ${o === k ? 'sel' : ''}" data-act="ordenCli" data-v="${k}" aria-pressed="${o === k}">${t}</button>`).join('')}</div>
  <div style="display:flex;flex-direction:column;gap:10px">${mostrar.length ? mostrar.map(c => { const fav = favorito(c); return `<button type="button" class="ped" data-act="verCliente" data-v="${esc(c.k)}">
    <div class="fila entre"><h3>${esc(c.nombre)}</h3><b>${plata(c.gastado)}</b></div>
    <p class="chico">${c.pedidos.length} ${c.pedidos.length === 1 ? 'pedido' : 'pedidos'} · ${c.tartas} ${c.tartas === 1 ? 'tarta' : 'tartas'}${c.ultimo ? ' · último ' + fCorta(c.ultimo) + '/' + c.ultimo.slice(2, 4) : ''}</p>
    ${fav ? `<p class="chico fila" style="gap:7px"><span class="dot" style="background:${fav[1].c}"></span>Prefiere ${esc(fav[0])}${c.saldo > 0 ? ` · <span style="color:var(--roj-t)">debe ${plata(c.saldo)}</span>` : ''}</p>` : ''}</button>`; }).join('') : '<div class="card"><p class="vacio">No hay clientes con esa búsqueda.</p></div>'}</div>
  ${l.length > mostrar.length ? `<p class="chico" style="text-align:center">Se muestran ${mostrar.length}. Buscá por nombre para ver otros.</p>` : ''}`;
}
function hojaCliente(c) {
  const sabores = Object.entries(c.sabores).sort((a, b) => b[1].n - a[1].n), maxS = Math.max(1, ...sabores.map(s => s[1].n));
  const tams = Object.entries(c.tam).sort((a, b) => a[0] - b[0]);
  const peds = c.pedidos.slice().sort((a, b) => porBloque(b, a));
  const ventas = c.pedidos.filter(p => p.tipo === 'Venta').length;
  return hoja(esc(c.nombre), `
    <div class="rapidos" style="grid-template-columns:1fr 1fr 1fr">
      <div><span class="chico">Compró</span><b class="monto">${plata(c.gastado)}</b></div>
      <div><span class="chico">Pedidos</span><b class="monto">${c.pedidos.length}</b></div>
      <div><span class="chico">Tartas</span><b class="monto">${c.tartas}</b></div>
    </div>
    <div>
      ${ventas ? `<div class="dato"><span>Gasto promedio por pedido</span><span>${plata(Math.round(c.gastado / ventas))}</span></div>` : ''}
      ${c.primero ? `<div class="dato"><span>Cliente desde</span><span>${fCorta(c.primero)}/${c.primero.slice(0, 4)}</span></div>` : ''}
      ${c.regalos ? `<div class="dato"><span>Regalos</span><span>${c.regalos}</span></div>` : ''}
      ${c.porciones ? `<div class="dato"><span>Porciones</span><span>${c.porciones}</span></div>` : ''}
      ${c.saldo > 0 ? `<div class="dato"><span>Debe</span><span>${plata(c.saldo)}</span></div>` : ''}
      ${tams.length ? `<div class="dato"><span>Tamaños</span><span>${tams.map(([t, n]) => `${n} de ${t} cm`).join(' · ')}</span></div>` : ''}
    </div>
    ${sabores.length ? `<h3 class="h2">Sabores</h3>${sabores.map(([n, s]) => `<div class="barra-h"><div class="fila entre"><b class="fila" style="gap:8px"><span class="dot" style="background:${s.c}"></span>${esc(n)}</b><span>${s.n}</span></div><div class="pista"><span style="width:${Math.round(s.n / maxS * 100)}%;background:${s.c}"></span></div></div>`).join('')}` : ''}
    <h3 class="h2">Pedidos</h3>
    ${peds.map(p => `<button type="button" class="dato" style="border-left:0;border-right:0;border-top:0;background:none;width:100%;text-align:left" data-act="ver" data-f="${p.fila}"><span>#${p.num} · ${fCorta(p.retiro)}/${String(p.retiro).slice(2, 4)}<br><small class="chico">${p.items.map(i => esc(nombreItem(i.h)) + (i.n > 1 ? ' ×' + i.n : '')).join(', ')}</small></span><span>${p.tipo === 'Venta' ? plata(p.total) : 'Regalo'}</span></button>`).join('')}
    ${c.tel ? `<a class="btn" href="${wa(c.tel)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}`);
}

function vPedidos(M) {
  const tabs = `<div class="chips seg">${[['pedidos', 'Pedidos'], ['clientes', 'Clientes']].map(([k, t]) =>
    `<button type="button" class="chip ${(UI.pedVista || 'pedidos') === k ? 'sel' : ''}" data-act="pedVista" data-v="${k}" aria-pressed="${(UI.pedVista || 'pedidos') === k}">${t}</button>`).join('')}</div>`;
  if (UI.pedVista === 'clientes') return `<div><h1 class="titulo">Clientes</h1></div>${tabs}${vClientes(M)}`;
  const h = hoy(), q = UI.buscar.trim().toLowerCase();
  const filtros = [['proximos', 'Próximos'], ['cobrar', 'Por cobrar'], ['entregados', 'Entregados'], ['todos', 'Todos']];
  let l = M.filter(p => {
    if (q && !(String(p.num) === q.replace('#', '') || p.cliente.toLowerCase().includes(q))) return false;
    if (UI.filtro === 'proximos') return !p.cancelado && !p.entregado;
    if (UI.filtro === 'cobrar') return !p.cancelado && p.saldo > 0;
    if (UI.filtro === 'entregados') return !p.cancelado && p.entregado;
    return true;
  });
  l = UI.filtro === 'proximos' ? l.sort(porBloque) : l.sort((a, b) => porBloque(b, a));
  const mostrar = l.slice(0, 80);
  return `
  <div><h1 class="titulo">Pedidos</h1></div>
  ${tabs}
  <input class="buscar" type="search" placeholder="Buscar por nombre o número" value="${esc(UI.buscar)}" data-campo="buscar" aria-label="Buscar pedido">
  <div class="chips">${filtros.map(([k, t]) => `<button type="button" class="chip ${UI.filtro === k ? 'sel' : ''}" data-act="filtro" data-v="${k}" aria-pressed="${UI.filtro === k}">${t}</button>`).join('')}</div>
  ${UI.filtro === 'cobrar' && l.length ? `<p class="chico">Total por cobrar: <b>${plata(l.reduce((a, p) => a + p.saldo, 0))}</b></p>` : ''}
  <div id="lista-pedidos" style="display:flex;flex-direction:column;gap:10px">${mostrar.length ? mostrar.map(p => `<button type="button" class="ped ${p.cancelado ? 'cancel' : ''}" data-act="ver" data-f="${p.fila}">
    <div class="fila entre"><h3>#${p.num} · ${esc(p.cliente)}</h3>${p.entregado && !p.cancelado ? '<span class="pill ok">Entregado</span>' : pillCobro(p)}</div>
    <p class="chico">${fRel(p.retiro)}${p.bloque ? ' · ' + esc(bloqueTxt(p.bloque)) : ''} · ${esc(MODO_CORTO[p.modalidad] || p.modalidad || '')} · ${plata(p.total)}</p>
    ${p.items.length ? `<div class="tartas">${p.items.map(chipTarta).join('')}</div>` : ''}</button>`).join('') : '<div class="card"><p class="vacio">No hay pedidos con ese filtro.</p></div>'}
  ${l.length > mostrar.length ? `<p class="chico" style="text-align:center">Se muestran los primeros ${mostrar.length}. Buscá por nombre para ver otros.</p>` : ''}</div>
  <button type="button" class="fab" data-act="nuevo">${svg(MAS, 20)}Nuevo pedido</button>`;
}

/* ---------- Detalle del pedido para el cliente (remito) ----------
   El mismo diseño que los remitos hechos a mano (Documentos/Remitos): imagen de 1080 × 1440 para WhatsApp. */
const PERSONAS = { 10: '2 personas', 16: '6 a 8 personas', 20: '10 porciones', 22: '12 a 14 personas' }; // D-044, D-079
const MESES_TXT = MESES;
function lineasRemito(p) {
  const desc = (h, pr) => {
    if (!pr) return h;
    const s = sab(pr.sabor).n;
    if (pr.tipo !== 'tarta') return s === 'Caja surtida' ? 'Caja surtida' : `Porción de ${s.toLowerCase()}`;
    return /navidad/i.test(s) ? 'Tarta de Navidad' : /cítrica/i.test(s) ? `Tarta ${s.toLowerCase()}` : /golden/i.test(s) ? 'Tarta Golden Milk' : `Tarta de ${s.toLowerCase()}`;
  };
  const items = p.items.filter(i => i.n > 0).flatMap(i => {
    const pr = PROD[i.h], lista = D.precios && typeof D.precios[i.h] === 'number' ? D.precios[i.h] : 0;
    const com = pr && pr.tipo === 'tarta' && !/navidad/i.test(pr.sabor) && PRECIO_COMERCIO[pr.tam] ? PRECIO_COMERCIO[pr.tam] : lista;
    const base = { nombre: desc(i.h, pr), n: i.n, tam: pr && pr.tipo === 'tarta' ? `${pr.tam} cm · ${PERSONAS[pr.tam] || ''}` : '—', lista, com, tarta: pr && pr.tipo === 'tarta' };
    // Tarta de Navidad: una línea por sabor, con el mismo precio
    const nav = Object.entries((p.navSab || {})[i.h] || {}).filter(x => x[1] > 0);
    if (!nav.length || nav.reduce((a, x) => a + x[1], 0) !== i.n) return [base];
    return nav.map(([s, n]) => Object.assign({}, base, { nombre: `Tarta de Navidad, ${s === 'Golden Milk' ? s : s.toLowerCase()}`, n }));
  });
  const sub = k => items.reduce((a, i) => a + i[k] * i.n, 0);
  // Si el total coincide con precios de comercio (D-049), se muestran esos; si no, los de lista.
  const k = p.total && sub('com') + p.envio === p.total && sub('com') !== sub('lista') ? 'com' : 'lista';
  const lineas = items.map(i => Object.assign(i, { unit: i[k] }));
  const subtotal = sub(k);
  const descuento = p.tipo === 'Venta' ? Math.max(0, subtotal + p.envio - p.total) : 0;
  const pct = /(\d+(?:[.,]\d+)?)\s*%/.exec(p.descuento || '');
  return { lineas, subtotal, descuento, pctTxt: pct ? pct[1] + '%' : '', tartas: items.filter(i => i.tarta).reduce((a, i) => a + i.n, 0) };
}
let IMGS = null;
const cargarImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
async function dibujarRemito(p) {
  if (!IMGS) IMGS = { logo: await cargarImg('remito-logo.png'), iso: await cargarImg('remito-isotipo.png') };
  await Promise.all(['300 30px', 'italic 300 30px', '400 30px', '600 30px'].map(f => document.fonts.load(`${f} "Josefin Sans"`).catch(() => { })));
  const R = lineasRemito(p);
  const W = 1080, H = 1440, X0 = 102, X1 = 978, AZ = '#667f99', LN = '#b7c3cf';
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.fillStyle = '#f4f4f4'; c.fillRect(0, 0, W, H);
  const F = (peso, tam, esp = 0, ital = false) => { c.font = `${ital ? 'italic ' : ''}${peso} ${tam}px "Josefin Sans", sans-serif`; c.letterSpacing = esp + 'px'; c.fillStyle = AZ; };
  const T = (txt, x, y, al = 'left', max) => {
    c.textAlign = al;
    if (max) { let s = parseFloat(c.font.match(/(\d+(?:\.\d+)?)px/)[1]); while (c.measureText(txt).width > max && s > 14) { s -= 1; c.font = c.font.replace(/\d+(?:\.\d+)?px/, s + 'px'); } }
    // con letterSpacing, el texto alineado a la derecha queda corrido el último espacio
    c.fillText(txt, al === 'right' ? x + parseFloat(c.letterSpacing || 0) : x, y);
  };
  const linea = (y, grosor = 1, color = LN) => { c.fillStyle = color; c.fillRect(X0, y, X1 - X0, grosor); };
  const fechaLarga = s => esFecha(s) ? `${cap(DIAS_L[parse(s).getDay()])} ${Number(s.slice(8, 10))} de ${MESES_TXT[Number(s.slice(5, 7)) - 1]}` : '—';
  const h = hoy();
  // Encabezado
  F(400, 15, 6); T('DETALLE DEL PEDIDO', X1, 111, 'right'); T(`${h.slice(8, 10)} · ${h.slice(5, 7)} · ${h.slice(0, 4)}`, X1, 140, 'right');
  linea(170, 2, AZ);
  if (IMGS.logo) { const r = Math.min(200 / IMGS.logo.width, 68 / IMGS.logo.height); c.drawImage(IMGS.logo, 84, 210 + (68 - IMGS.logo.height * r) / 2, IMGS.logo.width * r, IMGS.logo.height * r); }
  F(400, 84, 5); T('Tartas', X0, 358);
  F(300, 30, 2.4, true); T('cremosas, por encargo', X0, 410);
  // Datos
  linea(446); linea(560); c.fillStyle = LN; c.fillRect(540, 446, 1, 114);
  F(400, 14, 5.6); T('CLIENTE', X0, 482); T('ENTREGA', 576, 482);
  F(400, 28); T(p.cliente, X0, 528, 'left', 420); T(fechaLarga(p.retiro), 576, 528, 'left', 400);
  // Tabla
  const cols = { cant: 408, tam: 476, unit: 858, tot: X1 };
  F(400, 15, 3); T('DETALLE', X0, 612); T('CANT.', cols.cant, 612, 'center'); T('TAMAÑO', cols.tam, 612); T('UNITARIO', cols.unit, 612, 'right'); T('TOTAL', cols.tot, 612, 'right');
  linea(628, 2, AZ);
  const filas = R.lineas.length, alto = filas > 8 ? Math.max(44, Math.floor(480 / filas)) : 60;
  let y = 630;
  for (const l of R.lineas) {
    const b = y + alto / 2 + 9;
    F(400, 23); T(l.nombre, X0, b, 'left', 254); T(String(l.n), cols.cant, b, 'center');
    F(300, 23); T(l.tam, cols.tam, b, 'left', 250);
    F(400, 23); T(l.unit ? plata(l.unit) : '—', cols.unit, b, 'right'); T(l.unit ? plata(l.unit * l.n) : '—', cols.tot, b, 'right');
    y += alto; linea(y);
  }
  const fila = (lab, val) => { y += 42; F(400, 15, 6.7); T(lab, X0, y); F(400, 23); T(val, X1, y, 'right'); };
  if (R.descuento || p.envio) fila('SUBTOTAL', plata(R.subtotal));
  if (p.envio) fila('ENVÍO', plata(p.envio));
  if (R.descuento) fila(`DESCUENTO${R.pctTxt ? ' ' + R.pctTxt : ''}`, '− ' + plata(R.descuento));
  // Total
  y += 26; c.fillStyle = '#e4e8ee'; c.fillRect(X0, y, X1 - X0, 150); c.fillStyle = AZ; c.fillRect(X0, y, X1 - X0, 3);
  F(600, 44); T(String(R.tartas), X0 + 42, y + 112); const wN = c.measureText(String(R.tartas)).width;
  F(300, 22, 1.8, true); T(R.tartas === 1 ? 'tarta' : 'tartas', X0 + 42 + wN + 12, y + 112);
  F(400, 13, 5.2); T(p.tipo === 'Regalo' ? 'REGALO' : 'TOTAL FINAL', X1 - 42, y + 62, 'right');
  F(600, 60); T(p.tipo === 'Regalo' ? 'Sin cargo' : plata(p.total), X1 - 42, y + 116, 'right');
  y += 150;
  const fila2 = (lab, val) => { y += 40; F(400, 15, 6.7); T(lab, X0, y); F(400, 23); T(val, X1, y, 'right'); };
  if (p.tipo === 'Venta' && p.cobradoTot > 0) { fila2('PAGADO', plata(p.cobradoTot)); fila2('SALDO', p.saldo ? plata(p.saldo) : 'Pagado'); }
  if (p.tipo === 'Venta' && p.saldo > 0) fila2('ALIAS DE TRANSFERENCIA', 'ebano.tartas');
  // Pie
  F(400, 24, 5.3); T('@ebano.tartas', X0, 1360);
  // el arbolito se achica si el detalle viene largo, para no pisar las últimas filas
  const altoIso = Math.max(50, Math.min(100, 1362 - (y + 18)));
  if (IMGS.iso) { const r = Math.min(96 / IMGS.iso.width, altoIso / IMGS.iso.height); c.drawImage(IMGS.iso, X1 - IMGS.iso.width * r, 1362 - IMGS.iso.height * r, IMGS.iso.width * r, IMGS.iso.height * r); }
  return cv;
}
const nombreRemito = p => `Detalle-pedido-${p.num}-${claveCliente(p.cliente).replace(/[^a-z0-9]+/g, '-')}.png`;

/* ---------- Cálculo de producción ----------
   Las fórmulas están en produccion.js. Acá se elige cuántas tartas (a mano o desde los pedidos) y se muestra el resultado. */
const K_CALC = 'ebano-calculo';
const CALC = Object.assign({ sel: {}, tab: 'compras', origen: '' }, leerLS(K_CALC, {}));
const guardarCalc = () => guardarLS(K_CALC, { sel: CALC.sel, tab: CALC.tab, origen: CALC.origen, sinReceta: CALC.sinReceta || null, navidad: CALC.navidad || null });
const gr = x => x >= 100 ? Math.round(x).toLocaleString('es-AR') : x.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
// Tartas a rellenar entre dos días (los rellenos ya tachados no cuentan).
// La tarta de Navidad puede ser de cualquier sabor (D-076). Se usa el sabor cargado en el pedido;
// en los pedidos viejos, el que diga la nota, y si no, Golden Milk.
function rellenosEntre(M, desde, hasta) {
  const sel = {}, sinReceta = {}, navidad = { golden: 0, nota: {} };
  let n = 0;
  for (const t of tareas(M)) {
    if (t.paso !== 'relleno' || t.hecho || t.dia < desde || t.dia > hasta) continue;
    const pr = PROD[t.it.h];
    let rec = recetaDeSabor(pr.sabor);
    if (esNav(t.it.h)) {
      if (t.it.sabor && PROD_TAMS.includes(pr.tam)) {
        const r = recetaDeSabor(t.it.sabor); sel[r + '|' + pr.tam] = (sel[r + '|' + pr.tam] || 0) + 1;
        n++; continue;
      }
      const otra = saborEnNota(t.p.nota);
      if (otra) { rec = recetaDeSabor(otra); navidad.nota[otra] = (navidad.nota[otra] || 0) + t.it.n; } else navidad.golden += t.it.n;
    }
    n += t.it.n;
    if (!rec || !PROD_TAMS.includes(pr.tam)) { const s = sab(pr.sabor).n; sinReceta[s] = (sinReceta[s] || 0) + t.it.n; continue; }
    sel[rec + '|' + pr.tam] = (sel[rec + '|' + pr.tam] || 0) + t.it.n;
  }
  return { sel, sinReceta, navidad, n };
}
function vCalculo(M) {
  const h = hoy(), man = parse(addDias(h, 1)).getDay() === 0 ? addDias(h, 2) : addDias(h, 1); // el domingo no se elabora
  const ops = [['hoy', 'Relleno de hoy', h, h], ['man', `Relleno del ${fDia(man)}`, man, man], ['sem', 'Próximos 7 días', h, addDias(h, 6)]]
    .map(([k, t, a, b]) => Object.assign({ k, t, a, b }, rellenosEntre(M, a, b)));
  const r = calcularProduccion(CALC.sel);
  const sinRec = CALC.sinReceta && Object.keys(CALC.sinReceta).length ? CALC.sinReceta : null;
  const tabla = (titulo, filas) => filas.length ? `<section class="card"><h3 class="h2" style="font-size:17px">${esc(titulo)}</h3>${filas.map(f => `<div class="dato"><span>${esc(f[0])}${f[2] ? `<br><small class="chico">${esc(f[2])}</small>` : ''}</span><span style="white-space:nowrap">${f[1]}</span></div>`).join('')}</section>` : '';
  const g_ = x => `${gr(x)} <small class="chico">g</small>`;
  let salida = '';
  if (!r.tartas) salida = '<div class="card"><p class="vacio">Sumá tartas arriba, o cargalas desde los pedidos, y acá aparece todo lo que necesitás.</p></div>';
  else if (CALC.tab === 'compras') {
    const grupos = {};
    for (const k in r.compras) (grupos[PROD_CATEGORIA[k] || 'Otros'] = grupos[PROD_CATEGORIA[k] || 'Otros'] || []).push([k, g_(r.compras[k])]);
    if (r.frescos.length) grupos['Frescos'] = (grupos['Frescos'] || []).concat(r.frescos.map(f => [f.f, `${f.u} <small class="chico">u</small>`, `${gr(f.jugo)} g de jugo y ${gr(f.rall)} g de ralladura`]));
    if (r.compras['Jengibre fresco rallado']) grupos['Frescos'] = grupos['Frescos'].map(x => x[0] === 'Jengibre fresco rallado' ? [x[0], x[1], 'Pelado y rallado: comprá un poco más'] : x);
    salida = PROD_ORDEN_CAT.filter(c => grupos[c]).map(c => tabla(c, grupos[c].sort((a, b) => a[0].localeCompare(b[0], 'es')))).join('')
      + `<p class="aviso"><b>El agua no se compra.</b> La receta lleva ${gr(r.agua)} g en total entre rellenos y crumble, ya descontada de esta lista.</p>`
      + (r.frescos.length ? '<p class="aviso">Las unidades de fruta son estimadas: una naranja por 70 g de jugo y 5 g de ralladura; un limón por 40 g de jugo y 4 g de ralladura. Manda lo que se agote primero, casi siempre la ralladura. Conviene comprar una de más.</p>' : '');
  } else if (CALC.tab === 'preps') {
    salida = `<h2 class="h2">Crumble de almendra</h2><p class="chico">Una sola tanda para todas las tartas.</p>`
      + tabla('Etapa 1 · masa cruda', PROD_CRUMBLE.etapa1.map(p => [p[0], g_(r.crumble.e1[p[0]])]))
      + `<p class="aviso">Masa cruda total <b>${gr(r.crumble.cruda)} g</b>. Horneá a 140 °C por 15 minutos y <b>pesá el resultado real</b>: el objetivo es cerca de ${gr(r.crumble.horneado)} g de crumble horneado.</p>`
      + tabla('Etapa 2 · reconstrucción', [['Crumble horneado', g_(r.crumble.horneado)]].concat(PROD_CRUMBLE.etapa2.map(p => [p[0], g_(r.crumble.e2[p[0]])])))
      + `<p class="aviso">Si el crumble horneado real pesa distinto, recalculá las grasas sobre ese peso: manteca de cacao = peso × 0,0659; aceite de coco = peso × 0,0440. Crumble reconstruido final: <b>${gr(r.crumble.reconstruido)} g</b>.</p>`;
    const pastas = Object.keys(r.pastas);
    if (pastas.length) salida += `<h2 class="h2">Pastas de frutos secos</h2>`
      + tabla('Preparación', pastas.map(k => [k, `${gr(r.pastas[k])} <small class="chico">g de pasta</small>`, `Procesar ${gr(r.pastas[k] / PROD_REND_PASTA)} g de ${PROD_INTERMEDIOS[k].toLowerCase()}`]))
      + '<p class="aviso">La merma de 15% aplica solo a las pastas que se procesan aparte: 100 g de fruto seco rinden 85 g de pasta. Está medida con avellanas, y en el caju es parecida; en el maní, con más grasa, puede diferir. En las demás recetas, las castañas de caju van enteras a la licuadora y no llevan merma: solo la Golden Milk usa pasta de caju.</p>';
    if (r.cafe.molido) salida += `<h2 class="h2">Café concentrado por percolación</h2>`
      + tabla('Componente', [['Café molido', g_(r.cafe.molido), 'Molienda media, textura de arena'], ['Agua a cargar', g_(r.cafe.agua), 'A 92–94 °C, sin hervir'], ['Café líquido a obtener', g_(r.cafe.liquido), 'Objetivo; enfriar antes de usar']])
      + '<p class="aviso">Rendimiento proyectado: cerca del 70% de lo cargado sale como café líquido. Pesá lo que obtenés y ajustá si hace falta. El café entra frío en la licuadora, nunca en la cocción del agar.</p>';
  } else {
    salida = r.porSabor.map(d => {
      const piezas = PROD_TAMS.map((t, i) => d.cnt[i] ? `${d.cnt[i]} × ${t} cm` : '').filter(Boolean).join(' · ');
      return tabla(`${d.n} · ${piezas}`, Object.keys(d.ing).map(k => [k, g_(d.ing[k]),
        PROD_INTERMEDIOS[k] && PROD_INTERMEDIOS[k] !== 1 ? `Desde ${gr(d.ing[k] / PROD_REND_PASTA)} g de ${PROD_INTERMEDIOS[k].toLowerCase()}` : k === 'Café concentrado' ? 'Preparar aparte, incorporar frío' : '']));
    }).join('') + '<p class="aviso">El crumble va aparte: se hace una sola tanda para todas las tartas. Está en «Preparaciones».</p>';
  }
  const av = [];
  if (r.porTam[22] > 6) av.push(`Marcaste ${r.porTam[22]} tartas de 22 cm y en la heladera entran 6 o 7 a la vez.`);
  if (r.porTam[10] > 18) av.push(`Marcaste ${r.porTam[10]} tartas de 10 cm y el cálculo de guarda era de 15 a 20.`);
  const hs = Math.floor(r.horno / 60), ms = r.horno % 60;
  return `
  <div class="fila entre"><h1 class="titulo">Cálculo de producción</h1><button type="button" class="cerrar" data-act="tab" data-v="produccion" aria-label="Volver a Producción">${svg(X, 18)}</button></div>
  <p class="bajada">Cuántas tartas vas a hacer → materia prima, crumble, pastas y café.</p>
  <section class="card">
    <h2 class="h2">Cargar desde los pedidos</h2>
    <div class="chips">${ops.map(o => `<button type="button" class="chip dch ${CALC.origen === o.k ? 'sel' : ''}" data-act="calcCargar" data-v="${o.k}" ${o.n ? '' : 'disabled'}>${o.t}<small>${o.n ? o.n + (o.n === 1 ? ' tarta' : ' tartas') : 'nada'}</small></button>`).join('')}</div>
    <p class="chico">Toma los rellenos que todavía no tachaste. Después podés sumar o sacar a mano.</p>
    ${CALC.navidad && (CALC.navidad.golden || Object.keys(CALC.navidad.nota).length) ? `<p class="aviso"><b>Tartas de Navidad.</b> ${[
      CALC.navidad.golden ? `${CALC.navidad.golden} ${CALC.navidad.golden === 1 ? 'se cargó' : 'se cargaron'} como Golden Milk` : '',
      ...Object.entries(CALC.navidad.nota).map(([s, n]) => `${n} como ${esc(s)}, por la nota del pedido`)].filter(Boolean).join('; ')}: son pedidos sin el sabor cargado. Si alguna es de otro sabor, corregila con + y −, o cargale el sabor con «Editar» en el pedido.</p>` : ''}
    ${sinRec ? `<p class="aviso">${Object.entries(sinRec).map(([s, n]) => `${n} de ${esc(s)}`).join(', ')} no ${Object.values(sinRec).reduce((a, b) => a + b, 0) === 1 ? 'entra' : 'entran'} en la cuenta: falta su receta en produccion.js.</p>` : ''}
  </section>
  ${PROD_RECETAS.map(rec => { const tot = PROD_TAMS.reduce((a, t) => a + (CALC.sel[rec.n + '|' + t] || 0), 0); return `<section class="card calc-sabor">
    <div class="fila entre"><b class="fila" style="gap:8px"><span class="dot" style="background:${rec.c}"></span>${esc(rec.n)}</b><span class="chico">${tot ? tot + (tot === 1 ? ' tarta' : ' tartas') : '—'}</span></div>
    ${rec.nota ? `<p class="chico" style="margin:-6px 0 0 18px">${esc(rec.nota)}</p>` : ''}
    <div class="calc-tams">${PROD_TAMS.map(t => { const q = CALC.sel[rec.n + '|' + t] || 0; return `<div class="calc-tam"><span class="chico">${t} cm</span><span class="cont">
      <button type="button" data-act="calcCant" data-k="${esc(rec.n + '|' + t)}" data-v="-1" ${q ? '' : 'disabled'} aria-label="Una de ${esc(rec.n)} de ${t} cm menos">−</button><b class="${q ? 'on' : ''}">${q}</b>
      <button type="button" class="mas" data-act="calcCant" data-k="${esc(rec.n + '|' + t)}" data-v="1" aria-label="Una de ${esc(rec.n)} de ${t} cm más">+</button></span></div>`; }).join('')}</div></section>`; }).join('')}
  ${r.tartas ? `<button type="button" class="btn chico-b" data-act="calcCero">Empezar de cero</button>` : ''}
  <section class="card calc-tot">
    ${r.tartas ? `<div class="rapidos tres"><div><span class="chico">Tartas</span><b class="monto">${r.tartas}</b></div><div><span class="chico">Relleno</span><b class="monto">${gr(r.relleno / 1000)} kg</b></div><div><span class="chico">Horno</span><b class="monto">${hs ? hs + ' h ' + ms + ' min' : r.horno + ' min'}</b></div></div>` : '<span class="chico">Todavía no marcaste nada.</span>'}
  </section>
  ${av.length ? `<p class="aviso"><b>Revisá el espacio.</b> ${av.join(' ')}</p>` : ''}
  <div class="chips seg tres">${[['compras', 'Para comprar'], ['preps', 'Preparaciones'], ['detalle', 'Por sabor']].map(([k, t]) => `<button type="button" class="chip ${CALC.tab === k ? 'sel' : ''}" data-act="calcTab" data-v="${k}" aria-pressed="${CALC.tab === k}">${t}</button>`).join('')}</div>
  ${salida}
  <p class="chico">Fórmulas del recetario de desarrollo 2026, sin redondeos propios. Las equivalencias de fruta y la merma de las pastas son estimadas.</p>`;
}

/* ---------- Plata ---------- */
// Ingresos = lo cobrado en el mes: el pago al encargar cuenta en el mes del pedido; cada saldo, en el mes del cobro.
function plataMes(M, k) {
  const enMes = f => esFecha(f) && f.slice(0, 7) === k;
  let ing = 0;
  for (const p of M) {
    if (p.cobrado && enMes(p.fechaPedido)) ing += p.cobrado;
    for (const c of p.cobros) if (enMes(c.fecha)) ing += c.monto;
  }
  const gastos = gastosDelMes(k);
  return { ing, gas: gastos.reduce((a, g) => a + g.monto, 0), gastos };
}
// Un gasto en cuotas cuenta una cuota por mes, desde el mes de la compra (decidido por Marco el 19/12/2026).
const mesesEntre = (a, b) => { const [ya, ma] = a.split('-').map(Number), [yb, mb] = b.split('-').map(Number); return (yb - ya) * 12 + (mb - ma); };
function gastosDelMes(k) {
  const out = [];
  for (const g of D.gastos || []) {
    if (!esFecha(g.fecha)) continue;
    const n = g.cuotas || 1, i = mesesEntre(g.fecha.slice(0, 7), k);
    if (i < 0 || i >= n) continue;
    out.push(n === 1 ? g : Object.assign({}, g, { total: g.monto, monto: g.monto / n, cuota: i + 1 }));
  }
  return out;
}
function vPlata(M) {
  const actual = hoy().slice(0, 7);
  if (UI.mes > actual) UI.mes = actual;
  const meses = []; for (let i = 5; i >= 0; i--) meses.push(sumarMes(actual, -i));
  if (!meses.includes(UI.mes)) UI.mes = actual;
  const datos = meses.map(k => Object.assign({ k }, plataMes(M, k)));
  const sel = datos.find(x => x.k === UI.mes);
  const ganancia = sel.ing - sel.gas;
  const max = Math.max(1, ...datos.map(x => Math.max(x.ing, x.gas)));
  const paso = [1e5, 2e5, 25e4, 5e5, 1e6, 2e6, 5e6].find(s => max / s <= 4) || 1e7;
  const tope = Math.ceil(max / paso) * paso, ALTO = 150, px = v => Math.round(v / tope * ALTO);
  const ejes = []; for (let v = 0; v <= tope; v += paso) ejes.push(v);
  const corto = v => v === 0 ? '$0' : v >= 1e6 ? '$' + (Math.round(v / 1e5) / 10).toLocaleString('es-AR') + ' M' : '$' + Math.round(v / 1000) + ' mil';
  // Gastos por categoría
  const porCat = {};
  for (const g of sel.gastos) porCat[g.cat || 'Otros'] = (porCat[g.cat || 'Otros'] || 0) + g.monto;
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...cats.map(c => c[1]));
  // Tartas vendidas por sabor (ventas entregadas o por entregar en el mes)
  const porSabor = {};
  for (const p of M) {
    if (p.cancelado || p.tipo !== 'Venta' || !esFecha(p.retiro) || p.retiro.slice(0, 7) !== UI.mes) continue;
    for (const it of p.items) { const pr = PROD[it.h]; if (!pr || pr.tipo !== 'tarta') continue; const s = sab(pr.sabor); porSabor[s.n] = porSabor[s.n] || { n: 0, c: s.c }; porSabor[s.n].n += it.n; }
  }
  const sabores = Object.entries(porSabor).sort((a, b) => b[1].n - a[1].n);
  const totalT = sabores.reduce((a, s) => a + s[1].n, 0), maxS = Math.max(1, ...sabores.map(s => s[1].n));
  const porCobrar = activos(M).filter(p => p.saldo > 0);
  const ultimos = sel.gastos.slice().sort((a, b) => b.fecha.localeCompare(a.fecha) || b.fila - a.fila).slice(0, 8);
  return `
  <div><h1 class="titulo">Plata</h1><p class="bajada">Lo que entra, lo que sale y lo que queda.</p></div>
  <div class="rapidos">
    <button type="button" class="btn pri" data-act="elegirCobro">${svg(BAJA, 20)}Cargar cobro</button>
    <button type="button" class="btn" data-act="gasto"><span style="color:#b5654a;display:flex">${svg(SUBE, 20)}</span>Cargar gasto</button>
  </div>
  <section class="card">
    <div class="fila entre"><span class="eti">Ganancia de ${nombreMes(UI.mes)}</span>${UI.mes === actual ? '<span class="chico">hasta hoy</span>' : ''}</div>
    <span class="titulo" style="font-size:36px">${plata(ganancia)}</span>
    <div class="rapidos" style="gap:12px">
      <div><span class="leyenda"><span style="background:var(--azul)"></span>Ingresos</span><b class="monto">${plata(sel.ing)}</b></div>
      <div><span class="leyenda"><span style="background:#b5654a"></span>Gastos</span><b class="monto">${plata(sel.gas)}</b></div>
    </div>
    <div class="graf" role="group" aria-label="Ingresos y gastos de los últimos 6 meses">
      <div class="ejes" aria-hidden="true">${ejes.map(v => `<span style="bottom:${px(v)}px">${corto(v)}</span>`).join('')}</div>
      <div class="zona">
        ${ejes.map(v => `<i style="bottom:${px(v)}px"></i>`).join('')}
        <div class="cols">${datos.map(x => `<button type="button" class="col ${x.k === UI.mes ? 'sel' : ''}" data-act="mes" data-v="${x.k}" aria-pressed="${x.k === UI.mes}" aria-label="${nombreMes(x.k)}: ingresos ${plata(x.ing)}, gastos ${plata(x.gas)}, ganancia ${plata(x.ing - x.gas)}">
          <span class="b" style="height:${px(x.ing)}px;background:var(--azul)"></span><span class="b" style="height:${px(x.gas)}px;background:#b5654a"></span></button>`).join('')}</div>
      </div>
      <div class="meses" aria-hidden="true">${datos.map(x => `<span class="${x.k === UI.mes ? 'sel' : ''}">${cap(nombreMes(x.k).slice(0, 3))}<small>${!x.ing && !x.gas ? '—' : (x.ing - x.gas >= 0 ? '+' : '−') + corto(Math.abs(x.ing - x.gas)).slice(1)}</small></span>`).join('')}</div>
    </div>
    <p class="chico" style="text-align:center">Tocá un mes para ver su detalle</p>
  </section>
  <section class="card">
    <h2 class="h2">En qué se gastó</h2>
    ${cats.length ? cats.map(([c, v]) => `<div class="barra-h"><div class="fila entre"><b>${esc(c)}</b><span>${plata(v)}</span></div><div class="pista"><span style="width:${Math.round(v / maxCat * 100)}%;background:#b5654a"></span></div></div>`).join('') : '<p class="chico">No hay gastos cargados este mes.</p>'}
  </section>
  <section class="card">
    <div class="fila entre"><h2 class="h2">Tartas vendidas</h2><span class="chico">${totalT} en ${nombreMes(UI.mes)}</span></div>
    ${sabores.length ? sabores.map(([n, s]) => `<div class="barra-h"><div class="fila entre"><b class="fila" style="gap:8px"><span class="dot" style="background:${s.c}"></span>${esc(n)}</b><span>${s.n}</span></div><div class="pista"><span style="width:${Math.round(s.n / maxS * 100)}%;background:var(--azul)"></span></div></div>`).join('') : '<p class="chico">No hay ventas con entrega en este mes.</p>'}
    <p class="chico">Por fecha de entrega. Sin porciones ni regalos.</p>
  </section>
  <button type="button" class="card link" data-act="filtro" data-v="cobrar">
    <span class="eti">Por cobrar</span>
    <div class="fila entre"><span class="titulo" style="font-size:26px">${plata(porCobrar.reduce((a, p) => a + p.saldo, 0))}</span><span class="chico">${porCobrar.length} ${porCobrar.length === 1 ? 'pedido' : 'pedidos'} con saldo</span></div>
  </button>
  <section class="card">
    <h2 class="h2">Últimos gastos de ${nombreMes(UI.mes)}</h2>
    ${ultimos.length ? ultimos.map(g => `<div class="dato"><span>${fCorta(g.fecha)} · ${esc(g.concepto)}<br><small class="chico">${esc(g.cat)} · ${esc(g.medio)}${g.cuotas > 1 ? ` · cuota ${g.cuota} de ${g.cuotas} (total ${plata(g.total)})` : ''}</small></span><span>${plata(g.monto)}</span></div>`).join('') : '<p class="chico">Todavía nada.</p>'}
  </section>`;
}

/* ---------- Nuevo pedido ---------- */
function npNuevo() { return { cliente: '', tel: '', tipo: 'Venta', canal: 'Público', tam: 16, items: {}, nav: {}, retiro: '', bloque: '', modo: 'Retira en persona', envio: '', desc: 0, totalManual: '', cobro: 'sena', otro: '', medio: 'Transferencia', nota: '' }; }
// Arma el formulario con los datos de un pedido ya cargado, para editarlo.
function npDesde(p) {
  const comercio = /^Comercio\b/i.test(p.nota || '');
  const items = {}, nav = {};
  for (const i of p.items) {
    items[i.h] = i.n;
    if (!esNav(i.h)) continue;
    // Sabores de Navidad: los cargados; en un pedido viejo, el de la nota o Golden Milk (se ven y se pueden cambiar antes de guardar)
    const o = Object.assign({}, p.navSab[i.h] || {});
    if (Object.values(o).reduce((a, b) => a + b, 0) !== i.n) { for (const k in o) delete o[k]; o[saborEnNota(p.nota) || 'Golden Milk'] = i.n; }
    nav[i.h] = o;
  }
  const primera = p.items.map(i => PROD[i.h]).find(Boolean);
  const pct = Number((/(\d+)\s*%/.exec(p.descuento || '') || [])[1]) || 0;
  const n = Object.assign(npNuevo(), {
    edita: { fila: p.fila, num: p.num, pagoAntes: p.cobrado, cobrosDespues: p.cobros.reduce((a, c) => a + c.monto, 0) },
    cliente: p.cliente, tel: p.tel || '', tipo: p.tipo === 'Regalo' ? 'Regalo' : 'Venta', canal: comercio ? 'Comercio' : 'Público',
    tam: primera ? (primera.tipo === 'tarta' ? primera.tam : 0) : 16, items, nav,
    retiro: esFecha(p.retiro) ? p.retiro : '', bloque: p.bloque || '',
    modo: MODOS.some(m => m[0] === p.modalidad) ? p.modalidad : 'Retira en persona',
    envio: p.envio ? String(p.envio) : '', desc: [5, 10, 15].includes(pct) ? pct : 0,
    cobro: p.cobrado ? 'otro' : 'nada', otro: p.cobrado ? String(p.cobrado) : '',
    medio: ['Transferencia', 'Efectivo'].includes(p.medio) ? p.medio : 'Transferencia',
    nota: String(p.nota || '').replace(/^Comercio\.?\s*/i, '')
  });
  const prev = NP; NP = n;
  // respeta el total que figura en la planilla; si después cambiás tartas, descuento o canal, se vuelve a calcular
  if (p.tipo === 'Venta' && npCalc().total !== p.total) { n.totalManual = String(p.total); n.totalAuto = true; }
  NP = prev;
  return n;
}
function precio(h) {
  const p = PROD[h]; if (!p) return null;
  if (NP.canal === 'Comercio' && p.tipo === 'tarta' && !/navidad/i.test(p.sabor) && PRECIO_COMERCIO[p.tam]) return PRECIO_COMERCIO[p.tam];
  const v = D.precios && D.precios[h]; return typeof v === 'number' ? v : null;
}
function npCalc() {
  let sub = 0, sinPrecio = 0, n = 0; const lineas = [];
  for (const h in NP.items) { const q = NP.items[h]; if (!q) continue; n += q; const pr = precio(h); if (pr == null) sinPrecio += q; else sub += pr * q; lineas.push({ h, q, pr }); }
  const desc = Math.round(sub * NP.desc / 100);
  const envio = NP.modo === 'Envío yo' ? numero(NP.envio) : 0;
  const manual = String(NP.totalManual).trim() !== '' ? numero(NP.totalManual) : null;
  const total = manual != null ? manual : sub - desc + envio;
  const sena = Math.floor(Math.max(0, total - envio) * 0.5 / 1000) * 1000; // D-045, D-072
  const cobrado = NP.tipo === 'Regalo' ? 0 : NP.cobro === 'sena' ? sena : NP.cobro === 'todo' ? total : NP.cobro === 'otro' ? numero(NP.otro) : 0;
  return { sub, desc, envio, total, sena, cobrado, sinPrecio, n, lineas, manual };
}
const seg = (campo, opciones, actual) => `<div class="seg" role="group">${opciones.map(([v, t]) => `<button type="button" class="${String(actual) === String(v) ? 'sel' : ''}" aria-pressed="${String(actual) === String(v)}" data-act="np" data-campo="${campo}" data-v="${esc(v)}">${t}</button>`).join('')}</div>`;
function vNuevo(M) {
  const c = npCalc(), h = hoy();
  const tams = [...new Set(Object.values(PROD).filter(p => p.tipo === 'tarta').map(p => p.tam))].sort((a, b) => a - b);
  const opcTam = tams.map(t => [t, t + (tams.length > 3 ? '' : ' cm')]).concat(Object.values(PROD).some(p => p.tipo === 'porcion') ? [[0, 'Porciones']] : []);
  const prods = Object.values(PROD).filter(p => NP.tam === 0 ? p.tipo === 'porcion' : p.tipo === 'tarta' && p.tam === NP.tam).sort((a, b) => esNav(a.h) - esNav(b.h)); // Navidad, al final
  const carga = {}; for (const p of activos(M)) if (esFecha(p.retiro)) carga[p.retiro] = (carga[p.retiro] || 0) + tartasDe(p);
  const fechas = []; for (let i = 0; fechas.length < 12 && i < 20; i++) { const d = addDias(h, i); if (parse(d).getDay() !== 0) fechas.push(d); }
  const clientes = [...new Set((D.pedidos || []).map(p => p.cliente).filter(Boolean))].sort();
  const elegidas = c.lineas, E = NP.edita;
  if (E && esFecha(NP.retiro) && !fechas.includes(NP.retiro)) fechas.unshift(NP.retiro);
  return `
  <div class="fila entre"><h1 class="titulo">${E ? `Editar pedido #${E.num}` : `Pedido #${D.siguiente}`}</h1><button type="button" class="cerrar" data-act="cancelarNuevo" aria-label="Cerrar sin guardar">${svg(X, 18)}</button></div>
  ${E ? '<p class="chico">Cambiá lo que haga falta y tocá «Guardar cambios». El número del pedido y los cobros de saldo no cambian.</p>' : ''}
  <section class="card">
    <label class="campo">Cliente<input list="clientes" autocomplete="off" data-np="cliente" value="${esc(NP.cliente)}" placeholder="Nombre y apellido"></label>
    <datalist id="clientes">${clientes.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
    <label class="campo">WhatsApp (optativo)<input type="tel" inputmode="tel" data-np="tel" value="${esc(NP.tel)}" placeholder="11 2345 6789"></label>
    ${seg('tipo', [['Venta', 'Venta'], ['Regalo', 'Regalo']], NP.tipo)}
    ${NP.tipo === 'Venta' ? seg('canal', [['Público', 'Público'], ['Comercio', 'Comercio']], NP.canal) : ''}
  </section>
  <section class="card">
    <div class="fila entre"><h2 class="h2">Tartas</h2><span class="chico">Tamaño en cm</span></div>
    ${seg('tam', opcTam, NP.tam)}
    <div>${prods.map(p => { const q = NP.items[p.h] || 0, pr = precio(p.h);
      if (esNav(p.h)) { const o = NP.nav[p.h] || {}; return `<div class="nav-bloque"><div class="prod"><span class="dot" style="background:${sab(p.sabor).c}"></span>
        <span class="tx"><b>Navidad ${p.tam}</b><small>Con decoración navideña · ${pr == null ? 'sin precio de lista' : plata(pr)}</small></span><span class="chico">${q ? q + (q === 1 ? ' tarta' : ' tartas') : 'elegí el sabor'}</span></div>
        ${NAV_SABORES.map(s => { const n = o[s] || 0; return `<div class="prod sub"><span class="dot" style="background:${sab(s).c === '#667f99' ? '#C79A2E' : sab(s).c}"></span><span class="tx">${esc(s)}${s === 'Golden Milk' ? ' <small>recomendado</small>' : ''}</span>
          <span class="cont">${n ? `<button type="button" data-act="navCant" data-h="${esc(p.h)}" data-s="${esc(s)}" data-v="-1" aria-label="Una de Navidad ${esc(s)} menos">−</button><b>${n}</b>` : ''}<button type="button" class="mas" data-act="navCant" data-h="${esc(p.h)}" data-s="${esc(s)}" data-v="1" aria-label="Una de Navidad ${esc(s)} más">+</button></span></div>`; }).join('')}</div>`; }
      return `<div class="prod"><span class="dot" style="background:${sab(p.sabor).c}"></span>
      <span class="tx"><b>${esc(nombreItem(p.h))}</b><small>${p.base ? 'Sin decoración · ' : ''}${pr == null ? 'Sin precio de lista' : plata(pr)}</small></span>
      <span class="cont">${q ? `<button type="button" data-act="cant" data-h="${esc(p.h)}" data-v="-1" aria-label="Una menos">−</button><b>${q}</b>` : ''}<button type="button" class="mas" data-act="cant" data-h="${esc(p.h)}" data-v="1" aria-label="Una más de ${esc(nombreItem(p.h))}">+</button></span></div>`; }).join('')}</div>
    ${elegidas.length ? `<div class="tartas">${elegidas.map(l => chipTarta({ h: l.h, n: l.q })).join('')}</div>` : ''}
  </section>
  <section class="card">
    <h2 class="h2">Entrega</h2>
    <div class="chips">${fechas.map(d => `<button type="button" class="chip dch ${NP.retiro === d ? 'sel' : ''}" data-act="np" data-campo="retiro" data-v="${d}" aria-pressed="${NP.retiro === d}">${d === h ? 'Hoy' : cap(DIAS_C[parse(d).getDay()])} ${d.slice(8, 10)}<small>${carga[d] ? carga[d] + (carga[d] === 1 ? ' tarta' : ' tartas') : 'libre'}</small></button>`).join('')}</div>
    <label class="campo">Otra fecha<input type="date" data-np="retiro" value="${esc(NP.retiro)}" ${E ? '' : `min="${h}"`}></label>
    <div class="chips">${BLOQUES.map(b => `<button type="button" class="chip ${NP.bloque === b ? 'sel' : ''}" data-act="np" data-campo="bloque" data-v="${b}" aria-pressed="${NP.bloque === b}">${bloqueTxt(b)}</button>`).join('')}</div>
    ${seg('modo', MODOS, NP.modo)}
    ${NP.modo === 'Envío yo' ? `<label class="campo">Costo del envío<input inputmode="numeric" data-np="envio" value="${esc(NP.envio)}" placeholder="$0"></label>` : ''}
  </section>
  <section class="card">
    <h2 class="h2">Cobro</h2>
    ${NP.tipo === 'Venta' ? `<span class="chico">Descuento</span>${seg('desc', [[0, 'Sin'], [5, '5%'], [10, '10%'], [15, '15%']], NP.desc)}` : ''}
    <div class="cuentas" id="np-cuentas">${cuentasNuevo(c)}</div>
    <label class="campo">Total a mano (si no coincide con la lista)<input inputmode="numeric" data-np="totalManual" value="${esc(NP.totalManual)}" placeholder="Dejalo vacío para usar la cuenta de arriba"></label>
    ${NP.tipo === 'Venta' ? `
      <span class="chico">${E ? '¿Cuánto pagó al encargar?' : '¿Cuánto pagó ahora?'}</span>
      ${E && E.cobrosDespues ? `<p class="chico">Además tiene ${plata(E.cobrosDespues)} en cobros de saldo cargados aparte: esos no se cambian acá.</p>` : ''}
      ${seg('cobro', [['sena', 'Seña'], ['todo', 'Todo'], ['nada', 'Nada'], ['otro', 'Otro']], NP.cobro)}
      ${NP.cobro === 'otro' ? `<label class="campo">Monto que pagó<input inputmode="numeric" data-np="otro" value="${esc(NP.otro)}" placeholder="$0"></label>` : ''}
      ${NP.cobro !== 'nada' ? seg('medio', [['Transferencia', 'Transferencia'], ['Efectivo', 'Efectivo']], NP.medio) : ''}` : ''}
    <label class="campo">Nota (optativa)<textarea data-np="nota" placeholder="Dedicatoria, dirección del envío, lo que haga falta">${esc(NP.nota)}</textarea></label>
  </section>`;
}
function cuentasNuevo(c) {
  return `${c.sinPrecio ? `<div class="aviso">${c.sinPrecio === 1 ? 'Hay 1 tarta' : `Hay ${c.sinPrecio} tartas`} sin precio de lista: poné el total a mano.</div>` : ''}
    <div class="fila"><span>Tartas</span><span>${plata(c.sub)}</span></div>
    ${c.desc ? `<div class="fila"><span>Descuento ${NP.desc}%</span><span>−${plata(c.desc)}</span></div>` : ''}
    ${c.envio ? `<div class="fila"><span>Envío</span><span>${plata(c.envio)}</span></div>` : ''}
    <div class="fila total"><span>Total${c.manual != null ? ' (a mano)' : ''}</span><span>${plata(c.total)}</span></div>
    ${NP.tipo === 'Venta' ? `<div class="fila"><span>Seña del 50%${c.envio ? ', sin el envío' : ''}</span><span>${plata(c.sena)}</span></div>
    <div class="fila"><span>Queda por cobrar</span><span>${plata(Math.max(0, c.total - c.cobrado - (NP.edita ? NP.edita.cobrosDespues : 0)))}</span></div>` : '<div class="fila"><span>Regalo: no se cobra</span><span></span></div>'}`;
}
function barraNuevo() {
  const c = npCalc();
  return `<div><span class="tot"><span class="chico">${c.n} ${c.n === 1 ? 'tarta' : 'tartas'}</span><b id="np-total">${plata(c.total)}</b></span>
    <button type="button" class="btn pri" data-act="guardarPedido">${NP.edita ? 'Guardar cambios' : 'Guardar pedido'}</button></div>`;
}
// Al editar, el total viejo de la planilla queda fijo hasta que cambia algo que mueve el precio.
function npSoltarTotal() { if (NP && NP.totalAuto) { NP.totalManual = ''; NP.totalAuto = false; toast('El total se recalculó con los precios de lista. Si querés otro, ponelo a mano.'); } }
function npRefrescarCuentas() { const c = npCalc(); const a = $('#np-cuentas'); if (a) a.innerHTML = cuentasNuevo(c); const t = $('#np-total'); if (t) t.textContent = plata(c.total); }

/* ============ Hojas (detalle, cobro, fecha, conexión) ============ */
function hoja(titulo, cuerpo) {
  return `<div class="velo"><button type="button" class="cerrar-fondo" data-act="cerrar" aria-label="Cerrar"></button>
    <div class="hoja" role="dialog" aria-modal="true" aria-label="${esc(titulo)}"><span class="asa"></span>
    <div class="hoja-cab"><h2>${titulo}</h2><button type="button" class="cerrar" data-act="cerrar" aria-label="Cerrar">${svg(X, 18)}</button></div>${cuerpo}</div></div>`;
}
function renderSheet(M) {
  const S = UI.sheet, el = $('#sheet');
  if (!S) { el.innerHTML = ''; return; }
  const p = S.f ? M.find(x => x.fila === S.f) : null;
  if (S.f && !p) { UI.sheet = null; el.innerHTML = ''; return; }
  let html = '';
  if (S.t === 'ver') html = hojaPedido(p);
  else if (S.t === 'remito') {
    const R = lineasRemito(p), sinPrecio = R.lineas.some(l => !l.unit);
    html = hoja(`Detalle para ${esc(p.cliente)}`, `
      ${S.img ? `<img src="${S.img}" alt="Detalle del pedido #${p.num} con precios" style="width:100%;border-radius:12px;border:1px solid var(--linea)">` : '<p class="vacio">Armando la imagen…</p>'}
      ${sinPrecio ? '<p class="aviso">Hay productos sin precio en la pestaña Precios: quedan con «—».</p>' : ''}
      ${S.img ? `<button type="button" class="btn pri" data-act="compartirRemito">Compartir (WhatsApp)</button>
      <button type="button" class="btn" data-act="bajarRemito">Guardar la imagen</button>` : ''}
      <button type="button" class="btn" data-act="ver" data-f="${p.fila}">Volver al pedido</button>
      <p class="chico">Precios de la pestaña Precios. Si el total del pedido es menor, la diferencia figura como descuento.</p>`);
  } else if (S.t === 'cliente') { const c = clientes(M).find(x => x.k === S.k); if (!c) { UI.sheet = null; el.innerHTML = ''; return; } html = hojaCliente(c); }
  else if (S.t === 'cobrar') html = hoja(`Cobro del #${p.num}`, `
    <p class="chico">${esc(p.cliente)} · total ${plata(p.total)} · ya pagó ${plata(p.cobradoTot)}</p>
    <label class="campo">Monto<input id="c-monto" inputmode="numeric" data-sh="monto" value="${esc(S.monto ?? (p.saldo || ''))}" placeholder="$0" style="font-family:var(--serif);font-size:26px"></label>
    ${seg('medioCobro', [['Transferencia', 'Transferencia'], ['Efectivo', 'Efectivo']], S.medio || 'Transferencia')}
    <button type="button" class="btn pri" data-act="guardarCobro">Guardar cobro</button>
    <p class="chico">Queda en la planilla como «Cobro de saldo» con la fecha de hoy.</p>`);
  else if (S.t === 'fecha') {
    const h = hoy(), fechas = []; for (let i = 0; fechas.length < 12 && i < 20; i++) { const d = addDias(h, i); if (parse(d).getDay() !== 0) fechas.push(d); }
    html = hoja(`Cambiar la fecha del #${p.num}`, `
      <p class="chico">Ahora: ${fDia(p.retiro)}${p.bloque ? ', ' + esc(bloqueTxt(p.bloque)) : ''}</p>
      <div class="chips">${fechas.map(d => `<button type="button" class="chip ${S.retiro === d ? 'sel' : ''}" data-act="sh" data-campo="retiro" data-v="${d}">${cap(fDia(d))}</button>`).join('')}</div>
      <label class="campo">Otra fecha<input type="date" id="f-otra" value="${esc(S.retiro || '')}" data-sh="retiro"></label>
      <div class="chips">${BLOQUES.map(b => `<button type="button" class="chip ${S.bloque === b ? 'sel' : ''}" data-act="sh" data-campo="bloque" data-v="${b}">${bloqueTxt(b)}</button>`).join('')}</div>
      <button type="button" class="btn pri" data-act="guardarFecha">Guardar la fecha nueva</button>
      <p class="chico">Se cambia en la planilla y queda anotado el cambio. Los pasos de cocina se reacomodan solos.</p>`);
  } else if (S.t === 'cancelar') html = hoja(`¿Cancelar el #${p.num}?`, `
    <p>${esc(p.cliente)} · ${fDia(p.retiro)} · ${plata(p.total)}</p>
    <p class="chico">Sale de Producción y Entregas. La fila de la planilla no se borra: queda anotado que se canceló (en la pestaña App). ${p.cobradoTot ? `Ya pagó ${plata(p.cobradoTot)}: acordá con el cliente qué pasa con la seña.` : ''}</p>
    <div class="acciones"><button type="button" class="btn" data-act="cerrar">No, volver</button><button type="button" class="btn peligro" data-act="confirmarCancelar">Sí, cancelar</button></div>`);
  else if (S.t === 'elegirCobro') {
    const l = activos(M).filter(x => x.saldo > 0).sort(porBloque);
    html = hoja('¿De qué pedido?', l.length ? l.map(x => `<button type="button" class="ped" style="box-shadow:none;border:1px solid var(--linea)" data-act="cobrar" data-f="${x.fila}">
      <div class="fila entre"><b>#${x.num} · ${esc(x.cliente)}</b><span class="pill amb">${plata(x.saldo)}</span></div><span class="chico">${fRel(x.retiro)}</span></button>`).join('') : '<p class="vacio">No hay pedidos con saldo.</p>');
  } else if (S.t === 'moverBases') {
    const T = tareas(M).filter(t => t.dia === UI.dia && t.paso === 'base' && !t.hecho);
    const h = hoy(), ops = [];
    for (let i = 0; i < 10; i++) { const d = addDias(h, i); if (d !== UI.dia) ops.push(d); }
    const tarde = d => T.filter(t => diaPlan(t.p, t.it, 'relleno') <= d).length;
    const chip = d => { const n = tarde(d), dom = parse(d).getDay() === 0; return `<button type="button" class="chip dch" data-act="moverA" data-v="${d}">${d === h ? 'Hoy' : cap(fDia(d))}<small>${n ? `${n} ${n === 1 ? 'llega' : 'llegan'} tarde` : dom ? 'domingo · a tiempo' : 'a tiempo'}</small></button>`; };
    html = hoja('Pasar la tanda de bases', `<p class="chico">Cada base tiene que estar lista antes de su relleno. Igual podés elegir el día que quieras: la app te avisa si alguna queda tarde.</p>
      <div class="chips">${ops.map(chip).join('')}</div>
      <label class="campo">Otro día<input type="date" data-sh="destino" value="${esc(S.destino || '')}" min="${h}"></label>
      ${esFecha(S.destino) ? `<button type="button" class="btn pri" data-act="moverA" data-v="${S.destino}">Pasar al ${fDia(S.destino)}${tarde(S.destino) ? ` (${tarde(S.destino)} ${tarde(S.destino) === 1 ? 'llega' : 'llegan'} tarde)` : ''}</button>` : ''}`);
  } else if (S.t === 'gasto') {
    const conceptos = [...new Set((D.gastos || []).map(g => g.concepto).filter(Boolean))].sort();
    const chipsDe = (campo, lista) => `<div class="chips">${lista.map(x => `<button type="button" class="chip ${S[campo] === x ? 'sel' : ''}" aria-pressed="${S[campo] === x}" data-act="sh" data-campo="${campo}" data-v="${esc(x)}">${esc(x === 'MercadoPago' ? 'Mercado Pago' : x)}</button>`).join('')}</div>`;
    html = hoja('Cargar gasto', `
      <label class="campo">Monto<input id="g-monto" inputmode="decimal" data-sh="monto" value="${esc(S.monto || '')}" placeholder="$0" style="font-family:var(--serif);font-size:26px"></label>
      <label class="campo">En qué<input list="conceptos" autocomplete="off" data-sh="concepto" value="${esc(S.concepto || '')}" placeholder="Dietética, cajas, Meta…"></label>
      <datalist id="conceptos">${conceptos.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
      <span class="chico">Categoría</span>${chipsDe('cat', CATEGORIAS)}
      <span class="chico">Cómo se pagó</span>${chipsDe('medio', MEDIOS_GASTO)}
      ${S.medio === 'Tarjeta' ? `<span class="chico">Cuotas</span>${chipsDe('cuotas', ['1', '3', '6', '9', '12'])}
      <label class="campo">Otra cantidad de cuotas<input inputmode="numeric" data-sh="cuotas" value="${esc(['1', '3', '6', '9', '12'].includes(String(S.cuotas || '1')) ? '' : S.cuotas)}" placeholder="Ej.: 2"></label>
      ${Number(S.cuotas) > 1 && numero(S.monto) > 0 ? `<p class="chico">Cada mes va a contar ${plata(numero(S.monto) / Number(S.cuotas))}, desde el mes de la compra.</p>` : ''}` : ''}
      <span class="chico">Comprobante</span>${chipsDe('comp', COMPROBANTES)}
      <label class="campo">Fecha<input type="date" data-sh="fecha" value="${esc(S.fecha)}" max="${hoy()}"></label>
      <label class="campo">Proveedor (optativo)<input data-sh="proveedor" value="${esc(S.proveedor || '')}"></label>
      <label class="campo">Nota (optativa)<input data-sh="nota" value="${esc(S.nota || '')}" placeholder="Dólares, lo que haga falta"></label>
      <button type="button" class="btn pri" data-act="guardarGasto">Guardar gasto</button>
      <p class="chico">Queda en la planilla con las mismas columnas que el formulario de gastos.</p>`);
  } else if (S.t === 'config') html = hoja('Conexión con la planilla', `
    <p class="chico">La URL y la clave salen del Apps Script de la planilla (ver LEEME). Se guardan solo en este celu.</p>
    <label class="campo">URL de la aplicación web<input id="cf-url" value="${esc(CONF.url || '')}" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>
    <label class="campo">Clave<input id="cf-clave" value="${esc(CONF.clave || '')}" autocomplete="off"></label>
    <button type="button" class="btn pri" data-act="guardarConf">Guardar y probar</button>
    ${D && D.leido ? `<p class="chico">Última lectura de la planilla: ${new Date(D.leido).toLocaleString('es-AR')}</p>` : ''}
    ${COLA.length ? `<p class="chico">Hay ${COLA.length} ${COLA.length === 1 ? 'cambio' : 'cambios'} esperando para subir.</p>` : ''}`);
  el.innerHTML = html;
}
function hojaPedido(p) {
  const lineas = p.items.map(i => `<div class="dato"><span><span class="dot" style="background:${colorItem(i.h)}"></span> ${esc(nombreItem(i.h))}${navTxt(p, i.h) ? `<br><small class="chico">${esc(navTxt(p, i.h))}</small>` : ''}</span><span>×${i.n}</span></div>`).join('');
  const cobros = p.cobros.map(c => `<div class="dato"><span>Cobro ${fCorta(c.fecha)} · ${esc(c.medio)}</span><span>${plata(c.monto)}</span></div>`).join('');
  const verCli = `<button type="button" class="btn" data-act="verCliente" data-v="${esc(claveCliente(p.cliente))}">Ver cliente</button>`;
  const recien = UI.sheet && UI.sheet.nuevo;
  return hoja(`#${p.num} · ${esc(p.cliente)}`, `
    ${recien && !p.cancelado ? `<div class="aviso" style="display:flex;flex-direction:column;gap:10px">Pedido guardado. ¿Le mandás el detalle con los precios?<button type="button" class="btn pri" data-act="remito" data-f="${p.fila}">Armar detalle para el cliente</button></div>` : ''}
    <div class="fila" style="flex-wrap:wrap">${pillCobro(p)}${p.entregado && !p.cancelado ? `<span class="pill ok">Entregado ${fCorta(p.entregado)}</span>` : ''}${p.tipo === 'Regalo' ? '' : ''}</div>
    <div>
      <div class="dato"><span>Entrega</span><span>${fDia(p.retiro)}${p.bloque ? ' · ' + esc(bloqueTxt(p.bloque)) : ''}</span></div>
      <div class="dato"><span>Cómo</span><span>${esc(p.modalidad)}${p.envio ? ' · envío ' + plata(p.envio) : ''}</span></div>
      ${lineas}
      <div class="dato"><span>Total${p.descuento && /\d/.test(p.descuento) ? ' (desc. ' + esc(p.descuento) + ')' : ''}</span><span>${plata(p.total)}</span></div>
      ${p.cobrado ? `<div class="dato"><span>Pagó al encargar · ${esc(p.medio)}</span><span>${plata(p.cobrado)}</span></div>` : ''}
      ${cobros}
      ${p.tipo === 'Venta' ? `<div class="dato"><span>Saldo</span><span>${plata(p.saldo)}</span></div>` : ''}
      ${p.nota ? `<div class="dato"><span>Nota</span><span>${esc(p.nota)}</span></div>` : ''}
      ${p.cambios ? `<div class="dato"><span>Cambios de fecha</span><span>${esc(p.cambios)}</span></div>` : ''}
      <div class="dato"><span>Cargado</span><span>${fCorta(p.fechaPedido)}</span></div>
    </div>
    <div class="acciones">
      ${p.saldo > 0 && !p.cancelado ? `<button type="button" class="btn pri" data-act="cobrar" data-f="${p.fila}">Cobrar ${plata(p.saldo)}</button>` : ''}
      ${p.cancelado ? '' : `<button type="button" class="btn" data-act="editar" data-f="${p.fila}">Editar</button>`}
      ${p.cancelado ? '' : p.entregado ? `<button type="button" class="btn" data-act="entregada" data-f="${p.fila}" data-v="no">Deshacer entregado</button>` : `<button type="button" class="btn" data-act="entregada" data-f="${p.fila}">Entregado</button>`}
      ${p.cancelado || p.entregado ? '' : `<button type="button" class="btn" data-act="fecha" data-f="${p.fila}">Cambiar fecha</button>`}
      ${p.tel ? `<a class="btn" href="${wa(p.tel)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
      ${p.cancelado ? '' : `<button type="button" class="btn" data-act="remito" data-f="${p.fila}">Detalle para el cliente</button>`}
      <button type="button" class="btn" data-act="copiar" data-f="${p.fila}">Copiar detalle</button>
      ${p.cancelado ? '' : verCli}
      ${p.cancelado ? `<button type="button" class="btn" data-act="reactivar" data-f="${p.fila}">Volver a activar</button>` : p.entregado ? '' : `<button type="button" class="btn peligro" data-act="cancelar" data-f="${p.fila}">Cancelar pedido</button>`}
    </div>`);
}
function textoPedido(p) {
  return [`Pedido #${p.num} · ${p.cliente}`, ...p.items.map(i => `${nombreItem(i.h)} ×${i.n}${navTxt(p, i.h) ? ` (${navTxt(p, i.h)})` : ''}`),
    `Total ${plata(p.total)}${p.tipo === 'Venta' ? ` · Pagado ${plata(p.cobradoTot)} · Saldo ${plata(p.saldo)}` : ''}`,
    `Entrega: ${fDia(p.retiro)}${p.bloque ? ', ' + bloqueTxt(p.bloque) : ''} · ${p.modalidad}`].join('\n');
}

/* ============ Acciones ============ */
const pedidoDe = f => modelo().find(p => p.fila === Number(f));
const ACC = {
  tab: d => { UI.tab = d.v; UI.sheet = null; window.scrollTo(0, 0); render(); window.scrollTo(0, 0); },
  irDia: d => { UI.dia = d.v; ACC.tab({ v: 'produccion' }); },
  dia: d => { UI.dia = d.v; render(); },
  vistaEnt: d => { UI.vistaEnt = d.v; render(); },
  calcCant: d => { const q = Math.max(0, Math.min(99, (CALC.sel[d.k] || 0) + Number(d.v))); if (q) CALC.sel[d.k] = q; else delete CALC.sel[d.k]; CALC.origen = ''; guardarCalc(); render(); },
  calcCargar: d => {
    const h = hoy(), man = parse(addDias(h, 1)).getDay() === 0 ? addDias(h, 2) : addDias(h, 1);
    const [a, b] = { hoy: [h, h], man: [man, man], sem: [h, addDias(h, 6)] }[d.v];
    const x = rellenosEntre(modelo(), a, b);
    CALC.sel = x.sel; CALC.sinReceta = x.sinReceta; CALC.navidad = x.navidad; CALC.origen = d.v; guardarCalc(); render();
  },
  calcCero: () => { CALC.sel = {}; CALC.sinReceta = null; CALC.navidad = null; CALC.origen = ''; guardarCalc(); render(); window.scrollTo(0, 0); },
  calcTab: d => { CALC.tab = d.v; guardarCalc(); render(); },
  calDia: d => { UI.calDia = d.v; render(); },
  calMes: d => { UI.calMes = sumarMes(UI.calMes, Number(d.v)); render(); },
  calHoy: () => { UI.calDia = hoy(); UI.calMes = UI.calDia.slice(0, 7); render(); },
  nuevoDia: d => { if (!NP || NP.edita) NP = npNuevo(); NP.retiro = d.v; ACC.nuevo(); },
  pedVista: d => { UI.pedVista = d.v; UI.buscar = ''; render(); },
  ordenCli: d => { UI.ordenCli = d.v; render(); },
  verCliente: d => { UI.sheet = { t: 'cliente', k: d.v }; render(); },
  filtro: d => { UI.filtro = d.v; if (UI.tab !== 'pedidos') ACC.tab({ v: 'pedidos' }); else render(); },
  refrescar: () => sincronizar(),
  config: () => { UI.sheet = { t: 'config' }; render(); },
  cerrar: () => { UI.sheet = null; render(); },
  ver: d => { UI.sheet = { t: 'ver', f: Number(d.f) }; render(); },
  cobrar: d => { UI.sheet = { t: 'cobrar', f: Number(d.f), medio: 'Transferencia' }; render(); setTimeout(() => { const i = $('#c-monto'); if (i) i.select(); }, 50); },
  elegirCobro: () => { UI.sheet = { t: 'elegirCobro' }; render(); },
  mes: d => { UI.mes = d.v; render(); },
  gasto: () => { if (!D) { ACC.config(); return; } UI.sheet = { t: 'gasto', cat: '', medio: 'Efectivo', comp: 'Sin comprobante', fecha: hoy(), cuotas: '1' }; render(); setTimeout(() => { const i = $('#g-monto'); if (i) i.focus(); }, 50); },
  guardarGasto: async () => {
    const S = UI.sheet, monto = numero(S.monto);
    const falta = !(monto > 0) ? 'Poné el monto.' : !String(S.concepto || '').trim() ? 'Poné en qué se gastó.' : !S.cat ? 'Elegí la categoría.' : !esFecha(S.fecha) ? 'Elegí la fecha.' : '';
    if (falta) { toast(falta); return; }
    const cuotas = S.medio === 'Tarjeta' ? Math.round(Number(S.cuotas) || 1) : 1;
    if (cuotas < 1 || cuotas > 48) { toast('Revisá la cantidad de cuotas.'); return; }
    const gasto = { monto, concepto: S.concepto.trim(), cat: S.cat, medio: S.medio, comp: S.comp, fecha: S.fecha, proveedor: String(S.proveedor || '').trim(), nota: String(S.nota || '').trim(), cuotas };
    const j = await enviar('gasto', { gasto });
    if (j) { UI.sheet = null; UI.mes = S.fecha.slice(0, 7); render(); toast(`Gasto de ${plata(monto)}${cuotas > 1 ? ` en ${cuotas} cuotas de ${plata(monto / cuotas)}` : ''} guardado en la planilla.`); }
  },
  fecha: d => { const p = pedidoDe(d.f); UI.sheet = { t: 'fecha', f: p.fila, retiro: p.retiro >= hoy() ? p.retiro : '', bloque: p.bloque }; render(); },
  sh: d => { UI.sheet[d.campo] = d.v; render(); },
  cancelar: d => { UI.sheet = { t: 'cancelar', f: Number(d.f) }; render(); },
  confirmarCancelar: () => { const p = pedidoDe(UI.sheet.f); UI.sheet = null; marcar([[p.num, 'cancelado', hoy()]]); toast(`Pedido #${p.num} cancelado.`); },
  reactivar: d => { const p = pedidoDe(d.f); marcar([[p.num, 'cancelado', '']]); toast(`Pedido #${p.num} activo de nuevo.`); },
  entregada: d => { const p = pedidoDe(d.f); const deshacer = d.v === 'no'; marcar([[p.num, 'entregado', deshacer ? 'no' : hoy()]]); if (!deshacer) toast(`#${p.num} entregado.${p.saldo > 0 ? ' Queda un saldo de ' + plata(p.saldo) + '.' : ''}`); },
  remito: async d => {
    const p = pedidoDe(d.f); UI.sheet = { t: 'remito', f: p.fila }; render();
    try { const cv = await dibujarRemito(p); if (UI.sheet && UI.sheet.t === 'remito') { UI.sheet.img = cv.toDataURL('image/png'); render(); } }
    catch (e) { toast('No se pudo armar el detalle.'); }
  },
  compartirRemito: async () => {
    const S = UI.sheet, p = pedidoDe(S.f), nombre = nombreRemito(p);
    const blob = await (await fetch(S.img)).blob(), file = new File([blob], nombre, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); } catch (e) { /* lo cerró sin compartir */ }
    } else ACC.bajarRemito();
  },
  bajarRemito: () => { const S = UI.sheet, a = document.createElement('a'); a.href = S.img; a.download = nombreRemito(pedidoDe(S.f)); a.click(); },
  copiar: async d => { const p = pedidoDe(d.f); try { await navigator.clipboard.writeText(textoPedido(p)); toast('Detalle copiado: pegalo en WhatsApp.'); } catch (e) { toast('No se pudo copiar.'); } },
  todas: d => { const l = tareas(modelo()).filter(t => t.dia === UI.dia && t.paso === d.v && !t.hecho); marcar(l.map(t => [t.p.num, 'paso:' + t.paso + ':' + t.it.clave, hoy()])); },
  moverBases: () => { UI.sheet = { t: 'moverBases' }; render(); },
  moverA: d => {
    const l = tareas(modelo()).filter(t => t.dia === UI.dia && t.paso === 'base' && !t.hecho);
    const tarde = l.filter(t => diaPlan(t.p, t.it, 'relleno') <= d.v).length;
    UI.sheet = null; UI.dia = d.v; marcar(l.map(t => [t.p.num, 'base:' + t.it.clave, d.v]));
    toast(`${l.length} ${l.length === 1 ? 'base pasada' : 'bases pasadas'} al ${fDia(d.v)}.${tarde ? ` Ojo: ${tarde} ${tarde === 1 ? 'queda' : 'quedan'} para después de su relleno.` : ''}`);
  },
  guardarCobro: async () => {
    const p = pedidoDe(UI.sheet.f), monto = numero($('#c-monto').value), medio = UI.sheet.medio || 'Transferencia';
    if (!(monto > 0)) { toast('Poné el monto cobrado.'); return; }
    const j = await enviar('cobro', { num: p.num, monto, medio, fecha: hoy() });
    if (j) { UI.sheet = null; render(); toast(`Cobro de ${plata(monto)} del #${p.num} guardado en la planilla.`); }
  },
  guardarFecha: async () => {
    const S = UI.sheet, p = pedidoDe(S.f);
    if (!esFecha(S.retiro)) { toast('Elegí la fecha nueva.'); return; }
    const j = await enviar('fecha', { fila: p.fila, num: p.num, retiro: S.retiro, bloque: S.bloque || '' });
    if (j) { UI.sheet = { t: 'ver', f: p.fila }; render(); toast(`#${p.num} pasa al ${fDia(S.retiro)}.`); }
  },
  guardarConf: async () => {
    CONF = { url: $('#cf-url').value.trim(), clave: $('#cf-clave').value.trim() }; guardarLS(K_CONF, CONF);
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(CONF.url)) { toast('La URL tiene que empezar con https://script.google.com/'); return; }
    estado('Probando…');
    try { const j = await llamar('leer'); aplicar(j.datos); estado(''); UI.sheet = null; render(); toast(`Conectada: ${j.datos.pedidos.length} pedidos en la planilla.`); }
    catch (e) { estado(''); toast(msgError(e)); }
  },
  // Nuevo pedido
  nuevo: () => { if (!D) { ACC.config(); return; } if (!NP || NP.edita) NP = npNuevo(); UI.tab = 'nuevo'; UI.sheet = null; render(); window.scrollTo(0, 0); },
  editar: d => { const p = pedidoDe(d.f); if (!p) return; NP = npDesde(p); UI.tab = 'nuevo'; UI.sheet = null; render(); window.scrollTo(0, 0); },
  cancelarNuevo: () => {
    if (NP && NP.edita) { if (confirm('¿Salir sin guardar los cambios?')) { const f = NP.edita.fila; NP = null; ACC.tab({ v: 'pedidos' }); UI.sheet = { t: 'ver', f }; render(); } return; }
    const vacio = !NP || (!NP.cliente && !Object.values(NP.items).some(Boolean)); if (vacio || confirm('¿Salir sin guardar el pedido?')) { NP = null; ACC.tab({ v: 'pedidos' }); }
  },
  np: d => { const v = ['tam', 'desc'].includes(d.campo) ? Number(d.v) : d.v; NP[d.campo] = v; if (['desc', 'canal', 'tipo', 'modo'].includes(d.campo)) npSoltarTotal(); if (d.campo === 'tipo' && v === 'Regalo') NP.cobro = 'nada'; if (d.campo === 'tipo' && v === 'Venta') NP.cobro = 'sena'; render(); },
  cant: d => { NP.items[d.h] = Math.max(0, (NP.items[d.h] || 0) + Number(d.v)); npSoltarTotal(); render(); },
  // Tarta de Navidad: se elige por sabor; la cantidad de la columna «Especial Navidad» es la suma
  navCant: d => {
    const o = NP.nav[d.h] = NP.nav[d.h] || {};
    o[d.s] = Math.max(0, (o[d.s] || 0) + Number(d.v)); if (!o[d.s]) delete o[d.s];
    NP.items[d.h] = Object.values(o).reduce((a, b) => a + b, 0);
    npSoltarTotal(); render();
  },
  guardarPedido: async () => {
    const c = npCalc();
    const falta = !NP.cliente.trim() ? 'Falta el nombre del cliente.' : !c.n ? 'Agregá al menos una tarta.' : !esFecha(NP.retiro) ? 'Elegí la fecha de entrega.' : c.sinPrecio && c.manual == null ? 'Hay tartas sin precio: poné el total a mano.' : '';
    if (falta) { toast(falta); return; }
    const { items, golden } = juntarGolden(c.lineas.map(l => ({ h: l.h, n: l.q })));
    const goldenJson = Object.keys(golden).length ? JSON.stringify(golden) : '';
    const pedido = {
      tipo: NP.tipo, cliente: NP.cliente.trim(), tel: NP.tel.trim(),
      items, total: c.total,
      modalidad: NP.modo, retiro: NP.retiro, bloque: NP.bloque, envio: c.envio,
      cobrado: c.cobrado, medio: NP.tipo === 'Regalo' ? 'Regalo' : NP.medio,
      descuento: NP.desc ? NP.desc + '%' : 'Sin descuento',
      nota: [NP.canal === 'Comercio' && NP.tipo === 'Venta' ? 'Comercio' : '', NP.nota.trim()].filter(Boolean).join('. ')
    };
    // Sabores de las tartas de Navidad, para la pestaña App
    const nav = {}; for (const l of c.lineas) if (esNav(l.h) && NP.nav[l.h]) nav[l.h] = NP.nav[l.h];
    const navJson = Object.keys(nav).length ? JSON.stringify(nav) : '';
    if (NP.edita) {
      const E = NP.edita;
      const viejo = pedidoDe(E.fila), antes = (viejo || {}).navSab || {}, teniaGolden = !!(viejo && viejo.g('golden milk'));
      const j = await enviar('editar', { pedido: Object.assign(pedido, { fila: E.fila, num: E.num }) });
      if (j && (navJson || Object.keys(antes).length)) marcar([[E.num, 'sabores navidad', navJson]]);
      if (j && (goldenJson || teniaGolden)) marcar([[E.num, 'golden milk', goldenJson]]);
      if (j) { NP = null; UI.tab = 'pedidos'; const p = modelo().find(x => x.num === E.num); UI.sheet = p ? { t: 'ver', f: p.fila } : null; render(); toast(`Pedido #${E.num} actualizado en la planilla.`); }
      return;
    }
    const j = await enviar('pedido', { pedido });
    if (j && navJson) marcar([[j.num, 'sabores navidad', navJson]]);
    if (j && goldenJson) marcar([[j.num, 'golden milk', goldenJson]]);
    if (j) { NP = null; UI.tab = 'pedidos'; UI.filtro = 'proximos'; const p = modelo().filter(x => x.num === j.num).pop(); UI.sheet = p ? { t: 'ver', f: p.fila, nuevo: true } : null; render(); toast(`Pedido #${j.num} guardado. Ya está en Producción y Entregas.`); }
  }
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || b.tagName === 'INPUT') return;
  const f = ACC[b.dataset.act]; if (f) { e.preventDefault(); f(b.dataset, b); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.act === 'paso') marcar([[t.dataset.num, 'paso:' + t.dataset.paso + ':' + t.dataset.h, t.checked ? hoy() : t.dataset.h.includes('#') ? 'no' : '']]);
  if (t.dataset.np === 'retiro' && t.type === 'date') { NP.retiro = t.value; render(); }
  if (t.dataset.sh && t.type === 'date' && UI.sheet) { UI.sheet[t.dataset.sh] = t.value; render(); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.np && t.type !== 'date') { NP[t.dataset.np] = t.value; if (t.dataset.np === 'totalManual') NP.totalAuto = false; npRefrescarCuentas(); }
  if (t.dataset.sh && t.type !== 'date' && UI.sheet) UI.sheet[t.dataset.sh] = t.value;
  if (t.dataset.campo === 'buscar') {
    UI.buscar = t.value;
    const pos = t.selectionStart; render(); const i = $('[data-campo="buscar"]'); if (i) { i.focus(); i.setSelectionRange(pos, pos); }
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && UI.sheet) ACC.cerrar(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
window.addEventListener('online', sincronizar);

// Medio de cobro dentro de la hoja de cobro (usa el mismo selector que el pedido nuevo).
const npOriginal = ACC.np;
ACC.np = d => { if (d.campo === 'medioCobro') { UI.sheet.medio = d.v; render(); return; } npOriginal(d); };

compactarCola();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
render();
sincronizar();
