import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { catalogo, ajustes, casosSenal } from "./fixtures.mjs";
import { evaluarSenal, normalizarMovil, calcularTotal, fechaMinima } from "../../js/lib/pedido.js";

const ctx = {};
vm.runInNewContext(fs.readFileSync(new URL("../../apps-script/Logica.gs", import.meta.url), "utf8"), ctx);
const L = ctx;

const AHORA = new Date("2027-01-05T10:00:00Z");
const base = () => ({
  codigo: "R-1234", nombre: "Ana", movil: "+34 600 11 22 33", tienda: "churruca", fecha: "2027-01-10",
  lineas: [{ id: "milhojas", cantidad: 1 }, { id: "canitas", cantidad: 2 }], notas: "", total: 1,
});
const mk = (extra = {}) => ({
  catalogo, carta: { productos: [], pieza: null }, ajustes, filasEncargos: [], pagoPrevio: false, ahora: AHORA, ...extra,
});

test("paridad evaluarSenal_ con la web", () => {
  for (const c of casosSenal) {
    const a = JSON.parse(JSON.stringify(L.evaluarSenal_(c.pedido, catalogo, ajustes, c.pagoPrevio)));
    assert.deepEqual(a, evaluarSenal(c.pedido, catalogo, ajustes, c.pagoPrevio), c.nombre);
    assert.deepEqual(a, c.esperado, c.nombre);
  }
  const raros = { senal_pct: "25,5", senal_minimo: "x", fechas_fuertes: "2027-01-10, 2027-02-01", temporada: "Sí" };
  const p = casosSenal[0].pedido;
  assert.deepEqual(JSON.parse(JSON.stringify(L.evaluarSenal_(p, catalogo, raros, false))), evaluarSenal(p, catalogo, raros, false));
});

test("paridad normalizarMovil_ y calcularTotal_", () => {
  for (const m of ["+34 600 11 22 33", "0034600112233", "600-112-233", "123", "", null, "34600112233"]) {
    assert.equal(L.normalizarMovil_(m), normalizarMovil(m));
  }
  const ls = [{ id: "milhojas", cantidad: 1 }, { id: "canitas", cantidad: 2 }, { id: "zzz", cantidad: 9 }];
  assert.equal(L.calcularTotal_(ls, catalogo), calcularTotal(ls, catalogo));
  assert.equal(L.calcularTotal_(ls, catalogo), 29.1);
});

test("paridad fechaMinima_ incluida temporada y cambio de hora", () => {
  const instantes = ["2027-01-05T10:00:00Z", "2027-03-26T23:30:00Z", "2027-10-29T22:30:00Z", "2027-12-30T23:30:00Z"];
  for (const i of instantes) for (const aj of [{ temporada: false }, { temporada: true }, { temporada: "si" }, {}]) {
    assert.equal(L.fechaMinima_(new Date(i), aj), fechaMinima(new Date(i), aj));
  }
});

test("precio manipulado: el total es el del servidor", () => {
  const r = L.prepararEncargo_(base(), mk());
  assert.equal(r.ok, true);
  assert.equal(r.total, 29.1);
  assert.equal(r.fila.total, 29.1);
  assert.equal(r.fila.movil, "600112233");
  assert.equal(r.senal.obligatoria, false);
  assert.equal(r.quedan, null);
  assert.deepEqual(Object.keys(r.fila), ["recibido", "codigo", "nombre", "movil", "tienda", "fecha", "lineas_json",
    "detalle", "total", "senal_obligatoria", "senal_importe", "pago_estado", "stripe_session", "estado", "notas"]);
  assert.equal(r.fila.detalle, "• 1 kg Milhojas\n• 2 ud Canitas");
  assert.equal(r.fila.pago_estado, "no_requerido");
  assert.equal(r.fila.estado, "nuevo");
  assert.equal(r.fila.lineas_json, JSON.stringify([{ id: "milhojas", cantidad: 1 }, { id: "canitas", cantidad: 2 }]));
});

