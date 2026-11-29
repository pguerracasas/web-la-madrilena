// Pagos con señal (Stripe): bloque de la señal en la hoja, ida a Stripe y páginas de vuelta.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { abrir, sinErrores, sinScrollHorizontal, terminar } from "./ayuda.mjs";
import { CONFIG } from "../../js/config.js";

after(terminar);

// Viernes 8 de enero de 2027, 10:50 en Madrid; fecha mínima, domingo 10.
const VIERNES = "2027-01-08T09:50:00Z";
const MINIMA = "2027-01-10";
const CHECKOUT = "https://checkout.stripe.com/c/pay/cs_test_x";
const STRIPE = /^https:\/\/checkout\.stripe\.com\//;

const R = CONFIG.respaldo;
const BICA = { id: "bica", nombre: "Bica", categoria: "Pastelería", unidad: "ud", precio: 10, personalizado: false, foto: "", descripcion: "Bizcocho." };
const datosApi = () => ({
  ok: true,
  catalogo: [...R.catalogo, BICA],
  carta: { productos: ["milhojas", "canitas", "empanada-atun", "napolitana", "bica"], pieza: { id: "milhojas", unidades: 20 } },
  hornadas: [],
  ajustes: R.ajustes,
  especialidades: R.especialidades,
  quedan: 7,
});

const mas = (page, id) => page.locator(`.ficha[data-id="${id}"] .ficha__mas`);
const bandeja = (page) => page.locator("button.bandeja");
const hoja = (page) => page.locator("#hoja-bandeja");
const enviarHoja = (page) => hoja(page).locator(".hoja__enviar").click();
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const textoDe = (url) => new URL(url).searchParams.get("text");
const leerJSON = (page, area, clave) => page.evaluate(([a, k]) => JSON.parse(window[a].getItem(k) ?? "null"), [area, clave]);

async function abrirEncargos(opciones = {}) {
  const r = await abrir("encargos.html", { hora: VIERNES, ...opciones, respuestas: { datos: datosApi(), ...opciones.respuestas } });
  await r.page.waitForSelector("main[data-origen]", { state: "attached" });
  return r;
}

async function rellenarHoja(page, { movil = "600 11 22 33" } = {}) {
  await bandeja(page).click();
  const h = hoja(page);
  await h.waitFor();
  await h.getByLabel("Nombre").fill("Carmen");
  await h.getByLabel("Móvil").fill(movil);
  await h.getByText("Rosalía de Castro", { exact: true }).click();
  await h.getByLabel("Día de recogida").fill(MINIMA);
}

async function vigilar(page, patron) {
  const visitas = [];
  await page.route(patron, (route) => {
    visitas.push(route.request().url());
    return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Fuera</title><p>Fuera</p>" });
  });
  return visitas;
}
const esperarVisitas = async (visitas, n) => {
  for (let i = 0; i < 60 && visitas.length < n; i++) await espera(100);
  assert.equal(visitas.length, n);
};

const tresMilhojas = async (page) => { for (let i = 0; i < 3; i++) await mas(page, "milhojas").click(); }; // 39 €

// ---------- Hoja ----------

