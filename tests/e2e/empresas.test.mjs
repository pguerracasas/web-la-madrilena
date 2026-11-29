// Empresas (Desayunos 1874): formatos, calculadora por persona, Viernes Madrileño y solicitud.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { abrir, sinErrores, sinScrollHorizontal, terminar } from "./ayuda.mjs";
import { CONFIG } from "../../js/config.js";

after(terminar);

// Domingo 29 de noviembre de 2026, 10:42 en Madrid: con 48 h, el primer día posible es el martes 1 de diciembre.
const HORA = "2026-11-29T09:42:00Z";
const R = CONFIG.respaldo;
const datosApi = { ok: true, catalogo: R.catalogo, carta: R.carta, hornadas: [], ajustes: R.ajustes, especialidades: R.especialidades, quedan: null };
const OK = { ok: true, codigo: "E-1234" };

const abrirEmpresas = (opciones = {}) => {
  const { respuestas = {}, ...resto } = opciones;
  return abrir("empresas.html", { hora: HORA, ...resto, respuestas: { datos: datosApi, empresa: OK, ...respuestas } });
};

const calculo = (page) => page.locator(".calculo");
const elegirFormato = (page, nombre) => page.locator(".formato", { hasText: nombre }).click();
const elegirFrecuencia = (page, texto) => page.locator(".frecuencia .opcion", { hasText: texto }).click();
const solicitudes = (llamadas) => llamadas.filter((l) => l.accion === "empresa");
const enviarSolicitud = (page) => page.getByRole("button", { name: "Solicitar Desayunos 1874" }).click();
const gracias = (page) => page.locator(".gracias");

async function personas(page, n) {
  const campo = page.locator("#e-personas");
  await campo.fill(String(n));
  await campo.blur();
}

async function rellenar(page, {
  formato = "Reunión", n = 12, fecha = "2026-12-02", empresa = "Gestoría Atlántico", cif = "", direccion = "Rúa do Príncipe, 22, 2.º",
  contacto = "Lucía Pereira", telefono = "986 12 34 56", email = "", rgpd = true,
} = {}) {
  if (formato) await elegirFormato(page, formato);
  if (n) await personas(page, n);
  if (fecha) await page.locator("#e-fecha").fill(fecha);
  if (empresa) await page.locator("#e-empresa").fill(empresa);
  if (cif) await page.locator("#e-cif").fill(cif);
  if (direccion) await page.locator("#e-direccion").fill(direccion);
  if (contacto) await page.locator("#e-contacto").fill(contacto);
  if (telefono) await page.locator("#e-telefono").fill(telefono);
  if (email) await page.locator("#e-email").fill(email);
  if (rgpd) await page.locator("#e-rgpd").check();
}

const textoWa = async (enlace) => new URL(await enlace.getAttribute("href")).searchParams.get("text");

// ---------- Portada, pasos y preguntas ----------

