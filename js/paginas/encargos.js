// Página: encargos (maqueta B · tu bandeja).
// Vitrina con filtros, bandeja fija abajo (guardada en localStorage) y hoja de reserva que
// registra el encargo en la hoja de cálculo y abre WhatsApp con el mensaje ya escrito.
// Si hay señal (o se elige pagar ahora), pasa antes por Stripe; los textos y lm-pago salen de lib/pago.js.
import { CONFIG } from "../config.js";
import { esc, eur, htmlImportes, montarMarco, activarApariciones, estampar, imagen } from "../lib/dom.js";
import { cargarDatos, enviar, consultar } from "../lib/datos.js";
import {
  calcularTotal, evaluarSenal, fechaMinima, ventanaCarta, codigoPedido, mensajeWhatsApp, normalizarMovil,
  fechaLarga, horasAntelacion,
} from "../lib/pedido.js";
import {
  textoSenal, textoResto, textoPagarAhora, modoPago, etiquetaBoton, ayudaBoton, crearPago, guardarPago,
} from "../lib/pago.js";

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const CLAVE = "lm-bandeja";
const MAX_LINEA = 50; // el servidor no acepta más de 50 por línea
const FILTROS = [
  { id: "finde", texto: "Del finde" },
  { id: "Pastelería", texto: "Pastelería" },
  { id: "Empanadas", texto: "Empanadas" },
  { id: "Bollería", texto: "Bollería" },
  { id: "Pan", texto: "Pan" },
  { id: "todo", texto: "Todo" },
];
const CAMPOS = ["nombre", "movil", "tienda", "fecha", "notas"];

const estado = {
  datos: null,
  bandeja: { codigo: "", lineas: [], actualizado: 0 },
  filtro: "finde",
  filtroElegido: false, // la persona ha tocado un filtro: no se le cambia solo
  enviando: false,      // hay una petición a la hoja en curso
  traspaso: false,      // ya se ha mandado a WhatsApp; se libera al volver o al reabrir la hoja
  pagoPrevio: new Map(), // móvil (9 cifras) → true/false, según la API (`cliente`)
  consultando: new Map(), // móvil → promesa de la consulta en curso
  senalServidor: null,    // {codigo, movil, total, senal}: la señal que impuso el servidor a esta bandeja
};

// ---------- Datos ----------

/** Completa una respuesta incompleta de la hoja con el respaldo de config.js. */
function completar(d) {
  const r = CONFIG.respaldo;
  const carta = d?.carta && Array.isArray(d.carta.productos) ? d.carta : r.carta;
  return {
    catalogo: Array.isArray(d?.catalogo) ? d.catalogo : r.catalogo,
    carta: { productos: carta.productos, pieza: carta.pieza ?? null },
    ajustes: d?.ajustes && typeof d.ajustes === "object" ? d.ajustes : r.ajustes,
    quedan: typeof d?.quedan === "number" ? d.quedan : null,
    origen: d?.origen ?? "respaldo",
  };
}

const producto = (id) => estado.datos.catalogo.find((p) => p.id === id);
const esKilo = (p) => p?.unidad === "kg";
const paso = (p) => (esKilo(p) ? 0.5 : 1);
const pieza = () => estado.datos.carta.pieza;
const esPieza = (id) => pieza()?.id === id;
const unidadesPieza = () => Number(pieza()?.unidades) || 0;
/** Lo que queda de la pieza de la semana, o null si no se sabe. */
const quedanPieza = () => (typeof estado.datos.quedan === "number" ? Math.max(0, estado.datos.quedan) : null);

/** Lo máximo que se puede poner de un producto en la bandeja. */
function tope(id) {
  const q = esPieza(id) ? quedanPieza() : null;
  return q === null ? MAX_LINEA : Math.min(MAX_LINEA, q);
}

const precioTexto = (p) => `${eur(Number(p.precio))} / ${esKilo(p) ? "kg" : "ud"}`;
const cantidadTexto = (p, c) => (esKilo(p) ? `${String(c).replace(".", ",")} kg` : `${c} ud`);

