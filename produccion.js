/* ÉBANO · App — fórmulas del cálculo de producción.
   Copiadas del artefacto «ÉBANO · Cálculo de producción» (recetario de desarrollo 2026).
   EDITAR ACÁ si cambia una fórmula. Los valores son gramos por molde, en el orden 10 / 16 / 20 / 22 cm. */
var PROD_TAMS = [10, 16, 20, 22];
var PROD_RELLENO = { 10: 310, 16: 710, 20: 1250, 22: 1500 }; // gramos de relleno por tarta
var PROD_HORNO = { 10: 11, 16: 15, 20: 20, 22: 25 };         // minutos de horno por tarta

var PROD_CRUMBLE = {
  masaCruda: { 10: 66.4, 16: 170.2, 20: 265.4, 22: 321.3 },
  reconstruido: { 10: 62.8, 16: 161.1, 20: 251.0, 22: 304.0 },
  etapa1: [['Harina de almendra', .25], ['Harina de arroz integral', .28],
    ['Azúcar de coco', .20], ['Sal', .004], ['Aceite de coco', .20], ['Agua', .066]],
  etapa2: [['Manteca de cacao', .0594], ['Aceite de coco', .0396]]
};

var PROD_RECETAS = [
  { n: 'Café', c: '#6A3F28', ing: {
    'Castañas de caju': [88.4, 202.4, 356.4, 427.7],
    'Café concentrado': [56.8, 130.1, 229.1, 274.9],
    'Agua': [75.8, 173.5, 305.5, 366.6],
    'Azúcar de coco': [35.5, 81.2, 142.9, 171.5],
    'Almidón de maíz': [14.2, 32.5, 57.3, 68.7],
    'Manteca de cacao': [11.0, 25.3, 44.6, 53.5],
    'Aceite de coco': [9.5, 21.7, 38.2, 45.8],
    'Leche de coco en polvo': [6.9, 15.9, 28.0, 33.6],
    'Cacao amargo': [3.2, 7.2, 12.7, 15.3],
    'Levadura nutricional': [2.5, 5.8, 10.2, 12.2],
    'Lecitina de soja': [2.1, 4.7, 8.3, 9.9],
    'Agar-agar': [1.9, 4.3, 7.6, 9.2],
    'Extracto de vainilla': [1.6, 3.6, 6.4, 7.6],
    'Sal': [0.7, 1.6, 2.8, 3.4] },
    cafe: { molido: [7.4, 16.9, 29.8, 35.7], agua: [73.3, 167.9, 295.6, 354.7] } },

  { n: 'Avellanas', c: '#8A9A3B', ing: {
    'Castañas de caju': [62.9, 144.2, 253.8, 304.6],
    'Pasta de avellanas': [37.8, 86.5, 152.3, 182.7],
    'Agua': [132.2, 302.7, 533.0, 639.6],
    'Azúcar de coco': [34.6, 79.3, 139.6, 167.5],
    'Aceite de coco': [18.9, 43.2, 76.1, 91.4],
    'Almidón de maíz': [14.2, 32.4, 57.1, 68.5],
    'Cacao amargo': [3.1, 7.2, 12.7, 15.2],
    'Lecitina de soja': [1.9, 4.3, 7.6, 9.1],
    'Agar-agar': [1.9, 4.3, 7.6, 9.1],
    'Extracto de vainilla': [1.6, 3.6, 6.3, 7.6],
    'Sal': [0.9, 2.2, 3.8, 4.6] } },

  { n: 'Chocolate y naranja', c: '#E8742C', ing: {
    'Agua': [173.2, 396.8, 698.6, 838.3],
    'Jugo de naranja': [18.4, 42.1, 74.2, 89.0],
    'Chocolate República del Cacao 65%': [73.6, 168.5, 296.7, 356.1],
    'Cacao amargo': [4.6, 10.5, 18.5, 22.3],
    'Azúcar de coco': [18.4, 42.1, 74.2, 89.0],
    'Almidón de maíz': [13.8, 31.6, 55.6, 66.8],
    'Manteca de cacao': [3.1, 7.0, 12.4, 14.8],
    'Lecitina de soja': [1.2, 2.8, 4.9, 5.9],
    'Extracto de vainilla': [1.2, 2.8, 4.9, 5.9],
    'Ralladura de naranja': [1.5, 3.5, 6.2, 7.4],
    'Sal': [0.9, 2.1, 3.7, 4.5] } },

  { n: 'Maní y coco', c: '#C8403A', ing: {
    'Castañas de caju': [57.3, 131.2, 231.0, 277.2],
    'Pasta de maní': [47.7, 109.3, 192.5, 231.0],
    'Agua': [111.4, 255.1, 449.2, 539.0],
    'Leche de coco en polvo': [25.5, 58.3, 102.7, 123.2],
    'Azúcar de coco': [31.8, 72.9, 128.3, 154.0],
    'Aceite de coco': [15.9, 36.4, 64.2, 77.0],
    'Almidón de maíz': [14.3, 32.8, 57.8, 69.3],
    'Agar-agar': [1.9, 4.4, 7.7, 9.2],
    'Lecitina de soja': [1.6, 3.6, 6.4, 7.7],
    'Extracto de vainilla': [1.6, 3.6, 6.4, 7.7],
    'Sal': [1.0, 2.2, 3.9, 4.6] } },

  { n: 'Cítrica', c: '#F2C230', ing: {
    'Castañas de caju': [91.4, 209.4, 368.7, 442.5],
    'Agua': [128.0, 293.2, 516.2, 619.5],
    'Jugo de limón': [24.4, 55.9, 98.3, 118.0],
    'Azúcar de coco': [30.5, 69.8, 122.9, 147.5],
    'Almidón de maíz': [13.7, 31.4, 55.3, 66.4],
    'Aceite de coco': [15.2, 34.9, 61.5, 73.7],
    'Agar-agar': [1.8, 4.2, 7.4, 8.8],
    'Lecitina de soja': [1.2, 2.8, 4.9, 5.9],
    'Ralladura de limón': [1.2, 2.8, 4.9, 5.9],
    'Extracto de vainilla': [1.5, 3.5, 6.1, 7.4],
    'Sal': [0.9, 2.1, 3.7, 4.4] } },

  /* Golden Milk: edición de Navidad 2026 (D-076). Golden_Milk-1, probada y aceptada en 16 cm el 02/12/2026;
     los otros tamaños, escalados con la misma fórmula. */
  { n: 'Golden Milk', c: '#C79A2E', nota: 'Edición de Navidad', ing: {
    'Pasta de castañas de caju': [96.1, 220.2, 387.7, 465.2],
    'Agua': [129.8, 297.3, 523.4, 628.0],
    'Jengibre fresco rallado': [4.8, 11.0, 19.4, 23.3],
    'Azúcar de coco': [32.0, 73.4, 129.2, 155.1],
    'Aceite de coco': [16.0, 36.7, 64.6, 77.5],
    'Almidón de maíz': [14.4, 33.0, 58.2, 69.8],
    'Leche de coco en polvo': [7.1, 16.1, 28.4, 34.1],
    'Cúrcuma molida': [2.6, 5.9, 10.3, 12.4],
    'Agar-agar': [1.9, 4.4, 7.8, 9.3],
    'Extracto de vainilla': [1.6, 3.7, 6.5, 7.8],
    'Lecitina de soja': [1.3, 2.9, 5.2, 6.2],
    'Sal': [1.0, 2.2, 3.9, 4.7],
    'Canela molida': [0.6, 1.5, 2.6, 3.1],
    'Cardamomo molido': [0.3, 0.7, 1.3, 1.6],
    'Nuez moscada': [0.2, 0.4, 0.6, 0.8],
    'Pimienta negra molida': [0.2, 0.4, 0.6, 0.8],
    'Clavo molido': [0.1, 0.2, 0.4, 0.5] } }
];

