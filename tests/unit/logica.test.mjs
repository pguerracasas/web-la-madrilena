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
  codigo: "R-1234", nombre: "Ana", movil: "+34 600 11 22 33", tienda: "Centro", fecha: "2027-01-10",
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
  const ex = { codigo: "R-1234", estado: "nuevo", lineas_json: "[]" };
  const r = L.prepararEncargo_(base(), mk({ filasEncargos: [ex] }));
  assert.equal(r.ok, false);
  assert.equal(r.error, "duplicado");
  assert.equal(r.fila, ex);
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
  const fila = (n, estado) => ({ codigo: "R-" + n, estado, lineas_json: JSON.stringify([{ id: "empanada", cantidad: n }]) });
  const filas = [fila(1000, "nuevo").codigo && { codigo: "R-0001", estado: "nuevo", lineas_json: JSON.stringify([{ id: "empanada", cantidad: 19 }]) },
    { codigo: "R-0002", estado: "cancelado", lineas_json: JSON.stringify([{ id: "empanada", cantidad: 5 }]) },
    { codigo: "R-0003", estado: "nuevo", lineas_json: "{roto" }];
  const carta = { productos: [], pieza: { id: "empanada", unidades: 20 } };
  assert.equal(L.quedanPieza_(filas, "empanada", 20), 1);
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
