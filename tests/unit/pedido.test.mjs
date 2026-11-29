import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizarMovil, calcularTotal, evaluarSenal, fechaMinima, ventanaCarta,
  codigoPedido, mensajeWhatsApp, eur, fechaLarga, horasAntelacion,
} from "../../js/lib/pedido.js";
import { catalogo, ajustes, casosSenal } from "./fixtures.mjs";

test("normalizarMovil", () => {
  for (const s of ["+34 600 11 22 33", "0034600112233", "600-112-233"]) {
    assert.equal(normalizarMovil(s), "600112233");
  }
  assert.equal(normalizarMovil("12345"), "");
  assert.equal(normalizarMovil(""), "");
});

test("calcularTotal", () => {
  assert.equal(calcularTotal([{ id: "milhojas", cantidad: 1 }, { id: "canitas", cantidad: 2 }], catalogo), 29.1);
  assert.equal(calcularTotal([{ id: "nada", cantidad: 5 }], catalogo), 0);
});

for (const c of casosSenal) {
  test(`señal: ${c.nombre}`, () => {
    assert.deepEqual(evaluarSenal(c.pedido, catalogo, ajustes, c.pagoPrevio), c.esperado);
  });
}

test("fechaMinima 48h y 72h en Madrid", () => {
  assert.equal(fechaMinima(new Date("2027-01-04T10:00:00Z"), { temporada: false }), "2027-01-06");
  assert.equal(fechaMinima(new Date("2027-01-04T10:00:00Z"), { temporada: true }), "2027-01-07");
  // 23:30Z del día 4 ya es día 5 en Madrid
  assert.equal(fechaMinima(new Date("2027-01-04T23:30:00Z"), { temporada: false }), "2027-01-07");
});

test("ventanaCarta", () => {
  const a = ventanaCarta(new Date("2027-01-07T11:30:00Z"), ajustes); // jueves 12:30 Madrid
  assert.deepEqual(a, { abierta: true, texto: "Reservas hasta el viernes a las 20:00" });
  const c = ventanaCarta(new Date("2027-01-08T19:01:00Z"), ajustes); // viernes 20:01
  assert.deepEqual(c, { abierta: false, texto: "La próxima carta, el jueves a las 12:00" });
  assert.equal(ventanaCarta(new Date("2027-01-07T10:59:00Z"), ajustes).abierta, false); // jueves 11:59
  assert.equal(ventanaCarta(new Date("2027-01-03T12:00:00Z"), ajustes).abierta, false); // domingo
});

test("codigoPedido", () => {
  assert.match(codigoPedido(() => 0.1234), /^R-\d{4}$/);
  assert.match(codigoPedido(() => 0), /^R-\d{4}$/);
  assert.match(codigoPedido(() => 0.99999999), /^R-\d{4}$/);
});

const base = {
  codigo: "R-1234",
  lineas: [{ nombre: "Milhojas", cantidad: 1, unidad: "kg" }, { nombre: "Canitas", cantidad: 2, unidad: "ud" }, { nombre: "Pan", cantidad: 0.5, unidad: "kg" }],
  tienda: "Calle Mayor 1",
  fecha: "2027-01-09",
  nombre: "Ana",
  notas: "",
  total: 29.1,
  senal: { obligatoria: false, importe: 9, pagada: false },
};

test("mensajeWhatsApp básico", () => {
  const m = mensajeWhatsApp(base);
  for (const t of ["R-1234", "• 1 kg Milhojas", "• 2 ud Canitas", "• 0,5 kg Pan", "Calle Mayor 1",
    "sábado, 9 de enero", "Ana", "Total: 29,10 €", "Te lo guardamos hasta las 13:00"]) {
    assert.ok(m.includes(t), `falta ${t}`);
  }
  assert.ok(!m.includes("Señal"));
});

test("mensajeWhatsApp señal", () => {
  assert.ok(mensajeWhatsApp({ ...base, senal: { obligatoria: true, importe: 9, pagada: false } }).includes("Señal pendiente: 9,00 €"));
  assert.ok(mensajeWhatsApp({ ...base, senal: { obligatoria: true, importe: 9, pagada: true } }).includes("Señal pagada: 9,00 €"));
  assert.ok(mensajeWhatsApp({ ...base, notas: "Sin gluten" }).includes("Sin gluten"));
});

