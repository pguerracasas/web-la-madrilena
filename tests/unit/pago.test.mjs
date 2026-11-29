import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CLAVE_PAGO, MINIMO_COBRO, importeCobro, textoMotivos, textoSenal, textoResto, modoPago, etiquetaBoton,
  ayudaBoton, textoPagarAhora, crearPago, cobroValido, textoCobro, guardarPago, leerPago, sesionValida, codigoValido,
  mensajeSinDatos, resolverPagoOk,
} from "../../js/lib/pago.js";
import { mensajeWhatsApp } from "../../js/lib/pedido.js";
import { ajustes } from "./fixtures.mjs";

const datos = {
  codigo: "R-1234", nombre: "Ana", tienda: "Churruca", fecha: "2027-01-09", notas: "",
  lineas: [{ cantidad: 1, unidad: "kg", nombre: "Milhojas" }, { cantidad: 2, unidad: "ud", nombre: "Canitas" }],
  total: 30,
};

function almacen(inicial = {}) {
  const m = new Map(Object.entries(inicial));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    m,
  };
}

test("el cobro mínimo es de 0,50 €, como en el servidor", () => {
  assert.equal(MINIMO_COBRO, 0.5);
  assert.equal(importeCobro(9), 9);
  assert.equal(importeCobro(0.39), 0.5);
  assert.equal(importeCobro(8.265), 8.27);
  assert.equal(importeCobro("x"), 0.5);
});

test("los motivos se dicen en lenguaje claro y con el importe de los ajustes", () => {
  assert.equal(textoMotivos(["personalizado"], ajustes), "lleva un producto personalizado");
  assert.equal(textoMotivos(["importe"], ajustes), "cuesta 30 € o más");
  assert.equal(textoMotivos(["importe"], { ...ajustes, senal_minimo: "45,5" }), "cuesta 45,50 € o más");
  assert.equal(textoMotivos(["fecha_fuerte"], ajustes), "es para una fecha de mucha demanda");
  assert.equal(textoMotivos(["pago_previo"], ajustes), "la última vez no se pudo recoger un encargo");
  assert.equal(textoMotivos(["personalizado", "importe"], ajustes), "lleva un producto personalizado y cuesta 30 € o más");
  assert.equal(textoMotivos(["personalizado", "importe", "fecha_fuerte"], ajustes),
    "lleva un producto personalizado, cuesta 30 € o más y es para una fecha de mucha demanda");
  assert.equal(textoMotivos(["raro"], ajustes), "");
  assert.equal(textoMotivos(undefined, ajustes), "");
});

test("el texto de la señal lleva el importe, el porcentaje de los ajustes y el motivo", () => {
  assert.equal(textoSenal({ obligatoria: true, motivos: ["importe"], importe: 11.7 }, ajustes),
    "Este encargo necesita una señal de 11,70 € (el 30 %) porque cuesta 30 € o más.");
  assert.equal(textoSenal({ obligatoria: true, motivos: ["pago_previo"], importe: 3 }, { ...ajustes, senal_pct: "25" }),
    "Este encargo necesita una señal de 3,00 € (el 25 %) porque la última vez no se pudo recoger un encargo.");
  assert.equal(textoSenal({ obligatoria: true, motivos: ["pago_previo"], importe: 0.39 }, ajustes),
    "Este encargo necesita una señal de 0,50 € (el 30 %, mínimo 0,50 €) porque la última vez no se pudo recoger un encargo.");
  assert.equal(textoSenal({ obligatoria: true, motivos: [], importe: 2 }, { ...ajustes, senal_pct: 12.5 }),
    "Este encargo necesita una señal de 2,00 € (el 12,5 %).");
});

test("lo que queda por pagar al recoger", () => {
  assert.equal(textoResto(39, { importe: 11.7 }), "El resto, 27,30 €, lo pagas al recoger.");
  assert.equal(textoResto(1, { importe: 0.3 }), "El resto, 0,50 €, lo pagas al recoger.");
  assert.equal(textoResto(0.5, { importe: 0.15 }), "");
});

