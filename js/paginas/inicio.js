// Página: inicio (maqueta A · cinemática).
// Se pinta al momento con los datos de respaldo de config.js y se repinta lo vivo
// (estado, horno, carta, sellos) cuando llegan los datos de la hoja.
import { CONFIG } from "../config.js";
import { esc, eur, montarMarco, activarApariciones, imagen } from "../lib/dom.js";
import { cargarDatos } from "../lib/datos.js";
import { estadoTienda, proximaHornada, horaMadrid } from "../lib/horario.js";
import { ventanaCarta } from "../lib/pedido.js";

const $ = (sel, el = document) => el.querySelector(sel);

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const ORDEN_SEMANA = [1, 2, 3, 4, 5, 6, 0]; // de lunes a domingo
const FACHADAS = { churruca: "fachada-churruca", rosalia: "fachada-rosalia" };
const LLAMA = '<svg class="llama" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12.6 2.3c.4 3-1.3 4.6-2.9 6.2C8 10.2 6.3 12 6.3 15a5.7 5.7 0 0 0 11.4 0c0-2.2-1-3.9-2-5.2-.3 1.3-1 2.3-2.1 2.7.6-3.6-.2-7.4-1-10.2Z"/></svg>';

/** Completa lo que falte en los datos de la hoja con el respaldo (una respuesta incompleta no deja huecos). */
function completar(d) {
  const r = CONFIG.respaldo;
  const lista = (v, def) => (Array.isArray(v) ? v : def);
  const carta = d?.carta && Array.isArray(d.carta.productos) ? d.carta : r.carta;
  return {
    catalogo: lista(d?.catalogo, r.catalogo),
    carta: { productos: carta.productos, pieza: carta.pieza ?? null },
    hornadas: lista(d?.hornadas, r.hornadas),
    ajustes: d?.ajustes && typeof d.ajustes === "object" ? d.ajustes : r.ajustes,
    especialidades: d?.especialidades?.length ? d.especialidades : r.especialidades,
    quedan: typeof d?.quedan === "number" ? d.quedan : null,
    origen: d?.origen ?? "respaldo",
  };
}

const precio = (p) => (Number.isFinite(Number(p.precio)) && p.precio !== null && p.precio !== ""
  ? `${eur(Number(p.precio))} / ${p.unidad === "kg" ? "kg" : "ud"}` : "");

// ---------- Estado de las tiendas ----------

const aMin = (hhmm) => { const [h, m] = String(hhmm).split(":").map(Number); return h * 60 + m; };

/** Minutos que faltan para que abra la tienda (Infinity si no abre en la semana). */
function minutosHastaAbrir(horario, ahora) {
  const t = horaMadrid(ahora);
  const ya = t.h * 60 + t.min;
  for (let i = 0; i <= 7; i++) {
    const d = (t.diaSemana + i) % 7;
    const tramos = (horario?.[d] ?? horario?.[String(d)] ?? []).map(([ini]) => aMin(ini)).sort((a, b) => a - b);
    const ini = tramos.find((m) => i > 0 || m > ya);
    if (ini !== undefined) return i * 1440 + ini - ya;
  }
  return Infinity;
}

/** "Abierto ahora · Churruca hasta las 21:00" o la tienda que antes abre. */
export function pintarEstado(ahora = new Date()) {
  const caja = $(".portada__estado");
  if (!caja) return;
  const estados = CONFIG.tiendas.map((t) => ({ t, e: estadoTienda(t.horario, ahora) }));
  if (!estados.length) { caja.textContent = ""; return; }
  const abiertas = estados.filter((x) => x.e.abierto);
  if (abiertas.length) {
    const hasta = (x) => x.e.texto.replace(/^Abierto\s*·\s*/, "");
    const cierre = (x) => aMin((hasta(x).match(/\d{1,2}:\d{2}/) || ["0:00"])[0]);
    const elegida = abiertas.reduce((a, b) => (cierre(b) > cierre(a) ? b : a));
    caja.innerHTML = `<span class="punto" aria-hidden="true"></span>Abierto ahora<br> ${esc(elegida.t.nombre)} ${esc(hasta(elegida))}`;
    return;
  }
  const proxima = estados
    .map((x) => ({ ...x, falta: minutosHastaAbrir(x.t.horario, ahora) }))
    .reduce((a, b) => (b.falta < a.falta ? b : a));
  const cuando = proxima.e.texto.replace(/^Cerrado\s*·?\s*/, "");
  caja.innerHTML = `<span class="punto punto--cerrado" aria-hidden="true"></span>Cerrado ahora`
    + (cuando ? `<br> ${esc(proxima.t.nombre)} ${esc(cuando)}` : "");
}

