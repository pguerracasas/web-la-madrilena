// Encargos (maqueta B): vitrina con filtros, bandeja fija, hoja de reserva y envío por WhatsApp.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { abrir, sinErrores, sinScrollHorizontal, terminar } from "./ayuda.mjs";
import { CONFIG } from "../../js/config.js";

after(terminar);

// Viernes 8 de enero de 2027, 10:50 en Madrid: carta del finde abierta; fecha mínima, domingo 10.
const VIERNES = "2027-01-08T09:50:00Z";
const MINIMA = "2027-01-10";
// Domingo 10 de enero de 2027, 21:00 en Madrid: carta cerrada.
const DOMINGO_NOCHE = "2027-01-10T20:00:00Z";
const API = "https://api.test/exec";

const R = CONFIG.respaldo;
const datosApi = (extra = {}) => ({
  ok: true,
  catalogo: R.catalogo,
  carta: { productos: ["milhojas", "canitas", "empanada-atun", "napolitana"], pieza: { id: "milhojas", unidades: 20 } },
  hornadas: [],
  ajustes: R.ajustes,
  especialidades: R.especialidades,
  quedan: 7,
  ...extra,
});
const OK = { ok: true, codigo: "R-0000", total: 27.55, senal: { obligatoria: false, importe: 8.27 }, quedan: 6 };

const ficha = (page, id) => page.locator(`.ficha[data-id="${id}"]`);
const mas = (page, id) => ficha(page, id).locator(".ficha__mas");
const bandeja = (page) => page.locator("button.bandeja");
const hoja = (page) => page.locator("#hoja-bandeja");
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function abrirEncargos(opciones = {}) {
  const r = await abrir("encargos.html", { hora: VIERNES, ...opciones, respuestas: { datos: datosApi(), ...opciones.respuestas } });
  await r.page.waitForSelector("main[data-origen]", { state: "attached" });
  return r;
}

/**
 * Intercepta wa.me: cuenta las navegaciones y devuelve el texto del mensaje.
 * Con `sinSalir`, responde 204 como cuando el móvil abre la app de WhatsApp y la página no se descarga.
 */
async function vigilarWhatsApp(page, { sinSalir = false } = {}) {
  const visitas = [];
  await page.route(/^https:\/\/wa\.me\//, (route) => {
    visitas.push(route.request().url());
    if (sinSalir) return route.fulfill({ status: 204 });
    return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>WhatsApp</title><p>WhatsApp</p>" });
  });
  return visitas;
}
const esperarVisitas = async (visitas, n) => {
  for (let i = 0; i < 60 && visitas.length < n; i++) await espera(100);
  assert.equal(visitas.length, n, `se esperaban ${n} aperturas de WhatsApp`);
};
const textoDe = (url) => new URL(url).searchParams.get("text");

async function llenarBandeja(page) {
  await mas(page, "milhojas").click();
  await mas(page, "milhojas").click();
  await mas(page, "canitas").click();
}

async function rellenarHoja(page, { fecha = MINIMA } = {}) {
  await bandeja(page).click();
  const h = hoja(page);
  await h.waitFor();
  await h.getByLabel("Nombre").fill("Carmen");
  await h.getByLabel("Móvil").fill("600 11 22 33");
  await h.getByText("Rosalía de Castro", { exact: true }).click();
  await h.getByLabel("Día de recogida").fill(fecha);
}
const enviarHoja = (page) => hoja(page).locator(".hoja__enviar").click();

