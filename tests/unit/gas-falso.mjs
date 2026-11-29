// Servicios de Apps Script falsos y mínimos para probar apps-script/Code.gs en Node.
import fs from "node:fs";
import vm from "node:vm";

class Hoja {
  constructor(nombre) {
    this.nombre = nombre;
    this.datos = [];
    this.formulas = {};
  }
  getName() { return this.nombre; }
  getLastRow() { return this.datos.length; }
  getLastColumn() { return Math.max(0, ...this.datos.map((r) => r.length)); }
  getMaxRows() { return 1000; }
  getMaxColumns() { return Math.max(26, this.getLastColumn()); }
  insertColumnsAfter() {}
  setFrozenRows() {}
  appendRow(fila) { this.datos.push([...fila]); return this; }
  celda(r, c) { return (this.datos[r - 1] || [])[c - 1] ?? ""; }
  poner(r, c, v) {
    while (this.datos.length < r) this.datos.push([]);
    const fila = this.datos[r - 1];
    while (fila.length < c) fila.push("");
    fila[c - 1] = v;
  }
  getDataRange() {
    const nr = Math.max(1, this.getLastRow()), nc = Math.max(1, this.getLastColumn());
    return this.getRange(1, 1, nr, nc);
  }
  getRange(r, c, nr = 1, nc = 1) {
    const h = this;
    const rango = {
      getRow: () => r, getColumn: () => c, getNumRows: () => nr, getNumColumns: () => nc, getSheet: () => h,
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => h.celda(r + i, c + j))),
      getValue: () => h.celda(r, c),
      setValue: (v) => { h.poner(r, c, v); return rango; },
      setValues: (vs) => { vs.forEach((f, i) => f.forEach((v, j) => h.poner(r + i, c + j, v))); return rango; },
      setFormula: (f) => { h.poner(r, c, f); h.formulas[`${r},${c}`] = f; return rango; },
      setNumberFormat: () => rango,
      setFontWeight: () => rango,
    };
    return rango;
  }
  // Ayudas de prueba: filas como objetos según la cabecera.
  objetos() {
    const [cab, ...resto] = this.datos;
    return resto.map((f) => Object.fromEntries(cab.map((k, j) => [k, f[j] ?? ""])));
  }
  columna(nombre) { return this.datos[0].indexOf(nombre) + 1; }
}

/** `ahora` (ISO o Date): reloj fijo para el script (new Date() y Date.now() sin argumentos). */
export function crearEntorno({ propiedades = { STRIPE_SECRET_KEY: "sk_test_FALSA123", SITE_URL: "https://web.test/" }, stripe, ahora } = {}) {
  const hojas = new Map();
  const libro = {
    getSheetByName: (n) => hojas.get(n) || null,
    insertSheet: (n) => { const h = new Hoja(n); hojas.set(n, h); return h; },
    getSpreadsheetTimeZone: () => "Europe/Madrid",
    getId: () => "libro-falso",
  };
  const peticiones = [];
  const correos = [];
  const errores = [];
  const disparadores = [];
  const bloqueo = { esperas: 0, liberados: 0 };
  // stripe(url, opciones) -> {code, body} | lanza
  const estado = { stripe: stripe || (() => ({ code: 500, body: { error: { message: "sin guion" } } })) };

  const ctx = {
    console: { log() {}, info() {}, warn() {}, error: (...a) => errores.push(a.map(String).join(" ")) },
    SpreadsheetApp: { getActiveSpreadsheet: () => libro, getActive: () => libro, flush() {} },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => { bloqueo.esperas++; },
        tryLock: () => { bloqueo.esperas++; return true; },
        releaseLock: () => { bloqueo.liberados++; },
      }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in propiedades ? propiedades[k] : null) }) },
    UrlFetchApp: {
      fetch: (url, opciones = {}) => {
        peticiones.push({ url, opciones });
        const r = estado.stripe(url, opciones);
        return { getResponseCode: () => r.code, getContentText: () => JSON.stringify(r.body) };
      },
    },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput: (s) => ({ s, mime: null, setMimeType(m) { this.mime = m; return this; }, getContent() { return this.s; } }),
    },
    MailApp: { sendEmail: (...a) => correos.push(a) },
    Utilities: {
      formatDate: (d, tz, fmt) => {
        const p = {};
        new Intl.DateTimeFormat("en-GB", {
          timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
        }).formatToParts(new Date(d.getTime())).forEach((x) => { p[x.type] = x.value; });
        return fmt.replace("yyyy", p.year).replace("MM", p.month).replace("dd", p.day).replace("HH", p.hour).replace("mm", p.minute);
      },
    },
    ScriptApp: {
      getProjectTriggers: () => [...disparadores],
      deleteTrigger: (t) => { disparadores.splice(disparadores.indexOf(t), 1); },
      newTrigger: (fn) => {
        const t = { fn, tipo: null, getHandlerFunction: () => fn };
        const b = {
          timeBased: () => b, everyMinutes: (n) => { t.tipo = "cada" + n; return b; },
          forSpreadsheet: () => b, onEdit: () => { t.tipo = "edicion"; return b; },
          create: () => { disparadores.push(t); return t; },
        };
        return b;
      },
    },
  };
  vm.createContext(ctx);
  if (ahora !== undefined) {
    const t = new Date(ahora).getTime();
    vm.runInContext(`(() => {
      const Real = Date;
      class Fijo extends Real {
        constructor(...a) { if (a.length) super(...a); else super(${t}); }
        static now() { return ${t}; }
      }
      globalThis.Date = Fijo;
    })()`, ctx);
  }
  for (const f of ["Logica.gs", "Code.gs"]) {
    vm.runInContext(fs.readFileSync(new URL(`../../apps-script/${f}`, import.meta.url), "utf8"), ctx, { filename: f });
  }

  const fecha = (s) => vm.runInContext(`new Date(${JSON.stringify(s)})`, ctx);
  const salida = (o) => {
    assertJson(o);
    return JSON.parse(o.getContent());
  };
  const get = (parametros) => salida(ctx.doGet({ parameter: parametros }));
  const post = (cuerpo) => salida(ctx.doPost({ postData: { contents: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), type: "text/plain" } }));
  const hoja = (n) => hojas.get(n);

  return { ctx, hojas, hoja, libro, peticiones, correos, errores, disparadores, bloqueo, estado, fecha, get, post, propiedades };
}

function assertJson(o) {
  if (!o || o.mime !== "application/json") throw new Error("respuesta sin MimeType JSON");
}
