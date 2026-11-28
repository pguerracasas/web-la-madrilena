// Reglas del pedido: total, señal, plazos y mensaje. Módulo puro, sin DOM.
import { horaMadrid } from "./horario.js";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];
const ABREV = { dom: 0, lun: 1, mar: 2, mie: 3, mié: 3, jue: 4, vie: 5, sab: 6, sáb: 6 };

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
  if (total >= ajustes.senal_minimo) motivos.push("importe");
  if ((ajustes.fechas_fuertes ?? []).includes(fecha)) motivos.push("fecha_fuerte");
  if (pagoPrevio) motivos.push("pago_previo");
  return { obligatoria: motivos.length > 0, motivos, importe: round2(total * ajustes.senal_pct / 100) };
}

export function fechaMinima(ahora, ajustes) {
  const horas = ajustes?.temporada ? 72 : 48;
  return horaMadrid(new Date(ahora.getTime() + horas * 3600 * 1000)).iso;
}

function parseDiaHora(s) {
  const [d, hm] = String(s).trim().toLowerCase().split(/\s+/);
  const dia = ABREV[d];
  const [h, m] = hm.split(":").map(Number);
  if (dia === undefined || Number.isNaN(h) || Number.isNaN(m)) throw new Error(`Formato de carta no válido: ${s}`);
  return { dia, h, m, min: dia * 1440 + h * 60 + m, hora: `${h}:${String(m).padStart(2, "0")}` };
}

export function ventanaCarta(ahora, ajustes) {
  const ap = parseDiaHora(ajustes.apertura_carta);
  const ci = parseDiaHora(ajustes.cierre_carta);
  const t = horaMadrid(ahora);
  const now = t.diaSemana * 1440 + t.h * 60 + t.min;
  const abierta = ap.min <= ci.min
    ? now >= ap.min && now < ci.min
    : now >= ap.min || now < ci.min;
  return abierta
    ? { abierta, texto: `Reservas hasta el ${DIAS[ci.dia]} a las ${ci.hora}` }
    : { abierta, texto: `La próxima carta, el ${DIAS[ap.dia]} a las ${ap.hora}` };
}

export function codigoPedido(rand = Math.random) {
  const n = Math.min(9999, Math.floor(rand() * 10000));
  return `R-${String(n).padStart(4, "0")}`;
}

function fechaLarga(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  const dow = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  return `${DIAS[dow]}, ${d} de ${MESES[m - 1]}`;
}

function cantidadTexto(l) {
  if (l.unidad === "kg") return `${String(l.cantidad).replace(".", ",")} kg`;
  return `${l.cantidad} ${l.unidad}`;
}

export function mensajeWhatsApp(p) {
  const out = [`Hola, soy ${p.nombre}. Este es mi pedido ${p.codigo}:`, ""];
  for (const l of p.lineas) out.push(`• ${cantidadTexto(l)} ${l.nombre}`);
  out.push("", `Tienda: ${p.tienda}`, `Recogida: ${fechaLarga(p.fecha)}`, `Nombre: ${p.nombre}`);
  if (p.notas) out.push(`Notas: ${p.notas}`);
  out.push(`Total: ${eur(p.total)}`);
  if (p.senal?.obligatoria) {
    out.push(`${p.senal.pagada ? "Señal pagada" : "Señal pendiente"}: ${eur(p.senal.importe)}`);
  }
  out.push("", "Te lo guardamos hasta las 13:00 del día de recogida; después sale a la vitrina.");
  return out.join("\n");
}
