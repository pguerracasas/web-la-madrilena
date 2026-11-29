import { test } from "node:test";
import assert from "node:assert/strict";
import { crearEntorno } from "./gas-falso.mjs";

const FUERTES = ["2027-03-19", "2027-05-02", "2027-11-01", "2027-12-24", "2027-12-31", "2028-01-05"];
const isoMadrid = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(d);
// Una fecha de recogida válida (dentro de plazo) que no sea fecha fuerte por defecto.
function fechaRecogida(dias = 5) {
  let f;
  do { f = isoMadrid(new Date(Date.now() + dias++ * 86400000)); } while (FUERTES.includes(f));
  return f;
}
const F = fechaRecogida();
// Jueves 7 de enero de 2027, 13:30 en Madrid (reloj fijo): la pieza es para el sábado 9 y el domingo 10.
const JUEVES = "2027-01-07T12:30:00Z";
const SABADO = "2027-01-09";

// Stripe falso: crea sesiones cs_test_N y responde a GET con lo que haya en `sesiones`.
function stripeFalso() {
  const sesiones = {};
  let n = 0;
  const fn = (url, op) => {
    if (op.method === "post") {
      const id = "cs_test_" + ++n;
      const p = new URLSearchParams(op.payload);
      sesiones[id] = { id, url: "https://checkout.stripe.test/" + id, status: "open", payment_status: "unpaid", amount_total: +p.get("line_items[0][price_data][unit_amount]"), metadata: { codigo: p.get("metadata[codigo]") } };
      return { code: 200, body: sesiones[id] };
    }
    const id = decodeURIComponent(url.split("/").pop());
    return sesiones[id] ? { code: 200, body: sesiones[id] } : { code: 404, body: { error: { message: "No such session" } } };
  };
  fn.sesiones = sesiones;
  return fn;
}

function montar(opciones = {}, antes) {
  const stripe = stripeFalso();
  const g = crearEntorno({ stripe, ...opciones });
  g.stripeFalso = stripe;
  if (antes) antes(g);
  g.ctx.asegurarHojas_();
  const cat = g.hoja("Catalogo");
  cat.appendRow(["milhojas", "Milhojas", "Pastelería", "kg", 26, "si", "img/milhojas", "Hojaldre", "si"]);
  cat.appendRow(["canitas", "Cañitas", "Pastelería", "ud", "1,55", "no", "", "Crema", true]);
  cat.appendRow(["empanada", "Empanada", "Empanadas", "ud", 15, false, "", "", "si"]);
  cat.appendRow(["tarta", "Tarta con mensaje", "Pastelería", "ud", 22, "sí", "", "", "si"]);
  cat.appendRow(["oculto", "Oculto", "Pan", "ud", 1, "no", "", "", "no"]);
  g.hoja("Carta").appendRow(["canitas", "no", ""]);
  g.hoja("Carta").appendRow(["milhojas", "si", 20]);
  g.hoja("Horno").appendRow([6, "9:05", "Cañitas"]);
  g.hoja("Horno").appendRow(["2", "11:20", "Milhojas"]);
  g.hoja("Especialidades").appendRow(["Milhojas", "La de siempre"]);
  return g;
}
const ajuste = (g, clave, valor) => {
  const h = g.hoja("Ajustes");
  const i = h.datos.findIndex((r) => r[0] === clave);
  if (i === -1) h.appendRow([clave, valor]); else h.datos[i][1] = valor;
};
const encargo = (extra = {}) => ({
  accion: "encargo", codigo: "R-1234", nombre: "Ana", movil: "+34 600 11 22 33", tienda: "churruca", fecha: F,
  lineas: [{ id: "canitas", cantidad: 2 }], notas: "sin azúcar", ...extra,
});
const socio = (extra = {}) => ({ accion: "socio", nombre: "Luis", movil: "611 22 33 44", cp: "36201", rgpd: true, comunicaciones: "si", tienda: "rosalia", pasaporte: "papel", ...extra });

test("las pestañas se crean con cabeceras y Ajustes por defecto", () => {
  const g = crearEntorno();
  g.ctx.asegurarHojas_();
  assert.deepEqual(g.hoja("Encargos").datos[0], ["recibido", "codigo", "nombre", "movil", "tienda", "fecha", "lineas_json", "detalle", "total",
    "senal_obligatoria", "senal_importe", "pago_estado", "pago_tipo", "importe_cobrado", "stripe_session", "estado", "recordatorio", "notas"]);
  assert.deepEqual(g.hoja("Socios").datos[0], ["fecha_alta", "numero", "nombre", "movil", "cp", "cumple", "tienda", "pasaporte", "rgpd",
    "comunicaciones", "sellos", "notas"]);
  assert.deepEqual(g.hoja("PagoPrevio").datos[0], ["movil", "motivo", "fecha", "activo"]);
  assert.ok(g.hoja("Empresas").datos[0].includes("codigo"));
  assert.deepEqual(Object.fromEntries(g.hoja("Ajustes").datos.slice(1)), {
    apertura_carta: "jue 12:00", cierre_carta: "vie 20:00", temporada: "no", senal_pct: 30, senal_minimo: 30,
    fechas_fuertes: FUERTES.join(","), email_avisos: "",
  });
  g.ctx.asegurarHojas_();
  assert.equal(g.hoja("Ajustes").datos.length, 8, "no duplica los ajustes");
});

