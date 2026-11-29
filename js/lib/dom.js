// Utilidades de interfaz comunes a todas las páginas: escape, marco (cabecera y pie),
// apariciones al hacer scroll, sello y fotos adaptables. Sin efectos al importarse.
import { CONFIG } from "../config.js";

export { eur } from "./pedido.js";

const ENTIDADES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escapa texto y no deja que un importe se parta entre líneas ("10,50" arriba y "€" abajo). */
export function htmlImportes(texto) {
  return esc(texto).replace(/(\d[\d.]*,\d{2}) €/g, '<span class="importe">$1 €</span>');
}

/** Escapa texto para meterlo en HTML (contenido o atributos). */
export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ENTIDADES[c]);
}

const SECCIONES = [
  { id: "inicio", href: "index.html", texto: "Inicio" },
  { id: "encargos", href: "encargos.html", texto: "Encargos" },
  { id: "club", href: "club.html", texto: "Club 1874" },
  { id: "empresas", href: "empresas.html", texto: "Empresas" },
];

const menosMovimiento = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function htmlCabecera(actual, transparente) {
  const logo = transparente ? "images/logo-blanco.png" : "images/logo-rojo.png";
  const enlaces = SECCIONES.map((s) => `
        <li><a class="nav__enlace" href="${s.href}"${s.id === actual ? ' aria-current="page"' : ""}>${esc(s.texto)}</a></li>`).join("");
  return `
  <div class="cabecera__barra contenedor">
    <a class="cabecera__logo" href="index.html" aria-label="${esc(CONFIG.marca)}, ir al inicio">
      <img src="${logo}" alt="${esc(CONFIG.marca)}" width="978" height="403">
    </a>
    <nav class="nav" id="menu-principal" aria-label="Principal">
      <ul class="nav__lista">${enlaces}
      </ul>
      <p class="nav__pie mono">Vigo · desde 1874</p>
    </nav>
    <div class="cabecera__acciones">
      <a class="btn btn--cabecera" href="encargos.html#carta">Reservar</a>
      <button class="menu-boton" type="button" aria-expanded="false" aria-controls="menu-principal">
        <span class="menu-boton__icono" aria-hidden="true"></span><span>Menú</span>
      </button>
    </div>
  </div>`;
}

function htmlPie() {
  const tiendas = CONFIG.tiendas.map((t) => `
      <div class="pie__tienda">
        <p class="mono">Tienda</p>
        <p class="pie__nombre">${esc(t.nombre)}</p>
        <p class="pie__direccion">${esc(t.direccion)}</p>
        <a class="pie__enlace" href="${esc(t.mapa)}" target="_blank" rel="noopener">Cómo llegar<span class="visualmente-oculto"> a ${esc(t.nombre)} (se abre en otra pestaña)</span></a>
      </div>`).join("");
  return `
  <div class="pie__interior contenedor">
    <div class="pie__marca">
      <img src="images/logo-blanco.png" alt="${esc(CONFIG.marca)}" width="978" height="403" loading="lazy">
      <p class="pie__lema">El dulce de <i>los domingos</i>, desde 1874.</p>
      <a class="btn btn--wa" href="https://wa.me/${esc(CONFIG.whatsapp)}" target="_blank" rel="noopener">Escríbenos por WhatsApp</a>
    </div>
    <div class="pie__tiendas">${tiendas}
    </div>
  </div>
  <div class="pie__legal contenedor">
    <p>© ${esc(CONFIG.marca)} · Vigo desde 1874</p>
    <ul>
      <li><a class="pie__enlace" href="privacidad.html">Privacidad</a></li>
      <li><a class="pie__enlace" href="condiciones.html">Condiciones de venta</a></li>
    </ul>
  </div>`;
}

let oyentes = null; // AbortController de los oyentes globales del marco montado

function conectarMenu(cabecera) {
  oyentes?.abort();
  oyentes = new AbortController();
  const { signal } = oyentes;
  const boton = cabecera.querySelector(".menu-boton");
  const panel = cabecera.querySelector(".nav");
  const movil = typeof matchMedia === "function" ? matchMedia("(max-width: 760px)") : null;

  const logo = cabecera.querySelector(".cabecera__logo img");
  const transparente = cabecera.classList.contains("cabecera--transparente");
  // Sobre la foto el logo es blanco; con el panel (claro) abierto pasa a rojo.
  const ponerLogo = (abierto) => {
    if (transparente) logo.src = abierto ? "images/logo-rojo.png" : "images/logo-blanco.png";
  };

  const cerrar = (devolverFoco) => {
    if (boton.getAttribute("aria-expanded") !== "true") return;
    boton.setAttribute("aria-expanded", "false");
    cabecera.classList.remove("cabecera--abierta");
    ponerLogo(false);
    if (devolverFoco) boton.focus();
  };
  const abrir = () => {
    boton.setAttribute("aria-expanded", "true");
    cabecera.classList.add("cabecera--abierta");
    ponerLogo(true);
    panel.querySelector("a")?.focus();
  };

  boton.addEventListener("click", () => {
    if (boton.getAttribute("aria-expanded") === "true") cerrar(true);
    else abrir();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") cerrar(true);
  }, { signal });
  panel.addEventListener("click", (e) => {
    if (e.target.closest("a")) cerrar(false);
  });
  document.addEventListener("click", (e) => {
    if (!cabecera.contains(e.target)) cerrar(false);
  }, { signal });
  movil?.addEventListener?.("change", (e) => { if (!e.matches) cerrar(false); }, { signal });
}

