import { test } from "node:test";
import assert from "node:assert/strict";
import { cargarDatos, enviar, consultar } from "../../js/lib/datos.js";

const respaldo = {
  catalogo: [{ id: "r" }], carta: { productos: [], pieza: null }, hornadas: [],
  ajustes: { senal_pct: 30 }, especialidades: [{ nombre: "R" }],
};
const remoto = { ok: true, catalogo: [{ id: "x" }], carta: { productos: ["x"] }, hornadas: [], ajustes: {}, especialidades: [], quedan: 7 };

function storageFalso(inicial = {}) {
  const m = new Map(Object.entries(inicial));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), m };
}
function fetchOk(json, llamadas = []) {
  return async (url, opts) => { llamadas.push({ url, opts }); return { ok: true, status: 200, json: async () => json }; };
}

test("caché válida evita la red", async () => {
  const llamadas = [];
  const st = storageFalso({ "lm-datos": JSON.stringify({ t: 1000, datos: { ...remoto, quedan: 3 } }) });
  const r = await cargarDatos({ api: "http://api", respaldo, storage: st, fetch: fetchOk(remoto, llamadas), ahora: () => 1000 + 299000 });
  assert.equal(r.origen, "cache");
  assert.equal(r.quedan, 3);
  assert.equal(llamadas.length, 0);
});

test("caché caducada llama a la red y guarda", async () => {
  const llamadas = [];
  const st = storageFalso({ "lm-datos": JSON.stringify({ t: 1000, datos: remoto }) });
  const r = await cargarDatos({ api: "http://api", respaldo, storage: st, fetch: fetchOk(remoto, llamadas), ahora: () => 1000 + 301000 });
  assert.equal(r.origen, "red");
  assert.equal(r.quedan, 7);
  assert.equal(llamadas.length, 1);
  assert.equal(JSON.parse(st.m.get("lm-datos")).t, 302000);
});

test("error de red -> respaldo con quedan null", async () => {
  const r = await cargarDatos({ api: "http://api", respaldo, storage: storageFalso(), fetch: async () => { throw new Error("x"); }, ahora: () => 1 });
  assert.equal(r.origen, "respaldo");
  assert.equal(r.quedan, null);
  assert.deepEqual(r.catalogo, respaldo.catalogo);
});

test("ok:false o HTTP no ok -> respaldo", async () => {
  const a = await cargarDatos({ api: "u", respaldo, storage: storageFalso(), fetch: fetchOk({ ok: false }), ahora: () => 1 });
  assert.equal(a.origen, "respaldo");
  const b = await cargarDatos({ api: "u", respaldo, storage: storageFalso(), fetch: async () => ({ ok: false, status: 500, json: async () => remoto }), ahora: () => 1 });
  assert.equal(b.origen, "respaldo");
});

test("api vacía -> respaldo sin llamar", async () => {
  const llamadas = [];
  const r = await cargarDatos({ api: "", respaldo, storage: storageFalso(), fetch: fetchOk(remoto, llamadas), ahora: () => 1 });
  assert.equal(r.origen, "respaldo");
  assert.equal(llamadas.length, 0);
});

test("storage que lanza se ignora", async () => {
  const roto = { getItem() { throw new Error("p"); }, setItem() { throw new Error("p"); } };
  const r = await cargarDatos({ api: "u", respaldo, storage: roto, fetch: fetchOk(remoto), ahora: () => 1 });
  assert.equal(r.origen, "red");
  const s = await cargarDatos({ api: "u", respaldo, storage: undefined, fetch: fetchOk(remoto), ahora: () => 1 });
  assert.equal(s.origen, "red");
});

test("caché corrupta se ignora", async () => {
  const st = storageFalso({ "lm-datos": "{no json" });
  const r = await cargarDatos({ api: "u", respaldo, storage: st, fetch: fetchOk(remoto), ahora: () => 1 });
  assert.equal(r.origen, "red");
});

test("enviar: timeout", async () => {
  const colgado = (url, { signal }) => new Promise((_, rej) => signal.addEventListener("abort", () => rej(new DOMException("abort", "AbortError"))));
  await assert.rejects(enviar("http://api", "pedido", {}, { fetch: colgado, timeoutMs: 50 }), { message: "timeout" });
});

test("enviar: api vacía -> demo", async () => {
  assert.deepEqual(await enviar("", "pedido", {}, { fetch: async () => { throw new Error("no"); } }), { ok: true, demo: true });
});

test("enviar: cuerpo con accion y cabecera", async () => {
  const llamadas = [];
  const r = await enviar("http://api", "pedido", { codigo: "R-1234" }, { fetch: fetchOk({ ok: false, error: "duplicado" }, llamadas) });
  assert.deepEqual(r, { ok: false, error: "duplicado" });
  const { opts } = llamadas[0];
  assert.equal(opts.method, "POST");
  assert.equal(opts.headers["Content-Type"], "text/plain;charset=utf-8");
  assert.deepEqual(JSON.parse(opts.body), { accion: "pedido", codigo: "R-1234" });
});

test("enviar: non-2xx e inválido lanzan", async () => {
  await assert.rejects(enviar("u", "a", {}, { fetch: async () => ({ ok: false, status: 500, json: async () => ({}) }) }));
  await assert.rejects(enviar("u", "a", {}, { fetch: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("x"); } }) }));
});

test("consultar: GET con parámetros; api vacía demo", async () => {
  const llamadas = [];
  await consultar("http://api", { accion: "estado", codigo: "R-1" }, { fetch: fetchOk({ ok: true }, llamadas) });
  assert.equal(llamadas[0].url, "http://api?accion=estado&codigo=R-1");
  assert.deepEqual(await consultar("", { accion: "x" }, {}), { ok: true, demo: true });
  await consultar("http://api?a=1", { b: "2" }, { fetch: fetchOk({ ok: true }, llamadas) });
  assert.equal(llamadas[1].url, "http://api?a=1&b=2");
});
