import { test } from "node:test";
import assert from "node:assert/strict";
import { idEspecialidad, htmlSellos } from "../../js/lib/pasaporte.js";
import { CONFIG } from "../../js/config.js";

const R = CONFIG.respaldo.especialidades;

test("las especialidades de respaldo traen los ids de images/README.md", () => {
  assert.deepEqual(R.map((e) => e.id), ["milhojas", "canitas", "empanada", "bica", "roscon", "palmera", "tarta-santiago", "pan-maiz"]);
});

test("idEspecialidad usa el id, el del respaldo con el mismo nombre o un slug del nombre", () => {
  assert.equal(idEspecialidad({ id: "bica", nombre: "Otra" }), "bica");
  assert.equal(idEspecialidad({ nombre: "Tarta de Santiago" }), "tarta-santiago");
  assert.equal(idEspecialidad({ nombre: " cañitas " }), "canitas");
  assert.equal(idEspecialidad({ nombre: "Filloas de crema" }), "filloas-de-crema");
  assert.equal(idEspecialidad({ nombre: "Pan <de> maíz!" }), "pan-maiz");
  assert.equal(idEspecialidad({ nombre: "Bollo <de> leche!" }), "bollo-de-leche");
  assert.equal(idEspecialidad({ id: "<x>", nombre: "Roscón" }), "x");
});

test("htmlSellos pinta 8 sellos, 2 de ejemplo, y escapa los nombres", () => {
  const lista = [{ nombre: "<b>Hola</b>", descripcion: "" }, ...R.slice(1), { nombre: "Novena" }];
  const html = htmlSellos(lista);
  assert.equal((html.match(/<li>/g) || []).length, 8);
  assert.equal((html.match(/sello--vacio/g) || []).length, 6);
  assert.match(html, /&lt;b&gt;Hola&lt;\/b&gt;/);
  assert.doesNotMatch(html, /Novena/);
  assert.doesNotMatch(html, /<button/);
});

test("htmlSellos con botones: aria-expanded, data-especialidad y «(ejemplo)» oculto", () => {
  const html = htmlSellos(R, { botones: true, ficha: "ficha-x" });
  assert.equal((html.match(/<button type="button"/g) || []).length, 8);
  assert.equal((html.match(/aria-expanded="false"/g) || []).length, 8);
  assert.equal((html.match(/aria-controls="ficha-x"/g) || []).length, 8);
  assert.equal((html.match(/<span class="visualmente-oculto"> \(ejemplo\)<\/span>/g) || []).length, 2);
  assert.match(html, /data-especialidad="tarta-santiago"/);
});
