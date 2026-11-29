import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { catalogo, ajustes, casosSenal } from "./fixtures.mjs";
import { evaluarSenal, normalizarMovil, calcularTotal, fechaMinima, findePieza } from "../../js/lib/pedido.js";
import { importeCobro } from "../../js/lib/pago.js";

const ctx = {};
vm.runInNewContext(fs.readFileSync(new URL("../../apps-script/Logica.gs", import.meta.url), "utf8"), ctx);
const L = ctx;

const AHORA = new Date("2027-01-05T10:00:00Z");
// Jueves 7 de enero de 2027, 13:30 en Madrid: carta abierta; la pieza es para el sábado 9 y el domingo 10.
const JUEVES = new Date("2027-01-07T12:30:00Z");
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
    "detalle", "total", "senal_obligatoria", "senal_importe", "pago_estado", "pago_tipo", "importe_cobrado", "stripe_session",
    "estado", "notas"]);
  assert.equal(r.fila.detalle, "• 1 kg Milhojas\n• 2 ud Canitas");
  assert.equal(r.fila.pago_estado, "no_requerido");
  assert.equal(r.fila.pago_tipo, "");
  assert.equal(r.fila.importe_cobrado, "");
  assert.equal(r.fila.estado, "nuevo");
  assert.equal(r.fila.lineas_json, JSON.stringify([{ id: "milhojas", cantidad: 1 }, { id: "canitas", cantidad: 2 }]));
});

test("kg con coma decimal y pagarAhora", () => {
  const d = { ...base(), lineas: [{ id: "milhojas", cantidad: 1.5 }], pagarAhora: true };
  const r = L.prepararEncargo_(d, mk());
  assert.equal(r.ok, true);
  assert.equal(r.fila.detalle, "• 1,5 kg Milhojas");
  assert.equal(r.fila.pago_estado, "pendiente");
  assert.equal(r.fila.pago_tipo, "total");
  assert.equal(r.fila.importe_cobrado, 39);
});

test("lo que se cobra: la señal, o el total si se pidió pagar ahora aunque la señal sea obligatoria; mínimo 0,50 €", () => {
  const senal = L.prepararEncargo_({ ...base(), lineas: [{ id: "tarta", cantidad: 1 }] }, mk());
  assert.equal(senal.fila.pago_tipo, "senal");
  assert.equal(senal.fila.importe_cobrado, 6.6);
  const ambos = L.prepararEncargo_({ ...base(), lineas: [{ id: "tarta", cantidad: 1 }], pagarAhora: true }, mk());
  assert.equal(ambos.senal.obligatoria, true);
  assert.equal(ambos.fila.pago_tipo, "total");
  assert.equal(ambos.fila.importe_cobrado, 22);
  const poco = L.prepararEncargo_({ ...base(), lineas: [{ id: "canitas", cantidad: 1 }] }, mk({ pagoPrevio: true }));
  assert.equal(poco.senal.importe, 0.47);
  assert.equal(poco.fila.importe_cobrado, 0.5);
});

test("paridad importeCobro_ con la web", () => {
  for (const v of [9, 0.39, 0.3, 8.265, "x", 0, -1, "1,5", null]) assert.equal(L.importeCobro_(v), importeCobro(v), String(v));
});