test("kg con coma decimal y pagarAhora", () => {
  const d = { ...base(), lineas: [{ id: "milhojas", cantidad: 1.5 }], pagarAhora: true };
  const r = L.prepararEncargo_(d, mk());
  assert.equal(r.ok, true);
  assert.equal(r.fila.detalle, "• 1,5 kg Milhojas");
  assert.equal(r.fila.pago_estado, "pendiente");
});

test("código repetido", () => {
  const ex = { codigo: "R-1234", movil: "600112233", estado: "nuevo", lineas_json: "[]", total: 29.1, senal_obligatoria: false, senal_importe: 8.73, nombre: "Ana" };
  const r = L.prepararEncargo_(base(), mk({ filasEncargos: [ex] }));
  assert.equal(r.ok, false);
  assert.equal(r.error, "duplicado");
  assert.equal(r.total, 29.1);
  assert.equal(r.senal.importe, 8.73);
  assert.equal(r.senal.obligatoria, false);
  assert.equal(r.fila, undefined);
  assert.equal(r.nombre, undefined);
  const r2 = L.prepararEncargo_({ ...base(), movil: "611 22 33 44" }, mk({ filasEncargos: [ex] }));
  assert.deepEqual({ ...r2 }, { ok: false, error: "codigo_en_uso" });
});

test("validación, producto, cantidad y fecha", () => {
  let r = L.prepararEncargo_({ ...base(), movil: "600" }, mk());
  assert.equal(r.error, "validacion");
  assert.ok(r.campos.includes("movil"));
  r = L.prepararEncargo_({ ...base(), lineas: [{ id: "nada", cantidad: 1 }] }, mk());
  assert.equal(r.error, "producto");
  for (const [id, c] of [["milhojas", 0.3], ["canitas", 1.5], ["canitas", -1], ["canitas", NaN], ["canitas", "x"]]) {
    r = L.prepararEncargo_({ ...base(), lineas: [{ id, cantidad: c }] }, mk());
    assert.equal(r.error, "cantidad", `${id} ${c}`);
  }
  r = L.prepararEncargo_({ ...base(), fecha: "2027-01-06" }, mk());
  assert.equal(r.error, "fecha");
  r = L.prepararEncargo_({ ...base(), fecha: "2027-01-07" }, mk());
  assert.equal(r.ok, true);
  r = L.prepararEncargo_({ ...base(), fecha: "2027-01-07" }, mk({ ajustes: { ...ajustes, temporada: true } }));
  assert.equal(r.error, "fecha");
});

test("pieza agotada", () => {
  const rec = new Date("2027-01-04T10:00:00Z");
  const filas = [{ codigo: "R-0001", estado: "nuevo", recibido: rec, lineas_json: JSON.stringify([{ id: "empanada", cantidad: 19 }]) },
    { codigo: "R-0002", estado: "cancelado", recibido: rec, lineas_json: JSON.stringify([{ id: "empanada", cantidad: 5 }]) },
    { codigo: "R-0003", estado: "nuevo", recibido: rec, lineas_json: "{roto" }];
  const carta = { productos: [], pieza: { id: "empanada", unidades: 20 } };
  assert.equal(L.quedanPieza_(filas, "empanada", 20, new Date(0)), 1);
  let r = L.prepararEncargo_({ ...base(), lineas: [{ id: "empanada", cantidad: 2 }] }, mk({ carta, filasEncargos: filas }));
  assert.equal(r.error, "agotada");
  assert.equal(r.quedan, 1);
  r = L.prepararEncargo_({ ...base(), lineas: [{ id: "empanada", cantidad: 1 }] }, mk({ carta, filasEncargos: filas }));
  assert.equal(r.ok, true);
  assert.equal(r.quedan, 0);
});

