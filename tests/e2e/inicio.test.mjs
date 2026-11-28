// Página de inicio (maqueta A): portada en vivo, carta del finde, club, casa, desayunos y tiendas.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { abrir, sinErrores, sinScrollHorizontal, terminar } from "./ayuda.mjs";
import { CONFIG } from "../../js/config.js";

after(terminar);

// Viernes 8 de enero de 2027, 10:50 en Madrid: tiendas abiertas y carta del finde abierta.
const VIERNES = "2027-01-08T09:50:00Z";
// Domingo 10 de enero de 2027, 21:00 en Madrid: todo cerrado hasta el lunes.
const DOMINGO_NOCHE = "2027-01-10T20:00:00Z";

const R = CONFIG.respaldo;
const datosApi = (extra = {}) => ({
  ok: true,
  catalogo: R.catalogo,
  carta: { productos: ["milhojas", "croissant"], pieza: { id: "milhojas", unidades: 20 } },
  hornadas: [],
  ajustes: R.ajustes,
  especialidades: R.especialidades,
  quedan: null,
  ...extra,
});

const datosCargados = (page) => page.waitForSelector("main[data-origen]", { state: "attached" });

test("con una hornada a las 11:20, la píldora del horno la anuncia", async () => {
  const { page, cerrar } = await abrir("index.html", {
    hora: VIERNES,
    respuestas: { datos: datosApi({ hornadas: [{ dia: 5, hora: "11:20", producto: "Empanada de atún" }] }) },
  });
  try {
    const horno = page.locator(".portada__horno");
    await horno.filter({ hasText: "11:20" }).waitFor();
    assert.equal(await horno.isVisible(), true);
    const texto = await horno.innerText();
    assert.match(texto, /En el horno/i);
    assert.match(texto, /Empanada de atún/i);
    assert.match(texto, /sale a las 11:20/i);
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("sin hornadas próximas, la píldora del horno no aparece", async () => {
  const { page, cerrar } = await abrir("index.html", { hora: VIERNES, respuestas: { datos: datosApi() } });
  try {
    await datosCargados(page);
    assert.equal(await page.locator(".portada__horno").isVisible(), false);
    assert.equal(await page.getByText("En el horno").count(), 0);
  } finally { await cerrar(); }
});

test("el estado de la portada dice qué tienda está abierta y hasta cuándo", async () => {
  const { page, cerrar } = await abrir("index.html", { hora: VIERNES, respuestas: { datos: datosApi() } });
  try {
    const estado = page.locator(".portada__estado");
    const texto = await estado.innerText();
    assert.match(texto, /Abierto ahora/i);
    assert.match(texto, /Churruca hasta las 14:30/i);
    assert.equal(await estado.locator(".punto:not(.punto--cerrado)").count(), 1);
  } finally { await cerrar(); }
});

test("de noche, el estado dice cuándo abre la próxima tienda", async () => {
  const { page, cerrar } = await abrir("index.html", { hora: DOMINGO_NOCHE, respuestas: { datos: datosApi() } });
  try {
    const texto = await page.locator(".portada__estado").innerText();
    assert.match(texto, /Cerrado ahora/i);
    assert.match(texto, /abre el lunes a las 8:00/i);
    assert.doesNotMatch(texto, /Abierto/i);
    // Fuera de la ventana de la carta, la etiqueta anuncia la próxima.
    assert.match(await page.locator("#carta").innerText(), /La próxima carta, el jueves a las 12:00/i);
  } finally { await cerrar(); }
});

test("con quedan: 7 aparece «Quedan 7 de 20» y la vitrina enlaza a encargos", async () => {
  const { page, cerrar } = await abrir("index.html", { hora: VIERNES, respuestas: { datos: datosApi({ quedan: 7 }) } });
  try {
    const carta = page.locator("#carta");
    await carta.getByText("Quedan 7 de 20").waitFor();
    assert.match(await carta.innerText(), /Reservas hasta el viernes a las 20:00/i);
    const piezas = page.locator(".vitrina__pieza");
    assert.equal(await piezas.count(), 2, "la vitrina debe pintar la carta de la API");
    for (const a of await page.locator(".vitrina__pieza a").all()) {
      assert.equal(await a.getAttribute("href"), "encargos.html#carta");
    }
    const textos = await piezas.allInnerTexts();
    assert.match(textos[0], /Milhojas/);
    assert.match(textos[0], /26,00 € \/ kg/i);
    assert.match(textos[1], /Croissant/);
    assert.match(textos[1], /1,60 € \/ ud/i);
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("si la API falla, la carta se pinta desde el respaldo y no aparece «Quedan»", async () => {
  const { page, cerrar } = await abrir("index.html", { hora: VIERNES, respuestas: { datos: { ok: false, error: "caida" } } });
  try {
    await datosCargados(page);
    assert.equal(await page.locator("main").getAttribute("data-origen"), "respaldo");
    const textos = await page.locator(".vitrina__pieza").allInnerTexts();
    assert.equal(textos.length, R.carta.productos.length);
    assert.match(textos.join("\n"), /Milhojas[\s\S]*Cañitas de crema[\s\S]*Empanada de atún[\s\S]*Napolitana de chocolate/);
    const carta = await page.locator("#carta").innerText();
    assert.doesNotMatch(carta, /Quedan/);
    assert.match(carta, /Pieza de la semana/i);
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("la portada lleva a reservar el finde y al club", async () => {
  const { page, cerrar } = await abrir("index.html", { ancho: 1440 });
  try {
    const reservar = page.locator(".portada a", { hasText: "Reservar mi finde" });
    assert.equal(await reservar.getAttribute("href"), "encargos.html#carta");
    assert.equal(await reservar.isVisible(), true);
    const club = page.locator(".portada a", { hasText: "Unirme al Club 1874" });
    assert.equal(await club.getAttribute("href"), "club.html");
    assert.equal(await page.locator("body").getAttribute("data-cabecera"), "transparente");
    assert.equal(await page.locator("header.cabecera.cabecera--transparente").count(), 1);
    const titular = await page.locator(".portada h1").innerText();
    assert.match(titular, /El dulce de\s+los domingos,\s+desde 1874\./);
    const meta = await page.locator(".portada__meta").innerText();
    assert.match(meta, /Vigo · Est\. 1874/i);
    assert.match(meta, /Churruca · Rosalía/i);
    const foto = page.locator(".portada img").first();
    assert.equal(await foto.getAttribute("fetchpriority"), "high");
    assert.equal(await foto.getAttribute("loading"), "eager");
    assert.equal(await page.locator(".portada__logo").getAttribute("alt"), "La Madrileña");
  } finally { await cerrar(); }
});

test("con prefers-reduced-motion los elementos .aparece se ven sin hacer scroll", async () => {
  const { page, cerrar } = await abrir("index.html", { reducedMotion: "reduce" });
  try {
    const opacidades = await page.locator(".aparece").evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity));
    assert.ok(opacidades.length >= 4, "la página debería tener apariciones");
    for (const o of opacidades) assert.equal(o, "1");
  } finally { await cerrar(); }
});

test("el club enseña 8 sellos, 2 estampados de ejemplo, y lleva al alta", async () => {
  const { page, cerrar } = await abrir("index.html", { hora: VIERNES, respuestas: { datos: datosApi() } });
  try {
    const sellos = page.locator(".club__sellos .sello");
    assert.equal(await sellos.count(), 8);
    assert.equal(await page.locator(".club__sellos .sello:not(.sello--vacio)").count(), 2);
    const ejemplos = await page.locator(".club__sellos .sello:not(.sello--vacio)").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    for (const l of ejemplos) assert.match(l, /ejemplo/);
    assert.match(await sellos.first().innerText(), /Milhojas/i);
    const boton = page.locator(".club a.btn", { hasText: "Unirme al Club 1874" });
    assert.equal(await boton.getAttribute("href"), "club.html");
  } finally { await cerrar(); }
});

test("la casa cuenta la historia con fotos reales y los desayunos dan precio desde", async () => {
  const { page, cerrar } = await abrir("index.html", { ancho: 1440 });
  try {
    const casa = await page.locator(".casa").innerText();
    assert.match(casa, /1874/);
    assert.match(casa, /Reboreda/);
    assert.match(casa, /Carballo/);
    assert.equal(await page.locator(".casa picture").count(), 3);
    const desayunos = page.locator(".desayunos");
    assert.match(await desayunos.innerText(), /Desde 4,50 € por persona/);
    assert.equal(await desayunos.locator('a.btn[href="empresas.html"]').count(), 1);
  } finally { await cerrar(); }
});

test("las tiendas muestran estado, horario agrupado y solo los botones con enlace", async () => {
  const { page, cerrar } = await abrir("index.html", { hora: VIERNES, respuestas: { datos: datosApi() } });
  try {
    const tiendas = page.locator(".tienda");
    assert.equal(await tiendas.count(), 2);
    const primera = await tiendas.first().innerText();
    assert.match(primera, /Churruca/);
    assert.match(primera, /Abierto · hasta las 14:30/i);
    assert.match(primera, /Lunes a sábado\s*·?\s*8:00–14:30 y 17:00–21:00/);
    assert.match(primera, /Domingo\s*·?\s*8:30–14:30/);
    const mapas = page.locator(".tiendas a", { hasText: "Cómo llegar" });
    assert.equal(await mapas.count(), 2);
    assert.match(await mapas.first().getAttribute("href"), /^https:\/\/www\.google\.com\/maps\//);
    // CONFIG no trae enlace de reseñas: el botón no se pinta.
    assert.equal(await page.locator(".tiendas a", { hasText: "Déjanos una reseña" }).count(), 0);
    assert.equal(await sinScrollHorizontal(page), true);
  } finally { await cerrar(); }
});

test("el botón de reseñas aparece cuando la tienda tiene enlace", async () => {
  const { page, cerrar } = await abrir("index.html", { hora: VIERNES });
  try {
    await page.evaluate(async () => {
      const { CONFIG } = await import("/js/config.js");
      CONFIG.tiendas[0].resenas = "https://g.page/r/ejemplo/review";
      const { pintarTiendas } = await import("/js/paginas/inicio.js");
      pintarTiendas(new Date());
    });
    const resenas = page.locator(".tiendas a", { hasText: "Déjanos una reseña" });
    assert.equal(await resenas.count(), 1);
    assert.equal(await resenas.getAttribute("href"), "https://g.page/r/ejemplo/review");
  } finally { await cerrar(); }
});
