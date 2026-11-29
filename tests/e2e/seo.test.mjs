// Buscadores, redes sociales, accesibilidad de las imágenes, limpieza del prototipo y claves secretas.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { abrir, sinErrores, terminar } from "./ayuda.mjs";
import { CONFIG } from "../../js/config.js";

after(terminar);

const RAIZ = fileURLToPath(new URL("../../", import.meta.url));
const PAGINAS = ["index", "encargos", "club", "empresas", "privacidad", "condiciones", "pago-ok", "pago-cancelado", "404"];
const SIN_INDEXAR = new Set(["pago-ok", "pago-cancelado", "404"]);

const html = (p) => readFileSync(join(RAIZ, `${p}.html`), "utf8");
const cabeza = (p) => html(p).split("</head>")[0];

/** Atributos de cada etiqueta <nombre …> de un trozo de HTML. */
function etiquetas(texto, nombre) {
  const re = new RegExp(`<${nombre}\\b([^>]*)>`, "gi");
  return [...texto.matchAll(re)].map((m) => Object.fromEntries(
    [...m[1].matchAll(/([a-z:-]+)\s*=\s*"([^"]*)"/gi)].map((a) => [a[1].toLowerCase(), a[2]])));
}
const meta = (p, clave, valor) => etiquetas(cabeza(p), "meta").find((m) => m[clave] === valor)?.content;

test("cada página tiene un <title> único y una meta description", () => {
  const titulos = new Map();
  for (const p of PAGINAS) {
    const t = /<title>([^<]+)<\/title>/.exec(cabeza(p))?.[1]?.trim();
    assert.ok(t, `${p}: falta el <title>`);
    assert.match(t, /La Madrileña/, `${p}: el título no lleva la marca`);
    assert.ok(!titulos.has(t), `${p}: título repetido con ${titulos.get(t)}`);
    titulos.set(t, p);
    const d = meta(p, "name", "description");
    assert.ok(d && d.length >= 30, `${p}: falta la meta description o es muy corta`);
  }
});

test("cada página tiene Open Graph, Twitter, icono y color del navegador", () => {
  for (const p of PAGINAS) {
    assert.ok(meta(p, "property", "og:title"), `${p}: falta og:title`);
    assert.ok(meta(p, "property", "og:description"), `${p}: falta og:description`);
    assert.equal(meta(p, "property", "og:type"), "website", `${p}: og:type`);
    assert.equal(meta(p, "property", "og:locale"), "es_ES", `${p}: og:locale`);
    assert.equal(meta(p, "property", "og:site_name"), CONFIG.marca, `${p}: og:site_name`);
    const img = meta(p, "property", "og:image");
    assert.ok(img, `${p}: falta og:image`);
    assert.ok(existsSync(join(RAIZ, img)), `${p}: no existe ${img}`);
    assert.equal(meta(p, "name", "twitter:card"), "summary_large_image", `${p}: twitter:card`);
    assert.match(meta(p, "name", "theme-color") ?? "", /^#[0-9a-f]{6}$/i, `${p}: theme-color`);
    const icono = etiquetas(cabeza(p), "link").find((l) => l.rel === "icon");
    assert.equal(icono?.href, "images/icono.svg", `${p}: icono`);
  }
});

test("en la versión de prueba ninguna página sale en los buscadores; al lanzar, solo pago-ok, pago-cancelado y la 404", async () => {
  const { CONFIG } = await import("../../js/config.js");
  for (const p of PAGINAS) {
    const robots = meta(p, "name", "robots");
    if (CONFIG.pruebas || SIN_INDEXAR.has(p)) assert.equal(robots, "noindex", `${p}: falta noindex`);
    else assert.equal(robots, undefined, `${p}: no debería llevar robots (quita el noindex de la versión de prueba)`);
  }
});

test("robots.txt aparta las maquetas y cada maqueta pide no salir en los buscadores", () => {
  const robots = readFileSync(join(RAIZ, "robots.txt"), "utf8");
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Disallow: \/mockups\/$/m);
  const maquetas = readdirSync(join(RAIZ, "mockups")).filter((f) => f.endsWith(".html"));
  assert.ok(maquetas.length >= 3);
  for (const f of maquetas) {
    const head = readFileSync(join(RAIZ, "mockups", f), "utf8").split("</head>")[0];
    assert.equal(etiquetas(head, "meta").find((m) => m.name === "robots")?.content, "noindex", f);
  }
});

// ---------- JSON-LD de la panadería ----------

function jsonLd() {
  const bloques = [...html("index").matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(bloques.length, 1, "index.html debe tener un JSON-LD");
  return JSON.parse(bloques[0][1]);
}

const DIAS_SCHEMA = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Monday 08:00-14:30" por cada tramo, ordenados. */
const tramosConfig = (horario) => Object.entries(horario)
  .flatMap(([dia, tramos]) => tramos.map(([a, c]) => `${DIAS_SCHEMA[dia]} ${a}-${c}`)).sort();
const tramosLd = (spec) => (spec ?? []).flatMap((s) => {
  assert.equal(s["@type"], "OpeningHoursSpecification");
  return [].concat(s.dayOfWeek).map((d) => `${String(d).replace("https://schema.org/", "")} ${s.opens}-${s.closes}`);
}).sort();

test("index.html tiene un JSON-LD Bakery válido, con las dos tiendas y la fundación", () => {
  const ld = jsonLd();
  assert.equal(ld["@context"], "https://schema.org");
  assert.equal(ld["@type"], "Bakery");
  assert.equal(ld.name, CONFIG.marca);
  assert.equal(ld.foundingDate, "1874");
  const tiendas = [ld, ...(ld.department ?? [])];
  assert.equal(tiendas.length, CONFIG.tiendas.length);
  for (const t of tiendas) {
    assert.equal(t["@type"], "Bakery");
    assert.equal(t.address?.["@type"], "PostalAddress");
    assert.equal(t.address.addressLocality, "Vigo");
    assert.equal(t.address.addressRegion, "Pontevedra");
    assert.equal(t.address.addressCountry, "ES");
  }
  const calles = tiendas.map((t) => t.address.streetAddress).sort();
  assert.deepEqual(calles, CONFIG.tiendas.map((t) => t.direccion.split(" · ")[0]).sort());
});

test("el horario del JSON-LD es el mismo que el de CONFIG.tiendas (no se desfasan)", () => {
  const ld = jsonLd();
  const tiendas = [ld, ...(ld.department ?? [])];
  for (const t of CONFIG.tiendas) {
    const calle = t.direccion.split(" · ")[0];
    const nodo = tiendas.find((n) => n.address?.streetAddress === calle);
    assert.ok(nodo, `no hay nodo para ${calle}`);
    assert.deepEqual(tramosLd(nodo.openingHoursSpecification), tramosConfig(t.horario),
      `${t.nombre}: el horario de index.html no coincide con js/config.js; cambia los dos a la vez`);
  }
});

// ---------- Limpieza del prototipo ----------

/** Archivos del repositorio, sin .git, node_modules ni .superpowers. */
function archivos(dir = RAIZ) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if ([".git", "node_modules", ".superpowers"].includes(e.name)) return [];
    const ruta = join(dir, e.name);
    return e.isDirectory() ? archivos(ruta) : [ruta];
  });
}
const rel = (r) => relative(RAIZ, r).split(sep).join("/");
const BINARIOS = /\.(png|jpe?g|webp|gif|ico|pdf|woff2?|ttf)$/i;

