// Página: Empresas (Desayunos 1874).
// La compradora es la administración de una oficina: quiere ver el precio por persona, saber que llega
// antes de las 9:00 y que todo va en una factura al mes. No se guarda ningún dato en el navegador.
import { CONFIG } from "../config.js";
import { esc, eur, htmlImportes, montarMarco, activarApariciones, estampar, imagen, rutaFoto } from "../lib/dom.js";
import { cargarDatos, enviar } from "../lib/datos.js";
import { fechaMinima, fechaLarga, horasAntelacion, round2 } from "../lib/pedido.js";

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const D = CONFIG.desayunos;
const MINIMO = Number(D.minimoPersonas) || 8;
const MAXIMO = 200;
const TIMEOUT_MS = 8000;
const AVISO_ERROR = "No hemos podido enviar la solicitud. Escríbenos por WhatsApp y te atendemos.";
const CAMPOS = ["fecha", "empresa", "cif", "direccion", "contacto", "telefono", "email", "rgpd"]; // en el orden del formulario

const estado = { ajustes: CONFIG.respaldo.ajustes, enviando: false };

// ---------- Reglas (puras) ----------

/** Fijo o móvil español: 9 cifras que empiezan por 6, 7, 8 o 9, sin +34/0034, espacios ni guiones. "" si no vale. */
export function normalizarTelefono(s) {
  let d = String(s ?? "").replace(/[\s.\-()]/g, "");
  if (d.startsWith("+34")) d = d.slice(3);
  else if (d.startsWith("0034")) d = d.slice(4);
  else if (d.length === 11 && d.startsWith("34")) d = d.slice(2);
  return /^[6-9]\d{8}$/.test(d) ? d : "";
}

/** CIF/NIF en mayúsculas y sin separadores. */
export const limpiarCif = (s) => String(s ?? "").toUpperCase().replace(/[\s.\-]/g, "");
/** Formato básico: 9 caracteres, letra o cifra, 7 cifras, letra o cifra (CIF, NIF o NIE). */
export const cifValido = (c) => /^[A-Z0-9]\d{7}[A-Z0-9]$/.test(c);

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** Día de la semana (0 = domingo) de "YYYY-MM-DD", sin depender de la zona del dispositivo. */
export function diaSemana(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}
const fechaReal = (iso) => ISO.test(iso) && new Date(`${iso}T12:00:00Z`).toISOString().slice(0, 10) === iso;

/** Personas entre el mínimo y 200. Devuelve el número y, si se ha corregido, el aviso. */
export function ajustarPersonas(valor) {
  const n = Math.round(Number(String(valor ?? "").trim() || NaN));
  if (!Number.isFinite(n) || n < MINIMO) return { n: MINIMO, nota: `Mínimo ${MINIMO} personas` };
  if (n > MAXIMO) return { n: MAXIMO, nota: `Máximo ${MAXIMO} personas` };
  return { n, nota: "" };
}

/** "Desayunos 1874, formato Reunión, 12 personas, un día: el miércoles, 2 de diciembre; con bandeja de prueba. Contacto: …" */
export function mensajeWhatsApp(d, codigo = "") {
  // Semanal: el día de la semana ya se sabe (viernes), así que va la fecha sola: "cada viernes desde el 4 de diciembre".
  const cuando = d.frecuencia === "semanal"
    ? `cada viernes desde el ${fechaLarga(d.fecha).replace(/^[^,]+, /, "")}`
    : `un día: el ${fechaLarga(d.fecha)}`;
  const notas = d.notas ? ` Notas: ${d.notas.replace(/[.\s]+$/, "")}.` : "";
  return `Hola, somos ${d.empresa}. Solicitud${codigo ? ` ${codigo}` : ""}: Desayunos 1874, formato ${d.formato}, `
    + `${d.personas} personas, ${cuando}${d.prueba === "si" ? "; con bandeja de prueba" : ""}. Contacto: ${d.contacto}.${notas}`;
}