test("código repetido: duplicado solo si coinciden código, móvil, fecha y líneas en los últimos 30 días", () => {
  const fila = (extra = {}) => ({
    codigo: "R-1234", movil: "600112233", estado: "nuevo", fecha: "2027-01-10", recibido: new Date("2027-01-04T18:00:00Z"),
    lineas_json: JSON.stringify([{ id: "milhojas", cantidad: 1 }, { id: "canitas", cantidad: 2 }]),
    total: 29.1, senal_obligatoria: false, senal_importe: 8.73, nombre: "Ana", ...extra,
  });
  const r = L.prepararEncargo_(base(), mk({ filasEncargos: [fila()] }));
  assert.equal(r.ok, false);
  assert.equal(r.error, "duplicado");
  assert.equal(r.total, 29.1);
  assert.equal(r.senal.importe, 8.73);
  assert.equal(r.senal.obligatoria, false);
  assert.equal(r.existente.codigo, "R-1234");
  assert.equal(r.fila, undefined);
  assert.equal(r.nombre, undefined);
  // Las líneas guardadas con otros campos o con la cantidad como texto siguen siendo el mismo pedido.
  const igual = fila({ lineas_json: JSON.stringify([{ id: "milhojas", cantidad: "1", x: 1 }, { id: "canitas", cantidad: 2 }]) });
  assert.equal(L.prepararEncargo_({ ...base(), movil: "0034 600 11 22 33" }, mk({ filasEncargos: [igual] })).error, "duplicado");

  const enUso = (f, d = base()) => ({ ...L.prepararEncargo_(d, mk({ filasEncargos: [f] })) });
  assert.deepEqual(enUso(fila({ movil: "611223344" })), { ok: false, error: "codigo_en_uso" }, "otro móvil");
  assert.deepEqual(enUso(fila({ lineas_json: JSON.stringify([{ id: "canitas", cantidad: 3 }]) })), { ok: false, error: "codigo_en_uso" }, "otras líneas");
  assert.deepEqual(enUso(fila({ fecha: "2027-01-11" })), { ok: false, error: "codigo_en_uso" }, "otra fecha");
  assert.deepEqual(enUso(fila({ recibido: "", movil: "611223344" })), { ok: false, error: "codigo_en_uso" }, "sin fecha de recibido cuenta como reciente");
  // Un código de hace más de 30 días está libre, aunque sea del mismo móvil y con las mismas líneas.
  const viejo = L.prepararEncargo_(base(), mk({ filasEncargos: [fila({ recibido: new Date("2026-12-05T09:00:00Z") })] }));
  assert.equal(viejo.ok, true);
  const otroViejo = L.prepararEncargo_(base(), mk({ filasEncargos: [fila({ movil: "611223344", recibido: "2026-12-01T10:00:00Z" })] }));
  assert.equal(otroViejo.ok, true);
  // Recibido hace 29 días: todavía cuenta.
  assert.equal(L.prepararEncargo_(base(), mk({ filasEncargos: [fila({ recibido: new Date("2026-12-07T10:00:00Z") })] })).error, "duplicado");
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

test("pieza agotada (para el sábado y el domingo de la carta)", () => {
  const rec = new Date("2027-01-07T12:10:00Z");
  const fila = (codigo, estado, lineas_json, fecha = "2027-01-09") => ({ codigo, estado, recibido: rec, fecha, lineas_json });
  const filas = [fila("R-0001", "nuevo", JSON.stringify([{ id: "empanada", cantidad: 19 }])),
    fila("R-0002", "cancelado", JSON.stringify([{ id: "empanada", cantidad: 5 }])),
    fila("R-0003", "nuevo", "{roto"),
    fila("R-0004", "nuevo", JSON.stringify([{ id: "empanada", cantidad: 7 }]), "2027-01-12")];
  const carta = { productos: [], pieza: { id: "empanada", unidades: 20 } };
  assert.equal(L.quedanPieza_(filas, "empanada", 20, ["2027-01-09", "2027-01-10"]), 1);
  assert.equal(L.quedanPieza_(filas, "empanada", 20, ["2027-01-16", "2027-01-17"]), 20);
  let r = L.prepararEncargo_({ ...base(), lineas: [{ id: "empanada", cantidad: 2 }] }, mk({ carta, filasEncargos: filas, ahora: JUEVES }));
  assert.equal(r.error, "agotada");
  assert.equal(r.quedan, 1);
  r = L.prepararEncargo_({ ...base(), lineas: [{ id: "empanada", cantidad: 1 }] }, mk({ carta, filasEncargos: filas, ahora: JUEVES }));
  assert.equal(r.ok, true);
  assert.equal(r.quedan, 0);
  // Para otro día la pieza no tiene tope y no gasta unidades del finde.
  r = L.prepararEncargo_({ ...base(), fecha: "2027-01-12", lineas: [{ id: "empanada", cantidad: 30 }] }, mk({ carta, filasEncargos: filas, ahora: JUEVES }));
  assert.equal(r.ok, true);
  assert.equal(r.quedan, 1);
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

test("findePieza_: el sábado y el domingo tras la última apertura, en hora de Madrid", () => {
  const f = (iso, aj = ajustes) => Array.from(L.findePieza_(new Date(iso), aj));
  assert.deepEqual(f("2027-01-05T10:00:00Z"), ["2027-01-02", "2027-01-03"], "martes: el finde pasado");
  assert.deepEqual(f("2027-01-07T10:59:00Z"), ["2027-01-02", "2027-01-03"], "jueves 11:59: aún el pasado");
  assert.deepEqual(f("2027-01-07T11:00:00Z"), ["2027-01-09", "2027-01-10"], "jueves 12:00: el que viene");
  assert.deepEqual(f("2027-01-10T22:59:00Z"), ["2027-01-09", "2027-01-10"], "domingo 23:59");
  assert.deepEqual(f("2027-07-01T10:00:00Z"), ["2027-07-03", "2027-07-04"], "verano (UTC+2)");
  assert.deepEqual(f("2027-01-08T10:00:00Z", { apertura_carta: "sab 10:00" }), ["2027-01-02", "2027-01-03"]);
  assert.deepEqual(f("2027-01-09T09:00:00Z", { apertura_carta: "sab 10:00" }), ["2027-01-09", "2027-01-10"]);
  assert.deepEqual(f("2027-01-11T09:00:00Z", { apertura_carta: "dom 9:00" }), ["2027-01-16", "2027-01-17"]);
  assert.deepEqual(f("2027-01-07T11:00:00Z", { apertura_carta: "nada" }), ["2027-01-09", "2027-01-10"], "por defecto, jue 12:00");
});

test("paridad findePieza_ con la web, incluido el cambio de hora", () => {
  const instantes = ["2027-01-05T10:00:00Z", "2027-01-07T10:59:59Z", "2027-01-07T11:00:00Z", "2027-03-27T23:30:00Z",
    "2027-03-28T01:30:00Z", "2027-10-30T23:30:00Z", "2027-10-31T00:30:00Z", "2027-12-31T23:30:00Z", "2027-07-01T10:00:00Z"];
  const aperturas = [{}, ajustes, { apertura_carta: "lun 0:00" }, { apertura_carta: "sábado 23:59" }, { apertura_carta: "dom 3" }];
  for (const i of instantes) for (const aj of aperturas) {
    assert.deepEqual(Array.from(L.findePieza_(new Date(i), aj)), findePieza(new Date(i), aj), `${i} ${JSON.stringify(aj)}`);
  }
});

test("unidades de la pieza no finitas fallan cerrado (para el finde)", () => {
  for (const u of [undefined, "", "abc"]) {
    const r = L.prepararEncargo_(lin("empanada", 1), mk({ ahora: JUEVES, carta: { productos: [], pieza: { id: "empanada", unidades: u } } }));
    assert.equal(r.error, "agotada");
    assert.equal(r.quedan, 0);
  }
  const r = L.prepararEncargo_(lin("empanada", 1), mk({ ahora: JUEVES, carta: { productos: [], pieza: { id: "empanada", unidades: "20" } } }));
  assert.equal(r.quedan, 19);
  const s = L.prepararEncargo_(lin("canitas", 1), mk({ ahora: JUEVES, carta: { productos: [], pieza: { id: "empanada", unidades: 2 } },
    filasEncargos: [{ codigo: "R-1", estado: "nuevo", recibido: JUEVES, fecha: "2027-01-10", lineas_json: JSON.stringify([{ id: "empanada", cantidad: 5 }]) }] }));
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
