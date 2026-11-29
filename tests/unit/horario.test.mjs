import { test } from "node:test";
import assert from "node:assert/strict";
import { horaMadrid, estadoTienda, proximaHornada } from "../../js/lib/horario.js";

test("horaMadrid invierno: ya es viernes en Madrid", () => {
  const r = horaMadrid(new Date("2027-01-07T23:30:00Z"));
  assert.equal(r.dia, 8);
  assert.equal(r.h, 0);
  assert.equal(r.diaSemana, 5);
  assert.equal(r.iso, "2027-01-08");
});

test("horaMadrid verano (UTC+2)", () => {
  const r = horaMadrid(new Date("2027-07-07T22:30:00Z"));
  assert.equal(r.h, 0);
  assert.equal(r.dia, 8);
  assert.equal(r.min, 30);
});

const horario = { 1: [["08:00", "14:00"], ["17:00", "21:00"]] };
// lunes 2027-01-11 (UTC+1)
test("estadoTienda cerrada entre tramos", () => {
  assert.deepEqual(estadoTienda(horario, new Date("2027-01-11T14:00:00Z")),
    { abierto: false, texto: "Cerrado · abre a las 17:00" });
});
test("estadoTienda abierta", () => {
  assert.deepEqual(estadoTienda(horario, new Date("2027-01-11T08:00:00Z")),
    { abierto: true, texto: "Abierto · hasta las 14:00" });
});
test("estadoTienda domingo sin horario nombra el siguiente día", () => {
  const r = estadoTienda({ 1: [["08:00", "14:00"]] }, new Date("2027-01-10T12:00:00Z"));
  assert.equal(r.abierto, false);
  assert.match(r.texto, /abre el lunes a las 8:00/);
});
test("estadoTienda acepta claves string y cierra tras el último tramo", () => {
  const r = estadoTienda({ "1": [["08:00", "14:00"]], "2": [["09:00", "10:00"]] }, new Date("2027-01-11T15:00:00Z"));
  assert.equal(r.texto, "Cerrado · abre el martes a las 9:00");
});
test("estadoTienda por hora de Madrid, no del dispositivo", () => {
  // 2027-07-12 lunes 07:30Z = 09:30 Madrid verano
  assert.equal(estadoTienda(horario, new Date("2027-07-12T07:30:00Z")).abierto, true);
});

const hornadas = [{ dia: 5, hora: "11:20", producto: "Empanada de atún" }];
test("proximaHornada dentro de la próxima hora", () => {
  // viernes 2027-01-08 10:50 Madrid = 09:50Z
  assert.deepEqual(proximaHornada(hornadas, new Date("2027-01-08T09:50:00Z")),
    { producto: "Empanada de atún", hora: "11:20" });
});
test("proximaHornada ya pasada -> null", () => {
  assert.equal(proximaHornada(hornadas, new Date("2027-01-08T10:40:00Z")), null);
});
test("proximaHornada fuera de la hora -> null", () => {
  assert.equal(proximaHornada(hornadas, new Date("2027-01-08T08:00:00Z")), null);
});

// ---------- resumenTiendas: el estado de conjunto de la franja y la portada ----------
import { resumenTiendas } from "../../js/lib/horario.js";

const tiendasPrueba = [
  { id: "churruca", nombre: "Churruca", horario: { 1: [["08:00", "14:00"]] } },
  { id: "rosalia", nombre: "Rosalía de Castro", horario: { 1: [["09:00", "21:00"]], 2: [["08:30", "14:00"]] } },
];
test("resumenTiendas elige la tienda abierta que más tarde cierra", () => {
  assert.deepEqual(resumenTiendas(tiendasPrueba, new Date("2027-01-11T09:00:00Z")),
    { abierto: true, tienda: tiendasPrueba[1], detalle: "hasta las 21:00" });
});
test("resumenTiendas, con todo cerrado, dice cuál abre antes", () => {
  const r = resumenTiendas(tiendasPrueba, new Date("2027-01-11T21:00:00Z"));
  assert.equal(r.abierto, false);
  assert.equal(r.tienda.id, "rosalia");
  assert.equal(r.detalle, "abre el martes a las 8:30");
});
test("resumenTiendas con tienda preferida (la del QR) habla de esa tienda", () => {
  const r = resumenTiendas(tiendasPrueba, new Date("2027-01-11T09:00:00Z"), "churruca");
  assert.deepEqual(r, { abierto: true, tienda: tiendasPrueba[0], detalle: "hasta las 14:00" });
  assert.equal(resumenTiendas(tiendasPrueba, new Date("2027-01-11T09:00:00Z"), "<x>").tienda.id, "rosalia");
});
test("resumenTiendas sin tiendas devuelve null", () => {
  assert.equal(resumenTiendas([], new Date()), null);
});
