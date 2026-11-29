// Página: Club 1874 (maqueta C · el pasaporte).
// Es el destino del QR del mostrador: hay que poder darse de alta de pie, en unos 20 s,
// y enseñar la tarjeta de bienvenida a la dependienta. No se guarda ningún dato personal
// en el navegador: el formulario se vacía al cerrar la tarjeta.
import { CONFIG } from "../config.js";
import { esc, montarMarco, activarApariciones, estampar } from "../lib/dom.js";
import { cargarDatos, enviar } from "../lib/datos.js";
import { resumenTiendas, horaMadrid } from "../lib/horario.js";
import { normalizarMovil } from "../lib/pedido.js";
import { htmlSellos } from "../lib/pasaporte.js";

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const suave = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

const CAMPOS = ["nombre", "movil", "cp", "cumple", "rgpd"]; // en el orden del formulario
const TIMEOUT_MS = 8000;
const AVISO_ERROR = "No hemos podido completar el alta. Pídela en el mostrador, te ayudamos en un momento.";

const estado = { especialidades: [], enviando: false };

/** La tienda del QR (?tienda=churruca|rosalia). Cualquier otro valor se trata como vacío. */
export function tiendaDelQR(search = location.search) {
  const t = String(new URLSearchParams(search).get("tienda") ?? "").trim().toLowerCase();
  return CONFIG.tiendas.some((x) => x.id === t) ? t : "";
}

// ---------- Franja con el estado de las tiendas ----------

function pintarFranja(ahora = new Date()) {
  const caja = $(".franja__estado");
  if (!caja) return;
  const r = resumenTiendas(CONFIG.tiendas, ahora, tiendaDelQR());
  if (!r) { caja.textContent = ""; return; }
  const punto = `<span class="punto${r.abierto ? "" : " punto--cerrado"}" aria-hidden="true"></span>`;
  caja.innerHTML = `${punto}<span>${r.abierto ? "Abierto" : "Cerrado"} · ${esc(r.tienda.corto || r.tienda.nombre)}${r.detalle ? ` ${esc(r.detalle)}` : ""}</span>`;
}

// ---------- Pasaporte: sellos y ficha ----------

function pintarSellos(especialidades) {
  estado.especialidades = especialidades.slice(0, 8);
  cerrarFicha();
  $(".club__sellos").innerHTML = htmlSellos(estado.especialidades, { botones: true, ficha: "ficha-sello" });
}

function selloAbierto() {
  return $('.club__sellos .sello[aria-expanded="true"]');
}

function abrirFicha(boton) {
  const i = $$(".club__sellos .sello").indexOf(boton);
  const e = estado.especialidades[i];
  if (!e) return;
  $$('.club__sellos .sello[aria-expanded="true"]').forEach((b) => b.setAttribute("aria-expanded", "false"));
  boton.setAttribute("aria-expanded", "true");
  const ficha = $("#ficha-sello");
  $(".pasaporte__ficha-nombre", ficha).textContent = e.nombre ?? "";
  $(".pasaporte__ficha-texto", ficha).textContent = e.descripcion || "Pregúntanos en el mostrador: te lo contamos encantados.";
  ficha.hidden = false;
  // La ficha va debajo de los sellos: si queda fuera de la pantalla, se acerca sin saltos bruscos.
  ficha.scrollIntoView?.({ block: "nearest", behavior: suave() });
}

function cerrarFicha({ devolverFoco = false } = {}) {
  const abierto = selloAbierto();
  abierto?.setAttribute("aria-expanded", "false");
  const ficha = $("#ficha-sello");
  if (ficha) ficha.hidden = true;
  if (devolverFoco) abierto?.focus();
}

// ---------- Formulario ----------

function mensajeCampo(campo) {
  switch (campo) {
    case "nombre": return "Escribe tu nombre.";
    case "movil": return "Escribe un móvil de 9 cifras, por ejemplo 600 11 22 33.";
    case "cp": return "Escribe tu código postal: 5 cifras, por ejemplo 36201.";
    case "cumple": return "Revisa la fecha de tu cumpleaños, o déjala en blanco.";
    case "rgpd": return "Para hacerte socio tienes que aceptar la política de privacidad.";
    default: return "";
  }
}

const control = (campo) => $(`#form-socio [name="${campo}"]`);

function limpiarError(campo) {
  control(campo)?.removeAttribute("aria-invalid");
  const e = $(`#error-${campo}`);
  if (e) { e.textContent = ""; e.hidden = true; }
}

function avisar(texto, { foco = false } = {}) {
  const a = $(".alta__aviso");
  a.textContent = texto;
  a.hidden = !texto;
  if (texto && foco) a.focus();
}