const urlWhatsApp = (mensaje) => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(mensaje)}`;

// ---------- Formatos y calculadora ----------

function pintarFormatos() {
  $(".formatos__lista").innerHTML = D.formatos.map((f, i) => `
    <label class="formato">
      <span class="formato__foto" aria-hidden="true">${imagen({ src: rutaFoto(f.foto), alt: f.nombre, ratio: "4/3", sizes: "(max-width: 760px) 30vw, 20vw" })}</span>
      <span class="formato__cuerpo">
        <span class="formato__cabeza">
          <input type="radio" name="formato" value="${esc(f.id)}"${i === 0 ? " checked" : ""}>
          <span class="formato__nombre">${esc(f.nombre)}</span>
        </span>
        <span class="formato__precio"><span class="importe">${esc(eur(Number(f.precio)))}</span> / persona</span>
        <span class="formato__incluye">${esc(f.incluye)}</span>
      </span>
    </label>`).join("");
}

const formatoElegido = () => {
  const id = $('#form-empresa [name="formato"]:checked')?.value;
  return D.formatos.find((f) => f.id === id) ?? D.formatos[0];
};
const semanal = () => $('#form-empresa [name="frecuencia"]:checked')?.value === "semanal";

function calcular() {
  const f = formatoElegido();
  const { n } = ajustarPersonas($("#e-personas").value);
  const total = round2(Number(f.precio) * n);
  return { f, n, total };
}

function pintarCalculo() {
  const { f, n, total } = calcular();
  $(".pedido__formato").textContent = f.nombre;
  const linea = `${n} personas × ${eur(Number(f.precio))} = ${eur(total)}`;
  const mes = semanal() ? `Unos ${eur(round2(total * 4))} al mes, en una sola factura.` : "";
  $(".calculo").innerHTML = `<span class="calculo__linea">${htmlImportes(linea)}</span>`
    + (mes ? `<span class="calculo__mes">${htmlImportes(mes)}</span>` : "");
}

function corregirPersonas() {
  const campo = $("#e-personas");
  const { n, nota } = ajustarPersonas(campo.value);
  campo.value = String(n);
  if (nota) $(".personas__nota").textContent = nota; // si no hay corrección, la nota se queda (se borra al escribir)
  pintarCalculo();
}

function pasoPersonas(paso) {
  const campo = $("#e-personas");
  const actual = ajustarPersonas(campo.value).n;
  const { n, nota } = ajustarPersonas(actual + paso);
  // Al llegar al tope se avisa aunque el número ya fuera válido.
  const tope = (paso < 0 && actual === MINIMO) ? `Mínimo ${MINIMO} personas` : (paso > 0 && actual === MAXIMO) ? `Máximo ${MAXIMO} personas` : nota;
  campo.value = String(n);
  $(".personas__nota").textContent = tope;
  pintarCalculo();
}

// ---------- Fecha ----------

const minimoFecha = () => fechaMinima(new Date(), estado.ajustes);

function pintarFecha() {
  const min = minimoFecha();
  const campo = $("#e-fecha");
  campo.min = min;
  $('label[for="e-fecha"]').textContent = semanal() ? "Primer día" : "Día";
  const horas = horasAntelacion(estado.ajustes);
  $("#ayuda-fecha").textContent = semanal()
    ? `El primer viernes de entrega. Con ${horas} h de antelación: desde el ${fechaLarga(min)}.`
    : `Con ${horas} h de antelación: desde el ${fechaLarga(min)}.`;
  $(".pasos__horas").textContent = `${horas} h`;
}

// ---------- Formulario ----------

const control = (campo) => $(`#form-empresa [name="${campo}"]`);

function mensajeCampo(campo, datos = {}) {
  switch (campo) {
    case "fecha": {
      const min = minimoFecha();
      if (!datos.fecha) return semanal() ? "Elige el primer viernes de entrega." : "Elige el día de la entrega.";
      if (fechaReal(datos.fecha) && datos.fecha < min) return `Necesitamos ${horasAntelacion(estado.ajustes)} h: elige a partir del ${fechaLarga(min)}.`;
      if (fechaReal(datos.fecha) && datos.frecuencia === "semanal" && diaSemana(datos.fecha) !== 5) return "Elige un viernes";
      return "Revisa la fecha.";
    }
    case "empresa": return "Escribe el nombre de la empresa.";
    case "cif": return "Revisa el CIF: 9 caracteres, por ejemplo B12345678. O déjalo en blanco.";
    case "direccion": return "Escribe la dirección de entrega.";
    case "contacto": return "Escribe el nombre de la persona de contacto.";
    case "telefono": return "Escribe un teléfono de 9 cifras, por ejemplo 986 12 34 56.";
    case "email": return "Revisa el correo, o déjalo en blanco.";
    case "rgpd": return "Para enviar la solicitud tienes que aceptar la política de privacidad.";
    default: return "";
  }
}