/** Píldora "En el horno" (solo si hay una hornada en la próxima hora). */
export function pintarHorno(hornadas, ahora = new Date()) {
  const pildora = $(".portada__horno");
  if (!pildora) return;
  const h = proximaHornada(hornadas, ahora);
  if (!h) { pildora.hidden = true; pildora.innerHTML = ""; return; }
  pildora.innerHTML = `${LLAMA}<span>En el horno · ${esc(h.producto)} · sale a las ${esc(h.hora)}</span>`;
  pildora.hidden = false;
}

// ---------- Carta del finde ----------

function pintarCarta(d, ahora) {
  const ventana = ventanaCarta(ahora, d.ajustes);
  const etiqueta = $(".carta__ventana");
  etiqueta.textContent = ventana.texto;
  etiqueta.parentElement.classList.toggle("cabeza__etiqueta--abierta", ventana.abierta);

  const porId = new Map(d.catalogo.map((p) => [p.id, p]));
  const productos = d.carta.productos.map((id) => porId.get(id)).filter(Boolean);
  const pieza = d.carta.pieza && porId.get(d.carta.pieza.id);

  const cajaPieza = $(".carta__pieza");
  if (pieza) {
    const unidades = Number(d.carta.pieza.unidades) || 0;
    const quedan = typeof d.quedan === "number" ? Math.max(0, d.quedan) : null;
    const cuenta = quedan === null
      ? (unidades ? `<p class="pieza__cuenta">Solo ${unidades} unidades por semana</p>` : "")
      : `<p class="pieza__cuenta pieza__cuenta--viva">${quedan ? `Quedan ${quedan} de ${unidades}` : "Agotada esta semana"}</p>
         <div class="pieza__barra" role="presentation"><span style="width:${unidades ? Math.min(100, (quedan / unidades) * 100) : 0}%"></span></div>`;
    cajaPieza.innerHTML = `
      <article class="pieza">
        <div class="pieza__sello sello" aria-hidden="true">Pieza<br>de la<br>semana</div>
        <div class="pieza__cuerpo">
          <p class="mono pieza__etiqueta">Pieza de la semana</p>
          <h3 class="pieza__nombre">${esc(pieza.nombre)}</h3>
          ${pieza.descripcion ? `<p class="pieza__desc">${esc(pieza.descripcion)}</p>` : ""}
          ${precio(pieza) ? `<p class="pieza__precio mono">${esc(precio(pieza))}</p>` : ""}
        </div>
        <div class="pieza__lado">
          ${cuenta}
          <a class="btn" href="encargos.html#carta">Reservar la pieza</a>
        </div>
      </article>`;
  } else {
    cajaPieza.innerHTML = "";
  }

  $(".vitrina__lista").innerHTML = productos.map((p) => `
        <li class="vitrina__pieza">
          <a href="encargos.html#carta">
            ${imagen({ src: p.foto, alt: p.nombre, ratio: "4/5", sizes: "(max-width: 760px) 75vw, 18rem" })}
            ${pieza && p.id === pieza.id ? '<span class="vitrina__etiqueta">Pieza de la semana</span>' : ""}
            <span class="vitrina__info">
              <span class="vitrina__nombre">${esc(p.nombre)}</span>
              <span class="vitrina__precio mono">${esc(precio(p))}</span>
            </span>
          </a>
        </li>`).join("");
}

// ---------- Club ----------

function pintarSellos(especialidades) {
  $(".club__sellos").innerHTML = especialidades.slice(0, 8).map((e, i) => (i < 2
    ? `<li><span class="sello" aria-label="${esc(e.nombre)}: sello de ejemplo">${esc(e.nombre)}</span></li>`
    : `<li><span class="sello sello--vacio">${esc(e.nombre)}</span></li>`)).join("");
}

// ---------- Tiendas ----------

const sinCero = (hhmm) => { const [h, m] = String(hhmm).split(":"); return `${+h}:${m}`; };

/** Agrupa los días seguidos (de lunes a domingo) que tienen el mismo horario. */
export function horarioAgrupado(horario) {
  const texto = (d) => {
    const tr = (horario?.[d] ?? horario?.[String(d)] ?? []).slice().sort((a, b) => aMin(a[0]) - aMin(b[0]));
    return tr.length ? tr.map(([a, b]) => `${sinCero(a)}–${sinCero(b)}`).join(" y ") : "Cerrado";
  };
  const grupos = [];
  for (const d of ORDEN_SEMANA) {
    const t = texto(d);
    const ultimo = grupos.at(-1);
    if (ultimo && ultimo.horas === t) ultimo.dias.push(d);
    else grupos.push({ dias: [d], horas: t });
  }
  return grupos.map(({ dias, horas }) => {
    const ini = DIAS[dias[0]], fin = DIAS[dias.at(-1)].toLowerCase();
    const nombre = dias.length === 1 ? ini : dias.length === 2 ? `${ini} y ${fin}` : `${ini} a ${fin}`;
    return { dias: nombre, horas };
  });
}

