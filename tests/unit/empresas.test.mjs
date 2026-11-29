// Reglas puras de la página de empresas: mensaje de WhatsApp, teléfono, CIF y personas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../../js/config.js";
import { mensajeWhatsApp, normalizarTelefono, limpiarCif, cifValido, diaSemana, ajustarPersonas } from "../../js/paginas/empresas.js";

const base = { empresa: "Acme", formato: "Reunión", personas: 12, contacto: "Lucía Pereira", prueba: "si", notas: "" };

test("mensaje de un día: «un día: el miércoles, 2 de diciembre»", () => {
  assert.equal(mensajeWhatsApp({ ...base, frecuencia: "puntual", fecha: "2026-12-02" }, "E-1234"),
    "Hola, somos Acme. Solicitud E-1234: Desayunos 1874, formato Reunión, 12 personas, un día: el miércoles, 2 de diciembre; con bandeja de prueba. Contacto: Lucía Pereira.");
});

test("mensaje semanal: «cada viernes desde el 4 de diciembre», sin repetir el día de la semana", () => {
  const m = mensajeWhatsApp({ ...base, frecuencia: "semanal", fecha: "2026-12-04", prueba: "", notas: "Sin lactosa." });
  assert.equal(m, "Hola, somos Acme. Solicitud: Desayunos 1874, formato Reunión, 12 personas, cada viernes desde el 4 de diciembre. Contacto: Lucía Pereira. Notas: Sin lactosa.");
});

test("teléfono: fijo o móvil de 9 cifras, con o sin prefijo", () => {
  assert.equal(normalizarTelefono("+34 986 12 34 56"), "986123456");
  assert.equal(normalizarTelefono("0034 600-11-22-33"), "600112233");
  assert.equal(normalizarTelefono("34986123456"), "986123456");
  assert.equal(normalizarTelefono("(986) 12.34.56"), "986123456");
  assert.equal(normalizarTelefono("586123456"), "");
  assert.equal(normalizarTelefono("12345"), "");
});

test("CIF, día de la semana y personas", () => {
  assert.equal(limpiarCif(" b-1234.5678 "), "B12345678");
  assert.equal(cifValido("B12345678"), true);
  assert.equal(cifValido("12345678Z"), true);
  assert.equal(cifValido("B123"), false);
  assert.equal(diaSemana("2026-12-04"), 5);
  assert.deepEqual(ajustarPersonas("3"), { n: 8, nota: "Mínimo 8 personas" });
  assert.deepEqual(ajustarPersonas("500"), { n: 200, nota: "Máximo 200 personas" });
  assert.deepEqual(ajustarPersonas("12"), { n: 12, nota: "" });
});

test("cada formato de Desayunos 1874 tiene su campo foto (vacío = hueco)", () => {
  assert.deepEqual(CONFIG.desayunos.formatos.map((f) => [f.id, f.foto]), [["desayuno", ""], ["reunion", ""], ["celebracion", ""]]);
});