test("modo de pago, botón y ayuda", () => {
  assert.equal(modoPago({ obligatoria: true }, "recoger"), "senal");
  assert.equal(modoPago({ obligatoria: true }, "ahora"), "senal");
  assert.equal(modoPago({ obligatoria: false }, "ahora"), "entero");
  assert.equal(modoPago({ obligatoria: false }, "recoger"), "whatsapp");
  assert.equal(modoPago(null, undefined), "whatsapp");
  assert.equal(etiquetaBoton("whatsapp"), "Reservar por WhatsApp");
  assert.equal(etiquetaBoton("senal"), "Pagar señal y reservar");
  assert.equal(etiquetaBoton("entero"), "Pagar y reservar");
  assert.equal(etiquetaBoton("otro"), "Reservar por WhatsApp");
  assert.match(ayudaBoton("whatsapp"), /WhatsApp/);
  assert.match(ayudaBoton("senal"), /pago seguro/);
  assert.equal(textoPagarAhora(27.55), "Pagar ahora con tarjeta (27,55 €)");
});

test("mensajeWhatsApp con el pago entero dice lo pagado y no habla de señal", () => {
  const m = mensajeWhatsApp({ ...datos, pagoTotal: { pagado: true, importe: 30 } });
  assert.ok(m.includes("Pagado con tarjeta: 30,00 €"));
  assert.ok(!m.includes("Señal"));
  assert.ok(mensajeWhatsApp({ ...datos, pagoTotal: { pagado: false, importe: 30 } }).includes("Pago con tarjeta pendiente: 30,00 €"));
});

test("crearPago: mensaje con la señal pagada y otro con la señal pendiente", () => {
  const p = crearPago(datos, { cobro: { importe: 9, tipo: "senal" }, ahora: 1000 });
  assert.equal(p.codigo, "R-1234");
  assert.equal(p.entero, false);
  assert.equal(p.importe, 9);
  assert.equal(p.t, 1000);
  assert.ok(p.mensaje.includes("Señal pagada: 9,00 €"));
  assert.ok(p.mensaje.includes("R-1234"));
  assert.ok(p.mensajePendiente.includes("Señal pendiente: 9,00 €"));
  assert.ok(p.mensaje.includes("Te lo guardamos hasta las 13:00"));
  // Señal por debajo del mínimo: se cobra (y se dice) 0,50 €.
  assert.ok(crearPago(datos, { cobro: { importe: 0.2, tipo: "senal" }, ahora: 1 }).mensaje.includes("Señal pagada: 0,50 €"));
});

test("crearPago entero: se cobra el total", () => {
  const p = crearPago(datos, { cobro: { importe: 30, tipo: "total" }, ahora: 1 });
  assert.equal(p.entero, true);
  assert.equal(p.importe, 30);
  assert.ok(p.mensaje.includes("Pagado con tarjeta: 30,00 €"));
  assert.ok(p.mensajePendiente.includes("Pago con tarjeta pendiente: 30,00 €"));
  assert.ok(!p.mensaje.includes("Señal"));
});

test("guardarPago / leerPago: ida y vuelta, y se descarta lo roto, ajeno o viejo", () => {
  const s = almacen();
  const p = crearPago(datos, { cobro: { importe: 9, tipo: "senal" }, ahora: 5000 });
  assert.equal(guardarPago(s, p), true);
  assert.equal(CLAVE_PAGO, "lm-pago");
  assert.deepEqual(leerPago(s, 6000), p);
  assert.equal(leerPago(s, 5000 + 7 * 3600 * 1000), null, "más de 6 h: caducado");
  for (const malo of ["{roto", "null", "[]", JSON.stringify({ ...p, codigo: "X-1" }),
    JSON.stringify({ ...p, mensaje: "" }), JSON.stringify({ ...p, mensaje: 3 }),
    JSON.stringify({ ...p, mensajePendiente: undefined }), JSON.stringify({ ...p, t: "ayer" }),
    JSON.stringify({ ...p, mensaje: "x".repeat(5000) })]) {
    assert.equal(leerPago(almacen({ "lm-pago": malo }), 6000), null, malo.slice(0, 40));
  }
  assert.equal(leerPago(almacen(), 1), null);
  assert.equal(leerPago(undefined, 1), null);
  const roto = { getItem() { throw new Error("bloqueado"); }, setItem() { throw new Error("cuota"); } };
  assert.equal(leerPago(roto, 1), null);
  assert.equal(guardarPago(roto, p), false);
  // Un importe raro no invalida el resto, solo se ignora.
  assert.equal(leerPago(almacen({ "lm-pago": JSON.stringify({ ...p, importe: -1 }) }), 6000).importe, null);
});