test("validar_", () => {
  assert.ok(L.validar_("socio", { nombre: "A", movil: "600", cp: "36201", rgpd: "si" }).includes("movil"));
  assert.deepEqual(Array.from(L.validar_("socio", { nombre: "A", movil: "600112233", cp: "36201", rgpd: "si" })), []);
  assert.ok(L.validar_("socio", { nombre: "A", movil: "600112233", cp: "362", rgpd: "" }).length === 2);
  assert.deepEqual(Array.from(L.validar_("encargo", base())), []);
  assert.ok(L.validar_("encargo", { ...base(), codigo: "X1", lineas: [] }).includes("codigo"));
  assert.ok(L.validar_("encargo", { ...base(), lineas: [] }).includes("lineas"));
  assert.deepEqual(Array.from(L.validar_("empresa", {})).sort(), ["contacto", "direccion", "empresa", "rgpd", "telefono"]);
});

test("limpiar_", () => {
  assert.equal(L.limpiar_("=IMPORTXML()"), "'=IMPORTXML()");
  for (const c of "+-@") assert.equal(L.limpiar_(c + "x"), "'" + c + "x");
  assert.equal(L.limpiar_("hola"), "hola");
  assert.equal(L.limpiar_("a".repeat(2000)).length, 1000);
  assert.equal(L.limpiar_(null), "");
});

test("parsearAjustes_", () => {
  const a = L.parsearAjustes_([["senal_pct", "25,5"], ["senal_minimo", 40], ["temporada", "sí"],
    ["fechas_fuertes", "2027-12-24, 2027-12-31"], ["apertura_carta", " jue 12:00 "], ["", "x"]]);
  assert.equal(a.senal_pct, 25.5);
  assert.equal(a.senal_minimo, 40);
  assert.equal(a.temporada, true);
  assert.deepEqual(Array.from(a.fechas_fuertes), ["2027-12-24", "2027-12-31"]);
  assert.equal(a.apertura_carta, "jue 12:00");
  assert.equal(Object.keys(a).length, 5);
  assert.equal(L.parsearAjustes_([["temporada", "no"]]).temporada, false);
});

const lin = (id, cantidad) => ({ ...base(), lineas: [{ id, cantidad }] });

test("ids de prototipo y precios no finitos se rechazan", () => {
  for (const id of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
    const d = { ...base(), lineas: [{ id: "milhojas", cantidad: 10 }, { id, cantidad: 1 }] };
    assert.equal(L.prepararEncargo_(d, mk()).error, "producto", id);
  }
  const cat = [...catalogo, { id: "roto", nombre: "Roto", unidad: "ud", precio: "x" }];
  assert.equal(L.prepararEncargo_(lin("roto", 1), mk({ catalogo: cat })).error, "producto");
});

test("fecha: formato, calendario, espacios y límite de 90 días", () => {
  for (const f of ["2027-1-6", "mañana", "2027-02-30", "2027-12-24T09:00", ""]) {
    assert.ok(L.validar_("encargo", { ...base(), fecha: f }).includes("fecha"), f);
  }
  const a = { ...ajustes, fechas_fuertes: ["2027-01-10"] };
  const r = L.prepararEncargo_({ ...base(), fecha: " 2027-01-10 " }, mk({ ajustes: a }));
  assert.equal(r.ok, true);
  assert.equal(r.senal.obligatoria, true);
  assert.equal(r.fila.fecha, "2027-01-10");
  assert.equal(L.prepararEncargo_({ ...base(), fecha: "2027-04-07" }, mk()).ok, true);
  assert.equal(L.prepararEncargo_({ ...base(), fecha: "2027-04-08" }, mk()).error, "fecha");
});