test("datos: forma de la respuesta y sin datos personales", () => {
  const g = montar({ ahora: JUEVES });
  ajuste(g, "email_avisos", "obrador@ejemplo.test");
  assert.equal(g.post(socio()).ok, true);
  assert.equal(g.post(encargo({ fecha: SABADO, nombre: "Marta Secreta", lineas: [{ id: "milhojas", cantidad: 3 }] })).ok, true);
  assert.equal(g.post(encargo({ codigo: "R-0002", fecha: "2027-01-12", lineas: [{ id: "milhojas", cantidad: 5 }] })).ok, true, "otro día: no gasta unidades");
  const r = g.get({ accion: "datos" });
  assert.equal(r.ok, true);
  assert.deepEqual(r.catalogo.map((p) => p.id), ["milhojas", "canitas", "empanada", "tarta"]);
  assert.deepEqual(r.catalogo[1], { id: "canitas", nombre: "Cañitas", categoria: "Pastelería", unidad: "ud", precio: 1.55, personalizado: false, foto: "", descripcion: "Crema" });
  assert.equal(r.catalogo[3].personalizado, true);
  assert.equal(r.catalogo[0].foto, "img/milhojas");
  assert.deepEqual(r.carta, { productos: ["canitas", "milhojas"], pieza: { id: "milhojas", unidades: 20 } });
  assert.deepEqual(r.hornadas, [{ dia: 6, hora: "09:05", producto: "Cañitas" }, { dia: 2, hora: "11:20", producto: "Milhojas" }]);
  assert.deepEqual(r.especialidades, [{ nombre: "Milhojas", descripcion: "La de siempre" }]);
  assert.equal(r.quedan, 17);
  assert.equal(r.ajustes.senal_pct, 30);
  assert.equal(r.ajustes.temporada, false);
  assert.deepEqual(r.ajustes.fechas_fuertes, FUERTES);
  assert.equal("email_avisos" in r.ajustes, false);
  const texto = JSON.stringify(r);
  for (const s of ["Marta", "600112233", "611223344", "Luis", "obrador@", "R-1234", "1874-"]) assert.ok(!texto.includes(s), s);
});

test("datos: Ajustes con fecha como Date y 30 % como 0,3", () => {
  const g = montar();
  ajuste(g, "fechas_fuertes", g.fecha(F + "T10:00:00Z"));
  ajuste(g, "senal_pct", 0.3);
  ajuste(g, "temporada", false);
  const r = g.get({ accion: "datos" });
  assert.deepEqual(r.ajustes.fechas_fuertes, [F]);
  assert.equal(r.ajustes.senal_pct, 30);
  const e = g.post(encargo());
  assert.equal(e.ok, true);
  assert.deepEqual(e.senal, { obligatoria: true, motivos: ["fecha_fuerte"], importe: 0.93 });
  assert.equal(g.peticiones.length, 1);
  assert.equal(new URLSearchParams(g.peticiones[0].opciones.payload).get("line_items[0][price_data][unit_amount]"), "93");
});

test("socio: alta correlativa y duplicado con otra forma del móvil", () => {
  const g = montar();
  const a = g.post(socio());
  assert.deepEqual(a, { ok: true, numero: "1874-0001" });
  assert.deepEqual(g.post(socio({ movil: "622000111", tienda: "<script>" })), { ok: true, numero: "1874-0002" });
  const d = g.post(socio({ movil: "+34 611-223-344", nombre: "Otro" }));
  assert.deepEqual(d, { ok: true, duplicado: true });
  const filas = g.hoja("Socios").objetos();
  assert.equal(filas.length, 2);
  assert.equal(filas[0].movil, "611223344");
  assert.equal(filas[0].tienda, "rosalia");
  assert.equal(filas[1].tienda, "");
  assert.equal(filas[0].rgpd, "si");
  assert.equal(filas[0].comunicaciones, "si");
  assert.equal(filas[0].sellos, 0);
  assert.ok(g.bloqueo.esperas >= 3 && g.bloqueo.liberados === g.bloqueo.esperas);
  const mal = g.post(socio({ movil: "600", rgpd: false }));
  assert.equal(mal.ok, false);
  assert.equal(mal.error, "validacion");
  assert.deepEqual(mal.campos, ["movil", "rgpd"]);
  const inj = g.post(socio({ movil: "633000111", nombre: "=IMPORTXML(1)" }));
  assert.equal(inj.ok, true);
  assert.equal(g.hoja("Socios").objetos()[2].nombre, "'=IMPORTXML(1)");
});

