// Señal y pago con tarjeta (Stripe): textos, importes y lo que se guarda para la vuelta de Stripe.
// Módulo puro, sin DOM. El servidor es quien decide y cobra; aquí solo se explica y se recuerda.
import { eur, round2, mensajeWhatsApp } from "./pedido.js";

/** Stripe no cobra menos de 0,50 €: el servidor cobra max(importe, 0,50 €). */
export const MINIMO_COBRO = 0.5;
export const CLAVE_PAGO = "lm-pago";
const VIDA_MS = 6 * 3600 * 1000; // la sesión de Stripe caduca a las 2 h; con margen
const MAX_MENSAJE = 4000;

const numero = (v, def) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").trim().replace(",", "."));
  return String(v ?? "").trim() !== "" && Number.isFinite(n) && n >= 0 ? n : def;
};
export const pctSenal = (ajustes) => numero(ajustes?.senal_pct, 30);
export const minimoSenal = (ajustes) => numero(ajustes?.senal_minimo, 30);

/** 30 → "30 €"; 45.5 → "45,50 €". */
const eurRedondo = (n) => (Number.isInteger(n) ? `${n} €` : eur(n));
/** 30 → "30 %"; 12.5 → "12,5 %". */
const pctTexto = (n) => `${String(round2(n)).replace(".", ",")} %`;

/** Lo que se cobra de verdad: el importe redondeado a céntimos, con el mínimo de Stripe. */
export function importeCobro(importe) {
  const n = Number(importe);
  return round2(Math.max(Number.isFinite(n) ? n : 0, MINIMO_COBRO));
}

/** "a", "a y b", "a, b y c". */
function enumerar(partes) {
  if (partes.length < 2) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
}

/** Los motivos de evaluarSenal dichos en lenguaje claro, para "… porque <esto>". */
export function textoMotivos(motivos, ajustes) {
  const T = {
    personalizado: "lleva un producto personalizado",
    importe: `cuesta ${eurRedondo(minimoSenal(ajustes))} o más`,
    fecha_fuerte: "es para una fecha de mucha demanda",
    pago_previo: "la última vez no se pudo recoger un encargo",
  };
  return enumerar((Array.isArray(motivos) ? motivos : []).map((m) => T[m]).filter(Boolean));
}

/** "Este encargo necesita una señal de 9,00 € (el 30 %) porque …." */
export function textoSenal(senal, ajustes) {
  const cobro = importeCobro(senal?.importe);
  const subido = cobro > round2(Number(senal?.importe) || 0);
  const porque = textoMotivos(senal?.motivos, ajustes);
  return `Este encargo necesita una señal de ${eur(cobro)} (el ${pctTexto(pctSenal(ajustes))}`
    + `${subido ? `, mínimo ${eur(MINIMO_COBRO)}` : ""})${porque ? ` porque ${porque}` : ""}.`;
}

/** "El resto, 27,30 €, lo pagas al recoger." (vacío si no queda nada). */
export function textoResto(total, senal) {
  const resto = round2((Number(total) || 0) - importeCobro(senal?.importe));
  return resto > 0 ? `El resto, ${eur(resto)}, lo pagas al recoger.` : "";
}

/** "senal" (obligatoria), "entero" (eligió pagar ahora) o "whatsapp" (paga al recoger). */
export function modoPago(senal, eleccion) {
  if (senal?.obligatoria) return "senal";
  return eleccion === "ahora" ? "entero" : "whatsapp";
}

const ETIQUETAS = { whatsapp: "Reservar por WhatsApp", senal: "Pagar señal y reservar", entero: "Pagar y reservar" };
export const etiquetaBoton = (modo) => ETIQUETAS[modo] ?? ETIQUETAS.whatsapp;

export function ayudaBoton(modo) {
  return modo === "senal" || modo === "entero"
    ? "Te llevamos a la página de pago seguro (Stripe). Después envías el pedido por WhatsApp."
    : "Se abrirá WhatsApp con tu pedido ya escrito: solo tienes que darle a enviar.";
}

export const textoPagarAhora = (total) => `Pagar ahora con tarjeta (${eur(importeCobro(total))})`;

/**
 * El cobro que dice el servidor (`cobro: {importe, tipo}`, con tipo "senal" o "total"), o null si no vale.
 * Lo cobrado lo decide siempre el servidor: la web no lo deduce de lo que se eligió.
 */
export function cobroValido(c) {
  const importe = Number(c?.importe);
  return c && typeof c === "object" && (c.tipo === "senal" || c.tipo === "total") && Number.isFinite(importe) && importe > 0
    ? { importe: round2(importe), tipo: c.tipo } : null;
}

/** "Señal pagada: 9,00 €" o "Pagado con tarjeta: 27,55 €" (con `pagado = false`, lo pendiente). */
export function textoCobro(cobro, pagado = true) {
  const c = cobroValido(cobro);
  if (!c) return "";
  const que = c.tipo === "total" ? (pagado ? "Pagado con tarjeta" : "Pago con tarjeta pendiente") : (pagado ? "Señal pagada" : "Señal pendiente");
  return `${que}: ${eur(c.importe)}`;
}

