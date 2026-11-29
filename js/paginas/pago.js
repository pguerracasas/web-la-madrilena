// Páginas de vuelta de Stripe: pago-ok.html y pago-cancelado.html (según <main data-pago>).
// pago-ok pregunta a la API si el pago ha llegado (hasta 3 veces, cada 2 s) y ofrece WhatsApp con el pedido.
import { CONFIG } from "../config.js";
import { montarMarco, estampar, eur, htmlImportes } from "../lib/dom.js";
import { consultar } from "../lib/datos.js";
import { leerPago, resolverPagoOk, sesionValida, codigoValido, mensajeSinDatos } from "../lib/pago.js";

const $ = (sel, el = document) => el.querySelector(sel);
const INTENTOS = 3;
const PAUSA_MS = 2000;

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const urlWhatsApp = (mensaje) => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(mensaje)}`;

function almacen(tipo) {
  try { return globalThis[tipo]; } catch { return undefined; }
}

/** Devuelve la respuesta con `pagado:true` o la última que hubo (null si ninguna). */
async function verificar(sessionId) {
  let ultima = null;
  for (let i = 0; i < INTENTOS; i++) {
    if (i) await espera(PAUSA_MS);
    try {
      ultima = await consultar(CONFIG.api, { accion: "verificar", session_id: sessionId }, { timeoutMs: 5000 });
    } catch {
      ultima = null; // timeout o red: se vuelve a intentar
    }
    if (ultima?.ok === true && ultima.pagado === true) return ultima;
    if (ultima?.demo || (ultima?.ok === false && ultima.error === "no_encontrado")) break; // no va a cambiar
  }
  return ultima;
}

/** Vacía la bandeja solo si es la de este encargo (en este dispositivo). */
function vaciarBandejaDe(codigo) {
  const local = almacen("localStorage");
  try {
    const b = JSON.parse(local?.getItem("lm-bandeja") ?? "null");
    if (b?.codigo === codigo) local.removeItem("lm-bandeja");
  } catch { /* sin almacenamiento o bandeja rota: no se toca */ }
}

function pintarOk(r, sesionOk) {
  const tarjeta = $(".pago");
  tarjeta.dataset.estado = r.estado;
  $(".pago__etiqueta").textContent = r.codigo ? `Encargo ${r.codigo}` : "Tu encargo";
  const wa = $(".pago__wa");
  wa.href = urlWhatsApp(r.mensaje);
  wa.hidden = false;
  const otra = $(".pago__otra");
  const sello = $(".pago__sello");

  const paso = $(".pago__paso");
  if (r.estado === "pagado") {
    // Lo cobrado (señal o total) viene del servidor: de verificar o de lo guardado al ir a Stripe.
    $(".pago__titulo").textContent = !r.importe ? "Pago recibido" : r.entero ? "Encargo pagado" : "Señal pagada";
    const cobro = r.importe ? ` ${r.entero ? "Pagado con tarjeta" : "Señal pagada"}: ${eur(r.importe)}.` : "";
    $(".pago__texto").innerHTML = htmlImportes(`Hemos recibido tu pago.${cobro}`);
    paso.hidden = false;
    wa.textContent = "Enviar el encargo por WhatsApp";
    otra.hidden = true;
    sello.hidden = false;
    estampar(sello);
    if (r.limpiarBandeja) vaciarBandejaDe(r.codigo);
  } else {
    $(".pago__titulo").textContent = "Estamos comprobando tu pago";
    $(".pago__texto").textContent = "Aún no nos ha llegado la confirmación. Si ya te han cobrado, no te preocupes: lo revisamos nosotros. "
      + "Envíanos el encargo por WhatsApp; irá marcado como pago pendiente y te lo confirmamos.";
    wa.textContent = "Enviar por WhatsApp (pago pendiente)";
    paso.hidden = true;
    otra.hidden = !sesionOk;
    sello.hidden = true;
  }
  $(".pago__titulo").focus({ preventScroll: true });
}

async function comprobar(sessionId) {
  const guardado = leerPago(almacen("sessionStorage"));
  const sesionOk = sesionValida(sessionId);
  if (!sesionOk) {
    pintarOk(resolverPagoOk({ guardado, verificado: null }), false);
    return;
  }
  const otra = $(".pago__otra");
  otra.disabled = true;
  const verificado = await verificar(sessionId);
  otra.disabled = false;
  pintarOk(resolverPagoOk({ guardado, verificado }), true);
}

function iniciarOk() {
  const sessionId = new URLSearchParams(location.search).get("session_id") ?? "";
  $(".pago__otra").addEventListener("click", () => {
    const t = $(".pago");
    t.dataset.estado = "comprobando";
    $(".pago__titulo").textContent = "Comprobando tu pago…";
    $(".pago__texto").textContent = "Un momento: estamos preguntando a Stripe si el pago ha llegado.";
    comprobar(sessionId);
  });
  comprobar(sessionId);
}

function iniciarCancelado() {
  const q = new URLSearchParams(location.search).get("codigo");
  const codigo = codigoValido(q) ? q : leerPago(almacen("sessionStorage"))?.codigo ?? "";
  if (codigo) $(".pago__etiqueta").textContent = `Pago sin terminar · ${codigo}`;
  $(".pago__wa").href = urlWhatsApp(mensajeSinDatos(codigo, "cancelado"));
}

function iniciar() {
  montarMarco("");
  const tipo = $("main")?.dataset.pago;
  if (tipo === "ok") iniciarOk();
  else if (tipo === "cancelado") iniciarCancelado();
}

if (typeof document !== "undefined" && document.querySelector("main[data-pago]")) iniciar();