test("eur normaliza el espacio", () => {
  assert.equal(eur(29.1), "29,10 €");
});

test("ventanaCarta tolera textos mal escritos", () => {
  const jue = new Date("2027-01-07T11:30:00Z"); // jueves 12:30
  const ok = (ap, ci) => ventanaCarta(jue, { apertura_carta: ap, cierre_carta: ci });
  assert.deepEqual(ok("jue 12", "vie 20:00"), { abierta: true, texto: "Reservas hasta el viernes a las 20:00" });
  assert.equal(ok("Jueves 12:00", "vie 20").abierta, true);
  assert.equal(ok("JUE. 12:00", "VIERNES 20:00").abierta, true);
  assert.equal(ok("miércoles 9", "sáb 21:30").texto, "Reservas hasta el sábado a las 21:30");
  for (const mal of ["25:99", "", undefined, "garbage", "jue", "jue 12:7", "xyz 12:00"]) {
    const r = ok(mal, mal);
    assert.deepEqual(r, { abierta: true, texto: "Reservas hasta el viernes a las 20:00" });
    assert.doesNotMatch(r.texto, /undefined|NaN/);
  }
  const cerrada = ventanaCarta(new Date("2027-01-03T12:00:00Z"), {});
  assert.equal(cerrada.texto, "La próxima carta, el jueves a las 12:00");
});

test("ajustes numéricos y booleanos llegan como texto", () => {
  const p = { lineas: [{ id: "empanada", cantidad: 2 }], fecha: "2027-01-10", movil: "600112233" };
  assert.equal(evaluarSenal(p, catalogo, { ...ajustes, senal_pct: "30", senal_minimo: "30" }, false).importe, 9);
  assert.equal(evaluarSenal(p, catalogo, { ...ajustes, senal_pct: "30,5" }, false).importe, 9.15);
  const sin = { fechas_fuertes: [] };
  assert.deepEqual(evaluarSenal(p, catalogo, sin, false), { obligatoria: true, motivos: ["importe"], importe: 9 });
  assert.equal(evaluarSenal(p, catalogo, { ...ajustes, senal_pct: "abc", senal_minimo: "-1" }, false).importe, 9);
  assert.equal(evaluarSenal(p, catalogo, { ...ajustes, senal_minimo: "31" }, false).obligatoria, false);
  const f = evaluarSenal({ ...p, fecha: "2027-12-24" }, catalogo, { ...ajustes, fechas_fuertes: "2027-05-01, 2027-12-24" }, false);
  assert.ok(f.motivos.includes("fecha_fuerte"));
  const d = new Date("2027-01-04T10:00:00Z");
  assert.equal(fechaMinima(d, { temporada: "FALSE" }), "2027-01-06");
  for (const v of ["no", "", undefined]) assert.equal(fechaMinima(d, { temporada: v }), "2027-01-06");
  for (const v of ["sí", "SI", " true ", "1", "x", true]) assert.equal(fechaMinima(d, { temporada: v }), "2027-01-07");
});

test("fechaLarga: día de la semana, número y mes en español", () => {
  assert.equal(fechaLarga("2027-01-10"), "domingo, 10 de enero");
  assert.equal(fechaLarga("2027-04-10"), "sábado, 10 de abril");
  assert.equal(fechaLarga("2028-02-29"), "martes, 29 de febrero");
});

test("horasAntelacion: 48 h, o 72 h en temporada (con los valores de la hoja)", () => {
  assert.equal(horasAntelacion({ temporada: false }), 48);
  assert.equal(horasAntelacion({}), 48);
  assert.equal(horasAntelacion(undefined), 48);
  assert.equal(horasAntelacion({ temporada: "no" }), 48);
  for (const v of [true, "sí", "Si", " x ", "TRUE", "1"]) assert.equal(horasAntelacion({ temporada: v }), 72, String(v));
});

test("mensajeWhatsApp con noRegistrado lo dice en la primera línea", () => {
  const m = mensajeWhatsApp(base, { noRegistrado: true });
  assert.equal(m.split("\n")[0], "Hola, soy Ana. Este es mi pedido R-1234 (no registrado en la web):");
  assert.equal(mensajeWhatsApp(base).split("\n")[0], "Hola, soy Ana. Este es mi pedido R-1234:");
  assert.ok(!mensajeWhatsApp(base, {}).includes("no registrado"));
});