/** Marca los campos con su mensaje y lleva el foco al primero. Devuelve cuántos ha marcado. */
function marcarErrores(campos) {
  const conocidos = CAMPOS.filter((c) => campos.includes(c));
  for (const c of conocidos) {
    control(c).setAttribute("aria-invalid", "true");
    const e = $(`#error-${c}`);
    e.textContent = mensajeCampo(c);
    e.hidden = false;
  }
  if (conocidos.length) control(conocidos[0]).focus();
  return conocidos.length;
}

/** Hoy en Madrid, "YYYY-MM-DD" (sea cual sea la zona del móvil). */
const hoyMadrid = () => horaMadrid(new Date()).iso;

/** Vacío, o una fecha real entre 1900 y hoy (en Madrid). */
function cumpleValido(v) {
  if (!v) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v && v >= "1900-01-01" && v <= hoyMadrid();
}

function leerFormulario(form) {
  const f = new FormData(form);
  const texto = (k) => String(f.get(k) ?? "").trim();
  const datos = {
    nombre: texto("nombre").replace(/\s+/g, " "),
    movil: normalizarMovil(texto("movil")),
    cp: texto("cp").replace(/\s+/g, ""),
    cumple: texto("cumple"),
    tienda: tiendaDelQR(),
    pasaporte: texto("pasaporte") === "movil" ? "movil" : "papel",
    rgpd: f.get("rgpd") ? "si" : "",
    comunicaciones: f.get("comunicaciones") ? "si" : "",
  };
  const errores = [];
  if (!datos.nombre) errores.push("nombre");
  if (!datos.movil) errores.push("movil");
  if (!/^\d{5}$/.test(datos.cp)) errores.push("cp");
  if (!cumpleValido(datos.cumple)) errores.push("cumple");
  if (datos.rgpd !== "si") errores.push("rgpd");
  return { datos, errores };
}

function ponerEnviando(si) {
  estado.enviando = si;
  const boton = $(".alta__enviar");
  boton.disabled = si;
  boton.textContent = si ? "Enviando…" : "Hacerme socio";
  $("#form-socio").setAttribute("aria-busy", String(si));
}

export async function darDeAlta(form = $("#form-socio")) {
  if (estado.enviando) return null;
  CAMPOS.forEach(limpiarError);
  avisar("");
  const { datos, errores } = leerFormulario(form);
  if (errores.length) { marcarErrores(errores); return null; }

  ponerEnviando(true);
  let r;
  try {
    r = await enviar(CONFIG.api, "socio", datos, { timeoutMs: TIMEOUT_MS });
  } catch {
    r = null;
  }
  ponerEnviando(false);

  if (r?.ok === true && r.duplicado) mostrarTarjeta({ tipo: "duplicado", datos });
  else if (r?.ok === true && r.demo) mostrarTarjeta({ tipo: "nuevo", datos, numero: "1874-DEMO", demo: true });
  else if (r?.ok === true) mostrarTarjeta({ tipo: "nuevo", datos, numero: typeof r.numero === "string" ? r.numero : "" });
  else if (r?.ok === false && r.error === "validacion" && Array.isArray(r.campos) && marcarErrores(r.campos)) { /* errores en sus campos */ }
  else avisar(AVISO_ERROR, { foco: true });
  return r;
}

// ---------- Tarjeta de bienvenida ----------

const fmtFecha = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric" });
const fmtHora = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "29/11/2026 · 10:42", siempre en la hora de Madrid. */
export function fechaHoraMadrid(fecha = new Date()) {
  return `${fmtFecha.format(fecha)} · ${fmtHora.format(fecha)}`;
}

/** El enlace de Wallet solo si es una URL https válida. */
function urlWallet() {
  const u = String(CONFIG.loopyUrl ?? "").trim();
  try {
    return new URL(u).protocol === "https:" ? u : "";
  } catch {
    return "";
  }
}