test("sesionValida y codigoValido", () => {
  assert.equal(sesionValida("cs_test_a1B2"), true);
  assert.equal(sesionValida("cs_test"), true);
  for (const m of ["", "cs_", "cs_test-1", "x_cs_test", "cs_test<script>", null, undefined, `cs_${"a".repeat(300)}`]) {
    assert.equal(sesionValida(m), false, String(m));
  }
  assert.equal(codigoValido("R-0042"), true);
  for (const m of ["R-42", "r-0042", "R-00421", "<b>", null]) assert.equal(codigoValido(m), false, String(m));
});

test("mensajes sin datos guardados (otro dispositivo)", () => {
  assert.match(mensajeSinDatos("R-1234", "pagado"), /He pagado con tarjeta en la web mi encargo R-1234/);
  assert.match(mensajeSinDatos("R-1234", "pendiente"), /R-1234.*comprobando el pago/);
  assert.match(mensajeSinDatos("R-1234", "cancelado"), /R-1234.*no he terminado el pago/);
  assert.match(mensajeSinDatos("", "cancelado"), /un encargo/);
  assert.doesNotMatch(mensajeSinDatos("", "pendiente"), /R-/);
});

test("resolverPagoOk: pagado con datos guardados del mismo código", () => {
  const guardado = crearPago(datos, { cobro: { importe: 9, tipo: "senal" }, ahora: 1 });
  const r = resolverPagoOk({ guardado, verificado: { ok: true, pagado: true, codigo: "R-1234" } });
  assert.equal(r.estado, "pagado");
  assert.equal(r.codigo, "R-1234");
  assert.equal(r.mensaje, guardado.mensaje);
  assert.equal(r.importe, 9);
  assert.equal(r.entero, false);
  assert.equal(r.limpiarBandeja, true);
});

test("resolverPagoOk: pagado sin datos guardados o de otro código → mensaje genérico, la bandeja no se toca", () => {
  const r = resolverPagoOk({ guardado: null, verificado: { ok: true, pagado: true, codigo: "R-7777" } });
  assert.equal(r.estado, "pagado");
  assert.equal(r.codigo, "R-7777");
  assert.equal(r.mensaje, mensajeSinDatos("R-7777", "pagado"));
  assert.equal(r.importe, null);
  assert.equal(r.limpiarBandeja, false);
  const guardado = crearPago(datos, { cobro: { importe: 9, tipo: "senal" }, ahora: 1 });
  const otro = resolverPagoOk({ guardado, verificado: { ok: true, pagado: true, codigo: "R-7777" } });
  assert.equal(otro.mensaje, mensajeSinDatos("R-7777", "pagado"));
  assert.equal(otro.limpiarBandeja, false);
});

test("resolverPagoOk: sin confirmar → pendiente con el mensaje de pago pendiente", () => {
  const guardado = crearPago(datos, { cobro: { importe: 9, tipo: "senal" }, ahora: 1 });
  for (const verificado of [{ ok: true, pagado: false, codigo: "R-1234" }, null, { ok: false, error: "no_encontrado" }, { ok: true, demo: true }]) {
    const r = resolverPagoOk({ guardado, verificado });
    assert.equal(r.estado, "pendiente");
    assert.equal(r.codigo, "R-1234");
    assert.equal(r.mensaje, guardado.mensajePendiente);
    assert.equal(r.limpiarBandeja, false);
  }
  const nada = resolverPagoOk({ guardado: null, verificado: null });
  assert.equal(nada.estado, "pendiente");
  assert.equal(nada.codigo, "");
  assert.equal(nada.mensaje, mensajeSinDatos("", "pendiente"));
  // Un código mal formado en la respuesta no se usa.
  assert.equal(resolverPagoOk({ guardado: null, verificado: { ok: true, pagado: true, codigo: "<b>" } }).codigo, "");
});

