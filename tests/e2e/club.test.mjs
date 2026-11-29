// Club 1874 (maqueta C): pasaporte con sellos, alta en el mostrador y tarjeta de bienvenida.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { abrir, sinErrores, sinScrollHorizontal, terminar } from "./ayuda.mjs";
import { CONFIG } from "../../js/config.js";

after(terminar);

// Domingo 29 de noviembre de 2026, 10:42 en Madrid (UTC+1): las dos tiendas abiertas.
const HORA = "2026-11-29T09:42:00Z";
const R = CONFIG.respaldo;
const datosApi = { ok: true, catalogo: R.catalogo, carta: R.carta, hornadas: [], ajustes: R.ajustes, especialidades: R.especialidades, quedan: null };
const NUEVO = { ok: true, numero: "1874-0042" };

const abrirClub = (opciones = {}) => {
  const { url = "club.html", respuestas = {}, ...resto } = opciones;
  return abrir(url, { hora: HORA, ...resto, respuestas: { datos: datosApi, socio: NUEVO, ...respuestas } });
};

async function rellenar(page, { nombre = "Carmen López", movil = "600 11 22 33", cp = "36201", rgpd = true, delay } = {}) {
  const escribir = (sel, v) => (delay ? page.locator(sel).pressSequentially(v, { delay }) : page.locator(sel).fill(v));
  if (nombre) await escribir("#s-nombre", nombre);
  if (movil) await escribir("#s-movil", movil);
  if (cp) await escribir("#s-cp", cp);
  if (rgpd) await page.locator("#s-rgpd").check();
}
const enviarAlta = (page) => page.getByRole("button", { name: "Hacerme socio" }).click();
const socios = (llamadas) => llamadas.filter((l) => l.accion === "socio");
const tarjeta = (page) => page.locator("dialog.bienvenida");

test("con ?tienda=rosalia el alta lleva tienda «rosalia» y no se pregunta la tienda", async () => {
  const { page, llamadas, cerrar } = await abrirClub({ url: "club.html?tienda=rosalia" });
  try {
    assert.equal(await page.locator('form [name="tienda"]').count(), 0, "hay un campo de tienda");
    assert.equal(await page.locator("form").getByText(/tienda/i).count(), 0, "el formulario habla de la tienda");
    await rellenar(page);
    await enviarAlta(page);
    await tarjeta(page).waitFor();
    const [alta] = socios(llamadas);
    assert.equal(alta.tienda, "rosalia");
  } finally { await cerrar(); }
});