test("2 × 0,5 kg de milhojas y una cañita: la bandeja muestra 2 productos y 27,55 €", async () => {
  const { page, cerrar } = await abrirEncargos();
  try {
    assert.equal(await bandeja(page).isVisible(), false, "la bandeja vacía no se enseña");
    await llenarBandeja(page);
    const texto = await bandeja(page).innerText();
    assert.match(texto, /Tu bandeja · 2/);
    assert.match(texto, /2 productos/);
    assert.match(texto, /27,55 €/);
    assert.match(texto, /Reservar/);
    assert.match(await ficha(page, "milhojas").innerText(), /1 kg en tu bandeja/);
    const guardada = JSON.parse(await page.evaluate(() => localStorage.getItem("lm-bandeja")));
    assert.match(guardada.codigo, /^R-\d{4}$/);
    assert.deepEqual(guardada.lineas, [{ id: "milhojas", cantidad: 1 }, { id: "canitas", cantidad: 1 }]);
    assert.equal(typeof guardada.actualizado, "number");
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("al recargar la página, la bandeja se conserva con el mismo código", async () => {
  const { page, cerrar } = await abrirEncargos();
  try {
    await llenarBandeja(page);
    const antes = JSON.parse(await page.evaluate(() => localStorage.getItem("lm-bandeja")));
    await page.reload();
    await page.waitForSelector("main[data-origen]", { state: "attached" });
    assert.match(await bandeja(page).innerText(), /27,55 €/);
    const despues = JSON.parse(await page.evaluate(() => localStorage.getItem("lm-bandeja")));
    assert.equal(despues.codigo, antes.codigo);
  } finally { await cerrar(); }
});

test("una bandeja guardada rota se repara y lo que ya no existe se quita con un aviso", async () => {
  const { page, cerrar } = await abrirEncargos();
  try {
    await page.evaluate(() => localStorage.setItem("lm-bandeja", "{no es json"));
    await page.reload();
    await page.waitForSelector("main[data-origen]", { state: "attached" });
    assert.equal(await bandeja(page).isVisible(), false);
    await page.evaluate(() => localStorage.setItem("lm-bandeja", JSON.stringify({
      codigo: "X", lineas: [{ id: "canitas", cantidad: 2 }, { id: "bica-vieja", cantidad: 1 }, { id: "milhojas", cantidad: -3 }, null],
    })));
    await page.reload();
    await page.waitForSelector("main[data-origen]", { state: "attached" });
    assert.match(await bandeja(page).innerText(), /Tu bandeja · 1/);
    assert.match(await page.locator(".encargos__aviso").innerText(), /ya no está/i);
    const g = JSON.parse(await page.evaluate(() => localStorage.getItem("lm-bandeja")));
    assert.match(g.codigo, /^R-\d{4}$/);
    assert.deepEqual(g.lineas, [{ id: "canitas", cantidad: 2 }]);
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("los filtros: «Del finde» activo con la carta abierta y cada categoría filtra", async () => {
  const { page, cerrar } = await abrirEncargos();
  try {
    const chips = page.locator(".filtros button");
    const nombres = (await chips.allInnerTexts()).map((t) => t.trim());
    for (const n of ["Del finde", "Pastelería", "Empanadas", "Bollería", "Pan"]) assert.ok(nombres.includes(n), `falta el filtro ${n}`);
    assert.equal(await page.locator('.filtros button[aria-pressed="true"]').innerText(), "Del finde");
    assert.equal(await page.locator("#carta .ficha").count(), 4);
    await page.locator(".filtros button", { hasText: "Empanadas" }).click();
    const ids = await page.locator("#carta .ficha").evaluateAll((els) => els.map((e) => e.dataset.id));
    assert.deepEqual(ids, ["empanada-atun", "empanada-carne", "empanada-zamburinas"]);
    assert.equal(await page.locator('.filtros button[aria-pressed="true"]').innerText(), "Empanadas");
    const caja = await mas(page, "empanada-carne").boundingBox();
    assert.ok(caja.width >= 52 && caja.height >= 52, `el + mide ${caja.width}x${caja.height}`);
    assert.match(await ficha(page, "empanada-carne").innerText(), /18,00 € \/ kg/);
    assert.equal(await sinScrollHorizontal(page), true);
  } finally { await cerrar(); }
});

test("con la carta cerrada no se marca «Del finde» y se avisa de la próxima", async () => {
  const { page, cerrar } = await abrirEncargos({ hora: DOMINGO_NOCHE });
  try {
    assert.notEqual(await page.locator('.filtros button[aria-pressed="true"]').innerText(), "Del finde");
    assert.match(await page.locator(".encargos__ventana").textContent(), /La próxima carta, el jueves a las 12:00/);
    assert.equal(await page.locator("#carta .ficha").count(), R.catalogo.length);
  } finally { await cerrar(); }
});

const lineasGuardadas = async (page) => JSON.parse(await page.evaluate(() => localStorage.getItem("lm-bandeja")) ?? "null")?.lineas ?? [];

test("la pieza de la semana: «Quedan 1 de 20» y el tope solo vale para el sábado y el domingo de la carta", async () => {
  const { page, cerrar } = await abrirEncargos({ respuestas: { datos: datosApi({ quedan: 1 }) } });
  try {
    assert.match(await ficha(page, "milhojas").innerText(), /Quedan 1 de 20/i);
    // Sin día elegido (puede ser para otro día), no hay tope.
    for (let i = 0; i < 3; i++) await mas(page, "milhojas").click();
    assert.equal(await mas(page, "milhojas").isDisabled(), false);
    assert.deepEqual(await lineasGuardadas(page), [{ id: "milhojas", cantidad: 1.5 }]);
    // El domingo 10 es de la carta: se ajusta a lo que queda, se avisa y el «+» se desactiva.
    await rellenarHoja(page);
    const h = hoja(page);
    await h.locator(".hoja__aviso").filter({ hasText: /solo quedan 1 de Milhojas/ }).waitFor();
    assert.match(await h.locator(".linea", { hasText: "Milhojas" }).innerText(), /1 kg/);
    assert.equal(await h.locator('.linea[data-id="milhojas"] [data-accion="mas"]').isDisabled(), true);
    assert.equal(await mas(page, "milhojas").isDisabled(), true);
    assert.deepEqual(await lineasGuardadas(page), [{ id: "milhojas", cantidad: 1 }]);
    // Para otro día, otra vez sin tope.
    await h.getByLabel("Día de recogida").fill("2027-01-13");
    assert.equal(await h.locator('.linea[data-id="milhojas"] [data-accion="mas"]').isDisabled(), false);
    await h.locator('.linea[data-id="milhojas"] [data-accion="mas"]').click();
    assert.deepEqual(await lineasGuardadas(page), [{ id: "milhojas", cantidad: 1.5 }]);
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
  const otra = await abrirEncargos({ respuestas: { datos: datosApi({ quedan: 0 }) } });
  try {
    assert.match(await ficha(otra.page, "milhojas").innerText(), /Agotada/i);
    assert.equal(await mas(otra.page, "milhojas").isDisabled(), false, "para otro día se puede encargar");
    await mas(otra.page, "milhojas").click();
    await rellenarHoja(otra.page);
    const aviso = hoja(otra.page).locator(".hoja__aviso");
    await aviso.filter({ hasText: /agotada para el sábado y el domingo/ }).waitFor();
    assert.match(await aviso.innerText(), /Para otro día sí puedes encargarla/);
    assert.equal(await mas(otra.page, "milhojas").isDisabled(), true);
    assert.deepEqual(await lineasGuardadas(otra.page), []);
  } finally { await otra.cerrar(); }
});

test("pieza para otro día: el pedido sale con más de lo que queda para el finde", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos({
    respuestas: { datos: datosApi({ quedan: 1 }), encargo: (d) => ({ ...OK, codigo: d.codigo, total: 52, quedan: 1 }) },
  });
  try {
    const visitas = await vigilarWhatsApp(page);
    for (let i = 0; i < 4; i++) await mas(page, "milhojas").click();
    await rellenarHoja(page, { fecha: "2027-01-14" });
    await enviarHoja(page);
    await esperarVisitas(visitas, 1);
    assert.deepEqual(llamadas.find((l) => l.accion === "encargo").lineas, [{ id: "milhojas", cantidad: 2 }]);
    assert.match(textoDe(visitas[0]), /• 2 kg Milhojas/);
  } finally { await cerrar(); }
});

test("la hoja es un diálogo modal: líneas editables, Escape y «Cerrar» devuelven el foco a la bandeja", async () => {
  const { page, cerrar } = await abrirEncargos();
  try {
    await llenarBandeja(page);
    await bandeja(page).click();
    const h = hoja(page);
    await h.waitFor();
    assert.equal(await h.getAttribute("role"), "dialog");
    assert.equal(await h.getAttribute("aria-modal"), "true");
    assert.match(await h.innerText(), /Te lo guardamos hasta las 13:00 del día de recogida; después sale a la vitrina\./);
    // + y − en la hoja
    await h.getByRole("button", { name: /Uno más de Cañitas de crema/ }).click();
    assert.match(await h.locator(".linea", { hasText: "Cañitas" }).innerText(), /2 ud/);
    assert.match(await h.locator(".hoja__total").innerText(), /29,10 €/);
    await h.getByRole("button", { name: /Medio kilo menos de Milhojas/ }).click();
    assert.match(await h.locator(".linea", { hasText: "Milhojas" }).innerText(), /0,5 kg/);
    await h.getByRole("button", { name: /Quitar Milhojas/ }).click();
    assert.equal(await h.locator(".linea").count(), 1);
    // El foco no sale de la hoja con Tab.
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press("Tab");
      assert.equal(await page.evaluate(() => document.getElementById("hoja-bandeja").contains(document.activeElement)), true, "el foco se escapa de la hoja");
    }
    await page.keyboard.press("Escape");
    assert.equal(await h.isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("bandeja")), true);
    await bandeja(page).click();
    await h.getByRole("button", { name: "Cerrar" }).click();
    assert.equal(await h.isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("bandeja")), true);
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("la hoja muestra la señal cuando es obligatoria", async () => {
  const { page, cerrar } = await abrirEncargos();
  try {
    await mas(page, "milhojas").click();
    await mas(page, "milhojas").click();
    await mas(page, "milhojas").click(); // 1,5 kg = 39 €
    await bandeja(page).click();
    assert.match(await hoja(page).locator(".hoja__senal").innerText(), /Este encargo necesita una señal de 11,70 € \(el 30 %\) porque cuesta 30 € o más\./);
  } finally { await cerrar(); }
});

test("el campo de fecha no acepta un día anterior a la fecha mínima", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos();
  try {
    await llenarBandeja(page);
    await rellenarHoja(page, { fecha: "2027-01-09" });
    const dia = hoja(page).getByLabel("Día de recogida");
    assert.equal(await dia.getAttribute("min"), MINIMA);
    assert.equal(await dia.getAttribute("max"), "2027-04-10");
    await enviarHoja(page);
    assert.equal(await dia.getAttribute("aria-invalid"), "true");
    assert.match(await hoja(page).locator("#error-fecha").innerText(), /Elige un día a partir del domingo, 10 de enero/);
    assert.equal(await page.evaluate(() => document.activeElement?.name), "fecha");
    assert.equal(llamadas.filter((l) => l.accion === "encargo").length, 0);
  } finally { await cerrar(); }
});

test("los campos vacíos se marcan en español y el foco va al primero", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos();
  try {
    await llenarBandeja(page);
    await bandeja(page).click();
    await enviarHoja(page);
    const h = hoja(page);
    for (const n of ["nombre", "movil", "fecha"]) assert.equal(await h.locator(`[name="${n}"]`).getAttribute("aria-invalid"), "true", n);
    assert.match(await h.locator("#error-tienda").innerText(), /Elige en qué tienda/);
    assert.match(await h.locator("#error-movil").innerText(), /9 cifras/);
    assert.equal(await page.evaluate(() => document.activeElement?.name), "nombre");
    assert.equal(llamadas.filter((l) => l.accion === "encargo").length, 0);
  } finally { await cerrar(); }
});

test("con la API respondiendo ok, se navega a wa.me con el código y la regla de las 13:00, y la bandeja se vacía", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos({ respuestas: { encargo: (d) => ({ ...OK, codigo: d.codigo }) } });
  try {
    const visitas = await vigilarWhatsApp(page);
    await llenarBandeja(page);
    await rellenarHoja(page);
    await page.getByLabel("Notas").fill("Sin azúcar glas");
    await enviarHoja(page);
    await page.waitForURL(/^https:\/\/wa\.me\//);
    const envio = llamadas.find((l) => l.accion === "encargo");
    assert.match(envio.codigo, /^R-\d{4}$/);
    assert.equal(envio.nombre, "Carmen");
    assert.equal(envio.movil, "600112233");
    assert.equal(envio.tienda, "rosalia");
    assert.equal(envio.fecha, MINIMA);
    assert.equal(envio.notas, "Sin azúcar glas");
    assert.equal(envio.pagarAhora, false);
    assert.deepEqual(envio.lineas, [{ id: "milhojas", cantidad: 1 }, { id: "canitas", cantidad: 1 }]);
    assert.equal(visitas.length, 1);
    assert.ok(visitas[0].startsWith(`https://wa.me/${CONFIG.whatsapp}?text=`));
    const texto = textoDe(visitas[0]);
    assert.ok(texto.includes(envio.codigo), "el mensaje no lleva el código");
    assert.match(texto, /Te lo guardamos hasta las 13:00/);
    assert.match(texto, /Tienda: Rosalía de Castro/);
    assert.match(texto, /Total: 27,55 €/);
    assert.match(texto, /1 kg Milhojas/);
    assert.doesNotMatch(texto, /no registrado/);
    await page.goBack();
    await page.waitForSelector("main[data-origen]", { state: "attached" });
    assert.equal(await bandeja(page).isVisible(), false, "la bandeja debía quedar vacía");
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("el mensaje usa el total del servidor", async () => {
  const { page, cerrar } = await abrirEncargos({ respuestas: { encargo: (d) => ({ ...OK, codigo: d.codigo, total: 30.1, senal: { obligatoria: true, importe: 9.03 } }) } });
  try {
    const visitas = await vigilarWhatsApp(page);
    await llenarBandeja(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    await page.waitForURL(/^https:\/\/wa\.me\//);
    const texto = textoDe(visitas[0]);
    assert.match(texto, /Total: 30,10 €/);
    assert.match(texto, /Señal pendiente: 9,03 €/);
  } finally { await cerrar(); }
});

test("si se envía dos veces seguidas, la API recibe el mismo código y se navega una sola vez", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos({
    respuestas: { encargo: async (d) => { await espera(400); return { ...OK, codigo: d.codigo }; } },
  });
  try {
    const visitas = await vigilarWhatsApp(page);
    await llenarBandeja(page);
    await rellenarHoja(page);
    await page.evaluate(() => {
      const f = document.getElementById("form-encargo");
      f.requestSubmit();
      f.requestSubmit();
    });
    await page.waitForURL(/^https:\/\/wa\.me\//);
    await espera(600);
    const envios = llamadas.filter((l) => l.accion === "encargo");
    assert.equal(envios.length, 1, "la API debía recibir un solo envío");
    assert.equal(visitas.length, 1, "más de una navegación");
  } finally { await cerrar(); }
});

test("el código se mantiene entre intentos hasta que el pedido se registra", async () => {
  let veces = 0;
  const { page, llamadas, cerrar } = await abrirEncargos({
    respuestas: { encargo: (d) => (++veces === 1 ? { ok: false, error: "agotada", quedan: 0 } : { ...OK, codigo: d.codigo }) },
  });
  try {
    await vigilarWhatsApp(page);
    await mas(page, "canitas").click();
    await rellenarHoja(page);
    await enviarHoja(page);
    await hoja(page).locator(".hoja__aviso").filter({ hasText: /agotad/i }).waitFor();
    await enviarHoja(page);
    await page.waitForURL(/^https:\/\/wa\.me\//);
    const envios = llamadas.filter((l) => l.accion === "encargo");
    assert.equal(envios.length, 2);
    assert.equal(envios[0].codigo, envios[1].codigo);
  } finally { await cerrar(); }
});

test("con la API sin responder, en 6 s o menos se abre WhatsApp con «(no registrado en la web)» y la bandeja se guarda", async () => {
  const { page, cerrar } = await abrirEncargos();
  try {
    await page.route((url) => url.href.startsWith(API), (route) => {
      if (route.request().method() === "POST") return; // nunca responde
      return route.fallback();
    });
    const visitas = await vigilarWhatsApp(page);
    await llenarBandeja(page);
    await rellenarHoja(page);
    const codigo = JSON.parse(await page.evaluate(() => localStorage.getItem("lm-bandeja"))).codigo;
    const t0 = Date.now();
    await enviarHoja(page);
    await page.waitForURL(/^https:\/\/wa\.me\//, { timeout: 6500 });
    const tarda = Date.now() - t0;
    assert.ok(tarda <= 6000, `tardó ${tarda} ms`);
    const texto = textoDe(visitas[0]);
    assert.ok(texto.includes(codigo));
    assert.match(texto, /\(no registrado en la web\)/);
    assert.match(texto, /Total: 27,55 €/);
    await page.goBack();
    await page.waitForSelector("main[data-origen]", { state: "attached" });
    const g = JSON.parse(await page.evaluate(() => localStorage.getItem("lm-bandeja")));
    assert.equal(g.codigo, codigo, "tras un timeout la bandeja y su código se conservan");
    assert.equal(g.lineas.length, 2);
  } finally { await cerrar(); }
});

test("con error interno del servidor también se abre WhatsApp «(no registrado en la web)», con la señal pendiente si tocaba", async () => {
  const { page, cerrar } = await abrirEncargos({ respuestas: { encargo: { ok: false, error: "interno" } } });
  try {
    const visitas = await vigilarWhatsApp(page);
    await mas(page, "milhojas").click();
    await mas(page, "milhojas").click();
    await mas(page, "milhojas").click(); // 39 €: señal obligatoria
    await rellenarHoja(page);
    await enviarHoja(page);
    await page.waitForURL(/^https:\/\/wa\.me\//);
    const texto = textoDe(visitas[0]);
    assert.match(texto, /\(no registrado en la web\)/);
    assert.match(texto, /Señal pendiente: 11,70 €/);
  } finally { await cerrar(); }
});

test("si la pieza está agotada, se avisa, se actualiza lo que queda y no se navega", async () => {
  const { page, cerrar } = await abrirEncargos({ respuestas: { encargo: { ok: false, error: "agotada", quedan: 0 } } });
  try {
    const visitas = await vigilarWhatsApp(page);
    await llenarBandeja(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    const aviso = hoja(page).locator(".hoja__aviso");
    await aviso.filter({ hasText: /agotad/i }).waitFor();
    assert.match(page.url(), /encargos\.html/);
    assert.equal(visitas.length, 0);
    assert.match(await ficha(page, "milhojas").innerText(), /Agotada/i);
    assert.equal(await mas(page, "milhojas").isDisabled(), true);
    assert.equal(await hoja(page).locator(".linea", { hasText: "Milhojas" }).count(), 0, "la milhojas agotada sale de la bandeja");
    assert.equal(await hoja(page).locator(".hoja__enviar").isDisabled(), false);
  } finally { await cerrar(); }
});

test("código en uso: se genera otro y se reintenta", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos({
    respuestas: { encargo: (d) => (llamadas.filter((l) => l.accion === "encargo").length === 1 ? { ok: false, error: "codigo_en_uso" } : { ...OK, codigo: d.codigo }) },
  });
  try {
    const visitas = await vigilarWhatsApp(page);
    await llenarBandeja(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    await page.waitForURL(/^https:\/\/wa\.me\//);
    const envios = llamadas.filter((l) => l.accion === "encargo");
    assert.equal(envios.length, 2);
    assert.notEqual(envios[0].codigo, envios[1].codigo);
    assert.ok(textoDe(visitas[0]).includes(envios[1].codigo));
  } finally { await cerrar(); }
});

test("código en uso tres veces: se reintenta dos veces con códigos nuevos y luego se pide volver a intentarlo", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos({ respuestas: { encargo: { ok: false, error: "codigo_en_uso" } } });
  try {
    await llenarBandeja(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    await hoja(page).locator(".hoja__aviso").filter({ hasText: /vuelve a/i }).waitFor();
    const envios = llamadas.filter((l) => l.accion === "encargo");
    assert.equal(envios.length, 3);
    assert.equal(new Set(envios.map((e) => e.codigo)).size, 3, "cada intento con un código distinto");
    assert.match(page.url(), /encargos\.html/);
  } finally { await cerrar(); }
});

test("duplicado: se trata como registrado", async () => {
  const { page, cerrar } = await abrirEncargos({
    respuestas: { encargo: (d) => ({ ok: true, duplicado: true, codigo: d.codigo, total: 27.55, senal: { obligatoria: false, importe: 8.27 } }) },
  });
  try {
    const visitas = await vigilarWhatsApp(page);
    await llenarBandeja(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    await page.waitForURL(/^https:\/\/wa\.me\//);
    assert.doesNotMatch(textoDe(visitas[0]), /no registrado/);
    assert.equal(await page.evaluate(() => localStorage.getItem("lm-bandeja")), null);
  } finally { await cerrar(); }
});

test("cancelado: código nuevo, aviso y sin navegar", async () => {
  const { page, cerrar } = await abrirEncargos({ respuestas: { encargo: { ok: false, error: "cancelado" } } });
  try {
    await llenarBandeja(page);
    const antes = JSON.parse(await page.evaluate(() => localStorage.getItem("lm-bandeja"))).codigo;
    await rellenarHoja(page);
    await enviarHoja(page);
    await hoja(page).locator(".hoja__aviso").filter({ hasText: "Ese encargo se canceló; puedes volver a enviarlo." }).waitFor();
    const despues = JSON.parse(await page.evaluate(() => localStorage.getItem("lm-bandeja"))).codigo;
    assert.notEqual(despues, antes);
    assert.match(page.url(), /encargos\.html/);
  } finally { await cerrar(); }
});

test("fecha rechazada por el servidor: error en el campo del día", async () => {
  const { page, cerrar } = await abrirEncargos({ respuestas: { encargo: { ok: false, error: "fecha" } } });
  try {
    await llenarBandeja(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    await hoja(page).locator("#error-fecha").filter({ hasText: /Elige un día a partir del domingo, 10 de enero/ }).waitFor();
    assert.equal(await hoja(page).getByLabel("Día de recogida").getAttribute("aria-invalid"), "true");
  } finally { await cerrar(); }
});

test("validación del servidor: marca los campos y enfoca el primero", async () => {
  const { page, cerrar } = await abrirEncargos({ respuestas: { encargo: { ok: false, error: "validacion", campos: ["movil", "tienda"] } } });
  try {
    await llenarBandeja(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    const movil = hoja(page).getByLabel("Móvil");
    await hoja(page).locator("#error-movil").filter({ hasText: /9 cifras/ }).waitFor();
    assert.equal(await movil.getAttribute("aria-invalid"), "true");
    assert.match(await hoja(page).locator("#error-tienda").innerText(), /tienda/);
    assert.equal(await page.evaluate(() => document.activeElement?.name), "movil");
  } finally { await cerrar(); }
});

test("producto cambiado: aviso y se vuelven a pedir los datos", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos({ respuestas: { encargo: { ok: false, error: "producto" } } });
  try {
    await llenarBandeja(page);
    await rellenarHoja(page);
    const antes = llamadas.filter((l) => l.accion === "datos").length;
    await enviarHoja(page);
    await hoja(page).locator(".hoja__aviso").filter({ hasText: "Revisa tu bandeja: algún producto ha cambiado." }).waitFor();
    for (let i = 0; i < 20 && llamadas.filter((l) => l.accion === "datos").length <= antes; i++) await espera(100);
    assert.ok(llamadas.filter((l) => l.accion === "datos").length > antes, "no se recargaron los datos");
    assert.match(page.url(), /encargos\.html/);
  } finally { await cerrar(); }
});

test("modo demo (sin API): calcula el total y abre WhatsApp", async () => {
  const { page, cerrar } = await abrir("encargos.html", { hora: VIERNES, api: "" });
  try {
    await page.waitForSelector("main[data-origen]", { state: "attached" });
    const visitas = await vigilarWhatsApp(page);
    await llenarBandeja(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    await page.waitForURL(/^https:\/\/wa\.me\//);
    const texto = textoDe(visitas[0]);
    assert.match(texto, /Total: 27,55 €/);
    assert.doesNotMatch(texto, /no registrado/);
  } finally { await cerrar(); }
});

test("flujo completo en menos de 60 s: 3 productos, la hoja y el envío, a ritmo de persona", async () => {
  const t0 = Date.now();
  const { page, cerrar } = await abrirEncargos({ respuestas: { encargo: (d) => ({ ...OK, codigo: d.codigo }) } });
  try {
    const visitas = await vigilarWhatsApp(page);
    const pausa = () => espera(700);
    await pausa(); await mas(page, "milhojas").click();
    await pausa(); await mas(page, "canitas").click();
    await pausa(); await mas(page, "napolitana").click();
    await pausa(); await bandeja(page).click();
    const h = hoja(page);
    await pausa(); await h.getByLabel("Nombre").pressSequentially("Carmen López", { delay: 60 });
    await pausa(); await h.getByLabel("Móvil").pressSequentially("600112233", { delay: 60 });
    await pausa(); await h.getByText("Churruca", { exact: true }).click();
    await pausa(); await h.getByLabel("Día de recogida").fill(MINIMA);
    await pausa(); await enviarHoja(page);
    await page.waitForURL(/^https:\/\/wa\.me\//);
    const tarda = Date.now() - t0;
    assert.ok(tarda < 60000, `tardó ${tarda} ms`);
    assert.match(textoDe(visitas[0]), /Napolitana de chocolate/);
  } finally { await cerrar(); }
});

// Público mayor: nada de main por debajo de 13 px, y lo informativo, de 14 px o más; táctiles de 48 px.
const INFORMATIVOS = [".ficha__precio", ".ficha__etiqueta", ".ficha__paso", ".bandeja__detalle", ".filtros button", ".linea__cantidad", ".hoja__regla", ".campo__error", ".encargos__ventana"];
for (const ancho of [320, 390, 1440]) {
  test(`a ${ancho}px ningún texto mide menos de 13 px, lo informativo 14 px y los botones 48 px`, async () => {
    const { page, cerrar } = await abrirEncargos({ ancho, reducedMotion: "reduce" });
    try {
      await llenarBandeja(page);
      await bandeja(page).click();
      await enviarHoja(page); // para que aparezcan los errores
      const r = await page.evaluate((informativos) => {
        const visible = (el) => {
          const b = el.getBoundingClientRect();
          return b.width > 1 && b.height > 1 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
        };
        const nombre = (el) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} «${el.textContent.trim().slice(0, 30)}»`;
        const pequenos = [];
        for (const el of document.querySelectorAll("main *, .bandeja *, #hoja-bandeja *")) {
          const tieneTexto = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
          if (!tieneTexto || !visible(el)) continue;
          const px = parseFloat(getComputedStyle(el).fontSize);
          if (px < 13) pequenos.push(`${nombre(el)}: ${px}px`);
        }
        const flojos = [];
        let total = 0;
        for (const sel of informativos) {
          for (const el of document.querySelectorAll(sel)) {
            if (!visible(el)) continue;
            total++;
            const px = parseFloat(getComputedStyle(el).fontSize);
            if (px < 14) flojos.push(`${nombre(el)}: ${px}px`);
          }
        }
        const chicos = [];
        for (const el of document.querySelectorAll("main button, button.bandeja, #hoja-bandeja button, #hoja-bandeja .opcion")) {
          if (!visible(el)) continue;
          const b = el.getBoundingClientRect();
          if (b.height < 48 || b.width < 48) chicos.push(`${nombre(el)}: ${Math.round(b.width)}x${Math.round(b.height)}`);
        }
        return { pequenos, flojos, chicos, total };
      }, INFORMATIVOS);
      assert.ok(r.total > 8, `faltan elementos informativos que comprobar (${r.total})`);
      assert.deepEqual(r.pequenos, [], `texto de menos de 13 px:\n${r.pequenos.join("\n")}`);
      assert.deepEqual(r.flojos, [], `texto informativo de menos de 14 px:\n${r.flojos.join("\n")}`);
      assert.deepEqual(r.chicos, [], `botones de menos de 48 px:\n${r.chicos.join("\n")}`);
      assert.equal(await sinScrollHorizontal(page), true);
    } finally { await cerrar(); }
  });
}

test("la bandeja fija no tapa el contenido: el final de main queda por encima de ella", async () => {
  const { page, cerrar } = await abrirEncargos({ ancho: 390 });
  try {
    await llenarBandeja(page);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const r = await page.evaluate(() => {
      const barra = document.querySelector("button.bandeja").getBoundingClientRect();
      const legal = document.querySelector(".pie__legal").getBoundingClientRect();
      return { barraTop: barra.top, legalBottom: legal.bottom };
    });
    assert.ok(r.legalBottom <= r.barraTop + 1, `el pie acaba en ${r.legalBottom} y la bandeja empieza en ${r.barraTop}`);
  } finally { await cerrar(); }
});

test("si WhatsApp se abre sin salir de la página (204), se puede hacer otro encargo después", async () => {
  const { page, llamadas, cerrar } = await abrirEncargos({ respuestas: { encargo: (d) => ({ ...OK, codigo: d.codigo }) } });
  try {
    const visitas = await vigilarWhatsApp(page, { sinSalir: true });
    await llenarBandeja(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    await esperarVisitas(visitas, 1);
    await hoja(page).locator(".hoja__hecho").waitFor();
    await hoja(page).getByRole("button", { name: "Cerrar" }).click();
    assert.equal(await hoja(page).isVisible(), false);
    await mas(page, "napolitana").click();
    await bandeja(page).click();
    const boton = hoja(page).locator(".hoja__enviar");
    assert.equal(await boton.isVisible(), true);
    assert.equal(await boton.isDisabled(), false);
    assert.match(await boton.innerText(), /Reservar por WhatsApp/);
    await enviarHoja(page);
    await esperarVisitas(visitas, 2);
    const envios = llamadas.filter((l) => l.accion === "encargo");
    assert.equal(envios.length, 2);
    assert.notEqual(envios[0].codigo, envios[1].codigo, "un encargo nuevo lleva código nuevo");
    assert.deepEqual(envios[1].lineas, [{ id: "napolitana", cantidad: 1 }]);
    assert.match(textoDe(visitas[1]), /Napolitana de chocolate/);
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("mientras se envía, la hoja no se cierra y no se puede cambiar nada; el mensaje sale de lo enviado", async () => {
  const { page, cerrar } = await abrirEncargos({ respuestas: { encargo: async () => { await espera(800); return { ok: false, error: "interno" }; } } });
  try {
    const visitas = await vigilarWhatsApp(page, { sinSalir: true });
    await llenarBandeja(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    await espera(100);
    const h = hoja(page);
    await page.keyboard.press("Escape");
    assert.equal(await h.isVisible(), true, "Escape cerró la hoja durante el envío");
    assert.equal(await h.getByRole("button", { name: "Cerrar" }).isDisabled(), true);
    assert.equal(await h.getByRole("button", { name: /Uno más de Cañitas de crema/ }).isDisabled(), true);
    assert.equal(await h.getByLabel("Nombre").isDisabled(), true);
    // Aunque la bandeja cambiase por otro lado, el mensaje sale de lo que se envió.
    await page.evaluate(() => document.querySelector('.ficha[data-id="canitas"] .ficha__mas').click());
    await esperarVisitas(visitas, 1);
    const texto = textoDe(visitas[0]);
    assert.match(texto, /Total: 27,55 €/);
    assert.match(texto, /• 1 ud Cañitas de crema/);
  } finally { await cerrar(); }
});

test("agotada con solo la pieza en la bandeja: el aviso se ve y recibe el foco", async () => {
  const { page, cerrar } = await abrirEncargos({ respuestas: { encargo: { ok: false, error: "agotada", quedan: 0 } } });
  try {
    await mas(page, "milhojas").click();
    await rellenarHoja(page);
    await enviarHoja(page);
    const aviso = hoja(page).locator(".hoja__aviso");
    await aviso.filter({ hasText: /agotad/i }).waitFor();
    assert.equal(await aviso.isVisible(), true, "el aviso quedó oculto");
    assert.equal(await aviso.getAttribute("role"), "alert");
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("hoja__aviso")), true, "el foco no está en el aviso");
    assert.match(await aviso.innerText(), /bandeja se ha quedado vacía/i);
  } finally { await cerrar(); }
});

test("tras un envío sin confirmar, el mismo pedido reusa el código y uno cambiado estrena código", async () => {
  let n = 0;
  const { page, llamadas, cerrar } = await abrirEncargos({
    respuestas: { encargo: (d) => (++n < 3 ? { ok: false, error: "interno" } : { ...OK, codigo: d.codigo }) },
  });
  try {
    const visitas = await vigilarWhatsApp(page, { sinSalir: true });
    await llenarBandeja(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    await esperarVisitas(visitas, 1);
    const reabrir = async () => {
      await hoja(page).getByRole("button", { name: "Cerrar" }).click();
      await bandeja(page).click();
    };
    await reabrir();
    await enviarHoja(page);
    await esperarVisitas(visitas, 2);
    await hoja(page).getByRole("button", { name: "Cerrar" }).click();
    await mas(page, "canitas").click();
    await bandeja(page).click();
    await enviarHoja(page);
    await esperarVisitas(visitas, 3);
    const envios = llamadas.filter((l) => l.accion === "encargo");
    assert.equal(envios.length, 3);
    assert.equal(envios[1].codigo, envios[0].codigo, "el mismo pedido debe repetir código");
    assert.notEqual(envios[2].codigo, envios[0].codigo, "un pedido cambiado debe llevar código nuevo");
    assert.ok(textoDe(visitas[2]).includes(envios[2].codigo));
    const g = await page.evaluate(() => localStorage.getItem("lm-bandeja"));
    assert.equal(g, null, "tras registrarse, la bandeja se vacía");
  } finally { await cerrar(); }
});

test("duplicado con otro total: el mensaje usa el del servidor y se avisa", async () => {
  const { page, cerrar } = await abrirEncargos({
    respuestas: { encargo: (d) => ({ ok: true, duplicado: true, codigo: d.codigo, total: 41.5, senal: { obligatoria: true, importe: 12.45 } }) },
  });
  try {
    const visitas = await vigilarWhatsApp(page, { sinSalir: true });
    await llenarBandeja(page);
    await rellenarHoja(page);
    await enviarHoja(page);
    await esperarVisitas(visitas, 1);
    assert.match(textoDe(visitas[0]), /Total: 41,50 €/);
    assert.match(await hoja(page).locator(".hoja__hecho").innerText(), /Ya teníamos un encargo con este código; te mostramos el que registramos\./);
  } finally { await cerrar(); }
});

test("en temporada se pide 72 h de antelación y la página lo dice", async () => {
  const { page, cerrar } = await abrirEncargos({ respuestas: { datos: datosApi({ ajustes: { ...R.ajustes, temporada: "sí" } }) } });
  try {
    assert.match(await page.locator(".como__regla").innerText(), /72 horas/);
    assert.doesNotMatch(await page.locator(".como__regla").innerText(), /48 horas/);
    await mas(page, "canitas").click();
    await bandeja(page).click();
    assert.equal(await hoja(page).getByLabel("Día de recogida").getAttribute("min"), "2027-01-11");
  } finally { await cerrar(); }
  const normal = await abrirEncargos();
  try {
    assert.match(await normal.page.locator(".como__regla").innerText(), /48 horas/);
  } finally { await normal.cerrar(); }
});

test("una foto de la hoja con solo el nombre del archivo sale de images/productos/ (ficha y bandeja)", async () => {
  const catalogo = R.catalogo.map((p) => (p.id === "canitas" ? { ...p, foto: "canitas" } : p));
  const { page, cerrar } = await abrirEncargos({ respuestas: { datos: datosApi({ catalogo }) } });
  try {
    assert.equal(await ficha(page, "canitas").locator("img").getAttribute("src"), "images/productos/canitas.jpg");
    await mas(page, "canitas").click();
    assert.equal(await bandeja(page).locator(".mini img").getAttribute("src"), "images/productos/canitas-480.webp");
  } finally { await cerrar(); }
});