test("ultimaApertura_ y stock semanal", () => {
  assert.equal(L.ultimaApertura_(AHORA, ajustes).toISOString(), "2026-12-31T11:00:00.000Z");
  assert.equal(L.ultimaApertura_(new Date("2027-07-01T09:59:30Z"), ajustes).toISOString(), "2027-06-24T10:00:00.000Z");
  assert.equal(L.ultimaApertura_(new Date("2027-07-01T10:00:00Z"), ajustes).toISOString(), "2027-07-01T10:00:00.000Z");
  const carta = { productos: [], pieza: { id: "empanada", unidades: 20 } };
  const f = (rec, n) => ({ codigo: "R-9", estado: "nuevo", recibido: rec, lineas_json: JSON.stringify([{ id: "empanada", cantidad: n }]) });
  const filas = [f(new Date("2026-12-30T20:00:00Z"), 15), f("2026-12-31T11:30:00Z", 4)];
  const r = L.prepararEncargo_(lin("empanada", 1), mk({ carta, filasEncargos: filas }));
  assert.equal(r.quedan, 15);
});

test("unidades de la pieza no finitas fallan cerrado", () => {
  for (const u of [undefined, "", "abc"]) {
    const r = L.prepararEncargo_(lin("empanada", 1), mk({ carta: { productos: [], pieza: { id: "empanada", unidades: u } } }));
    assert.equal(r.error, "agotada");
    assert.equal(r.quedan, 0);
  }
  const r = L.prepararEncargo_(lin("empanada", 1), mk({ carta: { productos: [], pieza: { id: "empanada", unidades: "20" } } }));
  assert.equal(r.quedan, 19);
  const s = L.prepararEncargo_(lin("canitas", 1), mk({ carta: { productos: [], pieza: { id: "empanada", unidades: 2 } },
    filasEncargos: [{ codigo: "R-1", estado: "nuevo", recibido: AHORA, lineas_json: JSON.stringify([{ id: "empanada", cantidad: 5 }]) }] }));
  assert.equal(s.quedan, 0);
});

test("tope de cantidad por línea", () => {
  assert.equal(L.prepararEncargo_(lin("canitas", 1e307), mk()).error, "cantidad");
  assert.equal(L.prepararEncargo_(lin("canitas", 51), mk()).error, "cantidad");
  assert.equal(L.prepararEncargo_(lin("canitas", 50), mk()).ok, true);
});

test("pagarAhora usa esVerdadero_", () => {
  const p = (v) => L.prepararEncargo_({ ...base(), pagarAhora: v }, mk()).fila.pago_estado;
  assert.equal(p("false"), "no_requerido");
  assert.equal(p(undefined), "no_requerido");
  for (const v of [true, "si", "sí", "true", "1", "x"]) assert.equal(p(v), "pendiente", String(v));
});

test("limpiar_ tabulador y retorno de carro; rgpd verdadero", () => {
  assert.equal(L.limpiar_("\t=1"), "'\t=1");
  assert.equal(L.limpiar_("\r=1"), "'\r=1");
  assert.ok(L.validar_("socio", { nombre: "A", movil: "600112233", cp: "36201", rgpd: "no" }).includes("rgpd"));
  assert.ok(L.validar_("empresa", { empresa: "a", contacto: "b", telefono: "c", direccion: "d", rgpd: "no" }).includes("rgpd"));
  assert.equal(L.validar_("empresa", { empresa: "a", contacto: "b", telefono: "c", direccion: "d", rgpd: "sí" }).length, 0);
});

test("encargo: la tienda tiene que ser churruca o rosalia", () => {
  for (const t of ["churruca", "rosalia", " Rosalia "]) assert.deepEqual(Array.from(L.validar_("encargo", { ...base(), tienda: t })), [], t);
  for (const t of ["Centro", "", "<script>", null, "rosalía de castro"]) {
    assert.deepEqual(Array.from(L.validar_("encargo", { ...base(), tienda: t })), ["tienda"], String(t));
  }
  const r = L.prepararEncargo_({ ...base(), tienda: " Rosalia " }, mk());
  assert.equal(r.ok, true);
  assert.equal(r.fila.tienda, "rosalia");
});
