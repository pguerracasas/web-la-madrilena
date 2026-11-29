// Pruebas comunes a todas las páginas: marco, accesibilidad básica y diseño adaptable.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { abrir, sinErrores, sinScrollHorizontal, terminar } from "./ayuda.mjs";

after(terminar);

const PAGINAS = ["index", "encargos", "club", "empresas", "privacidad", "condiciones", "pago-ok", "pago-cancelado", "404"];
const ANCHOS = [320, 390, 1440];
const SECCIONES = ["index.html", "encargos.html", "club.html", "empresas.html"];

for (const pagina of PAGINAS) {
  for (const ancho of ANCHOS) {
    test(`${pagina}.html a ${ancho}px: sin errores, sin scroll horizontal, cabecera completa y botones de 48 px`, async () => {
      const { page, cerrar } = await abrir(`${pagina}.html`, { ancho });
      try {
        await page.waitForSelector("header.cabecera");
        assert.deepEqual(sinErrores(page), []);
        assert.equal(await sinScrollHorizontal(page), true, "hay scroll horizontal");
        for (const href of SECCIONES) {
          assert.equal(await page.locator(`header.cabecera nav a[href="${href}"]`).count(), 1, `falta el enlace a ${href}`);
        }
        assert.equal(await page.locator("main#contenido h1").count(), 1, "falta el <main> con su título");
        const altos = await page.locator(".btn:visible").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
        assert.ok(altos.length > 0, "no hay ningún .btn visible");
        for (const h of altos) assert.ok(h >= 48, `un .btn mide ${h}px de alto`);
        const pie = page.locator("footer.pie");
        assert.equal(await pie.count(), 1);
        assert.ok(await pie.locator('a[href="privacidad.html"]').count() >= 1);
        assert.ok(await pie.locator('a[href="condiciones.html"]').count() >= 1);
      } finally {
        await cerrar();
      }
    });
  }
}

test("la sección activa lleva aria-current y solo ella", async () => {
  const { page, cerrar } = await abrir("club.html", { ancho: 1440 });
  try {
    const actuales = page.locator('header.cabecera [aria-current="page"]');
    assert.equal(await actuales.count(), 1);
    assert.equal(await actuales.getAttribute("href"), "club.html");
  } finally { await cerrar(); }
});

test("las páginas legales y la 404 no marcan ninguna sección", async () => {
  const { page, cerrar } = await abrir("privacidad.html", { ancho: 1440 });
  try {
    assert.equal(await page.locator('header.cabecera [aria-current="page"]').count(), 0);
  } finally { await cerrar(); }
});

test("en el escritorio la navegación se ve sin menú y los enlaces miden 48 px", async () => {
  const { page, cerrar } = await abrir("encargos.html", { ancho: 1440 });
  try {
    assert.equal(await page.locator("button.menu-boton").isVisible(), false);
    for (const href of SECCIONES) {
      const a = page.locator(`header.cabecera nav a[href="${href}"]`);
      assert.equal(await a.isVisible(), true, `${href} no se ve`);
      const caja = await a.boundingBox();
      assert.ok(caja.height >= 48, `${href} mide ${caja.height}px`);
    }
    const reservar = page.locator("header.cabecera a.btn", { hasText: "Reservar" });
    assert.equal(await reservar.getAttribute("href"), "encargos.html#carta");
    assert.equal(await reservar.isVisible(), true);
  } finally { await cerrar(); }
});