test("resolverPagoOk: pagado pero sin código válido del servidor → no se compara con lo guardado ni se vacía la bandeja", () => {
  const guardado = crearPago(datos, { cobro: { importe: 9, tipo: "senal" }, ahora: 1 });
  for (const codigo of [undefined, "", "R-12", "<b>"]) {
    const r = resolverPagoOk({ guardado, verificado: { ok: true, pagado: true, codigo } });
    assert.equal(r.estado, "pagado");
    assert.equal(r.limpiarBandeja, false, String(codigo));
    assert.equal(r.mensaje, mensajeSinDatos("R-1234", "pagado"), "sin comprobar, mensaje genérico (con el código guardado)");
    assert.equal(r.importe, null);
  }
});

test("cobroValido y textoCobro: lo que dice el servidor, o nada", () => {
  assert.deepEqual(cobroValido({ importe: 9, tipo: "senal" }), { importe: 9, tipo: "senal" });
  assert.deepEqual(cobroValido({ importe: "27.555", tipo: "total" }), { importe: 27.56, tipo: "total" });
  for (const malo of [null, undefined, "x", {}, { importe: 9 }, { importe: 9, tipo: "entero" }, { importe: 0, tipo: "senal" },
    { importe: -1, tipo: "total" }, { importe: "x", tipo: "total" }]) {
    assert.equal(cobroValido(malo), null, JSON.stringify(malo));
  }
  assert.equal(textoCobro({ importe: 9, tipo: "senal" }), "Señal pagada: 9,00 €");
  assert.equal(textoCobro({ importe: 27.55, tipo: "total" }), "Pagado con tarjeta: 27,55 €");
  assert.equal(textoCobro({ importe: 9, tipo: "senal" }, false), "Señal pendiente: 9,00 €");
  assert.equal(textoCobro(null), "");
});

test("crearPago usa el tipo del cobro, no lo elegido: total con señal obligatoria dice «Pagado con tarjeta»", () => {
  const p = crearPago({ ...datos, senal: { obligatoria: true, importe: 9 } }, { cobro: { importe: 30, tipo: "total" }, ahora: 1 });
  assert.equal(p.entero, true);
  assert.ok(p.mensaje.includes("Pagado con tarjeta: 30,00 €"));
  assert.ok(!p.mensaje.includes("Señal"));
});

test("resolverPagoOk: el cobro de verificar manda en la tarjeta y en el mensaje sin datos guardados", () => {
  const guardado = crearPago(datos, { cobro: { importe: 9, tipo: "senal" }, ahora: 1 });
  const r = resolverPagoOk({ guardado, verificado: { ok: true, pagado: true, codigo: "R-1234", cobro: { importe: 9, tipo: "senal" } } });
  assert.equal(r.importe, 9);
  assert.equal(r.entero, false);
  assert.equal(r.mensaje, guardado.mensaje);
  const otro = resolverPagoOk({ guardado: null, verificado: { ok: true, pagado: true, codigo: "R-7777", cobro: { importe: 27.55, tipo: "total" } } });
  assert.equal(otro.entero, true);
  assert.equal(otro.importe, 27.55);
  assert.equal(otro.mensaje, "Hola. He pagado con tarjeta en la web mi encargo R-7777 (Pagado con tarjeta: 27,55 €). ¿Me lo confirmáis?");
  // Sin pagar, el cobro no se da por hecho.
  const pend = resolverPagoOk({ guardado: null, verificado: { ok: true, pagado: false, codigo: "R-7777", cobro: { importe: 9, tipo: "senal" } } });
  assert.equal(pend.importe, null);
});