export function pintarTiendas(ahora = new Date()) {
  const lista = $(".tiendas__lista");
  if (!lista) return;
  lista.innerHTML = CONFIG.tiendas.map((t) => {
    const e = estadoTienda(t.horario, ahora);
    const filas = horarioAgrupado(t.horario).map((g) => `
              <div><dt>${esc(g.dias)}</dt><dd>${esc(g.horas)}</dd></div>`).join("");
    const enlace = (u) => (/^https:\/\//i.test(String(u ?? "").trim()) ? String(u).trim() : "");
    const mapa = enlace(t.mapa);
    const resenas = enlace(t.resenas);
    const fuera = '<span class="visualmente-oculto"> (se abre en otra pestaña)</span>';
    const botones = [
      mapa && `<a class="btn" href="${esc(mapa)}" target="_blank" rel="noopener">Cómo llegar${fuera}</a>`,
      resenas && `<a class="btn btn--sec" href="${esc(resenas)}" target="_blank" rel="noopener">Déjanos una reseña${fuera}</a>`,
    ].filter(Boolean).join("");
    return `
          <article class="tienda">
            ${imagen({ src: FACHADAS[t.id] ?? "", alt: `La tienda de ${t.nombre}`, ratio: "16/9", clase: "tienda__foto", sizes: "(max-width: 760px) 100vw, 50vw" })}
            <div class="tienda__cuerpo">
              <p class="tienda__estado mono"><span class="punto${e.abierto ? "" : " punto--cerrado"}" aria-hidden="true"></span>${esc(e.texto)}</p>
              <h3 class="tienda__nombre">${esc(t.nombre)}</h3>
              <p class="tienda__direccion">${esc(t.direccion)}</p>
              <dl class="tienda__horario" aria-label="Horario de ${esc(t.nombre)}">${filas}
              </dl>
              ${botones ? `<p class="tienda__acciones">${botones}</p>` : ""}
            </div>
          </article>`;
  }).join("");
}

// ---------- Fotos fijas y desayunos ----------

function pintarFotos() {
  $(".portada__fondo").innerHTML = imagen({ src: "bandeja-milhojas", alt: "", ratio: "auto", prioridad: true, sizes: "100vw" });
  document.querySelectorAll(".casa__foto[data-foto]").forEach((f) => {
    f.insertAdjacentHTML("afterbegin", imagen({ src: f.dataset.foto, alt: f.dataset.alt, ratio: "4/5", sizes: "(max-width: 760px) 100vw, 33vw" }));
  });
  const des = $(".desayunos__foto");
  des.innerHTML = imagen({ src: des.dataset.foto, alt: des.dataset.alt, ratio: "4/5", sizes: "(max-width: 760px) 100vw, 45vw" });
}

function pintarDesayunos() {
  const D = CONFIG.desayunos;
  const desde = Math.min(...D.formatos.map((f) => Number(f.precio)));
  $(".desayunos__precio").innerHTML = `<span class="desayunos__desde">Desde <b>${esc(eur(desde))}</b> por persona</span>`
    + `<span class="mono">${D.formatos.length} formatos · mínimo ${esc(D.minimoPersonas)} personas</span>`;
}

// ---------- Arranque ----------

function pintarVivo(d) {
  const ahora = new Date();
  pintarEstado(ahora);
  pintarHorno(d.hornadas, ahora);
  pintarCarta(d, ahora);
  pintarSellos(d.especialidades);
  pintarTiendas(ahora);
}

function iniciar() {
  montarMarco("inicio", { transparente: true });
  pintarFotos();
  pintarDesayunos();
  let datos = completar({ ...CONFIG.respaldo, quedan: null, origen: "respaldo" });
  pintarVivo(datos);
  activarApariciones();

  cargarDatos({ api: CONFIG.api, respaldo: CONFIG.respaldo })
    .catch(() => null)
    .then((d) => {
      datos = completar(d);
      pintarVivo(datos);
      $("main").dataset.origen = datos.origen;
    });

  // El estado y el horno cambian con la hora: se refrescan cada minuto.
  setInterval(() => {
    const ahora = new Date();
    pintarEstado(ahora);
    pintarHorno(datos.hornadas, ahora);
  }, 60000);
}

if (typeof document !== "undefined" && document.querySelector(".portada")) iniciar();