function mostrarTarjeta({ tipo, datos, numero = "", demo = false }) {
  const d = $("dialog.bienvenida");
  const nombre = datos.nombre.split(" ")[0];
  const nuevo = tipo === "nuevo";
  const wallet = nuevo && datos.pasaporte === "movil" ? urlWallet() : "";
  d.classList.toggle("bienvenida--duplicado", !nuevo);

  $(".bienvenida__titulo", d).textContent = nuevo
    ? `¡Bienvenido/a a la Familia 1874, ${nombre}!`
    : `Ya eres de la casa, ${nombre}.`;
  $(".bienvenida__sello", d).innerHTML = nuevo ? "Familia<br>1874" : "De la<br>casa";
  $(".bienvenida__datos", d).innerHTML = nuevo
    ? (numero ? `<div class="bienvenida__dato"><dt>Nº de socio</dt><dd class="bienvenida__numero">${esc(numero)}</dd></div>` : "")
      + `<div class="bienvenida__dato"><dt>Alta</dt><dd class="bienvenida__fecha">${esc(fechaHoraMadrid())}</dd></div>`
    : "";
  const canita = $(".bienvenida__canita", d);
  canita.textContent = nuevo ? "Enseña esta pantalla en el mostrador: tu cañita te espera." : "";
  canita.hidden = !nuevo;
  $(".bienvenida__texto", d).textContent = !nuevo
    ? "Este móvil ya está en el Club 1874. Enseña tu pasaporte en el mostrador y seguimos sellando."
    : datos.pasaporte === "papel"
      ? "Tu pasaporte en papel te lo damos ahora en el mostrador."
      : wallet
        ? "Guarda tu pasaporte en el móvil con el botón de aquí abajo."
        : "En el mostrador te ayudamos a guardar el pasaporte en tu móvil.";
  $(".bienvenida__demo", d).hidden = !demo;
  $(".bienvenida__wallet", d)?.remove();
  if (wallet) {
    $(".bienvenida__listo", d).insertAdjacentHTML("beforebegin",
      `<a class="btn bienvenida__wallet" href="${esc(wallet)}" target="_blank" rel="noopener">Guardar en mi Wallet<span class="visualmente-oculto"> (se abre en otra pestaña)</span></a>`);
  }

  if (!d.open) d.showModal();
  d.scrollTop = 0;
  $(".bienvenida__titulo", d).focus();
  estampar($(".bienvenida__sello", d));
}

function cerrarTarjeta() {
  const d = $("dialog.bienvenida");
  if (d.open) d.close();
  // Fuera datos personales de la pantalla: el siguiente cliente empieza de cero.
  $("#form-socio").reset();
  CAMPOS.forEach(limpiarError);
  avisar("");
  $(".bienvenida__titulo", d).textContent = "";
  $(".bienvenida__datos", d).innerHTML = "";
  window.scrollTo({ top: 0 });
  $("#titular").focus({ preventScroll: true });
}

// ---------- Arranque ----------

function conectar() {
  $(".club__sellos").addEventListener("click", (e) => {
    const b = e.target.closest("button.sello");
    if (!b) return;
    if (b.getAttribute("aria-expanded") === "true") cerrarFicha();
    else abrirFicha(b);
  });
  $(".pasaporte__ficha-cerrar").addEventListener("click", () => cerrarFicha({ devolverFoco: true }));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && selloAbierto() && !$("dialog.bienvenida").open) cerrarFicha({ devolverFoco: true });
  });

  // El botón de la portada lleva al formulario y deja el cursor en el nombre.
  $(".socio__cta a").addEventListener("click", (e) => {
    e.preventDefault();
    const nombre = $("#s-nombre");
    $("#alta").scrollIntoView({ behavior: suave(), block: "start" });
    nombre.focus({ preventScroll: true });
  });

  const form = $("#form-socio");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    darDeAlta(form);
  });
  form.addEventListener("input", (e) => {
    if (CAMPOS.includes(e.target.name)) limpiarError(e.target.name);
  });
  form.addEventListener("change", (e) => {
    if (CAMPOS.includes(e.target.name)) limpiarError(e.target.name);
  });

  const d = $("dialog.bienvenida");
  $(".bienvenida__listo", d).addEventListener("click", cerrarTarjeta);
  d.addEventListener("cancel", (e) => { e.preventDefault(); cerrarTarjeta(); });
}

function iniciar() {
  montarMarco("club");
  // La franja roja va arriba del todo, encima de la cabecera (como en la maqueta).
  $(".saltar").after($(".franja"));
  pintarFranja();
  $("#s-cumple").max = hoyMadrid();
  pintarSellos(CONFIG.respaldo.especialidades);
  conectar();
  activarApariciones();

  cargarDatos({ api: CONFIG.api, respaldo: CONFIG.respaldo })
    .catch(() => null)
    .then((d) => {
      if (d?.especialidades?.length) pintarSellos(d.especialidades);
      $("main").dataset.origen = d?.origen ?? "respaldo";
    });

  // La franja y el tope del cumpleaños cambian con la hora de Madrid.
  setInterval(() => { pintarFranja(); $("#s-cumple").max = hoyMadrid(); }, 60000);
}

if (typeof document !== "undefined" && document.querySelector("#form-socio")) iniciar();