test("portada sobria con la foto de la oficina, el titular, los 4 pasos y las preguntas", async () => {
  const { page, cerrar } = await abrirEmpresas();
  try {
    assert.equal(await page.locator("main h1").innerText(), "Desayunos y reuniones con producto del día, en tu oficina antes de las 9");
    const lead = (await page.locator(".portada-emp").innerText()).replace(/\s+/g, " ");
    assert.match(lead, /Precio cerrado por persona, entrega con nuestro reparto y una sola factura al mes\. La primera bandeja de prueba es gratis\./);
    const foto = page.locator(".portada-emp img");
    assert.match(await foto.getAttribute("src"), /oficina-bandeja\.jpg$/);
    assert.ok((await foto.getAttribute("alt")).length > 10, "la foto necesita un alt");

    const pasos = (await page.locator(".pasos li").allInnerTexts()).map((t) => t.replace(/\s+/g, " "));
    assert.equal(pasos.length, 4);
    assert.match(pasos[0], /Pide con 48 h/);
    assert.match(pasos[1], /Se hace en el obrador/);
    assert.match(pasos[2], /Llega antes de las 9:00 con nuestro reparto/);
    assert.match(pasos[3], /Una factura al mes/);

    const faq = (await page.locator(".preguntas").innerText()).replace(/\s+/g, " ");
    assert.match(faq, /centro de Vigo/);
    assert.match(faq, /8 personas/);
    assert.match(faq, /alergias/i);
    assert.match(faq, /notas/i);
    assert.match(faq, /CIF/);

    // Más sobria: el titular no lleva el rojo de la marca.
    const color = await page.locator("main h1").evaluate((el) => getComputedStyle(el).color);
    assert.equal(color, "rgb(31, 23, 18)");
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

// ---------- Formatos y calculadora ----------

test("los 3 formatos son tarjetas con foto (o hueco), precio por persona y lo que incluyen; Desayuno por defecto", async () => {
  const { page, cerrar } = await abrirEmpresas();
  try {
    const tarjetas = page.locator(".formato");
    assert.equal(await tarjetas.count(), 3);
    const textos = (await tarjetas.allInnerTexts()).map((t) => t.replace(/\s+/g, " "));
    assert.match(textos[0], /Desayuno.*4,50 € \/ persona.*Mini croissant, napolitana y bica/);
    assert.match(textos[1], /Reunión.*6,00 € \/ persona.*Lo del desayuno \+ empanada y bocaditos salados/);
    assert.match(textos[2], /Celebración.*8,00 € \/ persona.*Pasteles, milhojas y tarta con mensaje/);
    assert.equal(await page.locator(".formato .hueco, .formato .foto").count(), 3);
    assert.equal(await page.locator('input[name="formato"][value="desayuno"]').isChecked(), true);
    assert.equal(await page.locator("#e-personas").inputValue(), "8");
    assert.equal(await calculo(page).innerText(), "8 personas × 4,50 € = 36,00 €");
  } finally { await cerrar(); }
});

test("«Reunión» con 12 personas da 72,00 €; «Cada viernes» añade unos 288,00 € al mes", async () => {
  const { page, cerrar } = await abrirEmpresas();
  try {
    await elegirFormato(page, "Reunión");
    await personas(page, 12);
    assert.equal(await calculo(page).getAttribute("aria-live"), "polite");
    assert.match(await calculo(page).innerText(), /12 personas × 6,00 € = 72,00 €/);
    assert.doesNotMatch(await calculo(page).innerText(), /al mes/);

    await elegirFrecuencia(page, "Cada viernes");
    const texto = (await calculo(page).innerText()).replace(/\s+/g, " ");
    assert.match(texto, /12 personas × 6,00 € = 72,00 €/);
    assert.match(texto, /Unos 288,00 € al mes, en una sola factura\./);

    await elegirFrecuencia(page, "Un día");
    assert.doesNotMatch(await calculo(page).innerText(), /288/);
  } finally { await cerrar(); }
});

test("al escribir 3 personas y salir del campo se corrige a 8, con un aviso educado", async () => {
  const { page, cerrar } = await abrirEmpresas();
  try {
    await personas(page, 3);
    assert.equal(await page.locator("#e-personas").inputValue(), "8");
    const nota = page.locator(".personas__nota");
    assert.equal(await nota.innerText(), "Mínimo 8 personas");
    assert.equal(await nota.getAttribute("aria-live"), "polite");
    assert.match(await calculo(page).innerText(), /^8 personas/);

    await personas(page, 500);
    assert.equal(await page.locator("#e-personas").inputValue(), "200");
    await personas(page, "");
    assert.equal(await page.locator("#e-personas").inputValue(), "8");
  } finally { await cerrar(); }
});

test("los botones − y + cambian de uno en uno, sin bajar de 8, y miden 48 px", async () => {
  const { page, cerrar } = await abrirEmpresas();
  try {
    const mas = page.getByRole("button", { name: "Añadir una persona" });
    const menos = page.getByRole("button", { name: "Quitar una persona" });
    for (const b of [mas, menos]) {
      const caja = await b.boundingBox();
      assert.ok(caja.width >= 48 && caja.height >= 48, `${caja.width}x${caja.height}`);
    }
    await mas.click();
    await mas.click();
    assert.equal(await page.locator("#e-personas").inputValue(), "10");
    assert.match(await calculo(page).innerText(), /^10 personas × 4,50 € = 45,00 €/);
    await menos.click();
    await menos.click();
    await menos.click();
    assert.equal(await page.locator("#e-personas").inputValue(), "8");
    assert.equal(await page.locator(".personas__nota").innerText(), "Mínimo 8 personas");
  } finally { await cerrar(); }
});

// ---------- Fecha ----------

test("la fecha empieza con 48 h de antelación; con «Cada viernes» se llama «Primer día» y tiene que ser viernes", async () => {
  const { page, llamadas, cerrar } = await abrirEmpresas();
  try {
    const fecha = page.locator("#e-fecha");
    assert.equal(await fecha.getAttribute("min"), "2026-12-01");
    assert.equal(await page.locator('label[for="e-fecha"]').innerText(), "Día");

    await rellenar(page, { fecha: "2026-11-30" });
    await enviarSolicitud(page);
    await page.locator("#error-fecha").waitFor();
    assert.match(await page.locator("#error-fecha").innerText(), /martes, 1 de diciembre/);

    await elegirFrecuencia(page, "Cada viernes");
    assert.equal(await page.locator('label[for="e-fecha"]').innerText(), "Primer día");
    await fecha.fill("2026-12-03"); // jueves
    await enviarSolicitud(page);
    await page.locator("#error-fecha").getByText("Elige un viernes").waitFor();
    assert.equal(await fecha.getAttribute("aria-invalid"), "true");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "e-fecha");
    assert.equal(solicitudes(llamadas).length, 0);

    await fecha.fill("2026-12-04"); // viernes
    await enviarSolicitud(page);
    await gracias(page).waitFor();
    const [s] = solicitudes(llamadas);
    assert.equal(s.frecuencia, "semanal");
    assert.equal(s.fecha, "2026-12-04");
    const texto = await textoWa(gracias(page).locator('a[href^="https://wa.me/"]'));
    assert.match(texto, /12 personas, cada viernes desde el 4 de diciembre; con bandeja de prueba\./);
    assert.doesNotMatch(texto, /viernes desde el viernes/);
  } finally { await cerrar(); }
});

// ---------- Envío ----------

test("el envío lleva formato «Reunión», 12 personas, importe «72.00» y el resto de datos del contrato", async () => {
  const { page, llamadas, cerrar } = await abrirEmpresas();
  try {
    await rellenar(page, { cif: "b-12345678", telefono: "+34 986 12 34 56", email: "lucia@gestoria.example" });
    await page.locator("#e-notas").fill("Una persona celíaca.");
    await enviarSolicitud(page);
    await gracias(page).waitFor();
    const [s] = solicitudes(llamadas);
    assert.deepEqual(
      { empresa: s.empresa, cif: s.cif, direccion: s.direccion, contacto: s.contacto, telefono: s.telefono, email: s.email, formato: s.formato, personas: s.personas, frecuencia: s.frecuencia, fecha: s.fecha, importe: s.importe, prueba: s.prueba, rgpd: s.rgpd, notas: s.notas },
      { empresa: "Gestoría Atlántico", cif: "B12345678", direccion: "Rúa do Príncipe, 22, 2.º", contacto: "Lucía Pereira", telefono: "986123456", email: "lucia@gestoria.example", formato: "Reunión", personas: 12, frecuencia: "puntual", fecha: "2026-12-02", importe: "72.00", prueba: "si", rgpd: "si", notas: "Una persona celíaca." },
    );
    assert.equal(solicitudes(llamadas).length, 1);
  } finally { await cerrar(); }
});

test("sin la bandeja de prueba, «prueba» va vacía; la casilla viene marcada", async () => {
  const { page, llamadas, cerrar } = await abrirEmpresas();
  try {
    const prueba = page.locator("#e-prueba");
    assert.equal(await prueba.isChecked(), true);
    assert.match(await page.locator('label:has(#e-prueba)').innerText(), /Queremos empezar con la bandeja de prueba gratis/);
    await rellenar(page);
    await prueba.uncheck();
    await enviarSolicitud(page);
    await gracias(page).waitFor();
    assert.equal(solicitudes(llamadas)[0].prueba, "");
    const texto = await textoWa(gracias(page).locator('a[href^="https://wa.me/"]'));
    assert.doesNotMatch(texto, /bandeja de prueba/);
  } finally { await cerrar(); }
});

test("con {ok:true, codigo:\"E-1234\"} se ve el agradecimiento y un enlace wa.me con el nombre de la empresa", async () => {
  const { page, cerrar } = await abrirEmpresas({ reducedMotion: "reduce" });
  try {
    await rellenar(page);
    await enviarSolicitud(page);
    const g = gracias(page);
    await g.waitFor();
    const texto = (await g.innerText()).replace(/\s+/g, " ");
    assert.match(texto, /¡Gracias, Lucía!/);
    assert.doesNotMatch(texto, /Pereira/);
    assert.match(texto, /Tu código: E-1234/);
    assert.match(texto, /Te llamamos en menos de 24 h laborables para confirmar\./);
    assert.doesNotMatch(texto, /modo demo/i);
    assert.equal(await page.locator("#form-empresa").isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("gracias__titulo")), true);

    const wa = g.locator('a[href^="https://wa.me/"]');
    assert.equal(await wa.count(), 1);
    assert.match(await wa.getAttribute("href"), new RegExp(`^https://wa\\.me/${CONFIG.whatsapp}\\?text=`));
    assert.equal(await textoWa(wa),
      "Hola, somos Gestoría Atlántico. Solicitud E-1234: Desayunos 1874, formato Reunión, 12 personas, un día: el miércoles, 2 de diciembre; con bandeja de prueba. Contacto: Lucía Pereira.");
    assert.equal(await sinScrollHorizontal(page), true);
    assert.deepEqual(sinErrores(page), []);
  } finally { await cerrar(); }
});

test("las notas viajan también en el WhatsApp", async () => {
  const { page, cerrar } = await abrirEmpresas();
  try {
    await rellenar(page);
    assert.equal(await page.locator("#e-notas").getAttribute("maxlength"), "300");
    await page.locator("#e-notas").fill("Dos personas sin gluten");
    await enviarSolicitud(page);
    await gracias(page).waitFor();
    const texto = await textoWa(gracias(page).locator('a[href^="https://wa.me/"]'));
    assert.match(texto, /Contacto: Lucía Pereira\. Notas: Dos personas sin gluten\.$/);
  } finally { await cerrar(); }
});

test("en modo demo (API vacía) el código es E-DEMO, con «(modo demo)»", async () => {
  const { page, cerrar } = await abrirEmpresas({ api: "" });
  try {
    await rellenar(page);
    await enviarSolicitud(page);
    await gracias(page).waitFor();
    const texto = (await gracias(page).innerText()).replace(/\s+/g, " ");
    assert.match(texto, /Tu código: E-DEMO/);
    assert.match(texto, /\(modo demo\)/);
  } finally { await cerrar(); }
});

// ---------- Validación ----------

test("con el formulario vacío, cada campo obligatorio dice qué falta y el foco va al primero", async () => {
  const { page, llamadas, cerrar } = await abrirEmpresas();
  try {
    await enviarSolicitud(page);
    for (const c of ["fecha", "empresa", "direccion", "contacto", "telefono", "rgpd"]) {
      assert.equal(await page.locator(`#error-${c}`).isVisible(), true, `falta el error de ${c}`);
    }
    for (const c of ["cif", "email"]) {
      assert.equal(await page.locator(`#error-${c}`).isVisible(), false, `${c} es opcional`);
    }
    assert.equal(await page.evaluate(() => document.activeElement?.id), "e-fecha");
    assert.equal(solicitudes(llamadas).length, 0);
    await page.locator("#e-empresa").fill("Gestoría Atlántico");
    assert.equal(await page.locator("#error-empresa").isVisible(), false);
  } finally { await cerrar(); }
});

test("teléfono fijo o móvil de 9 cifras; CIF y correo, si se escriben, con formato válido", async () => {
  const { page, llamadas, cerrar } = await abrirEmpresas();
  try {
    await rellenar(page, { telefono: "12345", cif: "B123", email: "lucia@" });
    await enviarSolicitud(page);
    await page.locator("#error-telefono").waitFor();
    assert.match(await page.locator("#error-telefono").innerText(), /9 cifras/);
    assert.equal(await page.locator("#error-cif").isVisible(), true);
    assert.equal(await page.locator("#error-email").isVisible(), true);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "e-cif");
    assert.equal(solicitudes(llamadas).length, 0);

    for (const [tel, esperado] of [["0034 986-12-34-56", "986123456"], ["600 11 22 33", "600112233"]]) {
      await page.locator("#e-telefono").fill(tel);
      await page.locator("#e-cif").fill("");
      await page.locator("#e-email").fill("");
      await enviarSolicitud(page);
      await gracias(page).waitFor();
      assert.equal(solicitudes(llamadas).at(-1).telefono, esperado);
      await page.evaluate(() => { document.querySelector(".gracias").hidden = true; document.querySelector("#form-empresa").hidden = false; });
    }
  } finally { await cerrar(); }
});

