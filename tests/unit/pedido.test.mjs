import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizarMovil, calcularTotal, evaluarSenal, fechaMinima, ventanaCarta,
  codigoPedido, mensajeWhatsApp, eur,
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
