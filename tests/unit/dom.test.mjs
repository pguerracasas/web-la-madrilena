import { test } from "node:test";
import assert from "node:assert/strict";
import { esc, eur, imagen, rutaFoto } from "../../js/lib/dom.js";
import { eur as eurPedido } from "../../js/lib/pedido.js";

test("esc escapa los caracteres peligrosos de HTML", () => {
  assert.equal(esc(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  assert.equal(esc(null), "");
  assert.equal(esc(undefined), "");
  assert.equal(esc(3), "3");
});

test("eur se reexporta de pedido.js", () => {
  assert.equal(eur, eurPedido);
  assert.equal(eur(1.55), "1,55 €");
});

test("imagen con nombre base genera <picture> con WebP 480/960/1600 y JPG de respaldo", () => {
  const html = imagen({ src: "obrador", alt: "El obrador", clase: "tira" });
  assert.match(html, /<picture>/);
  assert.match(html, /<source type="image\/webp" srcset="images\/obrador-480\.webp 480w, images\/obrador-960\.webp 960w, images\/obrador-1600\.webp 1600w" sizes="\(max-width: 760px\) 100vw, 50vw">/);
  assert.match(html, /<img src="images\/obrador\.jpg"/);
  assert.match(html, /loading="lazy"/);
  assert.match(html, /decoding="async"/);
  assert.match(html, /alt="El obrador"/);
  assert.match(html, /aspect-ratio:\s*4\/5/);
  assert.match(html, /class="foto tira"/);
  assert.doesNotMatch(html, /fetchpriority/);
});

test("imagen con prioridad carga en seguida y respeta la proporción pedida", () => {
  const html = imagen({ src: "bandeja-milhojas", alt: "", ratio: "16/9", prioridad: true });
  assert.match(html, /loading="eager"/);
  assert.match(html, /fetchpriority="high"/);
  assert.match(html, /aspect-ratio:\s*16\/9/);
  assert.match(html, /alt=""/);
});

test("imagen con URL pública devuelve un <img> directo", () => {
  const html = imagen({ src: "https://ejemplo.test/foto.jpg", alt: "Tarta" });
  assert.doesNotMatch(html, /<picture/);
  assert.match(html, /<img src="https:\/\/ejemplo\.test\/foto\.jpg"/);
  assert.match(html, /alt="Tarta"/);
});

test("imagen sin src devuelve el hueco diseñado con el nombre", () => {
  const html = imagen({ src: "", alt: "Cañitas", clase: "x" });
  assert.doesNotMatch(html, /<img|<picture/);
  assert.match(html, /class="hueco x"/);
  assert.match(html, /role="img"/);
  assert.match(html, /aria-label="Cañitas"/);
  assert.match(html, />Cañitas</);
});

test("imagen escapa todo lo que recibe", () => {
  const html = imagen({ src: 'a"><script>', alt: '"><b>', clase: '"x', ratio: '1"/1' });
  assert.doesNotMatch(html, /<script>|<b>|"x"|1"\/1/);
  const hueco = imagen({ src: "", alt: "<i>hola</i>" });
  assert.doesNotMatch(hueco, /<i>/);
});

test("rutaFoto: la columna foto de la hoja se lee igual en todas las páginas", () => {
  // Vacío: hueco diseñado.
  for (const v of ["", "   ", null, undefined]) assert.equal(rutaFoto(v), "");
  // Enlace público: tal cual.
  assert.equal(rutaFoto(" https://ejemplo.test/a/tarta.jpg "), "https://ejemplo.test/a/tarta.jpg");
  assert.equal(rutaFoto("HTTP://ejemplo.test/b.png"), "HTTP://ejemplo.test/b.png");
  // Archivo del repositorio: siempre images/productos/<nombre>, se escriba como se escriba.
  assert.equal(rutaFoto("milhojas"), "productos/milhojas");
  assert.equal(rutaFoto("productos/milhojas"), "productos/milhojas");
  assert.equal(rutaFoto("milhojas.jpg"), "productos/milhojas");
  assert.equal(rutaFoto("Milhojas.JPG"), "productos/Milhojas");
  assert.equal(rutaFoto("images/productos/bica.webp"), "productos/bica");
  assert.equal(rutaFoto("productos\\bica.png"), "productos/bica");
  assert.equal(rutaFoto(" tarta-santiago.jpeg "), "productos/tarta-santiago");
  // Y imagen() la convierte en el <picture> de images/productos/.
  assert.match(imagen({ src: rutaFoto("milhojas"), alt: "Milhojas" }), /<img src="images\/productos\/milhojas\.jpg"/);
});