test("si el servidor rechaza un campo, el error sale en ese campo", async () => {
  const { page, cerrar } = await abrirEmpresas({ respuestas: { empresa: { ok: false, error: "validacion", campos: ["direccion"] } } });
  try {
    await rellenar(page);
    await enviarSolicitud(page);
    await page.locator("#error-direccion").waitFor();
    assert.equal(await page.locator("#e-direccion").getAttribute("aria-invalid"), "true");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "e-direccion");
    assert.equal(await gracias(page).isVisible(), false);
    assert.equal(await page.getByRole("button", { name: "Solicitar Desayunos 1874" }).isEnabled(), true);
  } finally { await cerrar(); }
});

test("el botón se bloquea mientras se envía y, si falla, ofrece WhatsApp sin código", async () => {
  let soltar;
  const espera = new Promise((r) => { soltar = r; });
  const { page, llamadas, cerrar } = await abrirEmpresas({ respuestas: { empresa: async () => { await espera; return { ok: false, error: "interno" }; } } });
  try {
    await rellenar(page);
    const boton = page.locator("#form-empresa button[type=submit]");
    await boton.click();
    await page.waitForFunction(() => document.querySelector("#form-empresa button[type=submit]").disabled);
    await boton.dispatchEvent("click"); // un segundo toque no manda otra solicitud
    soltar();
    const aviso = page.locator(".pedido__aviso");
    await aviso.getByText("No hemos podido enviar la solicitud. Escríbenos por WhatsApp y te atendemos.").waitFor();
    assert.equal(await aviso.getAttribute("role"), "alert");
    const wa = aviso.locator('a[href^="https://wa.me/"]');
    const texto = await textoWa(wa);
    assert.match(texto, /^Hola, somos Gestoría Atlántico\./);
    assert.match(texto, /formato Reunión, 12 personas/);
    assert.doesNotMatch(texto, /E-\d/);
    assert.equal(await boton.isEnabled(), true);
    assert.equal(solicitudes(llamadas).length, 1);
    assert.equal(await gracias(page).isVisible(), false);
  } finally { await cerrar(); }
});

