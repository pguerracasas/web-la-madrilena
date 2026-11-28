/**
 * Backend gratuito: recibe los formularios de la web y los guarda en esta hoja de Google Sheets.
 * Se pega en Extensiones → Apps Script de la hoja de clientes (ver README).
 *
 * Pestañas que crea solas: Socios, Encargos, Empresas.
 */

const HOJAS = {
  socio: {
    nombre: "Socios",
    columnas: ["fecha_alta", "nombre", "movil", "cp", "cumple", "tienda", "pasaporte", "rgpd", "comunicaciones",
               "sellos", "premio_4", "maestro_8", "ultima_visita", "notas"],
  },
  encargo: {
    nombre: "Encargos",
    columnas: ["recibido", "nombre", "tienda", "fecha", "detalle", "total", "notas", "estado"],
  },
  empresa: {
    nombre: "Empresas",
    columnas: ["recibido", "empresa", "cif", "direccion", "contacto", "telefono", "email", "formato", "personas",
               "frecuencia", "fecha", "importe", "prueba", "rgpd", "estado"],
  },
};

const OBLIGATORIOS = {
  socio: ["nombre", "movil", "cp", "rgpd"],
  encargo: ["nombre", "tienda", "fecha", "detalle"],
  empresa: ["empresa", "contacto", "telefono", "direccion", "rgpd"],
};

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const datos = JSON.parse(e.postData.contents);
    const def = HOJAS[datos.tipo];
    if (!def) return respuesta({ ok: false, error: "tipo desconocido" });

    const faltan = OBLIGATORIOS[datos.tipo].filter((k) => !String(datos[k] || "").trim());
    if (faltan.length) return respuesta({ ok: false, error: "faltan campos: " + faltan.join(", ") });

    const hoja = obtenerHoja(def);

    if (datos.tipo === "socio") {
      datos.movil = String(datos.movil).replace(/\D/g, "");
      if (existeMovil(hoja, datos.movil)) return respuesta({ ok: true, duplicado: true });
      datos.sellos = 0;
    }

    const ahora = new Date();
    const fila = def.columnas.map((col) => {
      if (col === "fecha_alta" || col === "recibido") return ahora;
      if (col === "estado") return "nuevo";
      return limpiar(datos[col]);
    });
    hoja.appendRow(fila);
    return respuesta({ ok: true });
  } catch (err) {
    return respuesta({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return respuesta({ ok: true, servicio: "web-1874" });
}

function obtenerHoja(def) {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  let hoja = libro.getSheetByName(def.nombre);
  if (!hoja) {
    hoja = libro.insertSheet(def.nombre);
    hoja.appendRow(def.columnas);
    hoja.setFrozenRows(1);
    hoja.getRange(1, 1, 1, def.columnas.length).setFontWeight("bold");
  }
  return hoja;
}

function existeMovil(hoja, movil) {
  const col = HOJAS.socio.columnas.indexOf("movil") + 1;
  const n = hoja.getLastRow() - 1;
  if (n < 1) return false;
  return hoja.getRange(2, col, n, 1).getValues().some((r) => String(r[0]) === movil);
}

// Evita que un texto como "=IMPORTXML(...)" se ejecute como fórmula en la hoja.
function limpiar(v) {
  if (v === undefined || v === null) return "";
  const s = String(v).slice(0, 1000);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function respuesta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
