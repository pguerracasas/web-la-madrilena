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

// Fecha ISO y minuto de la semana (domingo 00:00 = 0) de un instante, en hora de Madrid.
function partesMadrid_(f) {
  var p = {};
  new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONA_MADRID_, hourCycle: "h23", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit"
  }).formatToParts(f).forEach(function (x) { p[x.type] = x.value; });
  var dia = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[p.weekday];
  return { iso: p.year + "-" + p.month + "-" + p.day, dia: dia, min: dia * 1440 + (+p.hour % 24) * 60 + +p.minute };
}

function sumarDias_(iso, n) {
  var p = iso.split("-").map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
}

// El sábado y el domingo (AAAA-MM-DD, Madrid) que siguen a la apertura de carta más reciente.
// Solo los encargos de la pieza para esos dos días cuentan para sus unidades. Paridad con findePieza (pedido.js).
function findePieza_(ahora, ajustes) {
  var ap = parseDiaHora_(ajustes && ajustes.apertura_carta, "jue 12:00");
  var t = partesMadrid_(ahora);
  var atras = (t.dia - ap.dia + 7) % 7;
  if (atras === 0 && t.min < ap.min) atras = 7;
  var sabado = sumarDias_(sumarDias_(t.iso, -atras), (6 - ap.dia + 7) % 7);
  return [sabado, sumarDias_(sabado, 1)];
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

// Unidades de la pieza que quedan para `finde` ([sábado, domingo]): solo cuentan las filas para esos días.
function quedanPieza_(filasEncargos, idPieza, unidades, finde) {
  var usadas = 0;
  (filasEncargos || []).forEach(function (f) {
    if (f.estado === "cancelado") return;
    if (finde.indexOf(String(f.fecha == null ? "" : f.fecha).trim()) === -1) return;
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

// Las líneas como texto comparable: [{id, cantidad}] en el mismo orden.
function lineasNormalizadas_(lineas) {
  return JSON.stringify((Array.isArray(lineas) ? lineas : []).map(function (l) {
    return { id: String(l && l.id), cantidad: Number(l && l.cantidad) };
  }));
}

function instante_(v) {
  return v instanceof Date ? v.getTime() : new Date(v == null || v === "" ? NaN : v).getTime();
}

// Stripe no cobra menos de 0,50 €. Paridad con importeCobro (pago.js).
var MINIMO_COBRO_ = 0.5;

function importeCobro_(importe) {
  var n = Number(importe);
  return round2_(Math.max(isFinite(n) ? n : 0, MINIMO_COBRO_));
}

// Un código solo se tiene en cuenta 30 días: después se puede volver a usar.
var VIDA_CODIGO_MS_ = 30 * 86400000;

function textoCantidad_(l, p) {
  var c = p.unidad === "kg" ? String(l.cantidad).replace(".", ",") : String(l.cantidad);
  return c + " " + p.unidad;
}

function prepararEncargo_(datos, ctx) {
  var campos = validar_("encargo", datos);
  if (campos.length) return { ok: false, error: "validacion", campos: campos };
  var fecha = String(datos.fecha).trim();
  var movil = normalizarMovil_(datos.movil);

  // El mismo pedido otra vez (doble toque, vuelta atrás desde Stripe): mismo código, móvil, fecha y líneas,
  // recibido en los últimos 30 días. Cualquier otra fila reciente con ese código: el código está en uso.
  var desde = ctx.ahora.getTime() - VIDA_CODIGO_MS_;
  var huella = lineasNormalizadas_(datos.lineas);
  var mismo = null, enUso = false;
  (ctx.filasEncargos || []).forEach(function (f) {
    if (f.codigo !== datos.codigo) return;
    var t = instante_(f.recibido);
    if (isFinite(t) && t < desde) return; // de hace más de 30 días: no cuenta (sin fecha válida, sí)
    var igual = normalizarMovil_(f.movil) === movil && String(f.fecha == null ? "" : f.fecha).trim() === fecha &&
      lineasNormalizadas_(lineasDeFila_(f)) === huella;
    if (igual && !mismo) mismo = f; else enUso = true;
  });
  if (mismo) {
    return {
      ok: false, error: "duplicado", codigo: mismo.codigo, total: Number(mismo.total),
      senal: { obligatoria: esVerdadero_(mismo.senal_obligatoria), importe: Number(mismo.senal_importe) || 0 },
      existente: mismo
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

  // Pieza de la semana: sus unidades son para el sábado y el domingo de la carta. Para otros días no hay tope.
  var quedan = null;
  var pieza = ctx.carta && ctx.carta.pieza;
  if (pieza) {
    var finde = findePieza_(ctx.ahora, ctx.ajustes);
    var unidades = typeof pieza.unidades === "string" && pieza.unidades.trim() === "" ? NaN : Number(pieza.unidades);
    var antes = isFinite(unidades) ? quedanPieza_(ctx.filasEncargos, pieza.id, unidades, finde) : 0;
    quedan = antes;
    if (finde.indexOf(fecha) !== -1) {
      var pedidas = 0;
      lineas.forEach(function (l) { if (l.id === pieza.id) pedidas += l.cantidad; });
      if (pedidas > antes) return { ok: false, error: "agotada", quedan: antes };
      quedan = Math.max(0, antes - pedidas);
    }
  }

  var total = calcularTotal_(lineas, ctx.catalogo);
  if (!isFinite(total)) return { ok: false, error: "producto" };
  var senal = evaluarSenal_({ lineas: lineas, fecha: fecha, movil: movil }, ctx.catalogo, ctx.ajustes, !!ctx.pagoPrevio);
  // Lo que se cobra con tarjeta: el total si se pidió pagar ahora (aunque la señal sea obligatoria); si no, la señal.
  var pendiente = senal.obligatoria || esVerdadero_(datos.pagarAhora);
  var tipo = pendiente ? (esVerdadero_(datos.pagarAhora) ? "total" : "senal") : "";
  var bruto = tipo === "total" ? total : senal.importe;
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
      pago_estado: pendiente ? "pendiente" : "no_requerido",
      pago_tipo: tipo,
      importe_cobrado: tipo ? (bruto > 0 ? importeCobro_(bruto) : 0) : "",
      stripe_session: "",
      estado: "nuevo",
      notas: limpiar_(datos.notas)
    }
  };
}