test("si la red falla, sale el mismo aviso", async () => {
  const { page, cerrar } = await abrirEmpresas();
  try {
    await page.route((u) => u.href.startsWith("https://api.test/exec"), (route) =>
      (route.request().method() === "POST" ? route.abort("failed") : route.fallback()));
    await rellenar(page);
    await enviarSolicitud(page);
    await page.locator(".pedido__aviso").getByText(/Escríbenos por WhatsApp y te atendemos/).waitFor();
  } finally { await cerrar(); }
});

test("si la hoja no contesta en 8 s, sale el aviso", async () => {
  const { page, cerrar } = await abrirEmpresas({ respuestas: { empresa: () => new Promise(() => {}) } });
  try {
    await page.clock.install();
    await rellenar(page);
    await enviarSolicitud(page);
    await page.waitForFunction(() => document.querySelector("#form-empresa button[type=submit]").disabled);
    await page.clock.runFor(7900);
    assert.equal(await page.locator(".pedido__aviso").isVisible(), false);
    await page.clock.runFor(200);
    await page.locator(".pedido__aviso").getByText(/No hemos podido enviar la solicitud/).waitFor();
  } finally { await cerrar(); }
});

test("tras la solicitud no queda ningún dato personal en el navegador", async () => {
  const { page, cerrar } = await abrirEmpresas();
  try {
    await rellenar(page);
    await enviarSolicitud(page);
    await gracias(page).waitFor();
    const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    assert.doesNotMatch(guardado, /Gestoría|Lucía|986|Príncipe/);
  } finally { await cerrar(); }
});

