/**
 * Organizador docente: conexión con Google Sheets.
 *
 * Cómo se usa (resumen; los pasos completos están en el README):
 *  1. Abre tu planilla del organizador > Extensiones > Apps Script.
 *  2. Borra lo que haya y pega este archivo completo. Guarda.
 *  3. (Opcional) Escribe una clave en CLAVE, por ejemplo 'girasol-2027'.
 *     Si la pones, escríbela también en la app (Cursos y calendario > Conexión).
 *  4. Implementar > Nueva implementación > Tipo: Aplicación web.
 *     Ejecutar como: Yo. Quién tiene acceso: Cualquier usuario.
 *  5. Copia la URL que termina en /exec y pégala en la app.
 *
 * La planilla queda con estas hojas, que también puedes editar a mano:
 *  Cursos, Clases, No realizadas, Calendario, Ajustes.
 */

const CLAVE = ''; // opcional

const HOJAS = {
  cursos: ['id', 'Nombre', 'Nombre corto', 'Color', 'Empieza', 'Horario', 'Orden'],
  clases: ['Curso (id)', 'N°', 'Fecha (la calcula la app)', 'Contenido / actividad', 'Tipo de evaluación', 'Responsable', 'Nota', 'OA', 'Fecha fija', 'Realizada', 'Apuntes', 'id'],
  skips: ['Curso (id)', 'Fecha', 'Bloque del día', 'Motivo'],
  cal: ['Desde', 'Hasta', 'Descripción', 'Tipo'],
  ajustes: ['Ajuste', 'Valor'],
};
const NOMBRES = { cursos: 'Cursos', clases: 'Clases', skips: 'No realizadas', cal: 'Calendario', ajustes: 'Ajustes' };
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

/* ---------- web app ---------- */

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (CLAVE && p.k !== CLAVE) return json_({ ok: false, error: 'clave' });
  return json_({ ok: true, rev: rev_(), data: leer_() });
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'formato' }); }
  if (CLAVE && body.k !== CLAVE) return json_({ ok: false, error: 'clave' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const actual = rev_();
    // Si alguien cambió la planilla (o el otro teléfono) desde la última vez que la app la leyó,
    // no se sobrescribe: se devuelve lo que hay para que la app lo muestre.
    if (body.base && body.base !== actual && !body.force) {
      return json_({ ok: false, conflict: true, rev: actual, data: leer_() });
    }
    escribir_(body.data || {}, body.dates || {});
    const nueva = nuevaRev_();
    return json_({ ok: true, rev: nueva });
  } finally {
    lock.releaseLock();
  }
}

/** Cuando editas la planilla a mano, la app se entera la próxima vez que se abre. */
function onEdit() {
  nuevaRev_();
}

/* ---------- lectura ---------- */

function leer_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone();
  const filas = (k) => {
    const sh = ss.getSheetByName(NOMBRES[k]);
    if (!sh || sh.getLastRow() < 2) return [];
    return sh.getRange(2, 1, sh.getLastRow() - 1, HOJAS[k].length).getValues()
      .map((r) => r.map((v) => (v instanceof Date ? fecha_(v, tz) : v)));
  };
  const config = { start: '2027-03-01', end: '2027-12-03', blocks: [] };
  filas('ajustes').forEach((r) => {
    const k = String(r[0]).trim().toLowerCase();
    if (k.startsWith('inicio')) config.start = txtFecha_(r[1]);
    if (k.startsWith('último') || k.startsWith('ultimo') || k.startsWith('fin')) config.end = txtFecha_(r[1]);
  });
  config.blocks = filas('cal').filter((r) => r[0]).map((r) => ({
    from: txtFecha_(r[0]), to: txtFecha_(r[1]), label: String(r[2]),
    kind: /evento/i.test(String(r[3])) ? 'evento' : 'feriado',
  }));

  const courses = {};
  filas('cursos').filter((r) => r[0] || r[1]).forEach((r, i) => {
    const id = String(r[0] || '').trim() || 'c' + Utilities.getUuid().slice(0, 8);
    courses[id] = {
      id, name: String(r[1] || 'Curso'), short: String(r[2] || ''), color: String(r[3] || '#3b82f6'),
      start: txtFecha_(r[4]) || config.start, sched: horario_(r[5]),
      order: r[6] === '' ? i : Number(r[6]), ses: [], skips: [],
    };
  });
  filas('clases').forEach((r) => {
    const c = courses[String(r[0]).trim()];
    if (!c || !String(r[3]).trim()) return;
    const x = { id: String(r[11] || '').trim() || Utilities.getUuid().slice(0, 8), t: String(r[3]), ev: String(r[4]), who: String(r[5]), nota: String(r[6]), oa: String(r[7]) };
    if (r[8]) x.pin = txtFecha_(r[8]);
    if (r[9] === true || /^(s[ií]|x|true|1)$/i.test(String(r[9]).trim())) x.done = true;
    if (String(r[10]).trim()) x.note = String(r[10]);
    c.ses.push(x);
  });
  filas('skips').forEach((r) => {
    const c = courses[String(r[0]).trim()];
    if (!c || !r[1]) return;
    c.skips.push({ ds: txtFecha_(r[1]), i: Math.max(0, Number(r[2] || 1) - 1), r: String(r[3] || '') });
  });
  return { courses, config };
}

