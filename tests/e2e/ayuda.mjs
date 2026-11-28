// Banco de pruebas en el navegador: servidor estático + Playwright preinstalado.
// Sin dependencias npm: Playwright se carga con createRequire (NODE_PATH global).
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");

const RAIZ = fileURLToPath(new URL("../../", import.meta.url));
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
};

let servidor = null; // Promise<string> con la URL base
let srvHttp = null;
let navegador = null; // Promise<Browser>

function arrancarServidor() {
  servidor ??= new Promise((resolve, reject) => {
    const srv = createServer(async (req, res) => {
      try {
        let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname);
        if (ruta.endsWith("/")) ruta += "index.html";
        const archivo = normalize(join(RAIZ, ruta));
        if (!archivo.startsWith(RAIZ.endsWith(sep) ? RAIZ : RAIZ + sep)) throw new Error("fuera");
        const info = await stat(archivo);
        if (!info.isFile()) throw new Error("no es archivo");
        const cuerpo = await readFile(archivo);
        res.writeHead(200, {
          "Content-Type": MIME[extname(archivo).toLowerCase()] ?? "application/octet-stream",
          "Cache-Control": "no-store",
        });
        res.end(cuerpo);
      } catch {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("no encontrado");
      }
    });
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${srv.address().port}/`));
    srvHttp = srv;
  });
  return servidor;
}

function lanzarNavegador() {
  navegador ??= chromium.launch();
  return navegador;
}

const errores = new WeakMap();

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };

/**
 * Abre una página del repositorio en un contexto limpio.
 * respuestas: { [accion]: objeto | (datos, request) => objeto } — por defecto {ok:true, demo:true}.
 * hora: instante fijo (ISO o Date) para Date.now() y new Date(); se instala antes de navegar.
 */
export async function abrir(pagina, {
  ancho = 390, alto = 844, api = "https://api.test/exec", respuestas = {}, reducedMotion, hora,
} = {}) {
  const [base, browser] = await Promise.all([arrancarServidor(), lanzarNavegador()]);
  const contexto = await browser.newContext({
    viewport: { width: ancho, height: alto },
    deviceScaleFactor: 1,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    ...(reducedMotion ? { reducedMotion } : {}),
  });
  await contexto.addInitScript((valor) => { window.__API__ = valor; }, api);

  // Fuentes de Google: respuestas vacías para que las pruebas no dependan de la red.
  await contexto.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
    route.fulfill({ status: 200, body: "", contentType: route.request().url().includes("googleapis") ? "text/css" : "font/woff2" }));

  const llamadas = [];
  if (api) {
    await contexto.route((url) => url.href.startsWith(api), async (route) => {
      const req = route.request();
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
      const url = new URL(req.url());
      let datos = Object.fromEntries(url.searchParams);
      if (req.method() === "POST") {
        try { datos = { ...datos, ...JSON.parse(req.postData() || "{}") }; } catch { /* cuerpo no JSON */ }
      }
      llamadas.push(datos);
      const r = respuestas[datos.accion];
      const cuerpo = typeof r === "function" ? await r(datos, req) : (r ?? { ok: true, demo: true });
      return route.fulfill({ status: 200, headers: CORS, contentType: "application/json", body: JSON.stringify(cuerpo) });
    });
  }

  const page = await contexto.newPage();
  page.setDefaultTimeout(5000);
  if (hora) await page.clock.setFixedTime(new Date(hora));
  const lista = [];
  errores.set(page, lista);
  page.on("console", (m) => { if (m.type() === "error") lista.push(m.text()); });
  page.on("pageerror", (e) => lista.push(String(e?.message ?? e)));

  const destino = /^https?:/.test(pagina) ? pagina : new URL(pagina, base).href;
  await page.goto(destino, { waitUntil: "load" });

  return { page, browser, contexto, llamadas, base, cerrar: () => contexto.close() };
}

/** Errores de consola y excepciones de la página desde que se creó. */
export function sinErrores(page) {
  return errores.get(page) ?? [];
}

/** true si la página no tiene scroll horizontal. */
export function sinScrollHorizontal(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
}

/** Cierra el navegador y el servidor (llamar en `after`). */
export async function terminar() {
  if (navegador) { const b = await navegador; navegador = null; await b.close(); }
  if (srvHttp) { const s = srvHttp; srvHttp = null; servidor = null; await new Promise((r) => s.close(r)); }
}