function limpiarError(campo) {
  control(campo)?.removeAttribute("aria-invalid");
  const e = $(`#error-${campo}`);
  if (e) { e.textContent = ""; e.hidden = true; }
}

/** Marca los campos con su mensaje y lleva el foco al primero. Devuelve cuántos ha marcado. */
function marcarErrores(campos, datos) {
  const conocidos = CAMPOS.filter((c) => campos.includes(c));
  for (const c of conocidos) {
    control(c).setAttribute("aria-invalid", "true");
    const e = $(`#error-${c}`);
    e.textContent = mensajeCampo(c, datos);
    e.hidden = false;
  }
  if (conocidos.length) control(conocidos[0]).focus();
  return conocidos.length;
}

function avisar(datos) {
  const a = $(".pedido__aviso");
  a.querySelector(".gracias__wa, .btn--wa")?.remove();
  if (!datos) { a.hidden = true; $(".pedido__aviso-texto").textContent = ""; return; }
  $(".pedido__aviso-texto").textContent = AVISO_ERROR;
  a.insertAdjacentHTML("beforeend",
    `<a class="btn btn--wa" href="${esc(urlWhatsApp(mensajeWhatsApp(datos)))}" target="_blank" rel="noopener">Escribirnos por WhatsApp<span class="visualmente-oculto"> (se abre en otra pestaña)</span></a>`);
  a.hidden = false;
  a.focus();
}

function leerFormulario(form) {
  const f = new FormData(form);
  const texto = (k) => String(f.get(k) ?? "").trim().replace(/\s+/g, " ");
  const { f: formato, n, total } = calcular();
  const email = texto("email");
  const datos = {
    empresa: texto("empresa"),
    cif: limpiarCif(texto("cif")),
    direccion: texto("direccion"),
    contacto: texto("contacto"),
    telefono: normalizarTelefono(texto("telefono")),
    email,
    formato: formato.nombre,
    personas: n,
    frecuencia: semanal() ? "semanal" : "puntual",
    fecha: texto("fecha"),
    importe: total.toFixed(2),
    prueba: f.get("prueba") ? "si" : "",
    rgpd: f.get("rgpd") ? "si" : "",
    notas: String(f.get("notas") ?? "").trim().slice(0, 300),
  };
  const errores = [];
  const fechaOk = fechaReal(datos.fecha) && datos.fecha >= minimoFecha()
    && (datos.frecuencia !== "semanal" || diaSemana(datos.fecha) === 5);
  if (!fechaOk) errores.push("fecha");
  if (!datos.empresa) errores.push("empresa");
  if (datos.cif && !cifValido(datos.cif)) errores.push("cif");
  if (!datos.direccion) errores.push("direccion");
  if (!datos.contacto) errores.push("contacto");
  if (!datos.telefono) errores.push("telefono");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errores.push("email");
  if (datos.rgpd !== "si") errores.push("rgpd");
  return { datos, errores };
}

function ponerEnviando(si) {
  estado.enviando = si;
  const boton = $(".pedido__enviar");
  boton.disabled = si;
  boton.textContent = si ? "Enviando…" : "Solicitar Desayunos 1874";
  $("#form-empresa").setAttribute("aria-busy", String(si));
}

export async function solicitar(form = $("#form-empresa")) {
  if (estado.enviando) return null;
  corregirPersonas();
  CAMPOS.forEach(limpiarError);
  avisar(null);
  const { datos, errores } = leerFormulario(form);
  if (errores.length) { marcarErrores(errores, datos); return null; }

  ponerEnviando(true);
  let r;
  try {
    r = await enviar(CONFIG.api, "empresa", datos, { timeoutMs: TIMEOUT_MS });
  } catch {
    r = null;
  }
  ponerEnviando(false);

  if (r?.ok === true && r.demo) mostrarGracias(datos, "E-DEMO", true);
  else if (r?.ok === true) mostrarGracias(datos, typeof r.codigo === "string" ? r.codigo : "");
  else if (r?.ok === false && r.error === "validacion" && Array.isArray(r.campos) && marcarErrores(r.campos, datos)) { /* errores en sus campos */ }
  else avisar(datos);
  return r;
}

