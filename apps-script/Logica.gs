// Lógica pura del servidor (sin SpreadsheetApp, sin Utilities). Paridad con js/lib/pedido.js.
// Las funciones con guion bajo final son privadas en Apps Script.

var ZONA_MADRID_ = "Europe/Madrid";

function round2_(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function numero_(v, def) {
  var s = String(v == null ? "" : v).trim();
  var n = typeof v === "number" ? v : Number(s.replace(",", "."));
  return s !== "" && isFinite(n) && n >= 0 ? n : def;
}

function esVerdadero_(v) {
  return v === true || ["si", "sí", "true", "1", "x"].indexOf(String(v == null ? "" : v).trim().toLowerCase()) !== -1;
}

function listaFechas_(v) {
  return (Array.isArray(v) ? v : String(v == null ? "" : v).split(","))
    .map(function (x) { return String(x).trim(); })
    .filter(function (x) { return x; });
}

function normalizarMovil_(s) {
  var d = String(s == null ? "" : s).replace(/\D/g, "");
  if (d.indexOf("0034") === 0) d = d.slice(4);
  else if (d.length === 11 && d.indexOf("34") === 0) d = d.slice(2);
  return /^\d{9}$/.test(d) ? d : "";
}

function calcularTotal_(lineas, catalogo) {
  var porId = {};
  catalogo.forEach(function (p) { porId[p.id] = p; });
  var total = 0;
  lineas.forEach(function (l) {
    var p = porId[l.id];
    if (p) total += p.precio * l.cantidad;
  });
  return round2_(total);
}

function evaluarSenal_(pedido, catalogo, ajustes, pagoPrevio) {
  var porId = {};
  catalogo.forEach(function (p) { porId[p.id] = p; });
  var total = calcularTotal_(pedido.lineas, catalogo);
  var motivos = [];
  if (pedido.lineas.some(function (l) { return porId[l.id] && porId[l.id].personalizado; })) motivos.push("personalizado");
  if (total >= numero_(ajustes.senal_minimo, 30)) motivos.push("importe");
  if (listaFechas_(ajustes.fechas_fuertes).indexOf(pedido.fecha) !== -1) motivos.push("fecha_fuerte");
  if (pagoPrevio) motivos.push("pago_previo");
  return {
    obligatoria: motivos.length > 0,
    motivos: motivos,
    importe: round2_(total * numero_(ajustes.senal_pct, 30) / 100)
  };
}

// Fecha ISO (AAAA-MM-DD) en Madrid de ahora + 48 h (72 h en temporada).
function fechaMinima_(ahora, ajustes) {
  var horas = esVerdadero_(ajustes && ajustes.temporada) ? 72 : 48;
  var f = new Date(ahora.getTime() + horas * 3600 * 1000);
  var p = {};
  new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONA_MADRID_, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(f).forEach(function (x) { p[x.type] = x.value; });
  return p.year + "-" + p.month + "-" + p.day;
}

function limpiar_(v) {
  var s = String(v == null ? "" : v);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s.slice(0, 1000);
}

function vacio_(v) {
  return String(v == null ? "" : v).trim() === "";
}

function validar_(accion, d) {
  d = d || {};
  var mal = [];
  if (accion === "socio") {
    if (vacio_(d.nombre)) mal.push("nombre");
    if (!normalizarMovil_(d.movil)) mal.push("movil");
    if (!/^\d{5}$/.test(String(d.cp == null ? "" : d.cp).trim())) mal.push("cp");
    if (vacio_(d.rgpd)) mal.push("rgpd");
  } else if (accion === "encargo") {
    if (vacio_(d.nombre)) mal.push("nombre");
    if (!normalizarMovil_(d.movil)) mal.push("movil");
    if (vacio_(d.tienda)) mal.push("tienda");
    if (vacio_(d.fecha)) mal.push("fecha");
    if (!Array.isArray(d.lineas) || d.lineas.length < 1) mal.push("lineas");
    if (!/^R-\d{4}$/.test(String(d.codigo == null ? "" : d.codigo))) mal.push("codigo");
  } else if (accion === "empresa") {
    ["empresa", "contacto", "telefono", "direccion", "rgpd"].forEach(function (k) {
      if (vacio_(d[k])) mal.push(k);
    });
  }
  return mal;
}

function lineasDeFila_(fila) {
  try {
    var l = JSON.parse(fila.lineas_json);
    return Array.isArray(l) ? l : [];
  } catch (e) {
    return [];
  }
}

function quedanPieza_(filasEncargos, idPieza, unidades) {
  var usadas = 0;
  (filasEncargos || []).forEach(function (f) {
    if (f.estado === "cancelado") return;
    lineasDeFila_(f).forEach(function (l) {
      if (l && l.id === idPieza) usadas += Number(l.cantidad) || 0;
    });
  });
  return unidades - usadas;
}

function parsearAjustes_(filas) {
  var a = {};
  (filas || []).forEach(function (f) {
    var k = String(f[0] == null ? "" : f[0]).trim();
    if (!k) return;
    var v = f[1];
    if (k === "senal_pct" || k === "senal_minimo") a[k] = numero_(v, String(v == null ? "" : v).trim());
    else if (k === "temporada") a[k] = esVerdadero_(v);
    else if (k === "fechas_fuertes") a[k] = listaFechas_(v);
    else a[k] = String(v == null ? "" : v).trim();
  });
  return a;
}

function textoCantidad_(l, p) {
  var c = p.unidad === "kg" ? String(l.cantidad).replace(".", ",") : String(l.cantidad);
  return c + " " + p.unidad;
}

function prepararEncargo_(datos, ctx) {
  var campos = validar_("encargo", datos);
  if (campos.length) return { ok: false, error: "validacion", campos: campos };

  var existente = null;
  (ctx.filasEncargos || []).forEach(function (f) {
    if (!existente && f.codigo === datos.codigo) existente = f;
  });
  if (existente) return { ok: false, error: "duplicado", fila: existente };

  var porId = {};
  ctx.catalogo.forEach(function (p) { porId[p.id] = p; });
  var lineas = [];
  for (var i = 0; i < datos.lineas.length; i++) {
    var l = datos.lineas[i] || {};
    var p = porId[l.id];
    if (!p) return { ok: false, error: "producto" };
    var c = l.cantidad;
    if (typeof c !== "number" || !isFinite(c) || c <= 0) return { ok: false, error: "cantidad" };
    if (p.unidad === "kg" ? (c * 2) % 1 !== 0 : c % 1 !== 0) return { ok: false, error: "cantidad" };
    lineas.push({ id: l.id, cantidad: c });
  }

  if (String(datos.fecha) < fechaMinima_(ctx.ahora, ctx.ajustes)) return { ok: false, error: "fecha" };

  var quedan = null;
  var pieza = ctx.carta && ctx.carta.pieza;
  if (pieza) {
    var antes = quedanPieza_(ctx.filasEncargos, pieza.id, pieza.unidades);
    var pedidas = 0;
    lineas.forEach(function (l) { if (l.id === pieza.id) pedidas += l.cantidad; });
    if (pedidas > antes) return { ok: false, error: "agotada", quedan: antes };
    quedan = antes - pedidas;
  }

  var movil = normalizarMovil_(datos.movil);
  var total = calcularTotal_(lineas, ctx.catalogo);
  var senal = evaluarSenal_({ lineas: lineas, fecha: datos.fecha, movil: movil }, ctx.catalogo, ctx.ajustes, !!ctx.pagoPrevio);
  var detalle = lineas.map(function (l) {
    return "• " + textoCantidad_(l, porId[l.id]) + " " + porId[l.id].nombre;
  }).join("\n");

  return {
    ok: true,
    total: total,
    senal: senal,
    quedan: quedan,
    fila: {
      recibido: ctx.ahora,
      codigo: limpiar_(datos.codigo),
      nombre: limpiar_(datos.nombre),
      movil: movil,
      tienda: limpiar_(datos.tienda),
      fecha: limpiar_(datos.fecha),
      lineas_json: JSON.stringify(lineas),
      detalle: detalle,
      total: total,
      senal_obligatoria: senal.obligatoria,
      senal_importe: senal.importe,
      pago_estado: senal.obligatoria || datos.pagarAhora ? "pendiente" : "no_requerido",
      stripe_session: "",
      estado: "nuevo",
      notas: limpiar_(datos.notas)
    }
  };
}
