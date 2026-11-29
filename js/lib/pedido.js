// Reglas del pedido: total, señal, plazos y mensaje. Módulo puro, sin DOM.
import { horaMadrid } from "./horario.js";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function eur(n) {
  return n.toLocaleString("es-ES", { style: "currency", currency: "EUR" }).replace(/[  ]/g, " ");
}

export function normalizarMovil(s) {
  let d = String(s ?? "").replace(/\D/g, "");
  if (d.startsWith("0034")) d = d.slice(4);
  else if (d.length === 11 && d.startsWith("34")) d = d.slice(2);
  return /^\d{9}$/.test(d) ? d : "";
}

export function calcularTotal(lineas, catalogo) {
  const porId = new Map(catalogo.map((p) => [p.id, p]));
  let total = 0;
  for (const l of lineas) {
    const p = porId.get(l.id);
    if (p) total += p.precio * l.cantidad;
  }
  return round2(total);
}

export function evaluarSenal({ lineas, fecha, movil }, catalogo, ajustes, pagoPrevio) {
  const porId = new Map(catalogo.map((p) => [p.id, p]));
  const total = calcularTotal(lineas, catalogo);
  const motivos = [];
  if (lineas.some((l) => porId.get(l.id)?.personalizado)) motivos.push("personalizado");
  if (total >= numero(ajustes.senal_minimo, 30)) motivos.push("importe");
  if (listaFechas(ajustes.fechas_fuertes).includes(fecha)) motivos.push("fecha_fuerte");
  if (pagoPrevio) motivos.push("pago_previo");
  return { obligatoria: motivos.length > 0, motivos, importe: round2(total * numero(ajustes.senal_pct, 30) / 100) };
}

/** Antelación mínima de un encargo, en horas: 48, o 72 si `temporada` está marcada. */
export function horasAntelacion(ajustes) {
  return esVerdadero(ajustes?.temporada) ? 72 : 48;
}

export function fechaMinima(ahora, ajustes) {
  return horaMadrid(new Date(ahora.getTime() + horasAntelacion(ajustes) * 3600 * 1000)).iso;
}

const quitaAcentos = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const NOMBRES = { dom: 0, lun: 1, mar: 2, mie: 3, jue: 4, vie: 5, sab: 6 };

function parseDiaHora(s, porDefecto) {
  const m = quitaAcentos(String(s ?? "").trim().toLowerCase())
    .match(/^([a-z]+)\.?\s+(\d{1,2})(?::(\d{2}))?$/);
  if (m) {
    const dia = NOMBRES[m[1].slice(0, 3)];
    const h = +m[2], mi = m[3] === undefined ? 0 : +m[3];
    const nombreOk = m[1].length === 3 || DIAS.some((d) => quitaAcentos(d) === m[1]);
    if (nombreOk && dia !== undefined && h <= 23 && mi <= 59) {
      return { dia, h, m: mi, min: dia * 1440 + h * 60 + mi, hora: `${h}:${String(mi).padStart(2, "0")}` };
    }
  }
  return porDefecto ? parseDiaHora(porDefecto) : null;
}

const numero = (v, def) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").trim().replace(",", "."));
  return String(v ?? "").trim() !== "" && Number.isFinite(n) && n >= 0 ? n : def;
};
const esVerdadero = (v) => v === true || ["si", "sí", "true", "1", "x"].includes(String(v ?? "").trim().toLowerCase());
const listaFechas = (v) => (Array.isArray(v) ? v : String(v ?? "").split(","))
  .map((x) => String(x).trim()).filter(Boolean);

export function ventanaCarta(ahora, ajustes) {
  const ap = parseDiaHora(ajustes?.apertura_carta, "jue 12:00");
  const ci = parseDiaHora(ajustes?.cierre_carta, "vie 20:00");
  const t = horaMadrid(ahora);
  const now = t.diaSemana * 1440 + t.h * 60 + t.min;
  const abierta = ap.min <= ci.min
    ? now >= ap.min && now < ci.min
    : now >= ap.min || now < ci.min;
  return abierta
    ? { abierta, texto: `Reservas hasta el ${DIAS[ci.dia]} a las ${ci.hora}` }
    : { abierta, texto: `La próxima carta, el ${DIAS[ap.dia]} a las ${ap.hora}` };
}

/** "2027-01-09" + 1 → "2027-01-10" (fechas de calendario, sin horas). */
export function sumarDias(iso, n) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

/**
 * El sábado y el domingo (AAAA-MM-DD, Madrid) que siguen a la apertura de carta más reciente:
 * los únicos días en que las unidades de la pieza de la semana tienen tope. Paridad con findePieza_ (Logica.gs).
 */
export function findePieza(ahora, ajustes) {
  const ap = parseDiaHora(ajustes?.apertura_carta, "jue 12:00");
  const t = horaMadrid(ahora);
  const now = t.diaSemana * 1440 + t.h * 60 + t.min;
  let atras = (t.diaSemana - ap.dia + 7) % 7;
  if (atras === 0 && now < ap.min) atras = 7;
  const sabado = sumarDias(sumarDias(t.iso, -atras), (6 - ap.dia + 7) % 7);
  return [sabado, sumarDias(sabado, 1)];
}

export function codigoPedido(rand = Math.random) {
  const n = Math.min(9999, Math.floor(rand() * 10000));
  return `R-${String(n).padStart(4, "0")}`;
}

/** "2027-01-10" → "domingo, 10 de enero". */
export function fechaLarga(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  const dow = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  return `${DIAS[dow]}, ${d} de ${MESES[m - 1]}`;
}

function cantidadTexto(l) {
  if (l.unidad === "kg") return `${String(l.cantidad).replace(".", ",")} kg`;
  return `${l.cantidad} ${l.unidad}`;
}

/**
 * Mensaje del pedido. Con `noRegistrado`, avisa de que la hoja no lo confirmó.
 * `p.pagoTotal = {pagado, importe}` sustituye la línea de la señal cuando se paga el total con tarjeta.
 */
export function mensajeWhatsApp(p, { noRegistrado = false } = {}) {
  const out = [`Hola, soy ${p.nombre}. Este es mi pedido ${p.codigo}${noRegistrado ? " (no registrado en la web)" : ""}:`, ""];
  for (const l of p.lineas) out.push(`• ${cantidadTexto(l)} ${l.nombre}`);
  out.push("", `Tienda: ${p.tienda}`, `Recogida: ${fechaLarga(p.fecha)}`, `Nombre: ${p.nombre}`);
  if (p.notas) out.push(`Notas: ${p.notas}`);
  out.push(`Total: ${eur(p.total)}`);
  if (p.pagoTotal) {
    // Pago del total con tarjeta (sin señal obligatoria): se dice lo pagado o lo pendiente.
    out.push(`${p.pagoTotal.pagado ? "Pagado con tarjeta" : "Pago con tarjeta pendiente"}: ${eur(p.pagoTotal.importe)}`);
  } else if (p.senal?.obligatoria) {
    out.push(`${p.senal.pagada ? "Señal pagada" : "Señal pendiente"}: ${eur(p.senal.importe)}`);
  }
  out.push("", "Te lo guardamos hasta las 13:00 del día de recogida; después sale a la vitrina.");
  return out.join("\n");
}