/* Merma de pastas caseras: 100 g de fruto seco rinden 85 g de pasta (medida con avellanas; en caju es parecida, confirmado el 21/12/2026; en maní, estimada) */
var PROD_REND_PASTA = 0.85;

/* Rendimiento estimado por unidad de fruta */
var PROD_FRUTA = {
  'Jugo de naranja': { f: 'Naranjas', jugo: 70, rall: 5, par: 'Ralladura de naranja' },
  'Jugo de limón': { f: 'Limones', jugo: 40, rall: 4, par: 'Ralladura de limón' }
};

/* Lo que no se compra tal cual: se prepara aparte */
var PROD_INTERMEDIOS = { 'Pasta de avellanas': 'Avellanas crudas', 'Pasta de maní': 'Maní tostado sin sal', 'Pasta de castañas de caju': 'Castañas de caju', 'Café concentrado': 1 };

var PROD_CATEGORIA = {
  'Harina de almendra': 'Harinas y frutos secos', 'Harina de arroz integral': 'Harinas y frutos secos',
  'Castañas de caju': 'Harinas y frutos secos', 'Avellanas crudas': 'Harinas y frutos secos',
  'Maní tostado sin sal': 'Harinas y frutos secos',
  'Azúcar de coco': 'Secos', 'Almidón de maíz': 'Secos', 'Cacao amargo': 'Secos',
  'Agar-agar': 'Secos', 'Lecitina de soja': 'Secos', 'Leche de coco en polvo': 'Secos',
  'Levadura nutricional': 'Secos', 'Sal': 'Secos',
  'Aceite de coco': 'Grasas', 'Manteca de cacao': 'Grasas',
  'Chocolate República del Cacao 65%': 'Chocolate y café', 'Café molido': 'Chocolate y café',
  'Cúrcuma molida': 'Especias', 'Canela molida': 'Especias', 'Cardamomo molido': 'Especias',
  'Nuez moscada': 'Especias', 'Pimienta negra molida': 'Especias', 'Clavo molido': 'Especias',
  'Jengibre fresco rallado': 'Frescos',
  'Extracto de vainilla': 'Otros'
};
var PROD_ORDEN_CAT = ['Harinas y frutos secos', 'Secos', 'Especias', 'Grasas', 'Chocolate y café', 'Frescos', 'Otros'];

