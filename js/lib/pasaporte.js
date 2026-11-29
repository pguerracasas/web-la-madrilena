// Pasaporte 1874: los 8 sellos de las especialidades. Lo usan el inicio (en pequeño) y el club.
import { CONFIG } from "../config.js";
import { esc } from "./dom.js";

const slug = (s) => String(s ?? "")
  .normalize("NFD").replace(/[̀-ͯ]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/**
 * Id estable de una especialidad: el suyo; si la hoja no lo trae, el del respaldo con el mismo
 * nombre ("Tarta de Santiago" → "tarta-santiago"); y si no, un slug del nombre.
 */
export function idEspecialidad(e) {
  if (e?.id) return slug(e.id);
  const nombre = slug(e?.nombre);
  const igual = (CONFIG.respaldo.especialidades ?? []).find((r) => slug(r.nombre) === nombre);
  return igual?.id ?? nombre;
}

/** Cuántos sellos salen estampados como ejemplo. */
export const EJEMPLOS = 2;

/**
 * Los 8 sellos en <li>. Los 2 primeros, estampados como ejemplo.
 * Con `botones`, cada sello es un <button> que abre la ficha `ficha` (aria-controls).
 */
export function htmlSellos(especialidades, { botones = false, ficha = "" } = {}) {
  return (especialidades ?? []).slice(0, 8).map((e, i) => {
    const ejemplo = i < EJEMPLOS;
    const clase = ejemplo ? "sello" : "sello sello--vacio";
    if (!botones) {
      return ejemplo
        ? `<li><span class="${clase}" aria-label="${esc(e.nombre)}: sello de ejemplo">${esc(e.nombre)}</span></li>`
        : `<li><span class="${clase}">${esc(e.nombre)}</span></li>`;
    }
    return `<li><button type="button" class="${clase}" data-especialidad="${esc(idEspecialidad(e))}"`
      + ` aria-expanded="false" aria-controls="${esc(ficha)}">${esc(e.nombre)}`
      + `${ejemplo ? '<span class="visualmente-oculto"> (ejemplo)</span>' : ""}</button></li>`;
  }).join("");
}