test("una tienda desconocida (?tienda=<script>) se envía vacía", async () => {
  const { page, llamadas, cerrar } = await abrirClub({ url: "club.html?tienda=%3Cscript%3Ealert(1)%3C/script%3E" });
  try {
    await rellenar(page);
    await enviarAlta(page);
    await tarjeta(page).waitFor();
    assert.equal(socios(llamadas)[0].tienda, "");
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("el móvil +34 600 11 22 33 se envía como 600112233, con el resto de datos del contrato", async () => {
  const { page, llamadas, cerrar } = await abrirClub();
  try {
    await rellenar(page, { movil: "+34 600 11 22 33" });
    await enviarAlta(page);
    await tarjeta(page).waitFor();
    const [alta] = socios(llamadas);
    assert.deepEqual(
      { nombre: alta.nombre, movil: alta.movil, cp: alta.cp, cumple: alta.cumple, tienda: alta.tienda, pasaporte: alta.pasaporte, rgpd: alta.rgpd, comunicaciones: alta.comunicaciones },
      { nombre: "Carmen López", movil: "600112233", cp: "36201", cumple: "", tienda: "", pasaporte: "papel", rgpd: "si", comunicaciones: "" },
    );
  } finally { await cerrar(); }
});

test("el cumpleaños, el pasaporte en el móvil y las comunicaciones viajan si se eligen", async () => {
  const { page, llamadas, cerrar } = await abrirClub();
  try {
    await rellenar(page);
    await page.locator("#s-cumple").fill("1968-03-19");
    await page.getByText("En el móvil", { exact: true }).click();
    await page.locator("#s-comunicaciones").check();
    await enviarAlta(page);
    await tarjeta(page).waitFor();
    const [alta] = socios(llamadas);
    assert.equal(alta.cumple, "1968-03-19");
    assert.equal(alta.pasaporte, "movil");
    assert.equal(alta.comunicaciones, "si");
  } finally { await cerrar(); }
});

test("sin el consentimiento no se envía nada y el foco va a la casilla", async () => {
  const { page, llamadas, cerrar } = await abrirClub();
  try {
    await rellenar(page, { rgpd: false });
    await enviarAlta(page);
    await page.locator("#error-rgpd").waitFor();
    assert.equal(socios(llamadas).length, 0);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "s-rgpd");
    assert.equal(await page.locator("#s-rgpd").getAttribute("aria-invalid"), "true");
    assert.match(await page.locator("#error-rgpd").innerText(), /privacidad/i);
    assert.equal(await page.locator('#alta a[href="privacidad.html"]').count(), 1);
  } finally { await cerrar(); }
});

test("con el formulario vacío, cada campo obligatorio dice qué falta y el foco va al primero", async () => {
  const { page, llamadas, cerrar } = await abrirClub();
  try {
    await page.locator("#s-cp").fill("362");
    await enviarAlta(page);
    for (const c of ["nombre", "movil", "cp", "rgpd"]) {
      assert.equal(await page.locator(`#error-${c}`).isVisible(), true, `falta el error de ${c}`);
    }
    assert.match(await page.locator("#error-cp").innerText(), /5 cifras/);
    assert.equal(await page.locator("#error-cumple").isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "s-nombre");
    assert.equal(socios(llamadas).length, 0);
    // Al corregir un campo, su error desaparece.
    await page.locator("#s-nombre").fill("Carmen");
    assert.equal(await page.locator("#error-nombre").isVisible(), false);
  } finally { await cerrar(); }
});

test("con {ok:true, numero:\"1874-0042\"} la tarjeta de bienvenida enseña el número, el nombre, la fecha y la cañita", async () => {
  const { page, cerrar } = await abrirClub({ reducedMotion: "reduce" });
  try {
    await rellenar(page);
    await enviarAlta(page);
    const t = tarjeta(page);
    await t.waitFor();
    assert.equal(await t.getAttribute("aria-modal"), "true");
    const texto = await t.innerText();
    assert.match(texto, /1874-0042/);
    assert.match(texto, /¡Bienvenido\/a a la Familia 1874, Carmen!/);
    assert.doesNotMatch(texto, /López/);
    assert.match(texto, /29\/11\/2026 · 10:42/);
    assert.match(texto, /Enseña esta pantalla en el mostrador: tu cañita te espera\./);
    assert.doesNotMatch(texto, /modo demo/i);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "bienvenida-titulo");
    // Pasaporte en papel: no hay botón de Wallet.
    assert.equal(await t.getByText(/Wallet/).count(), 0);
    const numero = t.locator(".bienvenida__numero");
    assert.match(await numero.evaluate((el) => getComputedStyle(el).fontFamily), /DM Mono/);
    assert.ok(parseFloat(await numero.evaluate((el) => getComputedStyle(el).fontSize)) >= 32, "el número debe verse grande");
    assert.equal(await sinScrollHorizontal(page), true);
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("«Listo» cierra la tarjeta, vacía el formulario y vuelve arriba", async () => {
  const { page, cerrar } = await abrirClub({ reducedMotion: "reduce" });
  try {
    await rellenar(page);
    await enviarAlta(page);
    await tarjeta(page).waitFor();
    await page.getByRole("button", { name: "Listo" }).click();
    assert.equal(await tarjeta(page).isVisible(), false);
    assert.equal(await page.locator("#s-nombre").inputValue(), "");
    assert.equal(await page.locator("#s-movil").inputValue(), "");
    assert.equal(await page.locator("#s-rgpd").isChecked(), false);
    await page.waitForFunction(() => window.scrollY < 5);
    assert.equal(await page.evaluate(() => document.activeElement?.tagName), "H1");
  } finally { await cerrar(); }
});

test("con {ok:true, duplicado:true} aparece «Ya eres de la casa», sin cañita ni número", async () => {
  const { page, cerrar } = await abrirClub({ respuestas: { socio: { ok: true, duplicado: true } } });
  try {
    await rellenar(page);
    await enviarAlta(page);
    const t = tarjeta(page);
    await t.waitFor();
    const texto = await t.innerText();
    assert.match(texto, /Ya eres de la casa/);
    assert.doesNotMatch(texto, /cañita/i);
    assert.doesNotMatch(texto, /1874-\d/);
    assert.equal(await t.locator(".bienvenida__numero").count(), 0);
  } finally { await cerrar(); }
});

test("en modo demo (API vacía) la tarjeta lleva el número 1874-DEMO", async () => {
  const { page, cerrar } = await abrirClub({ api: "" });
  try {
    await rellenar(page);
    await enviarAlta(page);
    const t = tarjeta(page);
    await t.waitFor();
    assert.match(await t.innerText(), /1874-DEMO/);
    assert.match(await t.innerText(), /\(modo demo\)/);
  } finally { await cerrar(); }
});

test("si el servidor rechaza un campo, el error sale en ese campo", async () => {
  const { page, cerrar } = await abrirClub({ respuestas: { socio: { ok: false, error: "validacion", campos: ["cp"] } } });
  try {
    await rellenar(page);
    await enviarAlta(page);
    await page.locator("#error-cp").waitFor();
    assert.equal(await page.locator("#s-cp").getAttribute("aria-invalid"), "true");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "s-cp");
    assert.equal(await tarjeta(page).isVisible(), false);
    assert.equal(await page.getByRole("button", { name: "Hacerme socio" }).isEnabled(), true);
  } finally { await cerrar(); }
});

test("el botón se bloquea mientras se envía y, si falla, invita a darse de alta en el mostrador", async () => {
  let soltar;
  const espera = new Promise((r) => { soltar = r; });
  const { page, llamadas, cerrar } = await abrirClub({ respuestas: { socio: async () => { await espera; return { ok: false, error: "interno" }; } } });
  try {
    await rellenar(page);
    const boton = page.locator("#alta button[type=submit]");
    await boton.click();
    await page.waitForFunction(() => document.querySelector("#alta button[type=submit]").disabled);
    await boton.dispatchEvent("click"); // un segundo toque no manda otra alta
    soltar();
    const aviso = page.locator(".alta__aviso");
    await aviso.getByText("No hemos podido completar el alta. Pídela en el mostrador, te ayudamos en un momento.").waitFor();
    assert.equal(await boton.isEnabled(), true);
    assert.match(await boton.innerText(), /Hacerme socio/);
    assert.equal(socios(llamadas).length, 1);
    assert.equal(await tarjeta(page).isVisible(), false);
  } finally { await cerrar(); }
});

test("si la red falla, sale el mismo aviso y se puede volver a intentar", async () => {
  const { page, cerrar } = await abrirClub();
  try {
    await page.route((u) => u.href.startsWith("https://api.test/exec"), (route) =>
      (route.request().method() === "POST" ? route.abort("failed") : route.fallback()));
    await rellenar(page);
    await enviarAlta(page);
    await page.locator(".alta__aviso").getByText(/Pídela en el mostrador/).waitFor();
    assert.equal(await page.getByRole("button", { name: "Hacerme socio" }).isEnabled(), true);
  } finally { await cerrar(); }
});

test("el botón de Wallet sale solo con el pasaporte en el móvil y un enlace https", async () => {
  const { page, cerrar } = await abrirClub({ reducedMotion: "reduce" });
  try {
    const alta = async (pasaporte, loopy) => {
      await page.evaluate(async (u) => { (await import("/js/config.js")).CONFIG.loopyUrl = u; }, loopy);
      await rellenar(page);
      await page.getByText(pasaporte, { exact: true }).click();
      await enviarAlta(page);
      await tarjeta(page).waitFor();
      const wallet = tarjeta(page).locator("a", { hasText: /Wallet/ });
      const r = (await wallet.count()) ? await wallet.getAttribute("href") : null;
      await page.getByRole("button", { name: "Listo" }).click();
      return r;
    };
    assert.equal(await alta("En el móvil", "https://loopy.example/club"), "https://loopy.example/club");
    assert.equal(await alta("En papel", "https://loopy.example/club"), null);
    assert.equal(await alta("En el móvil", "javascript:alert(1)"), null);
    assert.equal(await alta("En el móvil", ""), null);
  } finally { await cerrar(); }
});

test("tras el alta no queda ningún dato personal en el navegador", async () => {
  const { page, cerrar } = await abrirClub();
  try {
    await rellenar(page);
    await enviarAlta(page);
    await tarjeta(page).waitFor();
    const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    assert.doesNotMatch(guardado, /Carmen|600112233|600 11 22 33|36201/);
  } finally { await cerrar(); }
});

test("el pasaporte tiene 8 sellos-botón, 2 de ejemplo, y tocar «Empanada» enseña su descripción", async () => {
  const { page, cerrar } = await abrirClub();
  try {
    const sellos = page.locator(".pasaporte button.sello");
    assert.equal(await sellos.count(), 8);
    const ids = await sellos.evaluateAll((els) => els.map((e) => e.dataset.especialidad));
    assert.deepEqual(ids, ["milhojas", "canitas", "empanada", "bica", "roscon", "palmera", "tarta-santiago", "pan-maiz"]);
    const estampados = page.locator(".pasaporte button.sello:not(.sello--vacio)");
    assert.equal(await estampados.count(), 2);
    for (const t of await estampados.allTextContents()) assert.match(t, /\(ejemplo\)/);

    const empanada = page.getByRole("button", { name: "Empanada" });
    assert.equal(await empanada.getAttribute("aria-expanded"), "false");
    await empanada.click();
    const ficha = page.locator(".pasaporte__ficha");
    await ficha.waitFor();
    assert.match(await ficha.innerText(), /Empanada/);
    assert.match(await ficha.innerText(), /Masa fina y relleno jugoso, a la gallega\./);
    assert.equal(await empanada.getAttribute("aria-expanded"), "true");
    assert.match(await ficha.locator(".pasaporte__ficha-nombre").evaluate((el) => getComputedStyle(el).fontFamily), /Instrument Serif/);

    // Solo una ficha abierta a la vez.
    await page.getByRole("button", { name: "Bica" }).click();
    assert.match(await ficha.innerText(), /Bizcocho esponjoso/);
    assert.equal(await empanada.getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator('.pasaporte button.sello[aria-expanded="true"]').count(), 1);

    // Escape la cierra y el foco vuelve al sello.
    await page.keyboard.press("Escape");
    assert.equal(await ficha.isVisible(), false);
    assert.equal(await page.locator('.pasaporte button.sello[aria-expanded="true"]').count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.especialidad), "bica");

    // Tocar el mismo sello dos veces la abre y la cierra.
    await empanada.click();
    await empanada.click();
    assert.equal(await ficha.isVisible(), false);
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("si la hoja trae especialidades sin id, el id se saca del nombre", async () => {
  const especialidades = [{ nombre: "Tarta de Santiago", descripcion: "Almendra." }, { nombre: "Filloas de crema", descripcion: "Finas." }];
  const { page, cerrar } = await abrirClub({ respuestas: { datos: { ...datosApi, especialidades } } });
  try {
    await page.waitForSelector("main[data-origen]", { state: "attached" });
    const ids = await page.locator(".pasaporte button.sello").evaluateAll((els) => els.map((e) => e.dataset.especialidad));
    assert.deepEqual(ids, ["tarta-santiago", "filloas-de-crema"]);
  } finally { await cerrar(); }
});

test("la franja dice si la tienda del QR está abierta, y el titular es el de la maqueta", async () => {
  const { page, cerrar } = await abrirClub({ url: "club.html?tienda=rosalia" });
  try {
    const franja = await page.locator(".franja").innerText();
    assert.match(franja, /Abierto · Rosalía hasta las 14:30/i);
    assert.match(await page.locator("main h1").innerText(), /8 especialidades\.\s+Un pasaporte\./);
    const cta = page.locator("main a.btn", { hasText: "Conseguir mi pasaporte gratis" });
    assert.equal(await cta.getAttribute("href"), "#alta");
    await cta.click();
    assert.equal(await page.evaluate(() => document.activeElement?.id), "s-nombre");
  } finally { await cerrar(); }
});

test("el sello de la tarjeta se estampa con movimiento normal y no se anima con movimiento reducido", async () => {
  for (const [reducedMotion, esperado] of [["no-preference", 1], ["reduce", 0]]) {
    const { page, cerrar } = await abrirClub({ reducedMotion });
    try {
      await rellenar(page);
      await enviarAlta(page);
      await tarjeta(page).waitFor();
      const n = await page.locator(".bienvenida__sello").evaluate((el) => el.getAnimations().length);
      assert.equal(n, esperado, `${reducedMotion}: ${n} animaciones`);
    } finally { await cerrar(); }
  }
});

test("alta completa en menos de 20 s escribiendo como una persona", async () => {
  const { page, cerrar } = await abrirClub({ url: "club.html?tienda=churruca" });
  try {
    const inicio = Date.now();
    await page.locator("main a.btn", { hasText: "Conseguir mi pasaporte gratis" }).click();
    await rellenar(page, { delay: 60 });
    await enviarAlta(page);
    await tarjeta(page).getByText("1874-0042").waitFor();
    const s = (Date.now() - inicio) / 1000;
    assert.ok(s < 20, `el alta ha tardado ${s.toFixed(1)} s`);
  } finally { await cerrar(); }
});

// Público mayor: nada por debajo de 13 px, lo informativo a 14 px o más y los táctiles de 48 px.
const INFORMATIVOS = [".franja", ".pasaporte__metas li", ".socio__garantia", ".ventaja__texto", ".ventaja__etiqueta", ".pasaporte .sello", ".pasaporte__cuenta", ".pasaporte__nota", ".pasaporte__ficha p", ".campo__error", ".campo__ayuda", ".opcion__dir", ".alta__legal", ".bienvenida__dato dt", ".bienvenida__dato dd", ".bienvenida__demo"];
const medir = (page, raices) => page.evaluate(({ informativos, raices }) => {
  const visible = (el) => {
    const b = el.getBoundingClientRect();
    return b.width > 1 && b.height > 1 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const nombre = (el) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} «${el.textContent.trim().slice(0, 30)}»`;
  const pequenos = [], flojos = [], chicos = [];
  let total = 0;
  for (const el of document.querySelectorAll(raices.map((r) => `${r} *`).join(","))) {
    const tieneTexto = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!tieneTexto || !visible(el)) continue;
    const px = parseFloat(getComputedStyle(el).fontSize);
    if (px < 13) pequenos.push(`${nombre(el)}: ${px}px`);
  }
  for (const el of document.querySelectorAll(informativos.join(","))) {
    if (!visible(el)) continue;
    total++;
    const px = parseFloat(getComputedStyle(el).fontSize);
    if (px < 14) flojos.push(`${nombre(el)}: ${px}px`);
  }
  for (const el of document.querySelectorAll(raices.map((r) => `${r} button, ${r} .btn, ${r} .opcion`).join(","))) {
    if (!visible(el)) continue;
    const b = el.getBoundingClientRect();
    if (b.height < 48 || b.width < 48) chicos.push(`${nombre(el)}: ${Math.round(b.width)}x${Math.round(b.height)}`);
  }
  return { pequenos, flojos, chicos, total };
}, { informativos: INFORMATIVOS, raices });

for (const ancho of [320, 390, 1440]) {
  test(`a ${ancho}px los textos miden 13/14 px o más y los táctiles 48 px (página y tarjeta)`, async () => {
    const { page, cerrar } = await abrirClub({ ancho, reducedMotion: "reduce", url: "club.html?tienda=rosalia" });
    try {
      await page.getByRole("button", { name: "Empanada" }).click();
      await enviarAlta(page); // para que aparezcan los errores
      const r = await medir(page, ["main", ".franja"]);
      assert.ok(r.total > 15, `faltan elementos informativos que comprobar (${r.total})`);
      assert.deepEqual(r.pequenos, [], `texto de menos de 13 px:\n${r.pequenos.join("\n")}`);
      assert.deepEqual(r.flojos, [], `texto informativo de menos de 14 px:\n${r.flojos.join("\n")}`);
      assert.deepEqual(r.chicos, [], `táctiles de menos de 48 px:\n${r.chicos.join("\n")}`);
      assert.equal(await sinScrollHorizontal(page), true);

      await rellenar(page);
      await enviarAlta(page);
      await tarjeta(page).waitFor();
      const t = await medir(page, ["dialog.bienvenida"]);
      assert.deepEqual(t.pequenos, [], `tarjeta, texto de menos de 13 px:\n${t.pequenos.join("\n")}`);
      assert.deepEqual(t.flojos, [], `tarjeta, texto informativo de menos de 14 px:\n${t.flojos.join("\n")}`);
      assert.deepEqual(t.chicos, [], `tarjeta, táctiles de menos de 48 px:\n${t.chicos.join("\n")}`);
      assert.equal(await sinScrollHorizontal(page), true);
    } finally { await cerrar(); }
  });
}

// ---------- Ronda de arreglos 1 ----------

test("el club explica los premios: 4 y 8 sellos, sorpresa del obrador, Familia 1874, sin cuotas", async () => {
  const { page, cerrar } = await abrirClub();
  try {
    const metas = await page.locator(".pasaporte .pasaporte__metas").innerText();
    assert.match(metas, /Con 4 sellos, regalo/);
    assert.match(metas, /Con 8, eres Maestro 1874/);
    // textContent: los lectores de pantalla leen «Sorpresa del obrador: el primer finde…».
    const main = (await page.locator("main").textContent()).replace(/\s+/g, " ");
    assert.match(main, /Sorpresa del obrador: el primer finde de cada mes, con compras desde 12 €, rasca y gana/);
    assert.match(main, /Familia 1874: pastel de cumpleaños, prioridad en Navidad y una mañana en el obrador/);
    assert.match(main, /Sin cuotas y sin aplicación/);
    // Los premios van antes del formulario.
    const orden = await page.evaluate(() => {
      const v = document.querySelector(".ventajas"), f = document.querySelector("#alta");
      return Boolean(v.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    assert.equal(orden, true);
  } finally { await cerrar(); }
});

test("un cumpleaños de hoy (hora de Madrid) vale aunque en UTC aún sea por la mañana; mañana no", async () => {
  const { page, llamadas, cerrar } = await abrirClub(); // 10:42 en Madrid, 09:42 UTC
  try {
    assert.equal(await page.locator("#s-cumple").getAttribute("max"), "2026-11-29");
    await rellenar(page);
    await page.locator("#s-cumple").fill("2026-11-30");
    await enviarAlta(page);
    await page.locator("#error-cumple").waitFor();
    assert.equal(socios(llamadas).length, 0);
    await page.locator("#s-cumple").fill("2026-11-29");
    await enviarAlta(page);
    await tarjeta(page).waitFor();
    assert.equal(socios(llamadas)[0].cumple, "2026-11-29");
  } finally { await cerrar(); }
});

test("pasada la medianoche en Madrid (23:30 UTC), «hoy» ya es el día siguiente", async () => {
  const { page, llamadas, cerrar } = await abrirClub({ hora: "2026-11-29T23:30:00Z" });
  try {
    assert.equal(await page.locator("#s-cumple").getAttribute("max"), "2026-11-30");
    await rellenar(page);
    await page.locator("#s-cumple").fill("2026-11-30");
    await enviarAlta(page);
    await tarjeta(page).waitFor();
    assert.equal(socios(llamadas)[0].cumple, "2026-11-30");
  } finally { await cerrar(); }
});
