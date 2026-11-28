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
  var porId = Object.create(null);
  catalogo.forEach(function (p) { porId[p.id] = p; });
  var total = 0;
  lineas.forEach(function (l) {
    var p = porId[l.id];
    if (p) total += p.precio * l.cantidad;
  });
  return round2_(total);
}

function evaluarSenal_(pedido, catalogo, ajustes, pagoPrevio) {
  var porId = Object.create(null);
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

function fechaValida_(f) {
  var s = String(f == null ? "" : f).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var n = s.split("-").map(Number);
  var d = new Date(Date.UTC(n[0], n[1] - 1, n[2]));
  return d.getUTCFullYear() === n[0] && d.getUTCMonth() === n[1] - 1 && d.getUTCDate() === n[2];
}

function diasDesde_(iso) {
  var n = iso.split("-").map(Number);
  return Date.UTC(n[0], n[1] - 1, n[2]) / 86400000;
}

var DIAS_SEMANA_ = { dom: 0, lun: 1, mar: 2, mie: 3, jue: 4, vie: 5, sab: 6 };
var DIAS_LARGOS_ = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];

function sinAcentos_(t) {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function parseDiaHora_(s, porDefecto) {
  var m = sinAcentos_(String(s == null ? "" : s).trim().toLowerCase()).match(/^([a-z]+)\.?\s+(\d{1,2})(?::(\d{2}))?$/);
  if (m) {
    var dia = DIAS_SEMANA_[m[1].slice(0, 3)];
    var h = +m[2], mi = m[3] === undefined ? 0 : +m[3];
    var nombreOk = m[1].length === 3 || DIAS_LARGOS_.indexOf(m[1]) !== -1;
    if (nombreOk && dia !== undefined && h <= 23 && mi <= 59) return { dia: dia, min: dia * 1440 + h * 60 + mi };
  }
  return porDefecto ? parseDiaHora_(porDefecto) : null;
}

function minutoSemanaMadrid_(f) {
  var p = {};
  new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONA_MADRID_, hourCycle: "h23", weekday: "short", hour: "2-digit", minute: "2-digit"
  }).formatToParts(f).forEach(function (x) { p[x.type] = x.value; });
  var dia = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[p.weekday];
  return dia * 1440 + (+p.hour % 24) * 60 + +p.minute;
}

// Instante (Date) de la apertura de carta más reciente a `ahora`, en hora de Madrid.
function ultimaApertura_(ahora, ajustes) {
  var ap = parseDiaHora_(ajustes && ajustes.apertura_carta, "jue 12:00");
  var SEM = 10080;
  var now = minutoSemanaMadrid_(ahora);
  var atras = (((now - ap.min) % SEM) + SEM) % SEM;
  var c = new Date(ahora.getTime() - atras * 60000 - (ahora.getTime() % 60000 + 60000) % 60000);
  var delta = ap.min - minutoSemanaMadrid_(c);
  if (delta > SEM / 2) delta -= SEM;
  if (delta < -SEM / 2) delta += SEM;
  return new Date(c.getTime() + delta * 60000);
}