test("encargo sin señal: fila, recordatorio y correo, sin Stripe", () => {
  const g = montar();
  ajuste(g, "email_avisos", "obrador@ejemplo.test");
  const r = g.post(encargo());
  assert.equal(r.ok, true);
  assert.equal(r.codigo, "R-1234");
  assert.equal(r.total, 3.1);
  assert.equal(r.senal.obligatoria, false);
  assert.equal(r.quedan, 20);
  assert.equal("pagoUrl" in r, false);
  assert.equal(g.peticiones.length, 0);
  const h = g.hoja("Encargos");
  const [f] = h.objetos();
  assert.equal(f.codigo, "R-1234");
  assert.equal(f.movil, "600112233");
  assert.equal(f.fecha, F);
  assert.equal(f.pago_estado, "no_requerido");
  assert.equal(f.estado, "nuevo");
  assert.equal(f.total, 3.1);
  assert.equal(f.notas, "sin azúcar");
  assert.equal(Object.prototype.toString.call(f.recibido), "[object Date]");
  const bruta = h.formulas[`2,${h.columna("recordatorio")}`];
  assert.ok(bruta.match(/"([^"]*)"/g).every((t) => t.length <= 202), "trozos de texto cortos");
  const formula = bruta.replace(/"&"/g, "");
  assert.match(formula, /^=HYPERLINK\("https:\/\/wa\.me\/34600112233\?text=[^"]+","Enviar recordatorio"\)$/);
  const texto = decodeURIComponent(formula.match(/text=([^"]+)/)[1]);
  assert.match(texto, /^Hola Ana, te recordamos tu encargo R-1234 para el (lunes|martes|miércoles|jueves|viernes|sábado|domingo) \d{1,2} de [a-z]+ en Churruca\. Te lo guardamos hasta las 13:00\. ¡Gracias! La Madrileña$/);
  assert.equal(g.correos.length, 1);
  assert.equal(g.correos[0][0], "obrador@ejemplo.test");
  assert.equal(g.correos[0][1], "Nuevo encargo R-1234");
  assert.match(g.correos[0][2], /Cañitas/);
});

test("encargo: un fallo del correo no pierde el pedido", () => {
  const g = montar();
  ajuste(g, "email_avisos", "obrador@ejemplo.test");
  g.ctx.MailApp.sendEmail = () => { throw new Error("cuota"); };
  assert.equal(g.post(encargo()).ok, true);
  assert.equal(g.hoja("Encargos").objetos().length, 1);
});

test("encargo con señal: sesión de Stripe con importe en céntimos y pagoUrl", () => {
  const g = montar();
  const antes = Math.floor(Date.now() / 1000);
  const r = g.post(encargo({ lineas: [{ id: "empanada", cantidad: 2 }] }));
  assert.equal(r.ok, true);
  assert.equal(r.total, 30);
  assert.deepEqual(r.senal, { obligatoria: true, motivos: ["importe"], importe: 9 });
  assert.equal(r.pagoUrl, "https://checkout.stripe.test/cs_test_1");
  assert.equal(g.peticiones.length, 1);
  const { url, opciones } = g.peticiones[0];
  assert.equal(url, "https://api.stripe.com/v1/checkout/sessions");
  assert.equal(opciones.method, "post");
  assert.equal(opciones.muteHttpExceptions, true);
  assert.equal(opciones.headers.Authorization, "Bearer sk_test_FALSA123");
  const p = new URLSearchParams(opciones.payload);
  assert.equal(p.get("mode"), "payment");
  assert.equal(p.get("line_items[0][quantity]"), "1");
  assert.equal(p.get("line_items[0][price_data][currency]"), "eur");
  assert.equal(p.get("line_items[0][price_data][unit_amount]"), "900");
  assert.equal(p.get("line_items[0][price_data][product_data][name]"), "Señal encargo R-1234");
  assert.equal(p.get("metadata[codigo]"), "R-1234");
  assert.equal(p.get("locale"), "es");
  assert.equal(p.get("success_url"), "https://web.test/pago-ok.html?session_id={CHECKOUT_SESSION_ID}");
  assert.equal(p.get("cancel_url"), "https://web.test/pago-cancelado.html?codigo=R-1234");
  const exp = +p.get("expires_at");
  assert.ok(exp >= antes + 7200 && exp <= antes + 7205, String(exp - antes));
  const [f] = g.hoja("Encargos").objetos();
  assert.equal(f.pago_estado, "pendiente");
  assert.equal(f.stripe_session, "cs_test_1");
  assert.equal(f.senal_obligatoria, "si");
  assert.equal(f.senal_importe, 9);
});

test("encargo con pagarAhora: cobra el total", () => {
  const g = montar();
  const r = g.post(encargo({ pagarAhora: true }));
  assert.equal(r.ok, true);
  assert.equal(r.senal.obligatoria, false);
  assert.ok(r.pagoUrl);
  const p = new URLSearchParams(g.peticiones[0].opciones.payload);
  assert.equal(p.get("line_items[0][price_data][unit_amount]"), "310");
  assert.equal(p.get("line_items[0][price_data][product_data][name]"), "Encargo R-1234");
});

test("Stripe falla o falta la clave: ok con pagoError y la fila se queda pendiente", () => {
  const g = montar();
  g.estado.stripe = () => ({ code: 402, body: { error: { message: "Your card was declined" } } });
  const r = g.post(encargo({ lineas: [{ id: "tarta", cantidad: 1 }] }));
  assert.deepEqual(r, { ok: true, codigo: "R-1234", total: 22, senal: { obligatoria: true, motivos: ["personalizado"], importe: 6.6 }, quedan: 20,
    cobro: { importe: 6.6, tipo: "senal" }, pagoError: true });
  const [f] = g.hoja("Encargos").objetos();
  assert.equal(f.pago_estado, "pendiente");
  assert.equal(f.stripe_session, "");

  g.estado.stripe = () => { throw new Error("DNS error"); };
  const r2 = g.post(encargo({ codigo: "R-2222", lineas: [{ id: "tarta", cantidad: 1 }] }));
  assert.equal(r2.ok, true);
  assert.equal(r2.pagoError, true);

  const sin = montar({ propiedades: { SITE_URL: "https://web.test" } });
  const r3 = sin.post(encargo({ lineas: [{ id: "tarta", cantidad: 1 }] }));
  assert.equal(r3.ok, true);
  assert.equal(r3.pagoError, true);
  assert.equal(sin.peticiones.length, 0);
  assert.equal(sin.hoja("Encargos").objetos().length, 1);
  for (const e of [...g.errores, ...sin.errores]) assert.ok(!e.includes("sk_test_FALSA123"), "nunca se registra la clave");
});

test("encargo duplicado: no crea otra fila; si falta pagar, reutiliza la sesión abierta", () => {
  const g = montar();
  assert.equal(g.post(encargo()).ok, true);
  const d = g.post(encargo({ total: 1 }));
  assert.deepEqual(d, { ok: true, duplicado: true, codigo: "R-1234", total: 3.1, senal: { obligatoria: false, importe: 0.93 } });
  assert.equal(g.hoja("Encargos").objetos().length, 1);

  const s = g.post(encargo({ codigo: "R-5555", lineas: [{ id: "tarta", cantidad: 1 }] }));
  assert.equal(s.pagoUrl, "https://checkout.stripe.test/cs_test_1");
  const otra = g.post(encargo({ codigo: "R-5555", lineas: [{ id: "tarta", cantidad: 1 }] }));
  assert.equal(otra.duplicado, true);
  assert.equal(otra.pagoUrl, "https://checkout.stripe.test/cs_test_1");
  assert.equal(g.peticiones.filter((p) => p.opciones.method === "post").length, 1, "no crea una segunda sesión");
  assert.equal(g.hoja("Encargos").objetos().length, 2);

  g.stripeFalso.sesiones.cs_test_1.payment_status = "paid";
  g.stripeFalso.sesiones.cs_test_1.status = "complete";
  const pagado = g.post(encargo({ codigo: "R-5555", lineas: [{ id: "tarta", cantidad: 1 }] }));
  assert.equal(pagado.duplicado, true);
  assert.equal(pagado.pagado, true);
  assert.equal("pagoUrl" in pagado, false);
  assert.equal(g.hoja("Encargos").objetos()[1].pago_estado, "pagado");

  assert.equal(g.post(encargo({ movil: "699999999" })).error, "codigo_en_uso");
});

test("duplicado de un encargo cuya fila ya está pagada: responde pagado sin pagoUrl ni consultar Stripe", () => {
  const g = montar();
  const s = g.post(encargo({ codigo: "R-5555", lineas: [{ id: "tarta", cantidad: 1 }] }));
  assert.ok(s.pagoUrl);
  const h = g.hoja("Encargos");
  h.poner(2, h.columna("pago_estado"), "pagado"); // p. ej. tras verificar o la tarea programada
  const n = g.peticiones.length;
  const d = g.post(encargo({ codigo: "R-5555", lineas: [{ id: "tarta", cantidad: 1 }] }));
  assert.deepEqual(d, { ok: true, duplicado: true, codigo: "R-5555", total: 22, senal: { obligatoria: true, importe: 6.6 },
    cobro: { importe: 6.6, tipo: "senal" }, pagado: true });
  assert.equal(g.peticiones.length, n, "no hace falta preguntar a Stripe");
  // Un duplicado sin pago (no_requerido) sigue igual: sin pagado.
  g.post(encargo());
  assert.equal("pagado" in g.post(encargo()), false);
});

test("encargo: pieza agotada (solo para el sábado y el domingo de la carta) y validación", () => {
  const g = montar({ ahora: JUEVES });
  assert.equal(g.post(encargo({ fecha: SABADO, lineas: [{ id: "milhojas", cantidad: 19 }] })).ok, true);
  const r = g.post(encargo({ codigo: "R-0002", movil: "600000002", fecha: "2027-01-10", lineas: [{ id: "milhojas", cantidad: 2 }] }));
  assert.deepEqual(r, { ok: false, error: "agotada", quedan: 1 });
  assert.equal(g.hoja("Encargos").objetos().length, 1);
  // Para otro día, la misma pieza no tiene tope.
  const otro = g.post(encargo({ codigo: "R-0005", movil: "600000002", fecha: "2027-01-13", lineas: [{ id: "milhojas", cantidad: 25 }] }));
  assert.equal(otro.ok, true);
  assert.equal(otro.quedan, 1);
  assert.equal(g.get({ accion: "datos" }).quedan, 1);
  // La fecha guardada como fecha de la hoja (no como texto) también cuenta.
  const h = g.hoja("Encargos");
  h.poner(2, h.columna("fecha"), g.fecha("2027-01-09T00:00:00+01:00"));
  assert.equal(g.get({ accion: "datos" }).quedan, 1);
  const v = g.post(encargo({ codigo: "X" }));
  assert.equal(v.ok, false);
  assert.equal(v.error, "validacion");
  assert.deepEqual(v.campos, ["codigo"]);
  assert.equal(g.post(encargo({ codigo: "R-0003", lineas: [{ id: "oculto", cantidad: 1 }] })).error, "producto");
});

test("verificar: pagado, metadatos que no coinciden y sesión desconocida", () => {
  const g = montar();
  const r = g.post(encargo({ lineas: [{ id: "tarta", cantidad: 1 }] }));
  assert.equal(r.pagoUrl, "https://checkout.stripe.test/cs_test_1");
  assert.deepEqual(g.get({ accion: "verificar", session_id: "cs_test_1" }), { ok: true, pagado: false, codigo: "R-1234", cobro: { importe: 6.6, tipo: "senal" } });

  g.stripeFalso.sesiones.cs_test_1.metadata.codigo = "R-9999";
  g.stripeFalso.sesiones.cs_test_1.payment_status = "paid";
  const mal = g.get({ accion: "verificar", session_id: "cs_test_1" });
  assert.equal(mal.ok, false);
  assert.equal(g.hoja("Encargos").objetos()[0].pago_estado, "pendiente");

  g.stripeFalso.sesiones.cs_test_1.metadata.codigo = "R-1234";
  const ok = g.get({ accion: "verificar", session_id: "cs_test_1" });
  assert.equal(ok.ok, true);
  assert.equal(ok.pagado, true);
  assert.equal(ok.codigo, "R-1234");
  assert.equal(g.hoja("Encargos").objetos()[0].pago_estado, "pagado");
  assert.equal(g.get({ accion: "verificar", session_id: "cs_test_1" }).pagado, true, "idempotente");

  assert.deepEqual(g.get({ accion: "verificar", session_id: "cs_test_nada" }), { ok: false, error: "no_encontrado" });
  assert.deepEqual(g.get({ accion: "verificar", session_id: "" }), { ok: false, error: "no_encontrado" });
});

test("revisarPagosPendientes marca como pagadas las sesiones cobradas", () => {
  const g = montar();
  g.post(encargo({ lineas: [{ id: "tarta", cantidad: 1 }] }));
  g.post(encargo({ codigo: "R-0002", lineas: [{ id: "tarta", cantidad: 1 }] }));
  g.stripeFalso.sesiones.cs_test_2.payment_status = "paid";
  g.ctx.revisarPagosPendientes();
  assert.deepEqual(g.hoja("Encargos").objetos().map((f) => f.pago_estado), ["pendiente", "pagado"]);
});

test("alEditar no_recogido añade a PagoPrevio y el siguiente encargo exige señal", () => {
  const g = montar();
  // Ya no hay consulta pública del móvil: no se puede preguntar quién está en PagoPrevio.
  assert.deepEqual(g.get({ accion: "cliente", movil: "600112233" }), { ok: false, error: "accion" });
  g.post(encargo());
  const h = g.hoja("Encargos");
  const col = h.columna("estado");
  h.poner(2, col, " No recogido ");
  g.ctx.alEditar({ range: h.getRange(2, col), value: " No recogido " });
  g.ctx.alEditar({ range: h.getRange(2, col), value: "no_recogido" });
  const pp = g.hoja("PagoPrevio").objetos();
  assert.equal(pp.length, 1);
  assert.equal(pp[0].movil, "600112233");
  assert.equal(pp[0].motivo, "no_recogido R-1234");
  assert.equal(pp[0].activo, "si");
  g.ctx.alEditar({ range: h.getRange(2, h.columna("notas")), value: "no_recogido" });
  g.ctx.alEditar({ range: g.hoja("Socios").getRange(1, 1), value: "no_recogido" });
  assert.equal(g.hoja("PagoPrevio").objetos().length, 1);

  const r = g.post(encargo({ codigo: "R-7777" }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.senal.motivos, ["pago_previo"]);
  assert.ok(r.pagoUrl);

  g.hoja("PagoPrevio").datos[1][3] = "no";
  assert.equal(g.post(encargo({ codigo: "R-7778" })).senal.obligatoria, false);
});

test("empresa: código E- y fila", () => {
  const g = montar();
  const r = g.post({ accion: "empresa", empresa: "Acme", contacto: "Eva", telefono: "986000000", direccion: "Rúa 1", rgpd: "si", personas: 10, formato: "desayuno" });
  assert.equal(r.ok, true);
  assert.match(r.codigo, /^E-\d{4}$/);
  const [f] = g.hoja("Empresas").objetos();
  assert.equal(f.codigo, r.codigo);
  assert.equal(f.empresa, "Acme");
  assert.equal(f.estado, "nuevo");
  assert.equal(g.post({ accion: "empresa", empresa: "Acme" }).error, "validacion");
});

test("empresa: las notas (alergias) se guardan, neutralizadas y con 300 caracteres como mucho", () => {
  const g = montar();
  const base = { accion: "empresa", empresa: "Acme", contacto: "Eva", telefono: "986000000", direccion: "Rúa 1", rgpd: "si" };
  assert.equal(g.post({ ...base, notas: "Dos personas celíacas" }).ok, true);
  assert.equal(g.post({ ...base, notas: "=HYPERLINK(\"http://malo\")" }).ok, true);
  assert.equal(g.post({ ...base, notas: "x".repeat(400) }).ok, true);
  const h = g.hoja("Empresas");
  assert.equal(h.datos[0].at(-1), "notas");
  const [a, b, c] = h.objetos();
  assert.equal(a.notas, "Dos personas celíacas");
  assert.equal(b.notas, "'=HYPERLINK(\"http://malo\")");
  assert.equal(c.notas, "x".repeat(300));
});

test("pestaña Empresas sin la columna notas: se añade al final y se rellena", () => {
  const viejas = ["recibido", "codigo", "empresa", "cif", "direccion", "contacto", "telefono", "email", "formato", "personas",
    "frecuencia", "fecha", "importe", "prueba", "rgpd", "estado"];
  const g = montar({}, (g) => {
    const h = g.libro.insertSheet("Empresas");
    h.appendRow(viejas);
    h.appendRow([g.fecha("2026-01-01T10:00:00Z"), "E-0001", "Vieja", "", "Rúa 2", "Ana", "986111111", "", "Desayuno", 8, "puntual", "2026-01-09", "36.00", "si", "si", "nuevo"]);
  });
  const h = g.hoja("Empresas");
  assert.deepEqual(h.datos[0], [...viejas, "notas"]);
  const r = g.post({ accion: "empresa", empresa: "Acme", contacto: "Eva", telefono: "986000000", direccion: "Rúa 1", rgpd: "si", notas: "Sin lactosa" });
  assert.equal(r.ok, true);
  const [vieja, nueva] = h.objetos();
  assert.equal(vieja.empresa, "Vieja");
  assert.equal(nueva.notas, "Sin lactosa");
  assert.equal(nueva.codigo, r.codigo);
});

test("errores: excepción inesperada, JSON roto y acción desconocida", () => {
  const g = montar();
  g.libro.getSheetByName = () => { throw new Error("Service Spreadsheets failed at line 42"); };
  const r = g.get({ accion: "datos" });
  assert.deepEqual(r, { ok: false, error: "interno" });
  assert.deepEqual(g.post(socio()), { ok: false, error: "interno" });
  assert.ok(g.errores.length >= 2);
  const h = montar();
  assert.deepEqual(h.post("{no es json"), { ok: false, error: "peticion" });
  assert.deepEqual(h.post({ accion: "borrar" }), { ok: false, error: "accion" });
  assert.deepEqual(h.get({ accion: "nada" }), { ok: false, error: "accion" });
  assert.deepEqual(JSON.parse(h.ctx.doGet(undefined).getContent()), { ok: false, error: "accion" });
});

test("instalarDisparadores deja un disparador de cada tipo", () => {
  const g = crearEntorno();
  g.ctx.instalarDisparadores();
  g.ctx.instalarDisparadores();
  assert.deepEqual(g.disparadores.map((t) => [t.fn, t.tipo]).sort(), [["alEditar", "edicion"], ["revisarPagosPendientes", "cada10"]]);
  assert.ok(g.hoja("Encargos"));
});

// ───────── Ronda de correcciones 1 ─────────
const posts = (g) => g.peticiones.filter((p) => p.opciones.method === "post");
const gets = (g) => g.peticiones.filter((p) => p.opciones.method === "get");
const tarta = (extra = {}) => encargo({ lineas: [{ id: "tarta", cantidad: 1 }], ...extra });
const isoHace = (min) => new Date(Date.now() - min * 60000).toISOString();

test("doble toque mientras se crea la sesión: una sola sesión y la segunda respuesta queda pendiente", () => {
  const g = montar();
  let b = null, marca = null;
  const base = g.estado.stripe;
  g.estado.stripe = (url, op) => {
    if (op.method === "post" && !b) {
      marca = g.hoja("Encargos").objetos()[0].stripe_session;
      b = g.post(tarta());
      assert.deepEqual(g.get({ accion: "verificar", session_id: marca }), { ok: false, error: "no_encontrado" });
    }
    return base(url, op);
  };
  const a = g.post(tarta());
  assert.match(marca, /^creando:\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(b, { ok: true, duplicado: true, codigo: "R-1234", total: 22, senal: { obligatoria: true, importe: 6.6 },
    cobro: { importe: 6.6, tipo: "senal" }, pagoPendiente: true });
  assert.equal(a.pagoUrl, "https://checkout.stripe.test/cs_test_1");
  assert.equal(posts(g).length, 1);
  assert.equal(g.hoja("Encargos").objetos()[0].stripe_session, "cs_test_1");
  // Después, en el otro orden: la sesión ya está guardada y se reutiliza.
  assert.equal(g.post(tarta()).pagoUrl, "https://checkout.stripe.test/cs_test_1");
  assert.equal(posts(g).length, 1);
});

test("marca creando: reciente bloquea, antigua se trata como sin sesión; verificar y revisar la ignoran", () => {
  const g = montar();
  g.estado.stripe = () => ({ code: 500, body: {} });
  assert.equal(g.post(tarta()).pagoError, true);
  const h = g.hoja("Encargos");
  const col = h.columna("stripe_session");
  assert.equal(h.celda(2, col), "", "el fallo de Stripe borra la marca");
  g.estado.stripe = g.stripeFalso;
  h.poner(2, col, "creando:" + isoHace(1));
  assert.equal(g.post(tarta()).pagoPendiente, true);
  g.ctx.revisarPagosPendientes();
  assert.equal(g.peticiones.length, 1, "revisar no consulta marcas");
  h.poner(2, col, "creando:" + isoHace(3));
  const r = g.post(tarta());
  assert.equal(r.pagoUrl, "https://checkout.stripe.test/cs_test_1");
  assert.equal(h.celda(2, col), "cs_test_1");
});

test("pestaña Encargos del prototipo: se añaden las columnas que faltan", () => {
  const proto = ["recibido", "nombre", "tienda", "fecha", "detalle", "total", "notas", "estado"];
  const g = montar({}, (g) => {
    const h = g.libro.insertSheet("Encargos");
    h.appendRow(proto);
    h.appendRow([g.fecha("2026-01-01T10:00:00Z"), "Antiguo", "Centro", "2026-01-03", "• 1 tarta", 20, "", "recogido"]);
  });
  const h = g.hoja("Encargos");
  assert.deepEqual(h.datos[0].slice(0, proto.length), proto);
  for (const c of ["codigo", "movil", "lineas_json", "pago_estado", "stripe_session", "recordatorio", "senal_importe"]) assert.ok(h.datos[0].includes(c), c);
  const r = g.post(tarta());
  assert.equal(r.ok, true);
  assert.equal(r.pagoUrl, "https://checkout.stripe.test/cs_test_1");
  const [viejo, f] = h.objetos();
  assert.equal(viejo.nombre, "Antiguo");
  assert.equal(f.codigo, "R-1234");
  assert.equal(f.movil, "600112233");
  assert.equal(f.lineas_json, JSON.stringify([{ id: "tarta", cantidad: 1 }]));
  assert.equal(f.pago_estado, "pendiente");
  assert.equal(f.stripe_session, "cs_test_1");
  assert.match(h.formulas[`3,${h.columna("recordatorio")}`], /^=HYPERLINK/);
  assert.throws(() => g.ctx.ponerEncargo_("R-1234", "", "no_existe", 1));
});

test("la fila se busca otra vez por código antes de escribir después del bloqueo", () => {
  const g = montar();
  g.post(encargo({ codigo: "R-0001", movil: "600000001" }));
  const h = g.hoja("Encargos");
  const base = g.estado.stripe;
  g.estado.stripe = (url, op) => {
    if (op.method === "post") h.datos.splice(1, 1); // alguien borra la fila de arriba mientras se paga
    return base(url, op);
  };
  const r = g.post(tarta());
  assert.ok(r.pagoUrl);
  const filas = h.objetos();
  assert.equal(filas.length, 1);
  assert.equal(filas[0].codigo, "R-1234");
  assert.equal(filas[0].stripe_session, "cs_test_1");

  g.estado.stripe = (url, op) => {
    if (op.method === "post") h.datos.splice(h.datos.findIndex((x) => x[1] === "R-2000"), 1);
    return base(url, op);
  };
  const borrada = g.post(tarta({ codigo: "R-2000" }));
  assert.equal(borrada.ok, true);
  assert.equal(borrada.pagoError, true);
  assert.equal("pagoUrl" in borrada, false);
  assert.equal(h.objetos().length, 1);
  assert.equal(h.objetos()[0].stripe_session, "cs_test_1", "no escribe en otra fila");
});

test("duplicado: cancelado, importe de la fila guardada y sesión complete sin pagar", () => {
  const g = montar();
  g.post(encargo());
  const h = g.hoja("Encargos");
  h.poner(2, h.columna("estado"), " Cancelado ");
  assert.deepEqual(g.post(encargo()), { ok: false, error: "cancelado" });

  g.estado.stripe = () => ({ code: 500, body: {} });
  assert.equal(g.post(encargo({ codigo: "R-0002", pagarAhora: true })).pagoError, true);
  assert.equal(g.post(tarta({ codigo: "R-0003" })).pagoError, true);
  g.estado.stripe = g.stripeFalso;
  const a = g.post(encargo({ codigo: "R-0002" }));
  assert.ok(a.pagoUrl);
  let p = new URLSearchParams(posts(g).at(-1).opciones.payload);
  assert.equal(p.get("line_items[0][price_data][unit_amount]"), "310");
  assert.equal(p.get("line_items[0][price_data][product_data][name]"), "Encargo R-0002");
  const b = g.post(tarta({ codigo: "R-0003", pagarAhora: true }));
  assert.ok(b.pagoUrl);
  p = new URLSearchParams(posts(g).at(-1).opciones.payload);
  assert.equal(p.get("line_items[0][price_data][unit_amount]"), "660");
  assert.equal(p.get("line_items[0][price_data][product_data][name]"), "Señal encargo R-0003");

  const id = h.objetos()[2].stripe_session;
  Object.assign(g.stripeFalso.sesiones[id], { status: "complete", payment_status: "unpaid" });
  const n = posts(g).length;
  const c = g.post(tarta({ codigo: "R-0003" }));
  assert.equal(c.pagoPendiente, true);
  assert.equal("pagoUrl" in c, false);
  assert.equal(posts(g).length, n);
  assert.equal(h.objetos()[2].stripe_session, id);
});

test("revisarPagosPendientes deja de consultar las sesiones caducadas", () => {
  const g = montar();
  g.post(tarta());
  g.stripeFalso.sesiones.cs_test_1.status = "expired";
  g.ctx.revisarPagosPendientes();
  const [f] = g.hoja("Encargos").objetos();
  assert.equal(f.stripe_session, "");
  assert.equal(f.pago_estado, "pendiente");
  const n = gets(g).length;
  g.ctx.revisarPagosPendientes();
  assert.equal(gets(g).length, n);
  assert.equal(g.post(tarta()).pagoUrl, "https://checkout.stripe.test/cs_test_2", "un nuevo envío crea otra sesión");
});

test("señal por debajo del mínimo de Stripe: se cobran 0,50 €", () => {
  const g = montar();
  g.hoja("Catalogo").appendRow(["pan", "Pan", "Pan", "ud", 1, "no", "", "", "si"]);
  ajuste(g, "fechas_fuertes", F);
  const r = g.post(encargo({ lineas: [{ id: "pan", cantidad: 1 }] }));
  assert.equal(r.senal.importe, 0.3);
  assert.ok(r.pagoUrl);
  assert.equal(new URLSearchParams(posts(g)[0].opciones.payload).get("line_items[0][price_data][unit_amount]"), "50");
});

test("encargo con tienda desconocida: validación", () => {
  const g = montar();
  assert.deepEqual(g.post(encargo({ tienda: "Centro" })), { ok: false, error: "validacion", campos: ["tienda"] });
});

// ───────── Revisión final ─────────

test("código repetido: una fila de hace más de 30 días no es duplicado; otras líneas → codigo_en_uso; el duplicado de verdad sigue", () => {
  const g = montar();
  const h = g.hoja("Encargos");
  // Fila vieja (hace 40 días) con el mismo código, móvil, fecha y líneas: el código está libre.
  g.post(encargo());
  h.poner(2, h.columna("recibido"), g.fecha(new Date(Date.now() - 40 * 86400000).toISOString()));
  const nuevo = g.post(encargo());
  assert.equal(nuevo.ok, true);
  assert.equal("duplicado" in nuevo, false);
  assert.equal(h.objetos().length, 2, "se crea la fila nueva");
  // Mismo código y móvil, pero otras líneas (o otro día): no es el mismo pedido.
  assert.deepEqual(g.post(encargo({ lineas: [{ id: "canitas", cantidad: 3 }] })), { ok: false, error: "codigo_en_uso" });
  assert.deepEqual(g.post(encargo({ fecha: fechaRecogida(9) })), { ok: false, error: "codigo_en_uso" });
  assert.equal(h.objetos().length, 2);
  // El mismo pedido otra vez (con el móvil escrito de otra forma): duplicado de la fila reciente.
  const d = g.post(encargo({ movil: "0034600112233" }));
  assert.equal(d.duplicado, true);
  assert.equal(h.objetos().length, 2);
  // Con la fecha de recogida guardada como fecha de la hoja, también se reconoce.
  h.poner(3, h.columna("fecha"), g.fecha(`${F}T00:00:00+01:00`));
  assert.equal(g.post(encargo()).duplicado, true);
});

test("cobro: señal obligatoria con pagarAhora guarda pago_tipo total e importe_cobrado total", () => {
  const g = montar();
  ajuste(g, "email_avisos", "obrador@ejemplo.test");
  const r = g.post(tarta({ pagarAhora: true }));
  assert.equal(r.senal.obligatoria, true);
  assert.deepEqual(r.cobro, { importe: 22, tipo: "total" });
  assert.ok(r.pagoUrl);
  const [f] = g.hoja("Encargos").objetos();
  assert.equal(f.pago_tipo, "total");
  assert.equal(f.importe_cobrado, 22);
  assert.equal(new URLSearchParams(posts(g)[0].opciones.payload).get("line_items[0][price_data][unit_amount]"), "2200");
  assert.match(g.correos[0][2], /Con tarjeta: el total, 22,00 €/);
  assert.match(g.correos[0][2], /queda por cobrar: 0,00 €/);
  // Sin pago: las columnas quedan vacías y la respuesta no lleva cobro.
  const sin = g.post(encargo({ codigo: "R-0009" }));
  assert.equal("cobro" in sin, false);
  assert.equal(g.hoja("Encargos").objetos()[1].pago_tipo, "");
  assert.equal(g.hoja("Encargos").objetos()[1].importe_cobrado, "");
});

test("cobro: al reenviar tras caducar se cobra lo mismo que se guardó, aunque ahora se pida otra cosa", () => {
  const g = montar();
  assert.deepEqual(g.post(tarta({ pagarAhora: true })).cobro, { importe: 22, tipo: "total" });
  g.stripeFalso.sesiones.cs_test_1.status = "expired";
  g.ctx.revisarPagosPendientes();
  // Mismo pedido sin pagarAhora (el servidor impone la señal): se vuelve a cobrar el total guardado.
  const r = g.post(tarta());
  assert.equal(r.duplicado, true);
  assert.deepEqual(r.cobro, { importe: 22, tipo: "total" });
  assert.equal(r.pagoUrl, "https://checkout.stripe.test/cs_test_2");
  const p = new URLSearchParams(posts(g)[1].opciones.payload);
  assert.equal(p.get("line_items[0][price_data][unit_amount]"), "2200");
  assert.equal(p.get("line_items[0][price_data][product_data][name]"), "Encargo R-1234");
  // Y al pagar, el duplicado responde pagado con ese mismo cobro, igual que verificar.
  g.stripeFalso.sesiones.cs_test_2.payment_status = "paid";
  assert.deepEqual(g.get({ accion: "verificar", session_id: "cs_test_2" }), { ok: true, pagado: true, codigo: "R-1234", cobro: { importe: 22, tipo: "total" } });
  const pagado = g.post(tarta());
  assert.equal(pagado.pagado, true);
  assert.deepEqual(pagado.cobro, { importe: 22, tipo: "total" });
});

test("cobro: una señal de 0,30 € se guarda y se cobra como 0,50 €; filas sin las columnas nuevas usan la señal o el total", () => {
  const g = montar();
  g.hoja("Catalogo").appendRow(["pan", "Pan", "Pan", "ud", 1, "no", "", "", "si"]);
  ajuste(g, "fechas_fuertes", F);
  const r = g.post(encargo({ lineas: [{ id: "pan", cantidad: 1 }] }));
  assert.equal(r.senal.importe, 0.3);
  assert.deepEqual(r.cobro, { importe: 0.5, tipo: "senal" });
  const [f] = g.hoja("Encargos").objetos();
  assert.equal(f.pago_tipo, "senal");
  assert.equal(f.importe_cobrado, 0.5);
  assert.equal(new URLSearchParams(posts(g)[0].opciones.payload).get("line_items[0][price_data][unit_amount]"), "50");
  // Fila de antes de las columnas: se deduce de senal_obligatoria (con el mínimo de 0,50 €).
  assert.deepEqual({ ...g.ctx.cobroDe_({ senal_obligatoria: "si", senal_importe: 0.3, total: 1 }) }, { importe: 0.5, tipo: "senal" });
  assert.deepEqual({ ...g.ctx.cobroDe_({ senal_obligatoria: "no", senal_importe: 0.93, total: "3,10" }) }, { importe: 3.1, tipo: "total" });
});

test("encargo con señal: el correo sale después de Stripe, con el cobro, y la fila se reescribe sin volver a leer toda la pestaña", () => {
  const g = montar();
  ajuste(g, "email_avisos", "obrador@ejemplo.test");
  const h = g.hoja("Encargos");
  let lecturas = 0;
  const leer = h.getDataRange.bind(h);
  h.getDataRange = () => { lecturas++; return leer(); };
  const base = g.estado.stripe;
  let correosAlPagar = null;
  g.estado.stripe = (url, op) => { if (op.method === "post") correosAlPagar = g.correos.length; return base(url, op); };
  const r = g.post(encargo({ lineas: [{ id: "empanada", cantidad: 2 }] }));
  assert.ok(r.pagoUrl);
  assert.equal(correosAlPagar, 0, "el correo no va antes de crear el pago");
  assert.equal(g.correos.length, 1);
  assert.match(g.correos[0][2], /Pago: pendiente/);
  assert.match(g.correos[0][2], /Con tarjeta: la señal, 9,00 € \(aún sin pagar/);
  assert.match(g.correos[0][2], /queda por cobrar: 21,00 €/);
  assert.equal(lecturas, 1, "una sola lectura completa de Encargos");
  assert.equal(h.objetos()[0].stripe_session, "cs_test_1");
});

test("catálogo: las filas sin precio, con un precio no válido o a 0 no se venden", () => {
  const g = montar();
  const cat = g.hoja("Catalogo");
  cat.appendRow(["sinprecio", "Sin precio", "Pan", "ud", "", "no", "", "", "si"]);
  cat.appendRow(["raro", "Raro", "Pan", "ud", "a consultar", "no", "", "", "si"]);
  cat.appendRow(["gratis", "Gratis", "Pan", "ud", 0, "no", "", "", "si"]);
  cat.appendRow(["negativo", "Negativo", "Pan", "ud", -2, "no", "", "", "si"]);
  assert.deepEqual(g.get({ accion: "datos" }).catalogo.map((p) => p.id), ["milhojas", "canitas", "empanada", "tarta"]);
  assert.equal(g.post(encargo({ lineas: [{ id: "sinprecio", cantidad: 1 }] })).error, "producto");
});