/* Qué receta corresponde a cada sabor de la planilla.
   La tarta de Navidad puede ser de cualquier sabor (D-076): se toma como Golden Milk, salvo que la nota del pedido diga otro. */
function recetaDeSabor(sabor) {
  var k = String(sabor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/golden/.test(k)) return 'Golden Milk';
  if (/\bcafe\b/.test(k)) return 'Café';
  if (/avellana/.test(k)) return 'Avellanas';
  if (/chocolate/.test(k)) return 'Chocolate y naranja';
  if (/\bmani\b/.test(k)) return 'Maní y coco';
  if (/citric|clasica/.test(k)) return 'Cítrica';
  if (/navidad/.test(k)) return 'Golden Milk';
  return null;
}

/* sel: { 'Café|16': 2, ... } → todo lo que hace falta. Misma cuenta que el artefacto. */
function calcularProduccion(sel) {
  var r = {
    tartas: 0, porTam: { 10: 0, 16: 0, 20: 0, 22: 0 }, relleno: 0, horno: 0,
    compras: {}, pastas: {}, cafe: { molido: 0, agua: 0, liquido: 0 },
    crumble: { cruda: 0, horneado: 0, reconstruido: 0, e1: {}, e2: {} },
    porSabor: [], agua: 0, frescos: []
  };
  function add(o, k, v) { o[k] = (o[k] || 0) + v; }
  PROD_RECETAS.forEach(function (rec) {
    var cnt = PROD_TAMS.map(function (t) { return sel[rec.n + '|' + t] || 0; });
    var tot = cnt.reduce(function (a, b) { return a + b; }, 0);
    if (!tot) return;
    var det = { n: rec.n, c: rec.c, tot: tot, cnt: cnt, ing: {} };
    PROD_TAMS.forEach(function (t, i) {
      var q = cnt[i]; if (!q) return;
      r.tartas += q; r.porTam[t] += q;
      r.relleno += PROD_RELLENO[t] * q; r.horno += PROD_HORNO[t] * q;
      r.crumble.cruda += PROD_CRUMBLE.masaCruda[t] * q;
      r.crumble.reconstruido += PROD_CRUMBLE.reconstruido[t] * q;
      if (rec.cafe) { r.cafe.molido += rec.cafe.molido[i] * q; r.cafe.agua += rec.cafe.agua[i] * q; }
      Object.keys(rec.ing).forEach(function (k) {
        var v = rec.ing[k][i] * q;
        add(det.ing, k, v);
        if (k === 'Agua') { r.agua += v; return; }
        if (k === 'Café concentrado') { r.cafe.liquido += v; return; }
        if (PROD_INTERMEDIOS[k]) { add(r.pastas, k, v); return; }
        add(r.compras, k, v);
      });
    });
    r.porSabor.push(det);
  });
  if (r.tartas) {
    PROD_CRUMBLE.etapa1.forEach(function (p) {
      var v = r.crumble.cruda * p[1];
      r.crumble.e1[p[0]] = v;
      if (p[0] === 'Agua') r.agua += v; else add(r.compras, p[0], v);
    });
    PROD_CRUMBLE.etapa2.forEach(function (p) {
      var v = r.crumble.reconstruido * p[1];
      r.crumble.e2[p[0]] = v;
      add(r.compras, p[0], v);
    });
    r.crumble.horneado = r.crumble.reconstruido * 0.9010;
    if (r.cafe.molido) add(r.compras, 'Café molido', r.cafe.molido);
    Object.keys(r.pastas).forEach(function (k) { add(r.compras, PROD_INTERMEDIOS[k], r.pastas[k] / PROD_REND_PASTA); });
    Object.keys(PROD_FRUTA).forEach(function (k) {
      var fr = PROD_FRUTA[k], jug = 0, ral = 0;
      r.porSabor.forEach(function (d) { jug += d.ing[k] || 0; ral += d.ing[fr.par] || 0; });
      if (!jug && !ral) return;
      r.frescos.push({ f: fr.f, u: Math.ceil(Math.max(jug / fr.jugo, ral / fr.rall)), jugo: jug, rall: ral });
      delete r.compras[fr.par];
    });
    // el jugo y la ralladura salen de la fruta: no van en la lista de secos
    Object.keys(PROD_FRUTA).forEach(function (k) { delete r.compras[k]; });
  }
  return r;
}