function limpiar_(v) {
  var s = String(v == null ? "" : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return s.slice(0, 1000);
}

function vacio_(v) {
  return String(v == null ? "" : v).trim() === "";
}

var TIENDAS_IDS_ = ["churruca", "rosalia"];

function idTienda_(v) {
  return String(v == null ? "" : v).trim().toLowerCase();
}

function validar_(accion, d) {
  d = d || {};
  var mal = [];
  if (accion === "socio") {
    if (vacio_(d.nombre)) mal.push("nombre");
    if (!normalizarMovil_(d.movil)) mal.push("movil");
    if (!/^\d{5}$/.test(String(d.cp == null ? "" : d.cp).trim())) mal.push("cp");
    if (!esVerdadero_(d.rgpd)) mal.push("rgpd");
  } else if (accion === "encargo") {
    if (vacio_(d.nombre)) mal.push("nombre");
    if (!normalizarMovil_(d.movil)) mal.push("movil");
    if (TIENDAS_IDS_.indexOf(idTienda_(d.tienda)) === -1) mal.push("tienda");
    if (!fechaValida_(d.fecha)) mal.push("fecha");
    if (!Array.isArray(d.lineas) || d.lineas.length < 1) mal.push("lineas");
    if (!/^R-\d{4}$/.test(String(d.codigo == null ? "" : d.codigo))) mal.push("codigo");
  } else if (accion === "empresa") {
    ["empresa", "contacto", "telefono", "direccion"].forEach(function (k) {
      if (vacio_(d[k])) mal.push(k);
    });
    if (!esVerdadero_(d.rgpd)) mal.push("rgpd");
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

function quedanPieza_(filasEncargos, idPieza, unidades, desde) {
  var usadas = 0;
  (filasEncargos || []).forEach(function (f) {
    if (f.estado === "cancelado") return;
    if (desde) {
      var t = f.recibido instanceof Date ? f.recibido.getTime() : new Date(f.recibido).getTime();
      if (isFinite(t) && t < desde.getTime()) return;
    }
    lineasDeFila_(f).forEach(function (l) {
      if (l && l.id === idPieza) usadas += Number(l.cantidad) || 0;
    });
  });
  return Math.max(0, Number(unidades) - usadas);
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
  var fecha = String(datos.fecha).trim();
  var movil = normalizarMovil_(datos.movil);

  var mismo = null, enUso = false;
  (ctx.filasEncargos || []).forEach(function (f) {
    if (f.codigo !== datos.codigo) return;
    if (normalizarMovil_(f.movil) === movil) { if (!mismo) mismo = f; } else enUso = true;
  });
  if (mismo) {
    return {
      ok: false, error: "duplicado", codigo: mismo.codigo, total: Number(mismo.total),
      senal: { obligatoria: esVerdadero_(mismo.senal_obligatoria), importe: Number(mismo.senal_importe) || 0 }
    };
  }
  if (enUso) return { ok: false, error: "codigo_en_uso" };

  var porId = Object.create(null);
  ctx.catalogo.forEach(function (p) { porId[p.id] = p; });
  var lineas = [];
  for (var i = 0; i < datos.lineas.length; i++) {
    var l = datos.lineas[i] || {};
    var p = typeof l.id === "string" ? porId[l.id] : undefined;
    if (!p || typeof p.precio !== "number" || !isFinite(p.precio)) return { ok: false, error: "producto" };
    var c = l.cantidad;
    if (typeof c !== "number" || !isFinite(c) || c <= 0 || c > 50) return { ok: false, error: "cantidad" };
    if (p.unidad === "kg" ? (c * 2) % 1 !== 0 : c % 1 !== 0) return { ok: false, error: "cantidad" };
    lineas.push({ id: l.id, cantidad: c });
  }

  var minima = fechaMinima_(ctx.ahora, ctx.ajustes);
  if (fecha < minima || diasDesde_(fecha) - diasDesde_(minima) > 90) return { ok: false, error: "fecha" };

  var quedan = null;
  var pieza = ctx.carta && ctx.carta.pieza;
  if (pieza) {
    var pedidas = 0;
    lineas.forEach(function (l) { if (l.id === pieza.id) pedidas += l.cantidad; });
    var unidades = typeof pieza.unidades === "string" && pieza.unidades.trim() === "" ? NaN : Number(pieza.unidades);
    var antes = isFinite(unidades)
      ? quedanPieza_(ctx.filasEncargos, pieza.id, unidades, ultimaApertura_(ctx.ahora, ctx.ajustes))
      : 0;
    if (pedidas > antes) return { ok: false, error: "agotada", quedan: antes };
    quedan = Math.max(0, antes - pedidas);
  }

  var total = calcularTotal_(lineas, ctx.catalogo);
  if (!isFinite(total)) return { ok: false, error: "producto" };
  var senal = evaluarSenal_({ lineas: lineas, fecha: fecha, movil: movil }, ctx.catalogo, ctx.ajustes, !!ctx.pagoPrevio);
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
      tienda: idTienda_(datos.tienda),
      fecha: fecha,
      lineas_json: JSON.stringify(lineas),
      detalle: detalle,
      total: total,
      senal_obligatoria: senal.obligatoria,
      senal_importe: senal.importe,
      pago_estado: senal.obligatoria || esVerdadero_(datos.pagarAhora) ? "pendiente" : "no_requerido",
      stripe_session: "",
      estado: "nuevo",
      notas: limpiar_(datos.notas)
    }
  };
}