// ---------- Agradecimiento ----------

function mostrarGracias(datos, codigo, demo = false) {
  const g = $(".gracias");
  $(".gracias__titulo", g).textContent = `¡Gracias, ${datos.contacto.split(" ")[0]}!`;
  const cod = $(".gracias__codigo", g);
  cod.innerHTML = codigo ? `Tu código: <b class="gracias__numero">${esc(codigo)}</b>` : "";
  cod.hidden = !codigo;
  $(".gracias__demo", g).hidden = !demo;
  $(".gracias__wa", g).href = urlWhatsApp(mensajeWhatsApp(datos, codigo));
  $("#form-empresa").hidden = true;
  $(".pedido__cabeza").hidden = true;
  g.hidden = false;
  g.scrollIntoView?.({ block: "start" });
  $(".gracias__titulo", g).focus({ preventScroll: true });
  estampar($(".gracias__sello", g));
}

// ---------- Arranque ----------

function pintarPortada() {
  const f = $(".portada-emp__foto");
  f.innerHTML = imagen({ src: f.dataset.foto, alt: f.dataset.alt, ratio: "4/5", prioridad: true, sizes: "(max-width: 760px) 100vw, 45vw" });
  const desde = Math.min(...D.formatos.map((x) => Number(x.precio)));
  $(".portada-emp__desde").textContent = `${eur(desde)} / persona`;
  $(".portada-emp__minimo").textContent = `${MINIMO} personas`;
  $(".preguntas__minimo").textContent = `${MINIMO} personas`;
  const personas = $("#e-personas");
  personas.min = String(MINIMO);
  personas.max = String(MAXIMO);
  personas.value = String(MINIMO);
  $("#ayuda-personas").textContent = `De ${MINIMO} a ${MAXIMO} personas por entrega.`;
}

function conectar() {
  const form = $("#form-empresa");
  form.addEventListener("submit", (e) => { e.preventDefault(); solicitar(form); });
  form.addEventListener("input", (e) => {
    if (CAMPOS.includes(e.target.name)) limpiarError(e.target.name);
    if (e.target.id === "e-personas") { $(".personas__nota").textContent = ""; pintarCalculo(); }
  });
  form.addEventListener("change", (e) => {
    const n = e.target.name;
    if (CAMPOS.includes(n)) limpiarError(n);
    if (n === "personas") corregirPersonas();
    if (n === "formato") pintarCalculo();
    if (n === "frecuencia") { limpiarError("fecha"); pintarFecha(); pintarCalculo(); }
  });
  $("#e-personas").addEventListener("blur", corregirPersonas);
  $$(".personas__boton").forEach((b) => b.addEventListener("click", () => pasoPersonas(Number(b.dataset.paso))));

  // El botón de la portada lleva a la calculadora.
  $(".portada-emp__cta a").addEventListener("click", (e) => {
    e.preventDefault();
    const suave = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    $("#pedido").scrollIntoView({ behavior: suave, block: "start" });
    $("#pedido-titulo").focus({ preventScroll: true });
  });
}

function iniciar() {
  montarMarco("empresas");
  pintarPortada();
  pintarFormatos();
  pintarFecha();
  pintarCalculo();
  conectar();
  activarApariciones();

  // La antelación puede subir a 72 h en temporada: se toma de la hoja si responde.
  cargarDatos({ api: CONFIG.api, respaldo: CONFIG.respaldo })
    .catch(() => null)
    .then((d) => {
      if (d?.ajustes) estado.ajustes = d.ajustes;
      pintarFecha();
      $("main").dataset.origen = d?.origen ?? "respaldo";
    });
  // El mínimo de la fecha cambia con la hora de Madrid.
  setInterval(pintarFecha, 60000);
}

if (typeof document !== "undefined" && document.querySelector("#form-empresa")) iniciar();