// ---------- Tamaños ----------

const INFORMATIVOS = [".portada-emp .lead", ".portada-emp__datos li", ".pasos p", ".formato__precio", ".formato__incluye", ".opcion__dir", ".campo__ayuda", ".campo__error", ".personas__nota", ".calculo", ".preguntas dd", ".pedido__legal", ".gracias p"];
const medir = (page, raices) => page.evaluate(({ informativos, raices }) => {
  const visible = (el) => {
    const b = el.getBoundingClientRect();
    return b.width > 1 && b.height > 1 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const nombre = (el) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} «${el.textContent.trim().slice(0, 30)}»`;
  const pequenos = [], flojos = [], chicos = [];
  let total = 0;
  for (const el of document.querySelectorAll(raices.map((r) => `${r} *`).join(","))) {
    const tieneTexto = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!tieneTexto || !visible(el)) continue;
    const px = parseFloat(getComputedStyle(el).fontSize);
    if (px < 13) pequenos.push(`${nombre(el)}: ${px}px`);
  }
  for (const el of document.querySelectorAll(informativos.map((s) => raices.map((r) => `${r} ${s}`).join(",")).join(","))) {
    if (!visible(el)) continue;
    total++;
    const px = parseFloat(getComputedStyle(el).fontSize);
    if (px < 14) flojos.push(`${nombre(el)}: ${px}px`);
  }
  for (const el of document.querySelectorAll(raices.map((r) => `${r} button, ${r} .btn, ${r} .opcion, ${r} .formato, ${r} input:not([type=checkbox]):not([type=radio])`).join(","))) {
    if (!visible(el)) continue;
    const b = el.getBoundingClientRect();
    if (b.height < 48 || b.width < 48) chicos.push(`${nombre(el)}: ${Math.round(b.width)}x${Math.round(b.height)}`);
  }
  return { pequenos, flojos, chicos, total };
}, { informativos: INFORMATIVOS, raices });

for (const ancho of [320, 390, 1440]) {
  test(`a ${ancho}px los textos miden 13/14 px o más y los táctiles 48 px (formulario y agradecimiento)`, async () => {
    const { page, cerrar } = await abrirEmpresas({ ancho, reducedMotion: "reduce" });
    try {
      await elegirFrecuencia(page, "Cada viernes");
      await personas(page, 3); // para que salga la nota
      await enviarSolicitud(page); // para que salgan los errores
      const r = await medir(page, ["main"]);
      assert.ok(r.total > 20, `faltan elementos informativos que comprobar (${r.total})`);
      assert.deepEqual(r.pequenos, [], `texto de menos de 13 px:\n${r.pequenos.join("\n")}`);
      assert.deepEqual(r.flojos, [], `texto informativo de menos de 14 px:\n${r.flojos.join("\n")}`);
      assert.deepEqual(r.chicos, [], `táctiles de menos de 48 px:\n${r.chicos.join("\n")}`);
      assert.equal(await sinScrollHorizontal(page), true);

      await rellenar(page, { fecha: "2026-12-04" });
      await enviarSolicitud(page);
      await gracias(page).waitFor();
      const g = await medir(page, ["main"]);
      assert.ok(await page.locator(".gracias p:visible").count() >= 3);
      // El sello es decorativo: 13 px como mínimo.
      const sello = parseFloat(await page.locator(".gracias__sello").evaluate((el) => getComputedStyle(el).fontSize));
      assert.ok(sello >= 13, `el sello mide ${sello}px`);
      assert.deepEqual(g.pequenos, [], `gracias, texto de menos de 13 px:\n${g.pequenos.join("\n")}`);
      assert.deepEqual(g.flojos, [], `gracias, texto informativo de menos de 14 px:\n${g.flojos.join("\n")}`);
      assert.deepEqual(g.chicos, [], `gracias, táctiles de menos de 48 px:\n${g.chicos.join("\n")}`);
      assert.equal(await sinScrollHorizontal(page), true);
      assert.deepEqual(sinErrores(page), []);
    } finally { await cerrar(); }
  });
}