test("el prototipo viejo (js/app.js y css/styles.css) ya no existe ni se carga", () => {
  assert.equal(existsSync(join(RAIZ, "js/app.js")), false);
  assert.equal(existsSync(join(RAIZ, "css/styles.css")), false);
  for (const p of PAGINAS) {
    assert.doesNotMatch(html(p), /app\.js|styles\.css/, `${p}.html carga el prototipo`);
  }
  for (const r of archivos(join(RAIZ, "js")).concat(archivos(join(RAIZ, "css")))) {
    assert.doesNotMatch(readFileSync(r, "utf8"), /app\.js|styles\.css/, `${rel(r)} cita el prototipo`);
  }
});

test("no hay ninguna clave secreta de Stripe en el repositorio", () => {
  const clave = /\b[sr]k_(live|test)_[A-Za-z0-9]{10,}/;
  const encontradas = [];
  for (const r of archivos()) {
    if (BINARIOS.test(r) || statSync(r).size > 5_000_000) continue;
    const texto = readFileSync(r, "utf8");
    if (clave.test(texto)) encontradas.push(rel(r));
  }
  assert.deepEqual(encontradas, []);
});

// ---------- Textos legales ----------

test("privacidad cita a Stripe, el móvil de los encargos y las notas de empresa, y sigue marcada como borrador", () => {
  const t = html("privacidad");
  assert.match(t, /BORRADOR/);
  assert.match(t, /PENDIENTE/);
  assert.match(t, /Stripe/);
  assert.match(t, /Rúa Churruca, 3/);
  assert.match(t, /móvil[^<]*recordatorio/i);
  assert.match(t, /notas/i);
});