/** "productos/milhojas" para un archivo del repositorio; la URL tal cual si es https. */
function fotoDe(p) {
  const f = String(p?.foto ?? "").trim();
  if (!f) return "";
  if (/^https?:\/\//i.test(f)) return f;
  return `productos/${f.replace(/^.*\//, "").replace(/\.(jpe?g|png|webp)$/i, "")}`;
}

// ---------- Bandeja guardada ----------

const cantidadValida = (c) => typeof c === "number" && Number.isFinite(c) && c > 0;

/** Lee lm-bandeja y repara lo que esté roto (JSON inválido, código raro, líneas imposibles). */
function leerBandeja() {
  let bruto = null;
  try { bruto = JSON.parse(localStorage.getItem(CLAVE) ?? "null"); } catch { bruto = null; }
  const codigo = typeof bruto?.codigo === "string" && /^R-\d{4}$/.test(bruto.codigo) ? bruto.codigo : "";
  const porId = new Map();
  for (const l of Array.isArray(bruto?.lineas) ? bruto.lineas : []) {
    if (!l || typeof l.id !== "string" || !l.id || !cantidadValida(l.cantidad)) continue;
    porId.set(l.id, Math.min(MAX_LINEA, (porId.get(l.id) ?? 0) + l.cantidad));
  }
  const b = {
    codigo: codigo || (porId.size ? codigoPedido() : ""),
    lineas: [...porId].map(([id, cantidad]) => ({ id, cantidad })),
    actualizado: typeof bruto?.actualizado === "number" ? bruto.actualizado : 0,
  };
  if (codigo && typeof bruto?.enviado === "string") b.enviado = bruto.enviado;
  return b;
}

function guardarBandeja() {
  const b = estado.bandeja;
  try {
    if (!b.lineas.length) { localStorage.removeItem(CLAVE); return; }
    if (!b.codigo) b.codigo = codigoPedido();
    b.actualizado = Date.now();
    localStorage.setItem(CLAVE, JSON.stringify(b));
  } catch { /* modo privado o cuota: la bandeja vive solo en esta visita */ }
}

function nuevoCodigo() {
  let c = codigoPedido();
  while (c === estado.bandeja.codigo) c = codigoPedido();
  estado.bandeja.codigo = c;
  delete estado.bandeja.enviado;
  guardarBandeja();
}

/**
 * Huella de un pedido (sin el código): si un envío no se confirmó y luego cambia algo,
 * el siguiente envío estrena código para que la hoja no conteste «duplicado» con el pedido viejo.
 * Es un resumen numérico: no guarda en el navegador el nombre ni las notas.
 */
function huella(pedido) {
  const { codigo, ...resto } = pedido;
  const texto = JSON.stringify(resto);
  let h = 5381;
  for (let i = 0; i < texto.length; i++) h = ((h * 33) ^ texto.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function vaciarBandeja() {
  estado.bandeja = { codigo: "", lineas: [], actualizado: 0 };
  guardarBandeja();
}

const cantidadDe = (id) => estado.bandeja.lineas.find((l) => l.id === id)?.cantidad ?? 0;

function ponerCantidad(id, c) {
  const lineas = estado.bandeja.lineas;
  const i = lineas.findIndex((l) => l.id === id);
  if (c <= 0) { if (i !== -1) lineas.splice(i, 1); } else if (i === -1) lineas.push({ id, cantidad: c });
  else lineas[i].cantidad = c;
  guardarBandeja();
}

/**
 * Quita de la bandeja lo que ya no está en el catálogo, ajusta las cantidades al paso del producto
 * y no deja pasar de lo que queda de la pieza. Devuelve qué ha cambiado.
 */
function depurarBandeja() {
  let quitados = 0;
  let pieza = false;
  const lineas = [];
  for (const l of estado.bandeja.lineas) {
    const p = producto(l.id);
    if (!p) { quitados++; continue; }
    let c = esKilo(p) ? Math.floor(l.cantidad * 2) / 2 : Math.floor(l.cantidad);
    const max = tope(l.id);
    if (c > max) { c = esKilo(p) ? Math.floor(max * 2) / 2 : Math.floor(max); pieza = true; }
    if (c > 0) lineas.push({ id: l.id, cantidad: c });
  }
  const cambio = quitados > 0 || pieza || lineas.length !== estado.bandeja.lineas.length
    || lineas.some((l, i) => l.cantidad !== estado.bandeja.lineas[i]?.cantidad);
  if (cambio) { estado.bandeja.lineas = lineas; guardarBandeja(); }
  return { quitados, pieza };
}

const lineasConProducto = () => estado.bandeja.lineas.map((l) => ({ ...l, p: producto(l.id) })).filter((l) => l.p);
const totalLocal = () => calcularTotal(estado.bandeja.lineas, estado.datos.catalogo);

// ---------- Avisos ----------

function avisoVitrina(texto) {
  const a = $(".encargos__aviso");
  a.textContent = texto;
  a.hidden = !texto;
}

/** Aviso de la hoja (fuera del formulario, para que se vea aunque la bandeja quede vacía). */
function avisoHoja(texto, { foco = false } = {}) {
  const a = $(".hoja__aviso");
  a.textContent = texto;
  if (!texto) return;
  if (foco) a.focus({ preventScroll: true });
  a.scrollIntoView?.({ block: "nearest" });
}

// ---------- Vitrina ----------

function pintarVentana(ahora) {
  const v = ventanaCarta(ahora, estado.datos.ajustes);
  const el = $(".encargos__ventana");
  el.textContent = v.abierta ? `La carta del finde · ${v.texto}` : `${v.texto} · Encargos de todo el catálogo`;
  el.classList.toggle("encargos__ventana--abierta", v.abierta);
  $(".como__antelacion").textContent = `${horasAntelacion(estado.datos.ajustes)} horas`;
  return v;
}

function pintarFiltros() {
  $(".filtros").innerHTML = FILTROS.map((f) => `
    <button type="button" data-filtro="${esc(f.id)}" aria-pressed="${f.id === estado.filtro}">${esc(f.texto)}</button>`).join("");
}

function productosVisibles() {
  const { catalogo, carta } = estado.datos;
  if (estado.filtro === "todo") return catalogo;
  if (estado.filtro === "finde") {
    const ids = [...new Set([carta.pieza?.id, ...carta.productos].filter(Boolean))];
    return ids.map((id) => producto(id)).filter(Boolean);
  }
  return catalogo.filter((p) => p.categoria === estado.filtro);
}

function htmlEtiqueta(p) {
  if (!esPieza(p.id)) return "";
  const q = quedanPieza();
  if (q === null) return '<span class="ficha__etiqueta">Pieza de la semana</span>';
  if (q === 0) return '<span class="ficha__etiqueta ficha__etiqueta--agotada">Agotada</span>';
  return `<span class="ficha__etiqueta">Quedan ${q} de ${unidadesPieza()}</span>`;
}

function htmlFicha(p) {
  return `
    <li class="ficha" data-id="${esc(p.id)}">
      <div class="ficha__foto">
        ${imagen({ src: fotoDe(p), alt: p.nombre, ratio: "4/5", sizes: "(max-width: 900px) 74vw, 18rem" })}
        <span class="ficha__etiquetas">${htmlEtiqueta(p)}</span>
      </div>
      <div class="ficha__info">
        <div class="ficha__texto">
          <h3 class="ficha__nombre">${esc(p.nombre)}</h3>
          <p class="ficha__precio">${esc(precioTexto(p))}</p>
          ${esKilo(p) ? '<p class="ficha__paso">Se pide por medio kilo</p>' : ""}
          <p class="ficha__en" aria-live="polite"></p>
        </div>
        <button class="ficha__mas" type="button"><span aria-hidden="true">+</span></button>
      </div>
    </li>`;
}

/** Actualiza en su sitio lo que cambia de una ficha (sin repintar la vitrina, para no perder el foco). */
function actualizarFicha(id) {
  const li = $(`.ficha[data-id="${CSS.escape(id)}"]`);
  const p = producto(id);
  if (!li || !p) return;
  const c = cantidadDe(id);
  li.querySelector(".ficha__etiquetas").innerHTML = htmlEtiqueta(p);
  const en = li.querySelector(".ficha__en");
  en.textContent = c ? `${cantidadTexto(p, c)} en tu bandeja` : "";
  en.hidden = !c;
  li.classList.toggle("ficha--elegida", c > 0);
  const boton = li.querySelector(".ficha__mas");
  const max = tope(id);
  const lleno = c + paso(p) > max + 1e-9;
  boton.disabled = lleno;
  boton.setAttribute("aria-label", !lleno
    ? `Añadir ${esKilo(p) ? "medio kilo de " : ""}${p.nombre} a la bandeja`
    : esPieza(id) && quedanPieza() === 0 ? `${p.nombre}: agotada` : `${p.nombre}: ya tienes todo lo que se puede reservar`);
}

function pintarVitrina() {
  const lista = $(".escaparate__lista");
  const productos = productosVisibles();
  lista.innerHTML = productos.length
    ? productos.map(htmlFicha).join("")
    : '<li class="escaparate__nada">Ahora mismo no hay nada en esta sección.</li>';
  lista.scrollLeft = 0;
  productos.forEach((p) => actualizarFicha(p.id));
  $(".escaparate__pista").hidden = productos.length < 2;
}

function anadir(id) {
  const p = producto(id);
  if (!p) return;
  const c = cantidadDe(id);
  if (c + paso(p) > tope(id) + 1e-9) {
    avisoVitrina(esPieza(id) && quedanPieza() === 0
      ? `La ${p.nombre} de esta semana está agotada.`
      : `Ya tienes en la bandeja todo lo que se puede reservar de ${p.nombre}.`);
    return;
  }
  if (!estado.bandeja.lineas.length && !estado.bandeja.codigo) estado.bandeja.codigo = codigoPedido();
  ponerCantidad(id, c + paso(p));
  actualizarFicha(id);
  pintarBandeja();
  estampar($(".bandeja__cuenta"));
}

// ---------- Bandeja fija ----------

function htmlMini(p) {
  const f = fotoDe(p);
  if (!f) return `<span class="mini mini--letra">${esc(p.nombre.trim().charAt(0))}</span>`;
  const src = /^https?:/i.test(f) ? f : `images/${f}-480.webp`;
  return `<span class="mini"><img src="${esc(src)}" alt="" loading="lazy" decoding="async"></span>`;
}

/** El pie deja sitio a la bandeja según lo que mida de verdad (el texto puede ocupar dos líneas). */
function medirBandeja() {
  const barra = $("button.bandeja");
  if (!barra.hidden) document.body.style.setProperty("--alto-bandeja", `${barra.offsetHeight}px`);
}

function pintarBandeja() {
  const lineas = lineasConProducto();
  const barra = $("button.bandeja");
  const n = lineas.length;
  barra.hidden = n === 0;
  document.body.classList.toggle("con-bandeja", n > 0);
  if (!n) return;
  const total = eur(totalLocal());
  $(".bandeja__minis").innerHTML = lineas.slice(0, 3).map((l) => htmlMini(l.p)).join("");
  $(".bandeja__cuenta").textContent = n;
  $(".bandeja__detalle").textContent = `${n} ${n === 1 ? "producto" : "productos"} · ${total}`;
  barra.setAttribute("aria-label", `Tu bandeja: ${n} ${n === 1 ? "producto" : "productos"}, ${total}. Reservar`);
  medirBandeja();
}

// ---------- Hoja ----------

function sumarDias(iso, n) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

function limitesFecha() {
  const min = fechaMinima(new Date(), estado.datos.ajustes);
  return { min, max: sumarDias(min, 90) };
}

function pintarTiendas() {
  $(".hoja__opciones").innerHTML = CONFIG.tiendas.map((t) => `
    <label class="opcion opcion--tienda">
      <input type="radio" name="tienda" value="${esc(t.id)}" aria-describedby="error-tienda">
      <span class="opcion__texto"><span class="opcion__nombre">${esc(t.nombre)}</span><span class="opcion__dir">${esc(t.direccion)}</span></span>
    </label>`).join("");
}

function pintarLineas() {
  const lineas = lineasConProducto();
  const hoja = $("#hoja-bandeja");
  const activo = document.activeElement;
  const foco = hoja.contains(activo) && activo.closest(".linea")
    ? { id: activo.closest(".linea").dataset.id, accion: activo.dataset.accion } : null;

  $(".hoja__lineas").innerHTML = lineas.map(({ id, cantidad, p }) => {
    const medio = esKilo(p);
    const lleno = cantidad + paso(p) > tope(id) + 1e-9;
    return `
      <li class="linea" data-id="${esc(id)}">
        <div class="linea__texto">
          <p class="linea__nombre">${esc(p.nombre)}</p>
          <p class="linea__precio">${esc(eur(Number(p.precio) * cantidad))}</p>
        </div>
        <div class="linea__mandos">
          <button type="button" class="linea__boton" data-accion="menos" aria-label="${medio ? "Medio kilo menos" : "Uno menos"} de ${esc(p.nombre)}"><span aria-hidden="true">−</span></button>
          <span class="linea__cantidad">${esc(cantidadTexto(p, cantidad))}</span>
          <button type="button" class="linea__boton" data-accion="mas" aria-label="${medio ? "Medio kilo más" : "Uno más"} de ${esc(p.nombre)}"${lleno ? " disabled" : ""}><span aria-hidden="true">+</span></button>
        </div>
        <button type="button" class="linea__quitar" data-accion="quitar" aria-label="Quitar ${esc(p.nombre)} de la bandeja">Quitar</button>
      </li>`;
  }).join("");
  $(".hoja__total b").textContent = eur(totalLocal());

  const vacia = lineas.length === 0;
  $(".hoja__pedido").hidden = vacia;
  $(".hoja__form").hidden = vacia;
  $(".hoja__vacia").hidden = !vacia;
  pintarPago();

  if (foco) {
    const sel = `.linea[data-id="${CSS.escape(foco.id)}"] [data-accion="${foco.accion}"]`;
    const destino = $(sel, hoja);
    if (destino && !destino.disabled) destino.focus();
    else ($(".hoja__lineas button:not([disabled])", hoja) ?? (vacia ? $(".hoja__seguir") : $("#hoja-titulo"))).focus();
  }
}

// ---------- Señal y forma de pago ----------

/** Lo que dijo la API del móvil; sin respuesta (o con fallo) se supone que no (el servidor lo vuelve a mirar). */
const pagoPrevioDe = (movil) => estado.pagoPrevio.get(normalizarMovil(movil)) === true;

function senalLocal(fecha = $("#f-fecha").value, movil = $("#f-movil").value, lineas = estado.bandeja.lineas) {
  const local = evaluarSenal({ lineas, fecha, movil }, estado.datos.catalogo, estado.datos.ajustes, pagoPrevioDe(movil));
  // Si el servidor ya pidió señal para esta bandeja (mismo código) y este móvil, manda lo que dijo.
  const sv = estado.senalServidor;
  if (!sv || sv.codigo !== estado.bandeja.codigo || sv.movil !== normalizarMovil(movil)) return local;
  const mismoTotal = Math.abs(calcularTotal(lineas, estado.datos.catalogo) - sv.total) < 0.005;
  const importe = Number(sv.senal.importe);
  return {
    obligatoria: true,
    motivos: [...new Set([...local.motivos, ...(Array.isArray(sv.senal.motivos) ? sv.senal.motivos : [])])],
    importe: mismoTotal && Number.isFinite(importe) && importe > 0 ? importe : local.importe,
  };
}

/** Recuerda la señal obligatoria que ha pedido el servidor, para que no se olvide al cerrar y abrir la hoja. */
function recordarSenalServidor(pedido, datos, senal) {
  if (senal?.obligatoria !== true) return;
  estado.senalServidor = { codigo: datos.codigo, movil: pedido.movil, total: datos.total, senal };
  if (Array.isArray(senal.motivos) && senal.motivos.includes("pago_previo")) estado.pagoPrevio.set(pedido.movil, true);
}

const modoActual = () => modoPago(senalLocal(), $('input[name="pago"]:checked')?.value);

/** Texto y color del botón según lo que va a pasar: WhatsApp, pagar la señal o pagar el total. */
function actualizarBoton() {
  const boton = $(".hoja__enviar");
  if (boton.disabled) return; // «Enviando…»
  const modo = modoActual();
  boton.textContent = etiquetaBoton(modo);
  boton.classList.toggle("btn--wa", modo === "whatsapp");
  $(".hoja__ayuda").textContent = ayudaBoton(modo);
}

/** Bloque de la señal obligatoria o, si no la hay, la elección entre pagar al recoger y pagar ahora. */
function pintarPago() {
  const hay = estado.bandeja.lineas.length > 0;
  const s = senalLocal();
  const bloque = $(".senal");
  bloque.hidden = !hay || !s.obligatoria;
  if (!bloque.hidden) {
    $(".senal__texto").innerHTML = htmlImportes(textoSenal(s, estado.datos.ajustes));
    const resto = $(".senal__resto");
    resto.innerHTML = htmlImportes(textoResto(totalLocal(), s));
    resto.hidden = !resto.textContent;
  }
  $(".pago-eleccion").hidden = !hay || s.obligatoria;
  $(".pago-eleccion__ahora").textContent = textoPagarAhora(totalLocal());
  actualizarBoton();
}

/** Al salir del móvil: pregunta a la API si ese móvil tiene que pagar señal (4 s como mucho, sin bloquear nada). */
function consultarCliente() {
  const movil = normalizarMovil($("#f-movil").value);
  pintarPago();
  if (!movil || !CONFIG.api || estado.pagoPrevio.has(movil) || estado.consultando.has(movil)) return;
  const promesa = consultar(CONFIG.api, { accion: "cliente", movil }, { timeoutMs: 4000 })
    .then((r) => { if (r?.ok === true) estado.pagoPrevio.set(movil, r.pagoPrevio === true); })
    .catch(() => { /* sin respuesta: se vuelve a preguntar la próxima vez */ })
    .finally(() => {
      estado.consultando.delete(movil);
      if (normalizarMovil($("#f-movil").value) === movil) pintarPago();
    });
  estado.consultando.set(movil, promesa);
}

function cambiarLinea(id, accion) {
  const p = producto(id);
  if (!p) return;
  const c = cantidadDe(id);
  if (accion === "quitar") ponerCantidad(id, 0);
  else if (accion === "menos") ponerCantidad(id, c - paso(p));
  else if (accion === "mas" && c + paso(p) <= tope(id) + 1e-9) ponerCantidad(id, c + paso(p));
  pintarLineas();
  actualizarFicha(id);
  pintarBandeja();
}

function abrirHoja() {
  const hoja = $("#hoja-bandeja");
  const { min, max } = limitesFecha();
  const fecha = $("#f-fecha");
  fecha.min = min;
  fecha.max = max;
  $("#ayuda-fecha").textContent = `A partir del ${fechaLarga(min)}.`;
  if (!estado.enviando) {
    liberarTraspaso();
    $(".hoja__hecho").hidden = true;
    avisoHoja("");
  }
  pintarLineas();
  if (!hoja.open) hoja.showModal();
}

function cerrarHoja() {
  const hoja = $("#hoja-bandeja");
  if (hoja.open && !estado.enviando) hoja.close();
}

/** Tras abrir WhatsApp sin salir de la página (la app lo captura), se puede volver a encargar. */
function liberarTraspaso() {
  if (!estado.traspaso) return;
  estado.traspaso = false;
  ponerEnviando(false);
}

/** Mientras hay una petición en curso no se cierra la hoja ni se cambia nada en ella. */
function bloquearHoja(si) {
  const hoja = $("#hoja-bandeja");
  hoja.toggleAttribute("data-enviando", si);
  $$(".hoja__cerrar, .hoja__lineas button, #form-encargo input, #form-encargo textarea", hoja)
    .forEach((el) => { el.disabled = si; });
  // Recupera los «+» desactivados por tope (salvo si ya se enseña «Abriendo WhatsApp…»).
  if (!si && $(".hoja__hecho").hidden) pintarLineas();
}

/** Al cerrarse la hoja (Escape, «Cerrar» o tocar fuera), el foco vuelve a la bandeja. */
function alCerrarHoja() {
  const barra = $("button.bandeja");
  if (!barra.hidden) barra.focus();
  else $("#escaparate-titulo").focus();
}

/** Mantiene el foco dentro de la hoja al tabular. */
function atraparFoco(e) {
  if (e.key !== "Tab") return;
  const hoja = e.currentTarget;
  const focables = $$("button, [href], input, textarea, select, [tabindex]:not([tabindex='-1'])", hoja)
    .filter((el) => !el.disabled && el.getClientRects().length > 0);
  if (!focables.length) return;
  const primero = focables[0];
  const ultimo = focables[focables.length - 1];
  const activo = document.activeElement;
  const enRadioUltimo = ultimo.type === "radio" && activo?.name === ultimo.name;
  if (e.shiftKey && (activo === primero || activo === hoja || !hoja.contains(activo))) {
    e.preventDefault();
    ultimo.focus();
  } else if (!e.shiftKey && (activo === ultimo || enRadioUltimo || !hoja.contains(activo))) {
    e.preventDefault();
    primero.focus();
  }
}

// ---------- Formulario ----------

function mensajeCampo(campo, { servidor = false } = {}) {
  const { min, max } = limitesFecha();
  switch (campo) {
    case "nombre": return "Escribe tu nombre.";
    case "movil": return "Escribe un móvil de 9 cifras, por ejemplo 600 11 22 33.";
    case "tienda": return "Elige en qué tienda lo recoges.";
    case "fecha": {
      const valor = $("#f-fecha").value;
      return !servidor && valor && valor > max
        ? `Elige un día entre el ${fechaLarga(min)} y el ${fechaLarga(max)}.`
        : `Elige un día a partir del ${fechaLarga(min)}.`;
    }
    case "notas": return "Las notas pueden tener 300 letras como mucho.";
    default: return "";
  }
}

function controlDe(campo) {
  return campo === "tienda" ? $$('input[name="tienda"]') : [$(`#form-encargo [name="${campo}"]`)].filter(Boolean);
}

function limpiarErrores() {
  for (const c of CAMPOS) {
    controlDe(c).forEach((el) => el.removeAttribute("aria-invalid"));
    const e = $(`#error-${c}`);
    if (e) { e.textContent = ""; e.hidden = true; }
  }
  avisoHoja("");
}

/** Marca los campos con su mensaje y lleva el foco al primero (en el orden del formulario). */
function marcarErrores(campos, opciones) {
  const conocidos = CAMPOS.filter((c) => campos.includes(c));
  for (const c of conocidos) {
    controlDe(c).forEach((el) => el.setAttribute("aria-invalid", "true"));
    const e = $(`#error-${c}`);
    e.textContent = mensajeCampo(c, opciones);
    e.hidden = false;
  }
  const primero = conocidos[0];
  if (primero) {
    const el = primero === "tienda" ? ($('input[name="tienda"]:checked') ?? controlDe("tienda")[0]) : controlDe(primero)[0];
    el?.focus();
  }
  return conocidos.length;
}

function leerFormulario(form) {
  const f = new FormData(form);
  const texto = (k) => String(f.get(k) ?? "").trim();
  const { min, max } = limitesFecha();
  const pedido = {
    codigo: estado.bandeja.codigo || codigoPedido(),
    nombre: texto("nombre"),
    movil: normalizarMovil(texto("movil")),
    tienda: texto("tienda"),
    fecha: texto("fecha"),
    notas: texto("notas"),
    lineas: estado.bandeja.lineas.map(({ id, cantidad }) => ({ id, cantidad })),
  };
  const errores = [];
  if (!pedido.nombre) errores.push("nombre");
  if (!pedido.movil) errores.push("movil");
  if (!CONFIG.tiendas.some((t) => t.id === pedido.tienda)) errores.push("tienda");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pedido.fecha) || pedido.fecha < min || pedido.fecha > max) errores.push("fecha");
  if (pedido.notas.length > 300) errores.push("notas");
  return { pedido, errores };
}

function ponerEnviando(si) {
  const boton = $(".hoja__enviar");
  boton.disabled = si;
  if (si) boton.textContent = "Enviando…";
  else actualizarBoton();
  $("#form-encargo").setAttribute("aria-busy", String(si));
}

/** `pedido.pagarAhora` va dentro del pedido: así la huella cambia si se cambia la forma de pago. */
function mandar(pedido) {
  return enviar(CONFIG.api, "encargo", pedido, { timeoutMs: 5000 });
}

/** Si la consulta del móvil sigue en marcha, se espera un poco (1,5 s como mucho) antes de enviar. */
function esperarConsulta(movil) {
  const p = estado.consultando.get(movil);
  return p ? Promise.race([p, new Promise((r) => setTimeout(r, 1500))]) : null;
}

/**
 * Valida el formulario, registra el encargo en la hoja (5 s como máximo) y actúa según la respuesta.
 * Si el código ya lo usa otra persona, genera otro y reintenta una sola vez.
 * Devuelve la respuesta del servidor (o {ok:false, error:"timeout"|"red"} si no la hubo).
 */
export async function enviarEncargo(form = $("#form-encargo")) {
  if (estado.enviando || estado.traspaso) return { ok: false, error: "en_curso" };
  limpiarErrores();
  if (!estado.bandeja.lineas.length) {
    avisoHoja("Tu bandeja está vacía.");
    return { ok: false, error: "vacia" };
  }
  const { pedido, errores } = leerFormulario(form);
  if (errores.length) {
    marcarErrores(errores);
    return { ok: false, error: "validacion", campos: errores, local: true };
  }
  estado.enviando = true;
  ponerEnviando(true);
  bloquearHoja(true);
  const modoVisto = modoActual();
  const espera = esperarConsulta(pedido.movil);
  if (espera) {
    await espera;
    // La API acaba de decir que este móvil paga señal: se enseña antes de mandar nada.
    if (modoVisto !== "senal" && modoActual() === "senal") {
      bloquearHoja(false);
      estado.enviando = false;
      ponerEnviando(false);
      avisoHoja(`Este encargo necesita una señal. Revisa el importe y vuelve a pulsar «${etiquetaBoton("senal")}».`, { foco: true });
      return { ok: false, error: "senal", local: true };
    }
  }
  const modo = modoActual();
  pedido.pagarAhora = modo === "entero";
  // Un envío anterior quedó sin confirmar y el pedido ha cambiado: código nuevo.
  if (estado.bandeja.enviado && estado.bandeja.enviado !== huella(pedido)) {
    nuevoCodigo();
    pedido.codigo = estado.bandeja.codigo;
  }
  if (estado.bandeja.codigo !== pedido.codigo) { estado.bandeja.codigo = pedido.codigo; guardarBandeja(); }

  let resp;
  try {
    resp = await mandar(pedido);
    if (resp?.ok === false && resp.error === "codigo_en_uso") {
      nuevoCodigo();
      pedido.codigo = estado.bandeja.codigo;
      resp = await mandar(pedido);
    }
  } catch (err) {
    resp = { ok: false, error: err?.message === "timeout" ? "timeout" : "red" };
  }
  if (!resp || typeof resp !== "object") resp = { ok: false, error: "interno" };

  // Ya hay respuesta: se devuelven los controles (para poder enfocar un campo con error),
  // pero la hoja sigue sin cerrarse y el botón sin pulsarse hasta terminar.
  bloquearHoja(false);
  let navega = false;
  try {
    navega = await trasRespuesta(resp, pedido, modo);
  } finally {
    estado.enviando = false;
    if (navega) estado.traspaso = true; // el botón sigue en «Enviando…» hasta volver
    else ponerEnviando(false);
  }
  if (!navega) {
    // El aviso o el primer campo con error ya tienen el foco; si no, que no se pierda en el body.
    const hoja = $("#hoja-bandeja");
    if (!hoja.contains(document.activeElement) || document.activeElement === hoja) {
      if ($(".hoja__aviso").textContent) $(".hoja__aviso").focus();
      else $(".hoja__enviar").focus();
    }
  }
  return resp;
}

function datosMensaje(pedido, { total, senal }) {
  const tienda = CONFIG.tiendas.find((t) => t.id === pedido.tienda);
  return {
    codigo: pedido.codigo,
    nombre: pedido.nombre,
    tienda: tienda?.nombre ?? pedido.tienda,
    fecha: pedido.fecha,
    notas: pedido.notas,
    lineas: pedido.lineas.map((l) => {
      const p = producto(l.id);
      return { cantidad: l.cantidad, unidad: p?.unidad ?? "ud", nombre: p?.nombre ?? l.id };
    }),
    total,
    senal,
  };
}

const numero = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

const urlWhatsApp = (mensaje) => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(mensaje)}`;

/** Sustituye el formulario por el panel final: título, texto y un botón (WhatsApp o pago). */
function mostrarHecho({ titulo, texto, href, boton, wa = true }) {
  $(".hoja__pedido").hidden = true;
  $(".hoja__form").hidden = true;
  $(".hoja__vacia").hidden = true;
  avisoHoja("");
  $(".hoja__hecho-titulo").textContent = titulo;
  $(".hoja__hecho-texto").textContent = texto;
  const a = $(".hoja__hecho-wa");
  a.href = href;
  a.textContent = boton;
  a.classList.toggle("btn--wa", wa);
  $(".hoja__hecho").hidden = false;
  $(".hoja__hecho-titulo").focus();
}

function irAWhatsApp(mensaje, registrado, codigo, nota = "") {
  const url = urlWhatsApp(mensaje);
  mostrarHecho({
    titulo: "Abriendo WhatsApp…",
    texto: (nota ? `${nota} ` : "") + (registrado
      ? `Tu encargo ${codigo} está anotado. Envía el mensaje y te lo confirmamos por WhatsApp.`
      : `No hemos podido anotarlo en la web, pero va por WhatsApp con el código ${codigo}. Envía el mensaje y te lo confirmamos.`),
    href: url,
    boton: "Abrir WhatsApp",
  });
  location.href = url;
}

/** Solo la página de pago de Stripe Checkout. Cualquier otra URL se trata como un fallo del pago. */
function esUrlPago(u) {
  if (typeof u !== "string") return false;
  try {
    const url = new URL(u);
    return url.protocol === "https:" && url.hostname === "checkout.stripe.com";
  } catch {
    return false;
  }
}

function almacenSesion() {
  try { return globalThis.sessionStorage; } catch { return undefined; }
}

/**
 * Respuestas de pago (Stripe). Devuelve true si navega, false si se queda, o null si no hay nada de pago
 * y se sigue con WhatsApp como siempre.
 */
function trasPago(resp, pedido, modo, datos, senal) {
  const entero = pedido.pagarAhora === true;
  const pago = crearPago(datos, { entero, senal });

  if (resp.pagado === true) {
    // Duplicado de un encargo ya pagado. Lo pagado lo dice la fila: la señal si era obligatoria; si no, el total
    // (sin señal solo se cobra cuando se pidió pagar ahora), aunque esta vez se haya elegido otra cosa.
    const pagadoYa = crearPago(datos, { entero: senal?.obligatoria !== true, senal });
    vaciarBandeja();
    pintarBandeja();
    irAWhatsApp(pagadoYa.mensaje, true, datos.codigo);
    return true;
  }

  if (esUrlPago(resp.pagoUrl)) {
    guardarPago(almacenSesion(), pago);
    recordarSenalServidor(pedido, datos, senal);
    // La bandeja se queda hasta que pago-ok confirme el pago; si cambia algo, el próximo envío estrena código.
    estado.bandeja.enviado = huella(pedido);
    guardarBandeja();
    if (modo === "whatsapp") {
      // Se pensaba reservar sin pagar, pero el servidor pide señal: se explica y se paga solo si se pulsa.
      mostrarHecho({
        titulo: "Falta pagar la señal",
        texto: `${textoSenal(senal, estado.datos.ajustes)} Tu encargo ${datos.codigo} está guardado, pero no queda reservado hasta pagarla.`,
        href: resp.pagoUrl,
        boton: `Pagar la señal (${eur(pago.importe)})`,
        wa: false,
      });
      return false;
    }
    mostrarHecho({
      titulo: "Abriendo el pago seguro…",
      texto: `Tu encargo ${datos.codigo} está guardado. Ahora pagas ${eur(pago.importe)} con tarjeta en Stripe; después volverás aquí para enviarlo por WhatsApp.`,
      href: resp.pagoUrl,
      boton: "Ir a pagar",
      wa: false,
    });
    location.href = resp.pagoUrl;
    return true;
  }

  if (resp.pagoPendiente === true) {
    avisoHoja("Ya estamos preparando el pago de este encargo. Espera un minuto y vuelve a pulsar.", { foco: true });
    return false;
  }

  if (resp.pagoError === true || resp.pagoUrl !== undefined) { // pagoUrl inválida: como si Stripe fallase
    // El encargo está guardado aunque Stripe haya fallado: la tienda se encarga de la señal.
    const conSenal = !entero || senal?.obligatoria === true;
    vaciarBandeja();
    pintarBandeja();
    mostrarHecho({
      titulo: "Tu encargo está guardado",
      texto: conSenal
        ? "No hemos podido abrir el pago. Tu encargo está guardado; te escribimos para la señal."
        : "No hemos podido abrir el pago. Tu encargo está guardado y puedes pagarlo al recoger.",
      href: urlWhatsApp(entero ? mensajeWhatsApp(datos) : pago.mensajePendiente),
      boton: "Enviar por WhatsApp",
    });
    return false;
  }
  return null;
}

/** Qué hacer con la respuesta del servidor. Devuelve true si la página navega. */
async function trasRespuesta(resp, pedido, modo = "whatsapp") {
  // Todo sale de lo que se envió (`pedido`), no de la bandeja, que podría haber cambiado.
  const local = {
    total: calcularTotal(pedido.lineas, estado.datos.catalogo),
    senal: senalLocal(pedido.fecha, pedido.movil, pedido.lineas),
  };

  if (resp.ok === true) {
    const total = resp.demo ? local.total : numero(resp.total) ?? local.total;
    const senal = !resp.demo && resp.senal && typeof resp.senal === "object" ? resp.senal : local.senal;
    const codigo = typeof resp.codigo === "string" && /^R-\d{4}$/.test(resp.codigo) ? resp.codigo : pedido.codigo;
    const datos = datosMensaje({ ...pedido, codigo }, { total, senal });
    if (typeof resp.quedan === "number") estado.datos.quedan = resp.quedan;
    if (!resp.demo) {
      const r = trasPago(resp, pedido, modo, datos, senal);
      if (r !== null) return r;
    }
    const mensaje = mensajeWhatsApp(datos);
    const nota = resp.duplicado && Math.abs(total - local.total) > 0.01
      ? "Ya teníamos un encargo con este código; te mostramos el que registramos." : "";
    vaciarBandeja();
    pintarBandeja();
    irAWhatsApp(mensaje, true, codigo, nota);
    return true;
  }

  switch (resp.error) {
    case "codigo_en_uso": // ya se reintentó una vez con otro código
      nuevoCodigo();
      avisoHoja("No hemos podido guardar tu encargo. Vuelve a intentarlo en un momento.", { foco: true });
      return false;
    case "cancelado":
      nuevoCodigo();
      avisoHoja("Ese encargo se canceló; puedes volver a enviarlo.", { foco: true });
      return false;
    case "agotada": {
      if (typeof resp.quedan === "number") estado.datos.quedan = Math.max(0, resp.quedan);
      const p = producto(pieza()?.id);
      depurarBandeja();
      pintarVitrina();
      pintarBandeja();
      pintarLineas();
      const q = quedanPieza();
      const nombre = p?.nombre ?? "la pieza de la semana";
      avisoHoja(q
        ? `Solo quedan ${q} de ${nombre}. Hemos ajustado tu bandeja: revísala y vuelve a enviarla.`
        : `Lo sentimos: ${nombre}, la pieza de la semana, se ha agotado. ${estado.bandeja.lineas.length
          ? "La hemos quitado de tu bandeja; puedes enviar el resto." : "Tu bandeja se ha quedado vacía."}`, { foco: true });
      return false;
    }
    case "fecha":
      marcarErrores(["fecha"], { servidor: true });
      return false;
    case "validacion": {
      const campos = Array.isArray(resp.campos) ? resp.campos : [];
      if (campos.includes("codigo")) nuevoCodigo();
      if (campos.includes("lineas")) avisoHoja("Tu bandeja está vacía.");
      if (!marcarErrores(campos, { servidor: true }) && !campos.includes("lineas")) {
        avisoHoja("Algo no ha ido bien. Vuelve a intentarlo.");
      }
      return false;
    }
    case "producto":
    case "cantidad":
      avisoHoja("Revisa tu bandeja: algún producto ha cambiado.", { foco: true });
      await recargarDatos();
      return false;
    default: {
      // "interno", timeout, red o una respuesta que no entendemos: el pedido va igual por WhatsApp.
      estado.bandeja.enviado = huella(pedido); // si luego cambia, el próximo envío estrena código
      guardarBandeja();
      irAWhatsApp(mensajeWhatsApp(datosMensaje(pedido, local), { noRegistrado: true }), false, pedido.codigo);
      return true;
    }
  }
}

// ---------- Arranque ----------

function pintarTodo() {
  pintarVentana(new Date());
  pintarFiltros();
  pintarVitrina();
  pintarBandeja();
  if ($("#hoja-bandeja").open) pintarLineas();
}

async function recargarDatos() {
  try { localStorage.removeItem("lm-datos"); } catch { /* sin almacenamiento */ }
  const d = await cargarDatos({ api: CONFIG.api, respaldo: CONFIG.respaldo }).catch(() => null);
  aplicarDatos(d);
}

function aplicarDatos(d) {
  estado.datos = completar(d);
  if (!estado.filtroElegido) estado.filtro = ventanaCarta(new Date(), estado.datos.ajustes).abierta ? "finde" : "todo";
  const { quitados, pieza: ajustada } = depurarBandeja();
  if (quitados) avisoVitrina("Hemos quitado de tu bandeja algo que ya no está en la carta.");
  else if (ajustada) avisoVitrina("Hemos ajustado tu bandeja a lo que queda de la pieza de la semana.");
  pintarTodo();
  $("main").dataset.origen = estado.datos.origen;
}

function conectar() {
  if (typeof ResizeObserver === "function") new ResizeObserver(medirBandeja).observe($("button.bandeja"));
  $(".filtros").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-filtro]");
    if (!b || b.dataset.filtro === estado.filtro) return;
    estado.filtro = b.dataset.filtro;
    estado.filtroElegido = true;
    $$(".filtros button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    pintarVitrina();
  });
  $(".escaparate__lista").addEventListener("click", (e) => {
    const b = e.target.closest(".ficha__mas");
    if (b && !b.disabled) anadir(b.closest(".ficha").dataset.id);
  });

  $("button.bandeja").addEventListener("click", abrirHoja);
  const hoja = $("#hoja-bandeja");
  hoja.addEventListener("keydown", atraparFoco);
  hoja.addEventListener("close", alCerrarHoja);
  hoja.addEventListener("cancel", (e) => { if (estado.enviando) e.preventDefault(); }); // Escape durante el envío
  hoja.addEventListener("click", (e) => {
    // Tocar fuera de la hoja (en el velo) la cierra.
    if (e.target !== hoja) return;
    const r = hoja.getBoundingClientRect();
    if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) cerrarHoja();
  });
  $(".hoja__cerrar").addEventListener("click", cerrarHoja);
  $(".hoja__seguir").addEventListener("click", cerrarHoja);
  $(".hoja__lineas").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-accion]");
    if (b && !b.disabled) cambiarLinea(b.closest(".linea").dataset.id, b.dataset.accion);
  });
  $("#f-fecha").addEventListener("change", pintarPago);
  $("#f-movil").addEventListener("change", consultarCliente);
  $("#f-movil").addEventListener("blur", consultarCliente);
  $(".pago-eleccion").addEventListener("change", actualizarBoton);

  const form = $("#form-encargo");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    enviarEncargo(form);
  });
  // Al corregir un campo, su error desaparece.
  form.addEventListener("input", (e) => {
    const campo = e.target.name;
    if (!CAMPOS.includes(campo)) return;
    controlDe(campo).forEach((el) => el.removeAttribute("aria-invalid"));
    const err = $(`#error-${campo}`);
    if (err) { err.hidden = true; err.textContent = ""; }
  });

  // Al volver de WhatsApp sin que la página se haya descargado (la app capturó el enlace).
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") liberarTraspaso();
  });
  // Volver atrás desde WhatsApp con la página en caché: se recupera el estado real.
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    liberarTraspaso();
    if (estado.enviando) return;
    estado.bandeja = leerBandeja();
    cerrarHoja();
    pintarTodo();
  });
}

function iniciar() {
  montarMarco("encargos");
  estado.datos = completar({ ...CONFIG.respaldo, quedan: null, origen: "respaldo" });
  estado.bandeja = leerBandeja();
  estado.filtro = ventanaCarta(new Date(), estado.datos.ajustes).abierta ? "finde" : "todo";
  pintarTiendas();
  conectar();
  pintarTodo();
  activarApariciones();
  cargarDatos({ api: CONFIG.api, respaldo: CONFIG.respaldo }).catch(() => null).then(aplicarDatos);
}

if (typeof document !== "undefined" && document.querySelector(".escaparate")) iniciar();
