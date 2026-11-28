// Capa de datos: caché de 5 min, respaldo local y timeout en las llamadas.
const CLAVE = "lm-datos";
const TTL_MS = 300000;

function leerCache(storage, ahora) {
  try {
    const bruto = storage.getItem(CLAVE);
    if (!bruto) return null;
    const { t, datos } = JSON.parse(bruto);
    if (typeof t !== "number" || !datos || ahora - t > TTL_MS || ahora < t) return null;
    return datos;
  } catch {
    return null;
  }
}

function guardarCache(storage, ahora, datos) {
  try {
    storage.setItem(CLAVE, JSON.stringify({ t: ahora, datos }));
  } catch { /* modo privado o cuota: se ignora */ }
}

function normalizar(d, quedan, origen) {
  return {
    catalogo: d.catalogo,
    carta: d.carta,
    hornadas: d.hornadas,
    ajustes: d.ajustes,
    especialidades: d.especialidades,
    quedan: typeof quedan === "number" ? quedan : null,
    origen,
  };
}

function almacenPorDefecto() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

export async function cargarDatos({
  api, respaldo, storage = almacenPorDefecto(), fetch = globalThis.fetch, ahora = Date.now,
}) {
  const desdeRespaldo = () => normalizar(respaldo, null, "respaldo");
  if (!api) return desdeRespaldo();
  const t = ahora();
  const cache = storage ? leerCache(storage, t) : null;
  if (cache) return normalizar(cache, cache.quedan, "cache");
  try {
    const json = await pedir(fetch, `${api}${api.includes("?") ? "&" : "?"}accion=datos`, {}, 5000);
    if (!json || json.ok !== true) return desdeRespaldo();
    if (storage) guardarCache(storage, t, json);
    return normalizar(json, json.quedan, "red");
  } catch {
    return desdeRespaldo();
  }
}

async function pedir(fetch, url, opts, timeoutMs) {
  const ctl = new AbortController();
  let vencido = false;
  const timer = setTimeout(() => { vencido = true; ctl.abort(); }, timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: ctl.signal });
    if (!res.ok) throw new Error(`http ${res.status}`);
    return await res.json();
  } catch (e) {
    if (vencido) throw new Error("timeout");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export async function enviar(api, accion, datos = {}, { fetch = globalThis.fetch, timeoutMs = 5000 } = {}) {
  if (!api) return { ok: true, demo: true };
  return pedir(fetch, api, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ accion, ...datos }),
  }, timeoutMs);
}

export async function consultar(api, params = {}, { fetch = globalThis.fetch, timeoutMs = 5000 } = {}) {
  if (!api) return { ok: true, demo: true };
  const qs = new URLSearchParams(params).toString();
  const url = qs ? `${api}${api.includes("?") ? "&" : "?"}${qs}` : api;
  return pedir(fetch, url, {}, timeoutMs);
}