test("condiciones y el manual del despacho dicen lo mismo sobre devoluciones", () => {
  const condiciones = html("condiciones");
  const manual = readFileSync(join(RAIZ, "docs/manual-despacho.md"), "utf8");
  for (const [nombre, texto] of [["condiciones.html", condiciones], ["manual", manual]]) {
    assert.match(texto, /48 horas o más[^.]*(devolv|devuelv)[^.]*señal/i, `${nombre}: con 48 h o más se devuelve la señal`);
    assert.match(texto, /no se recoge[^.]*señal[^.]*no[^.]*devuelve/i, `${nombre}: si no se recoge, la señal no se devuelve`);
    assert.match(texto, /menos de 48 horas[^.]*pendiente[^.]*de confirmar con la gerencia/i, `${nombre}: menos de 48 h, pendiente`);
    assert.match(texto, /entero[^.]*no lo recoge[^.]*pendiente[^.]*de confirmar con la gerencia/i, `${nombre}: pagado entero y no recogido, pendiente`);
  }
  assert.doesNotMatch(condiciones, /PENDIENTE<\/b> de decidir/);
});

// ---------- En el navegador ----------

for (const p of PAGINAS) {
  test(`${p}.html: todas las <img> tienen alt`, async () => {
    const { page, cerrar } = await abrir(`${p}.html`);
    try {
      await page.waitForSelector("header.cabecera");
      await page.waitForLoadState("networkidle");
      const sinAlt = await page.locator("img").evaluateAll((els) => els.filter((e) => !e.hasAttribute("alt")).map((e) => e.outerHTML));
      assert.deepEqual(sinAlt, []);
      assert.deepEqual(sinErrores(page), []);
    } finally { await cerrar(); }
  });
}

/** Sirve el repositorio como si fuera https://<host>/<prefijo>…, y la 404 para lo que no exista. */
async function abrirComo404(origen, prefijo, ruta) {
  const r = await abrir("404.html");
  const { contexto } = r;
  await contexto.route((url) => url.origin === origen, async (route) => {
    const camino = new URL(route.request().url()).pathname;
    const local = camino.startsWith(prefijo) ? camino.slice(prefijo.length) : null;
    const archivo = local && join(RAIZ, local);
    if (archivo && existsSync(archivo) && statSync(archivo).isFile()) {
      return route.fulfill({ status: 200, path: archivo });
    }
    return route.fulfill({ status: 404, contentType: "text/html; charset=utf-8", body: html("404") });
  });
  // La propia 404 llega con estado 404 (como en GitHub Pages); cualquier otro fallo es un recurso mal enlazado.
  r.fallos = [];
  r.page.on("response", (res) => { if (res.status() >= 400 && res.url() !== `${origen}${ruta}`) r.fallos.push(res.url()); });
  await r.page.goto(`${origen}${ruta}`, { waitUntil: "load" });
  return r;
}

for (const [nombre, origen, prefijo, ruta] of [
  ["dominio propio", "https://www.lamadrilena.test", "/", "/una/ruta/que/no/existe"],
  ["GitHub Pages de proyecto", "https://usuario.github.io", "/web-la-madrilena/", "/web-la-madrilena/una/ruta/vieja.html"],
]) {
  test(`la 404 carga estilos, cabecera y enlaces bien en un ${nombre}`, async () => {
    const { page, cerrar, fallos } = await abrirComo404(origen, prefijo, ruta);
    try {
      await page.waitForSelector("header.cabecera");
      const fondo = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      assert.notEqual(fondo, "rgba(0, 0, 0, 0)", "no se ha cargado base.css");
      const inicio = await page.locator("main a", { hasText: "Volver al inicio" }).evaluate((a) => a.href);
      assert.equal(inicio, `${origen}${prefijo}index.html`);
      assert.deepEqual(fallos, []);
      assert.deepEqual(sinErrores(page).filter((e) => !/status of 404/.test(e)), []);
    } finally { await cerrar(); }
  });
}

test("la 404 sin JavaScript ofrece un enlace al inicio", () => {
  const t = html("404");
  assert.doesNotMatch(t, /<base href="\/">/);
  assert.match(t, /<noscript>[\s\S]*<a [^>]*href="\/"[\s\S]*<\/noscript>/);
});