test("en el móvil el botón Menú abre y cierra el panel (teclado incluido)", async () => {
  const { page, cerrar } = await abrir("index.html", { ancho: 390 });
  try {
    const boton = page.locator("button.menu-boton");
    assert.equal(await boton.isVisible(), true);
    assert.match(await boton.innerText(), /Menú/);
    const caja = await boton.boundingBox();
    assert.ok(caja.height >= 48 && caja.width >= 48, `el botón mide ${caja.width}x${caja.height}`);
    assert.equal(await boton.getAttribute("aria-expanded"), "false");
    const panelId = await boton.getAttribute("aria-controls");
    assert.ok(panelId);
    const panel = page.locator(`#${panelId}`);
    assert.equal(await panel.isVisible(), false);
    assert.equal(await page.locator('header.cabecera a[href="club.html"]').isVisible(), false);
    assert.equal(await page.locator("header.cabecera a.btn", { hasText: "Reservar" }).isVisible(), true);

    await boton.click();
    assert.equal(await boton.getAttribute("aria-expanded"), "true");
    assert.equal(await panel.isVisible(), true);
    for (const href of SECCIONES) {
      const a = panel.locator(`a[href="${href}"]`);
      assert.equal(await a.isVisible(), true);
      assert.ok((await a.boundingBox()).height >= 48);
    }
    assert.equal(await page.evaluate((id) => document.getElementById(id).contains(document.activeElement), panelId), true,
      "el foco no ha entrado en el panel");
    assert.equal(await sinScrollHorizontal(page), true);

    await page.keyboard.press("Escape");
    assert.equal(await boton.getAttribute("aria-expanded"), "false");
    assert.equal(await panel.isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("menu-boton")), true,
      "el foco no vuelve al botón");
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("el pie tiene las dos tiendas con su mapa, WhatsApp, enlaces legales y el copyright", async () => {
  const { page, cerrar } = await abrir("empresas.html", { ancho: 390 });
  try {
    const pie = page.locator("footer.pie");
    const texto = await pie.innerText();
    assert.match(texto, /Churruca/);
    assert.match(texto, /Rosalía de Castro/);
    assert.match(texto, /Rúa Churruca, 5/);
    assert.match(texto, /© La Madrileña · Vigo desde 1874/);
    const mapas = pie.locator("a", { hasText: "Cómo llegar" });
    assert.equal(await mapas.count(), 2);
    for (const a of await mapas.all()) {
      assert.match(await a.getAttribute("href"), /^https:\/\/www\.google\.com\/maps\//);
      assert.ok((await a.boundingBox()).height >= 48);
    }
    assert.equal(await pie.locator('a[href="https://wa.me/34600000000"]').count(), 1);
  } finally { await cerrar(); }
});

test("el primer Tab lleva a «Saltar al contenido» y el foco se ve", async () => {
  const { page, cerrar } = await abrir("encargos.html", { ancho: 1440 });
  try {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const a = document.activeElement;
      const cs = getComputedStyle(a);
      return { texto: a.textContent.trim(), href: a.getAttribute("href"), ancho: cs.outlineWidth, estilo: cs.outlineStyle };
    });
    assert.equal(info.texto, "Saltar al contenido");
    assert.equal(info.href, "#contenido");
    assert.equal(info.ancho, "3px");
    assert.notEqual(info.estilo, "none");
  } finally { await cerrar(); }
});

test("texto base de 18 px e interlineado de 1,5 o más", async () => {
  const { page, cerrar } = await abrir("privacidad.html", { ancho: 390 });
  try {
    const { tam, linea } = await page.evaluate(() => {
      const cs = getComputedStyle(document.querySelector("main .prosa p:not(.aviso)"));
      return { tam: parseFloat(cs.fontSize), linea: parseFloat(cs.lineHeight) };
    });
    assert.ok(tam >= 18, `texto de ${tam}px`);
    assert.ok(linea / tam >= 1.5, `interlineado ${linea / tam}`);
  } finally { await cerrar(); }
});

test("los logos cargan y la cabecera transparente usa el logo blanco", async () => {
  const { page, cerrar } = await abrir("index.html", { ancho: 1440 });
  try {
    // La portada usa la cabecera transparente (logo blanco); al volver a montarla normal, logo rojo.
    // Solo se esperan las imágenes de la cabecera: las de más abajo son perezosas.
    const logo = page.locator("header.cabecera img").first();
    assert.match(await logo.getAttribute("src"), /logo-blanco\.png$/);
    assert.equal(await logo.getAttribute("alt"), "La Madrileña");
    await page.waitForFunction(() => [...document.querySelectorAll("header img")].every((i) => i.complete));
    assert.ok(await logo.evaluate((i) => i.naturalWidth > 0));
    await page.evaluate(async () => {
      const { montarMarco } = await import("/js/lib/dom.js");
      montarMarco("inicio");
    });
    assert.equal(await page.locator("header.cabecera.cabecera--transparente").count(), 0);
    assert.match(await page.locator("header.cabecera img").first().getAttribute("src"), /logo-rojo\.png$/);
    await page.evaluate(async () => {
      const { montarMarco } = await import("/js/lib/dom.js");
      montarMarco("inicio", { transparente: true });
    });
    assert.equal(await page.locator("header.cabecera").count(), 1, "montarMarco duplica la cabecera");
    assert.equal(await page.locator("footer.pie").count(), 1, "montarMarco duplica el pie");
    assert.equal(await page.locator("header.cabecera.cabecera--transparente").count(), 1);
    assert.match(await page.locator("header.cabecera img").first().getAttribute("src"), /logo-blanco\.png$/);
    await page.waitForFunction(() => [...document.querySelectorAll("header img")].every((i) => i.complete && i.naturalWidth > 0));
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("imagen() sirve el WebP generado y el hueco diseñado se ve con su nombre", async () => {
  const { page, cerrar } = await abrir("404.html", { ancho: 390 });
  try {
    await page.evaluate(async () => {
      const { imagen } = await import("/js/lib/dom.js");
      const main = document.querySelector("main");
      main.insertAdjacentHTML("beforeend", imagen({ src: "obrador", alt: "El obrador", prioridad: true }));
      main.insertAdjacentHTML("beforeend", imagen({ src: "", alt: "Cañitas" }));
    });
    const img = page.locator("main picture img");
    await page.waitForFunction(() => { const i = document.querySelector("main picture img"); return i.complete && i.naturalWidth > 0; });
    assert.match(await img.evaluate((i) => i.currentSrc), /images\/obrador-(480|960|1600)\.webp$/);
    const hueco = page.locator("main .hueco");
    assert.equal(await hueco.getAttribute("role"), "img");
    assert.equal(await hueco.getAttribute("aria-label"), "Cañitas");
    assert.match(await hueco.innerText(), /Cañitas/);
    const caja = await hueco.boundingBox();
    assert.ok(Math.abs(caja.height / caja.width - 5 / 4) < 0.02, "el hueco no respeta 4/5");
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("las apariciones y el sello se animan con movimiento normal", async () => {
  const { page, cerrar } = await abrir("404.html", { ancho: 390, reducedMotion: "no-preference" });
  try {
    const r = await page.evaluate(async () => {
      const { activarApariciones, estampar } = await import("/js/lib/dom.js");
      const main = document.querySelector("main");
      main.insertAdjacentHTML("beforeend", '<div style="height:3000px"></div><p class="aparece" id="lejos">Hola</p><span class="sello" id="s">Milhojas</span>');
      activarApariciones();
      await new Promise((r) => setTimeout(r, 100));
      const antes = getComputedStyle(document.getElementById("lejos")).opacity;
      const anim = estampar(document.getElementById("s"));
      const t = anim?.effect?.getTiming();
      return { antes, duracion: t?.duration, total: document.getElementById("s").getAnimations().length };
    });
    assert.equal(r.antes, "0");
    assert.equal(r.duracion, 300);
    assert.equal(r.total, 1);
    await page.locator("#lejos").scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.getElementById("lejos").classList.contains("visible"));
  } finally { await cerrar(); }
});

test("con prefers-reduced-motion no hay transiciones ni animaciones", async () => {
  const { page, cerrar } = await abrir("404.html", { ancho: 390, reducedMotion: "reduce" });
  try {
    const r = await page.evaluate(async () => {
      const { activarApariciones, estampar } = await import("/js/lib/dom.js");
      const main = document.querySelector("main");
      main.insertAdjacentHTML("beforeend", '<div style="height:3000px"></div><p class="aparece" id="lejos">Hola</p><span class="sello" id="s">Milhojas</span>');
      activarApariciones();
      const anim = estampar(document.getElementById("s"));
      const btn = document.querySelector(".btn");
      return {
        opacidad: getComputedStyle(document.getElementById("lejos")).opacity,
        anim,
        animaciones: document.getAnimations().length,
        transicion: getComputedStyle(btn).transitionDuration,
      };
    });
    assert.equal(r.opacidad, "1");
    assert.equal(r.anim, null);
    assert.equal(r.animaciones, 0);
    assert.match(r.transicion, /^0s(, 0s)*$/);
  } finally { await cerrar(); }
});

test("la flecha «Desliza →» da un empujón (dos como mucho) y no se mueve sin fin", async () => {
  const casos = [["index.html", ".vitrina__pista span"], ["encargos.html", ".escaparate__pista span"]];
  for (const [pagina, sel] of casos) {
    const { page, cerrar } = await abrir(pagina, { ancho: 390, reducedMotion: "no-preference" });
    try {
      const r = await page.locator(sel).first().evaluate((el) => {
        const e = getComputedStyle(el);
        return { nombre: e.animationName, veces: e.animationIterationCount };
      });
      assert.equal(r.nombre, "empujar", pagina);
      assert.notEqual(r.veces, "infinite", pagina);
      assert.ok(Number(r.veces) <= 2, `${pagina}: ${r.veces}`);
    } finally { await cerrar(); }
  }
});