/**
 * Lo que se guarda en sessionStorage antes de ir a Stripe.
 * `datos` es el pedido para mensajeWhatsApp con el total del servidor; `cobro`, lo que cobra el servidor.
 * Los dos mensajes dicen el importe cobrado: "Señal pagada: X €" o "Pagado con tarjeta: X €" (o pendiente).
 */
export function crearPago(datos, { cobro, ahora = Date.now() } = {}) {
  const c = cobroValido(cobro) ?? { importe: importeCobro(cobro?.importe), tipo: cobro?.tipo === "total" ? "total" : "senal" };
  const entero = c.tipo === "total";
  const importe = importeCobro(c.importe);
  const mensaje = (pagada) => (entero
    ? mensajeWhatsApp({ ...datos, senal: { obligatoria: false }, pagoTotal: { pagado: pagada, importe } })
    : mensajeWhatsApp({ ...datos, senal: { obligatoria: true, importe, pagada } }));
  return { codigo: datos.codigo, entero, importe, mensaje: mensaje(true), mensajePendiente: mensaje(false), t: ahora };
}

export function guardarPago(storage, pago) {
  try {
    storage.setItem(CLAVE_PAGO, JSON.stringify(pago));
    return true;
  } catch {
    return false; // modo privado o sin almacenamiento: pago-ok usará un mensaje genérico
  }
}

export const codigoValido = (c) => typeof c === "string" && /^R-\d{4}$/.test(c);
export const sesionValida = (id) => typeof id === "string" && /^cs_[A-Za-z0-9_]{1,250}$/.test(id);

const textoValido = (m) => typeof m === "string" && m.length > 0 && m.length <= MAX_MENSAJE;

/** Lee lm-pago; null si falta, está roto, es de otro formato o tiene más de 6 h. */
export function leerPago(storage, ahora = Date.now()) {
  let p;
  try { p = JSON.parse(storage?.getItem(CLAVE_PAGO) ?? "null"); } catch { return null; }
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  if (!codigoValido(p.codigo) || !textoValido(p.mensaje) || !textoValido(p.mensajePendiente)) return null;
  if (typeof p.t !== "number" || !Number.isFinite(p.t) || ahora - p.t > VIDA_MS || p.t - ahora > 60000) return null;
  const importe = typeof p.importe === "number" && Number.isFinite(p.importe) && p.importe > 0 ? p.importe : null;
  return { codigo: p.codigo, entero: p.entero === true, importe, mensaje: p.mensaje, mensajePendiente: p.mensajePendiente, t: p.t };
}

/** Mensaje de WhatsApp cuando no hay pedido guardado (otro dispositivo, almacenamiento borrado). */
export function mensajeSinDatos(codigo, estado, cobro = null) {
  const mio = codigoValido(codigo) ? `mi encargo ${codigo}` : "un encargo";
  const cuanto = textoCobro(cobro);
  if (estado === "pagado") return `Hola. He pagado con tarjeta en la web ${mio}${cuanto ? ` (${cuanto})` : ""}. ¿Me lo confirmáis?`;
  if (estado === "cancelado") return `Hola. Estaba pagando en la web ${mio} y no he terminado el pago. ¿Me ayudáis?`;
  return `Hola. He pagado con tarjeta en la web ${mio}, pero la página aún está comprobando el pago. ¿Me lo confirmáis?`;
}

/**
 * Qué enseñar en pago-ok a partir de lo guardado y de la respuesta de `verificar`.
 * Lo pagado solo se da por bueno para lo guardado si el servidor devuelve un código válido y es el mismo:
 * entonces se usa el mensaje guardado y se vacía la bandeja. Si no está pagado, basta lo guardado
 * (su mensaje dice "pendiente", que nunca promete de más). Lo cobrado (señal o total, e importe) sale del
 * `cobro` de verificar si lo trae; si no, de lo guardado al ir a Stripe (que también vino del servidor).
 */
export function resolverPagoOk({ guardado = null, verificado = null } = {}) {
  const pagado = verificado?.ok === true && verificado.pagado === true;
  const codigoServidor = codigoValido(verificado?.codigo) ? verificado.codigo : "";
  const codigo = codigoServidor || guardado?.codigo || "";
  const coincide = !!guardado && (pagado
    ? codigoServidor !== "" && guardado.codigo === codigoServidor
    : guardado.codigo === codigo);
  const estado = pagado ? "pagado" : "pendiente";
  const cobro = pagado && codigoServidor ? cobroValido(verificado.cobro) : null;
  let mensaje;
  if (coincide) mensaje = pagado ? guardado.mensaje : guardado.mensajePendiente;
  else mensaje = mensajeSinDatos(codigo, estado, cobro);
  return {
    estado,
    codigo,
    mensaje,
    entero: cobro ? cobro.tipo === "total" : coincide ? guardado.entero : false,
    importe: cobro ? cobro.importe : coincide ? guardado.importe : null,
    limpiarBandeja: pagado && coincide,
  };
}