/**
 * Pinta el marco común: enlace para saltar, cabecera y pie.
 * Se puede llamar más de una vez: sustituye el marco anterior.
 * @param {"inicio"|"encargos"|"club"|"empresas"|""} paginaActual
 * @param {{transparente?: boolean}} opciones  transparente: cabecera sobre una foto, con el logo blanco.
 */
export function montarMarco(paginaActual = "", { transparente = false } = {}) {
  const body = document.body;
  const main = document.querySelector("main");
  if (main && !main.id) main.id = "contenido";

  if (!document.querySelector(".saltar")) {
    body.insertAdjacentHTML("afterbegin", '<a class="saltar" href="#contenido">Saltar al contenido</a>');
  }

  document.querySelector(".franja-pruebas")?.remove();
  if (CONFIG.pruebas) {
    document.querySelector(".saltar").insertAdjacentHTML("afterend",
      '<div class="franja-pruebas" role="note">Versión de prueba · Aún no se guarda ningún encargo</div>');
    const franja = document.querySelector(".franja-pruebas");
    const medir = () => document.documentElement.style.setProperty("--alto-franja", `${franja.offsetHeight}px`);
    medir();
    if (typeof ResizeObserver === "function") new ResizeObserver(medir).observe(franja);
  }

  document.querySelector("header.cabecera")?.remove();
  const cabecera = document.createElement("header");
  cabecera.className = `cabecera${transparente ? " cabecera--transparente" : ""}`;
  cabecera.innerHTML = htmlCabecera(paginaActual, transparente);
  (document.querySelector(".franja-pruebas") || document.querySelector(".saltar")).after(cabecera);
  conectarMenu(cabecera);

  document.querySelector("footer.pie")?.remove();
  const pie = document.createElement("footer");
  pie.className = "pie";
  pie.innerHTML = htmlPie();
  body.append(pie);
  // Los scripts de módulo van al final del body: el pie queda antes de ellos.
  const primerScript = [...body.children].find((el) => el.tagName === "SCRIPT");
  if (primerScript) body.insertBefore(pie, primerScript);

  return { cabecera, pie };
}

/**
 * Hace aparecer con suavidad los elementos `.aparece` al entrar en pantalla.
 * No hace nada si se pide menos movimiento o si el navegador no tiene IntersectionObserver.
 */
export function activarApariciones(raiz = document) {
  if (menosMovimiento() || typeof IntersectionObserver !== "function") return;
  document.documentElement.classList.add("con-apariciones");
  const obs = new IntersectionObserver((entradas) => {
    for (const e of entradas) {
      if (!e.isIntersecting) continue;
      e.target.classList.add("visible");
      obs.unobserve(e.target);
    }
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  raiz.querySelectorAll(".aparece:not(.visible)").forEach((el) => obs.observe(el));
  return obs;
}

/**
 * Animación del sello que se estampa: escala de 1,4 a 1 y gira hasta −8° en 300 ms.
 * Devuelve la Animation, o null si se pide menos movimiento.
 */
export function estampar(el) {
  if (!el || menosMovimiento() || typeof el.animate !== "function") return null;
  return el.animate([
    { transform: "scale(1.4) rotate(0deg)", opacity: 0 },
    { transform: "scale(1) rotate(-8deg)", opacity: 1 },
  ], { duration: 300, easing: "cubic-bezier(.2,.9,.3,1.25)", fill: "backwards" });
}

const SIZES = "(max-width: 760px) 100vw, 50vw";

/**
 * Lo que se escribe en la columna `foto` (hoja o config.js) → el `src` que entiende imagen().
 * - vacío → "" (hueco diseñado);
 * - enlace http(s) → tal cual;
 * - cualquier otra cosa es un archivo de images/productos/: "milhojas", "milhojas.jpg"
 *   o "productos/milhojas" dan "productos/milhojas".
 */
export function rutaFoto(foto) {
  const f = String(foto ?? "").trim();
  if (!f) return "";
  if (/^https?:\/\//i.test(f)) return f;
  const nombre = f.replace(/^.*[\\/]/, "").replace(/\.(jpe?g|png|webp)$/i, "");
  return nombre ? `productos/${nombre}` : "";
}

/**
 * Foto adaptable.
 * - src = nombre base ("obrador", "productos/milhojas") → <picture> con WebP 480/960/1600 y JPG de respaldo.
 * - src = URL que empieza por http → <img> directo.
 * - src vacío → hueco diseñado con el texto de `alt`.
 */
export function imagen({ src = "", alt = "", clase = "", ratio = "4/5", prioridad = false, sizes = SIZES } = {}) {
  const estilo = `aspect-ratio: ${esc(ratio)}`;
  const clases = (base) => esc(clase ? `${base} ${clase}` : base);
  const carga = prioridad ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
  const ruta = String(src ?? "").trim();

  if (!ruta) {
    return `<div class="${clases("hueco")}" role="img" aria-label="${esc(alt)}" style="${estilo}"><span aria-hidden="true">${esc(alt)}</span></div>`;
  }
  if (/^https?:\/\//i.test(ruta)) {
    return `<div class="${clases("foto")}" style="${estilo}"><img src="${esc(ruta)}" alt="${esc(alt)}" ${carga} decoding="async"></div>`;
  }
  const base = `images/${ruta}`;
  const srcset = [480, 960, 1600].map((w) => `${base}-${w}.webp ${w}w`).join(", ");
  return `<div class="${clases("foto")}" style="${estilo}"><picture>`
    + `<source type="image/webp" srcset="${esc(srcset)}" sizes="${esc(sizes)}">`
    + `<img src="${esc(base)}.jpg" alt="${esc(alt)}" ${carga} decoding="async">`
    + `</picture></div>`;
}