/* ---------- escritura ---------- */

function escribir_(data, dates) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = data.config || {};
  const cursos = Object.values(data.courses || {}).sort((a, b) => (a.order || 0) - (b.order || 0));

  poner_(ss, 'ajustes', [['Inicio de clases', config.start || ''], ['Último día de clases', config.end || '']], [2]);
  poner_(ss, 'cal', (config.blocks || []).map((b) => [b.from || '', b.to || '', b.label || '', b.kind === 'evento' ? 'Evento' : 'Sin clases']), [1, 2]);
  poner_(ss, 'cursos', cursos.map((c, i) => [c.id, c.name || '', c.short || '', c.color || '', c.start || '', horarioTxt_(c.sched), c.order == null ? i : c.order]), [5, 6]);
  const clases = [];
  cursos.forEach((c) => (c.ses || []).forEach((x, k) => clases.push([
    c.id, k + 1, dates[x.id] || '', x.t || '', x.ev || '', x.who || '', x.nota || '', x.oa || '', x.pin || '', !!x.done, x.note || '', x.id,
  ])));
  poner_(ss, 'clases', clases, [3, 9]);
  const sh = ss.getSheetByName(NOMBRES.clases);
  if (clases.length) sh.getRange(2, 10, clases.length, 1).insertCheckboxes();
  const skips = [];
  cursos.forEach((c) => (c.skips || []).forEach((s) => skips.push([c.id, s.ds, (s.i || 0) + 1, s.r || ''])));
  poner_(ss, 'skips', skips, [2]);
}

/** Reemplaza el contenido de una hoja (deja intacta la fila de títulos). */
function poner_(ss, k, filas, colsTexto) {
  let sh = ss.getSheetByName(NOMBRES[k]);
  const cab = HOJAS[k];
  if (!sh) {
    sh = ss.insertSheet(NOMBRES[k]);
    sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#176b74').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  const ult = sh.getLastRow();
  if (ult > 1) sh.getRange(2, 1, ult - 1, Math.max(cab.length, sh.getLastColumn())).clearContent().removeCheckboxes();
  if (!filas.length) return;
  // Fechas y horas como texto, para que Sheets no las cambie de formato.
  (colsTexto || []).forEach((c) => sh.getRange(2, c, filas.length, 1).setNumberFormat('@'));
  sh.getRange(2, 1, filas.length, cab.length).setValues(filas);
}

/* ---------- utilidades ---------- */

function rev_() {
  return PropertiesService.getScriptProperties().getProperty('rev') || '0';
}
function nuevaRev_() {
  const r = String(Date.now());
  PropertiesService.getScriptProperties().setProperty('rev', r);
  return r;
}
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function fecha_(d, tz) {
  return Utilities.formatDate(d, tz, 'yyyy-MM-dd');
}
/** Acepta 2027-03-01, 01-03-2027 o 01/03/2027. */
function txtFecha_(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return m[1] + '-' + pad_(m[2]) + '-' + pad_(m[3]);
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) return m[3] + '-' + pad_(m[2]) + '-' + pad_(m[1]);
  return s;
}
function pad_(n) { return String(n).padStart(2, '0'); }
/** "Lun 08:00; Mié 10:00" -> [{dow:1,time:'08:00'},{dow:3,time:'10:00'}] */
function horario_(v) {
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().slice(0, 2);
  const keys = DIAS.map(norm);
  return String(v || '').split(/[;,\n]+/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const m = p.match(/^([^\d\s]+)\s*(\d{1,2}[:.]\d{2})?/);
    if (!m) return null;
    const dow = keys.indexOf(norm(m[1]));
    if (dow < 1 || dow > 5) return null;
    return { dow, time: m[2] ? pad_(m[2].split(/[:.]/)[0]) + ':' + m[2].split(/[:.]/)[1] : '' };
  }).filter(Boolean);
}
function horarioTxt_(sched) {
  return (sched || []).map((e) => DIAS[e.dow] + ' ' + (e.time || '')).join('; ');
}