test("la web no pregunta por el móvil: 10 € no piden señal hasta que lo diga el servidor", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos();
  try {
    await mas(page, "bica").click();
    await bandeja(page).click();
    const h = hoja(page);
    const movil = h.getByLabel("Móvil");
    await movil.fill("+34 600 11 22 33");
    await movil.blur();
    await h.getByLabel("Nombre").fill("Carmen");
    await espera(300);
    assert.equal(await h.locator(".senal").isVisible(), false);
    assert.equal(await h.getByLabel("Pagar al recoger").isChecked(), true);
    assert.equal((await h.locator(".hoja__enviar").innerText()).trim(), "Reservar por WhatsApp");
    assert.deepEqual(llamadas.filter((l) => l.accion !== "datos"), [], "ninguna consulta del móvil");
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("el bloque de la señal sustituye a la estimación: 39 € → 11,70 € porque cuesta 30 € o más", async () => {
  const { page, cerrar } = await abrirEncargos();
  try {
    await tresMilhojas(page);
    await bandeja(page).click();
    const h = hoja(page);
    assert.equal((await h.locator(".senal__texto").innerText()).trim(),
      "Este encargo necesita una señal de 11,70 € (el 30 %) porque cuesta 30 € o más.");
    assert.equal((await h.locator(".hoja__enviar").innerText()).trim(), "Pagar señal y reservar");
    assert.match(await h.locator(".hoja__ayuda").innerText(), /pago seguro/);
  } finally { await cerrar(); }
});

// ---------- Envío ----------

test("con pagoUrl, el envío navega a esa URL y sessionStorage[lm-pago] guarda el código y el mensaje", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos({
    respuestas: {
      encargo: (d) => ({ ok: true, codigo: d.codigo, total: 39, senal: { obligatoria: true, motivos: ["importe"], importe: 11.7 }, quedan: 6, cobro: { importe: 11.7, tipo: "senal" }, pagoUrl: CHECKOUT }),
    },
  });
  try {
    const fuera = await vigilar(page, STRIPE);
    await tresMilhojas(page);
    await rellenarHoja(page);
    const antes = await leerJSON(page, "localStorage", "lm-bandeja");
    await enviarHoja(page);
    await page.waitForURL(CHECKOUT);
    assert.deepEqual(fuera, [CHECKOUT]);
    const envio = llamadas.find((l) => l.accion === "encargo");
    assert.equal(envio.pagarAhora, false, "la señal obligatoria no paga el total");
    await page.goBack();
    await page.waitForSelector("main[data-origen]", { state: "attached" });
    const pago = await leerJSON(page, "sessionStorage", "lm-pago");
    assert.equal(pago.codigo, envio.codigo);
    assert.match(pago.mensaje, /Señal pagada: 11,70 €/);
    assert.match(pago.mensaje, new RegExp(envio.codigo));
    assert.match(pago.mensajePendiente, /Señal pendiente: 11,70 €/);
    assert.equal(typeof pago.t, "number");
    const despues = await leerJSON(page, "localStorage", "lm-bandeja");
    assert.equal(despues.codigo, antes.codigo, "la bandeja se conserva hasta confirmar el pago");
    assert.deepEqual(despues.lineas, antes.lineas);
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("sin señal obligatoria se puede elegir «Pagar ahora con tarjeta»: se paga el total", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos({
    respuestas: { encargo: (d) => ({ ok: true, codigo: d.codigo, total: 27.55, senal: { obligatoria: false, importe: 8.27 }, cobro: { importe: 27.55, tipo: "total" }, pagoUrl: CHECKOUT }) },
  });
  try {
    await vigilar(page, STRIPE);
    await mas(page, "milhojas").click();
    await mas(page, "milhojas").click();
    await mas(page, "canitas").click(); // 27,55 €
    await rellenarHoja(page);
    const h = hoja(page);
    await h.getByText("Pagar ahora con tarjeta (27,55 €)").click();
    assert.equal((await h.locator(".hoja__enviar").innerText()).trim(), "Pagar y reservar");
    await h.getByText("Pagar al recoger").click();
    assert.equal((await h.locator(".hoja__enviar").innerText()).trim(), "Reservar por WhatsApp");
    await h.getByText("Pagar ahora con tarjeta (27,55 €)").click();
    await enviarHoja(page);
    await page.waitForURL(CHECKOUT);
    assert.equal(llamadas.find((l) => l.accion === "encargo").pagarAhora, true);
    await page.goBack();
    await page.waitForSelector("main[data-origen]", { state: "attached" });
    const pago = await leerJSON(page, "sessionStorage", "lm-pago");
    assert.match(pago.mensaje, /Pagado con tarjeta: 27,55 €/);
    assert.doesNotMatch(pago.mensaje, /Señal/);
  } finally { await cerrar(); }
});

test("si Stripe falla (pagoError), la hoja lo dice y ofrece WhatsApp sin navegar sola", async () => {
  const { page, cerrar } = await abrirEncargos({
    respuestas: { encargo: (d) => ({ ok: true, codigo: d.codigo, total: 39, senal: { obligatoria: true, importe: 11.7 }, pagoError: true }) },
  });
  try {
    const wa = await vigilar(page, /^https:\/\/wa\.me\//);
    await tresMilhojas(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    const hecho = hoja(page).locator(".hoja__hecho");
    await hecho.waitFor();
    assert.match(await hecho.innerText(), /No hemos podido abrir el pago\. Tu encargo está guardado; te escribimos para la señal\./);
    await espera(400);
    assert.equal(wa.length, 0, "no debe ir a WhatsApp sin que se pulse");
    assert.match(page.url(), /encargos\.html/);
    const boton = hecho.getByRole("link", { name: "Enviar por WhatsApp" });
    assert.match(textoDe(await boton.getAttribute("href")), /Señal pendiente: 11,70 €/);
    await boton.click();
    await esperarVisitas(wa, 1);
    assert.equal(await page.evaluate(() => localStorage.getItem("lm-bandeja")), null, "el encargo está guardado: la bandeja se vacía");
  } finally { await cerrar(); }
});

test("duplicado con pagoPendiente: se pide esperar un minuto y no se navega", async () => {
  const { page, cerrar } = await abrirEncargos({
    respuestas: { encargo: (d) => ({ ok: true, duplicado: true, codigo: d.codigo, total: 39, senal: { obligatoria: true, importe: 11.7 }, pagoPendiente: true }) },
  });
  try {
    const wa = await vigilar(page, /^https:\/\/wa\.me\//);
    await tresMilhojas(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    const aviso = hoja(page).locator(".hoja__aviso");
    await aviso.filter({ hasText: /preparando el pago/ }).waitFor();
    assert.equal((await aviso.innerText()).trim(), "Ya estamos preparando el pago de este encargo. Espera un minuto y vuelve a pulsar.");
    assert.equal(wa.length, 0);
    assert.equal(await hoja(page).locator(".hoja__enviar").isDisabled(), false);
    assert.equal((await leerJSON(page, "localStorage", "lm-bandeja")).lineas.length, 1);
  } finally { await cerrar(); }
});

test("duplicado ya pagado: va a WhatsApp con la señal pagada", async () => {
  const { page, cerrar } = await abrirEncargos({
    respuestas: { encargo: (d) => ({ ok: true, duplicado: true, codigo: d.codigo, total: 39, senal: { obligatoria: true, importe: 11.7 }, cobro: { importe: 11.7, tipo: "senal" }, pagado: true }) },
  });
  try {
    const wa = await vigilar(page, /^https:\/\/wa\.me\//);
    await tresMilhojas(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    await esperarVisitas(wa, 1);
    assert.match(textoDe(wa[0]), /Señal pagada: 11,70 €/);
    assert.doesNotMatch(textoDe(wa[0]), /pendiente/i);
    assert.doesNotMatch(textoDe(wa[0]), /no registrado/);
    assert.equal(await page.evaluate(() => localStorage.getItem("lm-bandeja")), null, "ya pagado: la bandeja se vacía");
  } finally { await cerrar(); }
});

test("duplicado ya pagado sin señal obligatoria (se pagó el total): «Pagado con tarjeta», aunque ahora se elija pagar al recoger", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos({
    respuestas: { encargo: (d) => ({ ok: true, duplicado: true, codigo: d.codigo, total: 27.55, senal: { obligatoria: false, importe: 8.27 }, cobro: { importe: 27.55, tipo: "total" }, pagado: true }) },
  });
  try {
    const wa = await vigilar(page, /^https:\/\/wa\.me\//);
    await mas(page, "milhojas").click();
    await mas(page, "milhojas").click();
    await mas(page, "canitas").click();
    await rellenarHoja(page);
    await enviarHoja(page);
    await esperarVisitas(wa, 1);
    assert.equal(llamadas.find((l) => l.accion === "encargo").pagarAhora, false);
    assert.match(textoDe(wa[0]), /Pagado con tarjeta: 27,55 €/);
    assert.doesNotMatch(textoDe(wa[0]), /Señal|pendiente/);
    assert.equal(await page.evaluate(() => localStorage.getItem("lm-bandeja")), null);
  } finally { await cerrar(); }
});

test("el mensaje dice lo que cobra el servidor (cobro): señal obligatoria con «Pagar ahora» → «Pagado con tarjeta: 10,00 €»", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos({
    respuestas: {
      encargo: (d) => ({ ok: true, codigo: d.codigo, total: 10, senal: { obligatoria: true, motivos: ["pago_previo"], importe: 3 }, cobro: { importe: 10, tipo: "total" }, pagoUrl: CHECKOUT }),
    },
  });
  try {
    await vigilar(page, STRIPE);
    await mas(page, "bica").click();
    await rellenarHoja(page);
    await hoja(page).getByText("Pagar ahora con tarjeta (10,00 €)").click();
    await enviarHoja(page);
    await page.waitForURL(CHECKOUT);
    assert.equal(llamadas.find((l) => l.accion === "encargo").pagarAhora, true);
    await page.goBack();
    await page.waitForSelector("main[data-origen]", { state: "attached" });
    const pago = await leerJSON(page, "sessionStorage", "lm-pago");
    assert.equal(pago.entero, true);
    assert.equal(pago.importe, 10);
    assert.match(pago.mensaje, /Pagado con tarjeta: 10,00 €/);
    assert.doesNotMatch(pago.mensaje, /Señal pagada/);
  } finally { await cerrar(); }
});

test("duplicado ya pagado: el mensaje sale del cobro del servidor, no de lo que se elige ahora", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos({
    respuestas: {
      encargo: (d) => ({ ok: true, duplicado: true, codigo: d.codigo, total: 10, senal: { obligatoria: true, importe: 3 }, cobro: { importe: 10, tipo: "total" }, pagado: true }),
    },
  });
  try {
    const wa = await vigilar(page, /^https:\/\/wa\.me\//);
    await mas(page, "bica").click();
    await rellenarHoja(page);
    await enviarHoja(page); // «Pagar al recoger»: la web no pedía pagar, pero el servidor ya cobró el total
    await esperarVisitas(wa, 1);
    assert.equal(llamadas.find((l) => l.accion === "encargo").pagarAhora, false);
    assert.match(textoDe(wa[0]), /Pagado con tarjeta: 10,00 €/);
    assert.doesNotMatch(textoDe(wa[0]), /Señal/);
  } finally { await cerrar(); }
});

test("tras «Falta pagar la señal», cerrar y volver a abrir la hoja conserva la señal que pidió el servidor", async () => {
  let n = 0;
  const { page, llamadas, cerrar } = await abrirEncargos({
    respuestas: {
      encargo: (d) => (++n === 1
        ? { ok: true, codigo: d.codigo, total: 10, senal: { obligatoria: true, motivos: ["pago_previo"], importe: 3 }, pagoUrl: CHECKOUT }
        : { ok: true, duplicado: true, codigo: d.codigo, total: 10, senal: { obligatoria: true, importe: 3 }, pagoUrl: CHECKOUT }),
    },
  });
  try {
    const fuera = await vigilar(page, STRIPE);
    await mas(page, "bica").click();
    await rellenarHoja(page);
    await enviarHoja(page);
    const h = hoja(page);
    await h.locator(".hoja__hecho").filter({ hasText: /Falta pagar la señal/ }).waitFor();
    await h.getByRole("button", { name: "Cerrar" }).click();
    await bandeja(page).click();
    assert.equal(await h.locator(".senal").isVisible(), true, "la señal del servidor se olvidó");
    assert.equal((await h.locator(".senal__texto").innerText()).trim(),
      "Este encargo necesita una señal de 3,00 € (el 30 %) porque la última vez no se pudo recoger un encargo.");
    assert.equal(await h.locator(".pago-eleccion").isVisible(), false);
    assert.equal((await h.locator(".hoja__enviar").innerText()).trim(), "Pagar señal y reservar");
    // Volver a pulsar: mismo código, y ahora sí va directo a pagar.
    await enviarHoja(page);
    await page.waitForURL(CHECKOUT);
    const envios = llamadas.filter((l) => l.accion === "encargo");
    assert.equal(envios.length, 2);
    assert.equal(envios[1].codigo, envios[0].codigo);
    assert.equal(envios[1].pagarAhora, false);
    assert.deepEqual(fuera, [CHECKOUT]);
  } finally { await cerrar(); }
});

test("si el servidor pide señal que la web no esperaba, se explica y solo se paga si se pulsa", async () => {
  const { page, cerrar } = await abrirEncargos({
    respuestas: {
      encargo: (d) => ({ ok: true, codigo: d.codigo, total: 10, senal: { obligatoria: true, motivos: ["pago_previo"], importe: 3 }, pagoUrl: CHECKOUT }),
    },
  });
  try {
    const fuera = await vigilar(page, STRIPE);
    await mas(page, "bica").click();
    await rellenarHoja(page);
    assert.equal((await hoja(page).locator(".hoja__enviar").innerText()).trim(), "Reservar por WhatsApp");
    await enviarHoja(page);
    const hecho = hoja(page).locator(".hoja__hecho");
    await hecho.waitFor();
    assert.match(await hecho.innerText(), /Falta pagar la señal/);
    assert.match(await hecho.innerText(), /señal de 3,00 € \(el 30 %\) porque la última vez no se pudo recoger un encargo/);
    await espera(400);
    assert.equal(fuera.length, 0, "no debe ir a pagar sin que se pulse");
    const pagar = hecho.getByRole("link", { name: "Pagar la señal (3,00 €)" });
    assert.equal(await pagar.getAttribute("href"), CHECKOUT);
    assert.match((await leerJSON(page, "sessionStorage", "lm-pago")).mensaje, /Señal pagada: 3,00 €/);
    await pagar.click();
    await page.waitForURL(CHECKOUT);
  } finally { await cerrar(); }
});

test("una pagoUrl que no es https se trata como un fallo del pago", async () => {
  const { page, cerrar } = await abrirEncargos({
    respuestas: { encargo: (d) => ({ ok: true, codigo: d.codigo, total: 39, senal: { obligatoria: true, importe: 11.7 }, pagoUrl: "javascript:alert(1)" }) },
  });
  try {
    await tresMilhojas(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    const hecho = hoja(page).locator(".hoja__hecho");
    await hecho.waitFor();
    assert.match(await hecho.innerText(), /No hemos podido abrir el pago/);
    assert.match(await hecho.getByRole("link", { name: "Enviar por WhatsApp" }).getAttribute("href"), /^https:\/\/wa\.me\//);
    assert.match(page.url(), /encargos\.html/);
  } finally { await cerrar(); }
});

test("una pagoUrl de otro sitio (no checkout.stripe.com) se trata como un fallo del pago: ni se navega ni se enlaza", async () => {
  const { page, cerrar } = await abrirEncargos({
    respuestas: { encargo: (d) => ({ ok: true, codigo: d.codigo, total: 39, senal: { obligatoria: true, importe: 11.7 }, pagoUrl: "https://evil.example/pay" }) },
  });
  try {
    const fuera = await vigilar(page, /^https:\/\/evil\.example\//);
    const wa = await vigilar(page, /^https:\/\/wa\.me\//);
    await tresMilhojas(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    const hecho = hoja(page).locator(".hoja__hecho");
    await hecho.waitFor();
    assert.match(await hecho.innerText(), /No hemos podido abrir el pago\. Tu encargo está guardado; te escribimos para la señal\./);
    const boton = hecho.getByRole("link", { name: "Enviar por WhatsApp" });
    assert.match(textoDe(await boton.getAttribute("href")), /Señal pendiente: 11,70 €/);
    assert.equal(await page.locator('a[href*="evil.example"]').count(), 0);
    await espera(400);
    assert.equal(fuera.length, 0);
    assert.equal(wa.length, 0);
    assert.match(page.url(), /encargos\.html/);
    assert.equal(await page.evaluate(() => sessionStorage.getItem("lm-pago")), null, "sin pago válido no se guarda lm-pago");
  } finally { await cerrar(); }
});

// ---------- Vuelta de Stripe ----------

test("de la hoja a pago-ok: «Señal pagada», WhatsApp con «Señal pagada: 9,00 €», regla de las 13:00 y bandeja vacía", async () => {
  const { page, llamadas, cerrar, base } = await abrirEncargos({
    reducedMotion: "reduce", // reloj fijo + transición entre páginas = aviso falso en la consola
    respuestas: {
      encargo: (d) => ({ ok: true, codigo: d.codigo, total: 30, senal: { obligatoria: true, motivos: ["importe"], importe: 9 }, pagoUrl: "https://checkout.stripe.com/c/pay/cs_test" }),
      verificar: (d) => ({ ok: true, pagado: d.session_id === "cs_test", codigo: llamadas.find((l) => l.accion === "encargo")?.codigo }),
    },
  });
  try {
    // Stripe (simulado): al «pagar», devuelve a pago-ok con el session_id.
    await page.route(STRIPE, (route) => route.fulfill({ status: 302, headers: { Location: `${base}pago-ok.html?session_id=cs_test` } }));
    await tresMilhojas(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    await page.waitForURL(/pago-ok\.html\?session_id=cs_test$/);
    const tarjeta = page.locator(".pago[data-estado='pagado']");
    await tarjeta.waitFor();
    assert.equal((await page.locator("main h1").innerText()).trim(), "Señal pagada");
    const wa = page.getByRole("link", { name: "Enviar el encargo por WhatsApp" });
    const href = await wa.getAttribute("href");
    assert.ok(href.startsWith(`https://wa.me/${CONFIG.whatsapp}?text=`));
    assert.match(textoDe(href), /Señal pagada: 9,00 €/);
    assert.match(textoDe(href), /Total: 30,00 €/);
    assert.match(await page.locator("main").innerText(), /Te lo guardamos hasta las 13:00 del día de recogida; después sale a la vitrina\./);
    assert.match(await page.locator(".pago__texto").innerText(), /Señal pagada: 9,00 €/);
    // Una línea clara justo encima del botón: sin el WhatsApp, nadie confirma el encargo.
    const paso = page.locator(".pago__paso");
    assert.equal((await paso.innerText()).trim(), "Último paso: envíanos el encargo por WhatsApp para que lo confirmemos.");
    assert.ok((await paso.boundingBox()).y < (await wa.boundingBox()).y, "la línea va encima del botón");
    const codigo = llamadas.find((l) => l.accion === "encargo").codigo;
    assert.match(await tarjeta.innerText(), new RegExp(codigo));
    assert.equal(await page.evaluate(() => localStorage.getItem("lm-bandeja")), null, "pagado: la bandeja se vacía");
    assert.equal(llamadas.filter((l) => l.accion === "verificar").length, 1);
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

/** Abre pago-ok con lm-pago y lm-bandeja ya guardados (como al volver de Stripe). */
async function abrirPagoOk(query, { respuestas = {}, pago = true, bandejaCodigo = "R-4821", ...op } = {}) {
  const r = await abrir("condiciones.html", { respuestas, ...op });
  await r.page.evaluate(([conPago, codigoBandeja]) => {
    localStorage.setItem("lm-bandeja", JSON.stringify({ codigo: codigoBandeja, lineas: [{ id: "milhojas", cantidad: 1 }], actualizado: 1 }));
    if (conPago) {
      sessionStorage.setItem("lm-pago", JSON.stringify({
        codigo: "R-4821", entero: false, importe: 9, t: Date.now(),
        mensaje: "Hola, soy Carmen. Este es mi pedido R-4821:\nTotal: 30,00 €\nSeñal pagada: 9,00 €",
        mensajePendiente: "Hola, soy Carmen. Este es mi pedido R-4821:\nTotal: 30,00 €\nSeñal pendiente: 9,00 €",
      }));
    }
  }, [pago, bandejaCodigo]);
  await r.page.goto(new URL(`pago-ok.html${query}`, r.base).href);
  return r;
}

test("pago-ok.html?session_id=cs_test con verificar → pagado: tarjeta «Señal pagada» con el mensaje guardado", async () => {
  const { page, llamadas, cerrar } = await abrirPagoOk("?session_id=cs_test", {
    respuestas: { verificar: { ok: true, pagado: true, codigo: "R-4821" } },
  });
  try {
    await page.locator(".pago[data-estado='pagado']").waitFor();
    assert.match(await page.locator("main h1").innerText(), /Señal pagada/);
    const href = await page.getByRole("link", { name: "Enviar el encargo por WhatsApp" }).getAttribute("href");
    assert.match(textoDe(href), /Señal pagada: 9,00 €/);
    assert.match(await page.locator(".pago").innerText(), /9,00 €/);
    assert.equal(llamadas.find((l) => l.accion === "verificar").session_id, "cs_test");
    assert.equal(await page.evaluate(() => localStorage.getItem("lm-bandeja")), null);
  } finally { await cerrar(); }
});

test("con verificar → {pagado:false} tres veces aparece «Estamos comprobando tu pago»", async () => {
  const { page, llamadas, cerrar } = await abrirPagoOk("?session_id=cs_test", {
    respuestas: { verificar: { ok: true, pagado: false, codigo: "R-4821" } },
  });
  try {
    const t0 = Date.now();
    await page.locator(".pago[data-estado='pendiente']").waitFor({ timeout: 12000 });
    const tarda = Date.now() - t0;
    assert.equal(llamadas.filter((l) => l.accion === "verificar").length, 3);
    assert.ok(tarda >= 3500, `los reintentos van separados 2 s (tardó ${tarda} ms)`);
    assert.equal((await page.locator("main h1").innerText()).trim(), "Estamos comprobando tu pago");
    const href = await page.locator(".pago a[href^='https://wa.me/']").first().getAttribute("href");
    assert.match(textoDe(href), /Señal pendiente: 9,00 €/);
    assert.match(await page.locator(".pago").innerText(), /pendiente/i);
    assert.equal(await page.locator(".pago__paso").isVisible(), false);
    assert.match(await page.locator("main").innerText(), /Te lo guardamos hasta las 13:00/);
    assert.ok(await page.evaluate(() => localStorage.getItem("lm-bandeja")), "sin confirmar, la bandeja se conserva");
  } finally { await cerrar(); }
});

test("sin session_id o con uno inválido: «Estamos comprobando tu pago» enseguida y sin llamar a la API", async () => {
  for (const q of ["", "?session_id=", "?session_id=cs_x%3Cscript%3E", "?session_id=pi_123"]) {
    const { page, llamadas, cerrar } = await abrirPagoOk(q);
    try {
      await page.locator(".pago[data-estado='pendiente']").waitFor({ timeout: 1500 });
      assert.equal(llamadas.filter((l) => l.accion === "verificar").length, 0, q);
      assert.match(textoDe(await page.locator(".pago a[href^='https://wa.me/']").first().getAttribute("href")), /R-4821/);
    } finally { await cerrar(); }
  }
});

test("pago-ok en otro dispositivo (sin lm-pago): mensaje genérico con el código de verificar y la bandeja no se toca", async () => {
  const { page, cerrar } = await abrirPagoOk("?session_id=cs_test_otro", {
    pago: false, bandejaCodigo: "R-1111",
    respuestas: { verificar: { ok: true, pagado: true, codigo: "R-4821" } },
  });
  try {
    await page.locator(".pago[data-estado='pagado']").waitFor();
    const texto = textoDe(await page.getByRole("link", { name: "Enviar el encargo por WhatsApp" }).getAttribute("href"));
    assert.match(texto, /R-4821/);
    assert.match(texto, /pagado/);
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem("lm-bandeja"))).codigo, "R-1111");
  } finally { await cerrar(); }
});

test("pago-ok en otro dispositivo con el cobro de verificar: «Encargo pagado», «Pagado con tarjeta: 27,55 €» y el último paso", async () => {
  const { page, cerrar } = await abrirPagoOk("?session_id=cs_test_otro", {
    pago: false, bandejaCodigo: "R-1111",
    respuestas: { verificar: { ok: true, pagado: true, codigo: "R-4821", cobro: { importe: 27.55, tipo: "total" } } },
  });
  try {
    await page.locator(".pago[data-estado='pagado']").waitFor();
    assert.equal((await page.locator("main h1").innerText()).trim(), "Encargo pagado");
    assert.match(await page.locator(".pago__texto").innerText(), /Pagado con tarjeta: 27,55 €/);
    assert.equal(await page.locator(".pago__paso").isVisible(), true);
    const texto = textoDe(await page.getByRole("link", { name: "Enviar el encargo por WhatsApp" }).getAttribute("href"));
    assert.match(texto, /R-4821 \(Pagado con tarjeta: 27,55 €\)/);
  } finally { await cerrar(); }
});

test("en pago-cancelado.html «No se ha cobrado nada» y «Volver a mi bandeja» abre encargos.html con la bandeja intacta", async () => {
  // Con el reloj fijo de Playwright, la transición entre páginas se aborta con un aviso en la consola: sin movimiento.
  const { page, base, cerrar } = await abrir("encargos.html", { hora: VIERNES, reducedMotion: "reduce", respuestas: { datos: datosApi() } });
  try {
    await page.waitForSelector("main[data-origen]", { state: "attached" });
    await tresMilhojas(page);
    const antes = await leerJSON(page, "localStorage", "lm-bandeja");
    await page.goto(new URL(`pago-cancelado.html?codigo=${antes.codigo}`, base).href);
    assert.equal((await page.locator("main h1").innerText()).trim(), "No se ha cobrado nada");
    const wa = page.getByRole("link", { name: "Escribirnos por WhatsApp" });
    assert.ok(textoDe(await wa.getAttribute("href")).includes(antes.codigo));
    await page.getByRole("link", { name: "Volver a mi bandeja" }).click();
    await page.waitForURL(/encargos\.html/);
    await page.waitForSelector("main[data-origen]", { state: "attached" });
    assert.match(await bandeja(page).innerText(), /39,00 €/);
    const despues = await leerJSON(page, "localStorage", "lm-bandeja");
    assert.deepEqual(despues, { ...antes, actualizado: despues.actualizado });
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("pago-cancelado con un código inválido no lo pone en el mensaje", async () => {
  const { page, cerrar } = await abrir("pago-cancelado.html?codigo=%3Cb%3EX%3C%2Fb%3E");
  try {
    const texto = textoDe(await page.getByRole("link", { name: "Escribirnos por WhatsApp" }).getAttribute("href"));
    assert.doesNotMatch(texto, /<b>|X/);
    assert.match(texto, /un encargo/);
    assert.equal(await page.locator("main b").filter({ hasText: "X" }).count(), 0);
  } finally { await cerrar(); }
});

// ---------- Condiciones ----------

test("condiciones.html: borrador con la señal, devoluciones, las 13:00, el mínimo y los datos pendientes", async () => {
  const { page, cerrar } = await abrir("condiciones.html");
  try {
    const texto = await page.locator("main").innerText();
    assert.match(texto, /BORRADOR/);
    for (const t of [/30 %/, /30 € o más/, /personalizad/, /fechas? fuertes?|mucha demanda/i, /Nochebuena/, /48 horas/,
      /no se devuelve/, /hasta las 13:00/, /0,50 €/, /Stripe/, /PENDIENTE/]) {
      assert.match(texto, t);
    }
    // El aviso de borrador va lo primero.
    const primero = await page.locator("main .aviso").first().innerText();
    assert.match(primero, /BORRADOR/);
  } finally { await cerrar(); }
});

// ---------- Tamaños de texto y zonas táctiles ----------

/**
 * Mide dentro de `raiz`: nada por debajo de 13 px, lo no decorativo de 14 px o más,
 * y botones, enlaces y tarjetas de opción (`tactiles`) de 48 px o más.
 */
function medir(page, raiz, tactiles) {
  return page.evaluate(([raiz, tactiles]) => {
    const visible = (el) => {
      const b = el.getBoundingClientRect();
      return b.width > 1 && b.height > 1 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    };
    const nombre = (el) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} «${el.textContent.trim().slice(0, 30)}»`;
    const decorativo = (el) => el.closest(".sello, .mono, [aria-hidden='true']");
    const pequenos = [];
    const flojos = [];
    let total = 0;
    for (const el of document.querySelectorAll(`${raiz} *`)) {
      const tieneTexto = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!tieneTexto || !visible(el)) continue;
      const px = parseFloat(getComputedStyle(el).fontSize);
      if (px < 13) pequenos.push(`${nombre(el)}: ${px}px`);
      if (!decorativo(el)) { total++; if (px < 14) flojos.push(`${nombre(el)}: ${px}px`); }
    }
    const chicos = [];
    let tocables = 0;
    for (const el of document.querySelectorAll(tactiles)) {
      if (!visible(el)) continue;
      tocables++;
      const b = el.getBoundingClientRect();
      if (b.height < 48 || b.width < 48) chicos.push(`${nombre(el)}: ${b.width.toFixed(1)}x${b.height.toFixed(1)}`);
    }
    return { pequenos, flojos, chicos, total, tocables };
  }, [raiz, tactiles]);
}

function comprobarMedidas(r) {
  assert.ok(r.total > 3, `faltan textos que comprobar (${r.total})`);
  assert.deepEqual(r.pequenos, [], `texto de menos de 13 px:\n${r.pequenos.join("\n")}`);
  assert.deepEqual(r.flojos, [], `texto informativo de menos de 14 px:\n${r.flojos.join("\n")}`);
  assert.deepEqual(r.chicos, [], `zonas táctiles de menos de 48 px:\n${r.chicos.join("\n")}`);
}

const PAGINAS = {
  "pago-ok": { url: "pago-ok.html?session_id=cs_test", respuestas: { verificar: { ok: true, pagado: true, codigo: "R-4821" } }, listo: ".pago[data-estado='pagado']" },
  "pago-cancelado": { url: "pago-cancelado.html?codigo=R-4821", listo: ".pago" },
  condiciones: { url: "condiciones.html", listo: ".prosa" },
};
for (const [nombre, p] of Object.entries(PAGINAS)) {
  for (const ancho of [320, 390, 1440]) {
    test(`${nombre} a ${ancho}px: nada por debajo de 13 px, lo informativo de 14 px y botones y enlaces de 48 px`, async () => {
      const { page, cerrar } = await abrir(p.url, { ancho, reducedMotion: "reduce", respuestas: p.respuestas ?? {} });
      try {
        await page.locator(p.listo).waitFor();
        comprobarMedidas(await medir(page, "main", "main .btn, main button, main a"));
        assert.equal(await sinScrollHorizontal(page), true);
        assert.deepEqual(sinErrores(page), []);
      } finally { await cerrar(); }
    });
  }
}

// La hoja abierta, con el bloque de la señal (39 €) y con la elección de pago (10 €).
const HOJA = {
  "con la señal": { llenar: tresMilhojas, visible: ".senal" },
  "con la elección de pago": { llenar: (page) => mas(page, "bica").click(), visible: ".pago-eleccion" },
};
for (const [estadoHoja, h] of Object.entries(HOJA)) {
  for (const ancho of [320, 390, 1440]) {
    test(`la hoja ${estadoHoja} a ${ancho}px: textos de 13/14 px y botones, enlaces y opciones de 48 px`, async () => {
      const { page, cerrar } = await abrirEncargos({ ancho, reducedMotion: "reduce" });
      try {
        await h.llenar(page);
        await bandeja(page).click();
        await hoja(page).locator(h.visible).waitFor();
        const r = await medir(page, "#hoja-bandeja", "#hoja-bandeja button, #hoja-bandeja a, #hoja-bandeja .opcion");
        comprobarMedidas(r);
        assert.ok(r.tocables >= 6, `faltan zonas táctiles que comprobar (${r.tocables})`);
        if (estadoHoja === "con la señal") {
          const enlace = await hoja(page).locator(".senal a").boundingBox();
          assert.ok(enlace.height >= 48, `«Condiciones de venta» mide ${enlace.height} px`);
        }
        assert.equal(await sinScrollHorizontal(page), true);
      } finally { await cerrar(); }
    });
  }
}
