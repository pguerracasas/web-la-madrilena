// Backend de La Madrileña: API de la web, hoja de Google Sheets como CRM y pagos con Stripe Checkout.
// Se pega junto a Logica.gs (las reglas puras) en el mismo proyecto de Apps Script. Ver README.md.
// Propiedades del script: STRIPE_SECRET_KEY (sk_test_… primero) y SITE_URL. Nunca en el repositorio.

var HOJAS_ = {
  Catalogo: ["id", "nombre", "categoria", "unidad", "precio", "personalizado", "foto", "descripcion", "activo"],
  Carta: ["id", "pieza_semana", "unidades"],
  Horno: ["dia", "hora", "producto"],
  Ajustes: ["clave", "valor"],
  Especialidades: ["nombre", "descripcion"],
  Socios: ["fecha_alta", "numero", "nombre", "movil", "cp", "cumple", "tienda", "pasaporte", "rgpd", "comunicaciones", "sellos", "notas"],
  Encargos: ["recibido", "codigo", "nombre", "movil", "tienda", "fecha", "lineas_json", "detalle", "total", "senal_obligatoria",
    "senal_importe", "pago_estado", "pago_tipo", "importe_cobrado", "stripe_session", "estado", "recordatorio", "notas"],
  Empresas: ["recibido", "codigo", "empresa", "cif", "direccion", "contacto", "telefono", "email", "formato", "personas",
    "frecuencia", "fecha", "importe", "prueba", "rgpd", "estado", "notas"],
  PagoPrevio: ["movil", "motivo", "fecha", "activo"]
};

// Columnas con formato de texto, para que la hoja no convierta "1874-0001", "36201" o "2027-01-10" en números o fechas.
var COLUMNAS_TEXTO_ = {
  Horno: ["hora"],
  Socios: ["numero", "movil", "cp", "cumple"],
  Encargos: ["codigo", "movil", "fecha"],
  Empresas: ["codigo", "cif", "telefono", "fecha"],
  PagoPrevio: ["movil"]
};

var AJUSTES_DEFECTO_ = [
  ["apertura_carta", "jue 12:00"],
  ["cierre_carta", "vie 20:00"],
  ["temporada", "no"],
  ["senal_pct", 30],
  ["senal_minimo", 30],
  ["fechas_fuertes", "2027-03-19,2027-05-02,2027-11-01,2027-12-24,2027-12-31,2028-01-05"],
  ["email_avisos", ""]
];

var TIENDAS_ = { churruca: "Churruca", rosalia: "Rosalía de Castro" };
var DIAS_ES_ = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
var MESES_ES_ = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
  "noviembre", "diciembre"];
var STRIPE_SESIONES_ = "https://api.stripe.com/v1/checkout/sessions";

// ───────────────────────── Entradas de la aplicación web ─────────────────────────

function doGet(e) {
  return responder_(function () {
    var p = (e && e.parameter) || {};
    if (p.accion === "datos") return datos_();
    if (p.accion === "verificar") return verificar_(texto_(p.session_id));
    return { ok: false, error: "accion" };
  });
}

function doPost(e) {
  return responder_(function () {
    var d;
    try {
      d = JSON.parse(e.postData.contents);
    } catch (err) {
      return { ok: false, error: "peticion" };
    }
    if (!d || typeof d !== "object" || Array.isArray(d)) return { ok: false, error: "peticion" };
    if (d.accion === "socio") return socio_(d);
    if (d.accion === "encargo") return encargo_(d);
    if (d.accion === "empresa") return empresa_(d);
    return { ok: false, error: "accion" };
  });
}

function responder_(fn) {
  var r;
  try {
    r = fn();
  } catch (err) {
    console.error("Error interno: " + (err && err.stack ? err.stack : err));
    r = { ok: false, error: "interno" };
  }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

// Las escrituras van de una en una: dos envíos a la vez no pueden coger el mismo número ni la misma pieza.
function conBloqueo_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return fn();
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

// ───────────────────────── Lecturas públicas ─────────────────────────

function datos_() {
  var ajustes = ajustes_();
  var carta = carta_();
  var publicos = {};
  Object.keys(ajustes).forEach(function (k) { if (k !== "email_avisos") publicos[k] = ajustes[k]; });
  return {
    ok: true,
    catalogo: catalogo_(),
    carta: carta,
    hornadas: hornadas_(),
    ajustes: publicos,
    especialidades: tabla_("Especialidades").filas
      .filter(function (f) { return texto_(f.nombre); })
      .map(function (f) { return { nombre: texto_(f.nombre), descripcion: texto_(f.descripcion) }; }),
    quedan: quedanAhora_(carta, ajustes, encargos_(tabla_("Encargos")), new Date())
  };
}

function verificar_(id) {
  if (!esSesion_(id)) return { ok: false, error: "no_encontrado" };
  var f = encargos_(tabla_("Encargos")).filter(function (x) { return x.stripe_session === id; })[0];
  if (!f) return { ok: false, error: "no_encontrado" };
  if (f.pago_estado === "pagado") return { ok: true, pagado: true, codigo: f.codigo, cobro: cobroDe_(f) };
  var s = verificarSesion_(id);
  if (!s) return { ok: false, error: "stripe" };
  if (s.codigo !== f.codigo) return { ok: false, error: "no_coincide" };
  if (s.pagado) ponerEncargo_(f.codigo, normalizarMovil_(f.movil), "pago_estado", "pagado", undefined, f._fila);
  return { ok: true, pagado: s.pagado, codigo: f.codigo, cobro: cobroDe_(f) };
}

// ───────────────────────── Altas ─────────────────────────

function socio_(d) {
  var campos = validar_("socio", d);
  if (campos.length) return { ok: false, error: "validacion", campos: campos };
  var movil = normalizarMovil_(d.movil);
  return conBloqueo_(function () {
    var t = tabla_("Socios");
    var mayor = 0, repetido = false;
    t.filas.forEach(function (f) {
      if (normalizarMovil_(f.movil) === movil) repetido = true;
      var m = /^1874-(\d+)$/.exec(texto_(f.numero));
      if (m) mayor = Math.max(mayor, Number(m[1]));
    });
    if (repetido) return { ok: true, duplicado: true };
    var n = String(Math.max(mayor, t.filas.length) + 1);
    while (n.length < 4) n = "0" + n;
    var tienda = idTienda_(d.tienda);
    anadir_(t, {
      fecha_alta: new Date(),
      numero: "1874-" + n,
      nombre: limpiar_(texto_(d.nombre)),
      movil: movil,
      cp: texto_(d.cp),
      cumple: limpiar_(texto_(d.cumple)),
      tienda: TIENDAS_IDS_.indexOf(tienda) !== -1 ? tienda : "",
      pasaporte: limpiar_(texto_(d.pasaporte)),
      rgpd: "si",
      comunicaciones: esVerdadero_(d.comunicaciones) ? "si" : "no",
      sellos: 0,
      notas: ""
    });
    return { ok: true, numero: "1874-" + n };
  });
}

function empresa_(d) {
  var campos = validar_("empresa", d);
  if (campos.length) return { ok: false, error: "validacion", campos: campos };
  return conBloqueo_(function () {
    var t = tabla_("Empresas");
    var usados = {};
    t.filas.forEach(function (f) { usados[texto_(f.codigo)] = true; });
    var codigo;
    for (var i = 0; i < 50; i++) {
      codigo = "E-" + String(10000 + Math.floor(Math.random() * 10000)).slice(1);
      if (!usados[codigo]) break;
    }
    var fila = { recibido: new Date(), codigo: codigo, rgpd: "si", estado: "nuevo" };
    ["empresa", "cif", "direccion", "contacto", "telefono", "email", "formato", "personas", "frecuencia", "fecha", "importe",
      "prueba"].forEach(function (k) { fila[k] = limpiar_(texto_(d[k])); });
    fila.notas = limpiar_(texto_(d.notas).slice(0, 300)); // alergias e indicaciones (la web limita a 300)
    anadir_(t, fila);
    return { ok: true, codigo: codigo };
  });
}

// ───────────────────────── Encargos ─────────────────────────

// Mientras se crea la sesión de Stripe (fuera del bloqueo), la fila queda "reservada" con esta marca,
// para que un doble toque no cree una segunda sesión. Una marca de más de 2 minutos se trata como si no hubiera sesión.
var CREANDO_ = "creando:";
var CREANDO_MS_ = 2 * 60 * 1000;

function encargo_(d) {
  var movil = normalizarMovil_(d.movil);
  var r = conBloqueo_(function () {
    var ajustes = ajustes_();
    var t = tabla_("Encargos");
    var filas = encargos_(t);
    var res = prepararEncargo_(d, {
      catalogo: catalogo_(), carta: carta_(), ajustes: ajustes, filasEncargos: filas,
      pagoPrevio: !!movil && tienePagoPrevio_(movil), ahora: new Date()
    });
    if (res.ok) {
      var fila = {};
      Object.keys(res.fila).forEach(function (k) { fila[k] = res.fila[k]; });
      fila.senal_obligatoria = res.fila.senal_obligatoria ? "si" : "no";
      if (fila.pago_estado === "pendiente") fila.stripe_session = res.marca = marcaCreando_();
      var numFila = res.numFila = anadir_(t, fila);
      var col = t.cab.indexOf("recordatorio");
      try {
        if (col !== -1) t.hoja.getRange(numFila, col + 1).setFormula(formulaRecordatorio_(res.fila, texto_(d.nombre)));
      } catch (err) {
        console.error("No se pudo poner el recordatorio de " + res.fila.codigo + ": " + err); // el pedido ya está guardado
      }
      res.aviso = ajustes.email_avisos;
    }
    return res;
  });

  if (!r.ok && r.error === "duplicado") return encargoDuplicado_(r, movil);
  if (!r.ok) {
    var mal = { ok: false, error: r.error };
    if (r.campos) mal.campos = r.campos;
    if (r.quedan !== undefined) mal.quedan = r.quedan;
    return mal;
  }
  var out = { ok: true, codigo: r.fila.codigo, total: r.total, senal: r.senal, quedan: r.quedan };
  if (r.fila.pago_estado === "pendiente") {
    // Lo que se cobra (pago_tipo e importe_cobrado) ya está guardado en la fila: un reenvío cobra lo mismo.
    out.cobro = cobroDe_(r.fila);
    var s = cobrar_(r.fila.codigo, movil, out.cobro.importe, out.cobro.tipo === "total", r.marca, r.numFila);
    if (s) out.pagoUrl = s.url; else out.pagoError = true;
  }
  avisarEncargo_(r.aviso, r.fila, out); // el correo va después de Stripe: no retrasa el pago
  return out;
}

// {importe, tipo} de lo que se cobra con tarjeta en un encargo: lo guardado en la fila (pago_tipo e importe_cobrado)
// o, en filas de antes de esas columnas, la señal si era obligatoria y si no el total.
function cobroDe_(f) {
  var tipo = texto_(f.pago_tipo).toLowerCase();
  var importe = numero_(f.importe_cobrado, 0);
  if ((tipo === "senal" || tipo === "total") && importe > 0) return { importe: round2_(importe), tipo: tipo };
  var conSenal = esVerdadero_(f.senal_obligatoria);
  var bruto = numero_(conSenal ? f.senal_importe : f.total, 0);
  return { importe: bruto > 0 ? importeCobro_(bruto) : 0, tipo: conSenal ? "senal" : "total" };
}

// El mismo pedido enviado otra vez (doble toque, o vuelta atrás desde Stripe): no se crea otra fila.
// Si aún falta pagar, se reutiliza la sesión abierta o se crea otra; nunca se pisa una sesión pagada o completada.
function encargoDuplicado_(r, movil) {
  var out = { ok: true, duplicado: true, codigo: r.codigo, total: r.total, senal: r.senal };
  var f = r.existente;
  if (!f) return out;
  if (f.estado === "cancelado") return { ok: false, error: "cancelado" };
  if (f.pago_estado !== "pagado" && f.pago_estado !== "pendiente") return out;
  out.cobro = cobroDe_(f);
  if (f.pago_estado === "pagado") { // ya pagado: la web manda el mensaje con lo que se cobró (señal o total)
    out.pagado = true;
    return out;
  }
  var ses = f.stripe_session;
  if (enCreacion_(ses)) {
    out.pagoPendiente = true;
    return out;
  }
  if (esSesion_(ses)) {
    var s = verificarSesion_(ses);
    if (!s) {
      out.pagoError = true;
      return out;
    }
    if (s.codigo === f.codigo) {
      if (s.pagado) {
        ponerEncargo_(f.codigo, movil, "pago_estado", "pagado", undefined, f._fila);
        out.pagado = true;
        return out;
      }
      if (s.estado === "open" && s.url) {
        out.pagoUrl = s.url;
        return out;
      }
      if (s.estado === "complete") { // completada pero sin cobrar aún (pago diferido): no se sustituye
        out.pagoPendiente = true;
        return out;
      }
    }
  }
  var marca = marcaCreando_();
  if (!ponerEncargo_(f.codigo, movil, "stripe_session", marca, ses, f._fila)) { // otro envío se ha adelantado
    out.pagoPendiente = true;
    return out;
  }
  // El importe y el tipo salen de la fila guardada (pago_tipo e importe_cobrado), no de lo que se pida ahora.
  var nueva = cobrar_(f.codigo, movil, out.cobro.importe, out.cobro.tipo === "total", marca, f._fila);
  if (nueva) out.pagoUrl = nueva.url; else out.pagoError = true;
  return out;
}

// Crea la sesión y cambia la marca por su id (o la borra si Stripe falla). Sin id guardado no se manda a pagar.
// `fila` es el número de fila donde estaba el encargo: se mira primero ahí, sin leer toda la pestaña.
function cobrar_(codigo, movil, importe, entero, marca, fila) {
  importe = Number(importe);
  var s = importe > 0
    ? crearSesionStripe_(codigo, Math.max(importe, 0.5), (entero ? "Encargo " : "Señal encargo ") + codigo) // mínimo de Stripe
    : null;
  var guardado = false;
  try {
    guardado = ponerEncargo_(codigo, movil, "stripe_session", s ? s.id : "", marca, fila);
  } catch (err) {
    console.error("No se pudo guardar la sesión de Stripe de " + codigo + ": " + err);
  }
  if (!s) return null;
  if (!guardado) {
    console.error("La sesión de Stripe de " + codigo + " no se ha guardado: no se manda a pagar");
    return null;
  }
  return s;
}

function marcaCreando_() {
  return CREANDO_ + new Date().toISOString();
}

function enCreacion_(v) {
  if (String(v).indexOf(CREANDO_) !== 0) return false;
  var t = Date.parse(String(v).slice(CREANDO_.length));
  return isFinite(t) && Date.now() - t < CREANDO_MS_;
}

function esSesion_(v) {
  return /^cs_[A-Za-z0-9_]{1,250}$/.test(String(v));
}

function formulaRecordatorio_(fila, nombre) {
  var texto = "Hola " + nombre + ", te recordamos tu encargo " + fila.codigo + " para el " + fechaLarga_(fila.fecha) +
    " en " + nombreTienda_(fila.tienda) + ". Te lo guardamos hasta las 13:00. ¡Gracias! La Madrileña";
  var url = "https://wa.me/34" + fila.movil + "?text=" + encodeURIComponent(texto);
  // Trozos de 200 caracteres unidos con & por si la hoja limita la longitud de cada texto de una fórmula.
  var trozos = url.match(/[\s\S]{1,200}/g).map(function (t) { return '"' + t + '"'; });
  return "=HYPERLINK(" + trozos.join("&") + ',"Enviar recordatorio")';
}

function avisarEncargo_(destino, fila, out) {
  destino = texto_(destino);
  if (!destino) return;
  var cobro = out && out.cobro;
  var lineasPago = ["Pago: " + fila.pago_estado];
  if (cobro) {
    var resto = cobro.tipo === "total" ? 0 : Math.max(0, round2_(fila.total - cobro.importe));
    lineasPago.push("Con tarjeta: " + (cobro.tipo === "total" ? "el total, " : "la señal, ") + euros_(cobro.importe) +
      (out.pagoUrl ? " (aún sin pagar: mira pago_estado en la hoja)" : " (no se pudo abrir el pago)"));
    lineasPago.push("Al recoger, si lo ha pagado, queda por cobrar: " + euros_(resto));
  }
  try {
    MailApp.sendEmail(destino, "Nuevo encargo " + fila.codigo, [
      "Código: " + fila.codigo,
      "Nombre: " + fila.nombre,
      "Móvil: " + fila.movil,
      "Tienda: " + nombreTienda_(fila.tienda),
      "Recogida: " + fechaLarga_(fila.fecha) + " (" + fila.fecha + ")",
      "",
      fila.detalle,
      "",
      "Total: " + euros_(fila.total),
      "Señal: " + (fila.senal_obligatoria ? euros_(fila.senal_importe) + " (obligatoria)" : "no obligatoria")
    ].concat(lineasPago, ["Notas: " + fila.notas]).join("\n"));
  } catch (err) {
    console.error("No se pudo enviar el aviso por correo: " + err);
  }
}

// ───────────────────────── Stripe ─────────────────────────

function crearSesionStripe_(codigo, importeEur, descripcion) {
  var sitio = texto_(propiedad_("SITE_URL")).replace(/\/+$/, "");
  var centimos = Math.round(Number(importeEur) * 100);
  if (!sitio) {
    console.error("Falta la propiedad del script SITE_URL");
    return null;
  }
  if (!(centimos > 0)) return null;
  var campos = [
    ["mode", "payment"],
    ["locale", "es"],
    ["line_items[0][quantity]", "1"],
    ["line_items[0][price_data][currency]", "eur"],
    ["line_items[0][price_data][unit_amount]", String(centimos)],
    ["line_items[0][price_data][product_data][name]", descripcion],
    ["metadata[codigo]", codigo],
    ["client_reference_id", codigo],
    ["success_url", sitio + "/pago-ok.html?session_id={CHECKOUT_SESSION_ID}"],
    ["cancel_url", sitio + "/pago-cancelado.html?codigo=" + encodeURIComponent(codigo)],
    ["expires_at", String(Math.floor(Date.now() / 1000) + 2 * 3600)]
  ];
  var cuerpo = campos.map(function (c) { return encodeURIComponent(c[0]) + "=" + encodeURIComponent(c[1]); }).join("&");
  var b = pedirStripe_("post", STRIPE_SESIONES_, cuerpo);
  return b && b.id && b.url ? { id: b.id, url: b.url } : null;
}

// Consulta una sesión de Checkout. null si Stripe no responde bien.
function verificarSesion_(id) {
  if (!esSesion_(id)) return null;
  var b = pedirStripe_("get", STRIPE_SESIONES_ + "/" + id);
  if (!b) return null;
  return {
    id: b.id,
    pagado: b.payment_status === "paid",
    estado: b.status,
    url: b.url || "",
    codigo: b.metadata && b.metadata.codigo ? String(b.metadata.codigo) : ""
  };
}

function pedirStripe_(metodo, url, cuerpo) {
  var clave = propiedad_("STRIPE_SECRET_KEY");
  if (!clave) {
    console.error("Falta la propiedad del script STRIPE_SECRET_KEY");
    return null;
  }
  try {
    var op = { method: metodo, muteHttpExceptions: true, headers: { Authorization: "Bearer " + clave } };
    if (cuerpo) {
      op.payload = cuerpo;
      op.contentType = "application/x-www-form-urlencoded";
    }
    var res = UrlFetchApp.fetch(url, op);
    var codigoHttp = res.getResponseCode(), b = {};
    try { b = JSON.parse(res.getContentText()) || {}; } catch (e) { b = {}; }
    if (codigoHttp >= 200 && codigoHttp < 300) return b;
    console.error("Stripe respondió " + codigoHttp + ": " + (b.error && b.error.message ? b.error.message : ""));
  } catch (err) {
    console.error("Stripe no responde: " + (err && err.message ? err.message : err));
  }
  return null;
}

function propiedad_(k) {
  return PropertiesService.getScriptProperties().getProperty(k) || "";
}

// ───────────────────────── Tareas programadas ─────────────────────────

// Cada 10 minutos: por si el cliente pagó y cerró la ventana antes de volver a la web.
function revisarPagosPendientes() {
  var hoy = Utilities.formatDate(new Date(), ZONA_MADRID_, "yyyy-MM-dd");
  encargos_(tabla_("Encargos")).forEach(function (f) {
    if (f.pago_estado !== "pendiente" || !esSesion_(f.stripe_session)) return; // ni vacías ni marcas "creando:"
    var fecha = fechaIso_(f.fecha);
    if (fecha && fecha < hoy) return;
    var s = verificarSesion_(f.stripe_session);
    if (!s || s.codigo !== f.codigo) return;
    var movil = normalizarMovil_(f.movil);
    if (s.pagado) ponerEncargo_(f.codigo, movil, "pago_estado", "pagado", undefined, f._fila);
    // Caducada sin pagar: se deja de consultar, y un nuevo envío del mismo pedido podrá crear otra sesión.
    else if (s.estado === "expired") ponerEncargo_(f.codigo, movil, "stripe_session", "", f.stripe_session, f._fila);
  });
}

// Disparador instalable al editar: si un encargo pasa a no_recogido, su móvil entra en PagoPrevio.
function alEditar(e) {
  var rango = e && e.range;
  if (!rango) return;
  var h = rango.getSheet();
  if (h.getName() !== "Encargos") return;
  var cab = cabecera_(h);
  var cEstado = cab.indexOf("estado"), cMovil = cab.indexOf("movil"), cCodigo = cab.indexOf("codigo");
  var c0 = rango.getColumn() - 1;
  if (cEstado < c0 || cEstado > c0 + rango.getNumColumns() - 1 || cMovil === -1) return;
  var r0 = rango.getRow();
  var nuevos = [];
  h.getRange(r0, 1, rango.getNumRows(), cab.length).getValues().forEach(function (f, i) {
    var estado = texto_(f[cEstado]).toLowerCase();
    if (r0 + i === 1 || (estado !== "no_recogido" && estado !== "no recogido")) return;
    var movil = normalizarMovil_(f[cMovil]);
    if (movil) nuevos.push({ movil: movil, codigo: cCodigo === -1 ? "" : texto_(f[cCodigo]) });
  });
  if (!nuevos.length) return;
  var pp = tabla_("PagoPrevio");
  var activos = {};
  pp.filas.forEach(function (f) { if (esVerdadero_(f.activo)) activos[normalizarMovil_(f.movil)] = true; });
  nuevos.forEach(function (n) {
    if (activos[n.movil]) return;
    anadir_(pp, { movil: n.movil, motivo: limpiar_("no_recogido " + n.codigo), fecha: new Date(), activo: "si" });
    activos[n.movil] = true;
  });
}

// Ejecutar una sola vez desde el editor: crea las pestañas y los disparadores.
function instalarDisparadores() {
  asegurarHojas_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var fn = t.getHandlerFunction();
    if (fn === "revisarPagosPendientes" || fn === "alEditar") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("revisarPagosPendientes").timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger("alEditar").forSpreadsheet(SpreadsheetApp.getActive()).onEdit().create();
}

// ───────────────────────── Lectura de la hoja ─────────────────────────

function asegurarHojas_() {
  Object.keys(HOJAS_).forEach(hoja_);
}

function hoja_(nombre) {
  var libro = SpreadsheetApp.getActiveSpreadsheet();
  var h = libro.getSheetByName(nombre) || libro.insertSheet(nombre);
  if (h.getLastRow() === 0) {
    var cab = HOJAS_[nombre];
    h.appendRow(cab);
    h.setFrozenRows(1);
    h.getRange(1, 1, 1, cab.length).setFontWeight("bold");
    (COLUMNAS_TEXTO_[nombre] || []).forEach(function (c) {
      h.getRange(2, cab.indexOf(c) + 1, Math.max(1, h.getMaxRows() - 1), 1).setNumberFormat("@");
    });
    if (nombre === "Ajustes") AJUSTES_DEFECTO_.forEach(function (f) { h.appendRow(f); });
  } else {
    // Pestaña ya existente (por ejemplo, la del prototipo): se añaden al final las columnas que falten.
    var actual = cabecera_(h);
    var faltan = HOJAS_[nombre].filter(function (c) { return actual.indexOf(c) === -1; });
    if (faltan.length) {
      var c0 = actual.length;
      if (c0 + faltan.length > h.getMaxColumns()) h.insertColumnsAfter(h.getMaxColumns(), c0 + faltan.length - h.getMaxColumns());
      h.getRange(1, c0 + 1, 1, faltan.length).setValues([faltan]);
      faltan.forEach(function (c, i) {
        if ((COLUMNAS_TEXTO_[nombre] || []).indexOf(c) !== -1) {
          h.getRange(2, c0 + i + 1, Math.max(1, h.getMaxRows() - 1), 1).setNumberFormat("@");
        }
      });
    }
  }
  return h;
}

function cabecera_(h) {
  return h.getRange(1, 1, 1, Math.max(1, h.getLastColumn())).getValues()[0].map(texto_);
}

// {hoja, cab, filas: [{_fila, <cabecera>: valor}]} con los valores tal cual los da getValues().
function tabla_(nombre) {
  var h = hoja_(nombre);
  var v = h.getDataRange().getValues();
  var cab = v[0].map(texto_);
  var filas = [];
  for (var i = 1; i < v.length; i++) {
    var o = { _fila: i + 1 };
    for (var j = 0; j < cab.length; j++) if (cab[j]) o[cab[j]] = v[i][j];
    filas.push(o);
  }
  return { hoja: h, cab: cab, filas: filas };
}

function anadir_(t, obj) {
  t.hoja.appendRow(t.cab.map(function (c) { return obj[c] === undefined ? "" : obj[c]; }));
  return t.hoja.getLastRow();
}

// Escribe en la fila del encargo comprobando otra vez su código (y móvil), porque fuera del bloqueo
// las filas pueden haberse movido. Mira primero la fila `pista` (donde estaba); si ya no es la suya,
// la busca en toda la pestaña. Con `esperado`, solo escribe si la celda sigue valiendo eso.
// No se llama dentro de conBloqueo_ (el bloqueo no es reentrante).
function ponerEncargo_(codigo, movil, columna, valor, esperado, pista) {
  var esSuya = function (x) {
    return texto_(x.codigo) === codigo && (!movil || normalizarMovil_(x.movil) === movil);
  };
  return conBloqueo_(function () {
    var h = hoja_("Encargos");
    var cab = cabecera_(h);
    var j = cab.indexOf(columna);
    if (j === -1) throw new Error("Falta la columna " + columna + " en la pestaña Encargos");
    var f = null;
    if (pista > 1 && pista <= h.getLastRow()) {
      var v = h.getRange(pista, 1, 1, cab.length).getValues()[0];
      var o = { _fila: pista };
      cab.forEach(function (c, i) { if (c) o[c] = v[i]; });
      if (esSuya(o)) f = o;
    }
    if (!f) f = tabla_("Encargos").filas.filter(esSuya)[0];
    if (!f) {
      console.error("No se encuentra el encargo " + codigo + " para escribir " + columna);
      return false;
    }
    if (esperado !== undefined && texto_(f[columna]) !== esperado) return false;
    h.getRange(f._fila, j + 1).setValue(valor);
    return true;
  });
}

function encargos_(t) {
  t.filas.forEach(function (f) {
    f.codigo = texto_(f.codigo);
    f.fecha = fechaIso_(f.fecha);
    f.estado = texto_(f.estado).toLowerCase();
    f.pago_estado = texto_(f.pago_estado).toLowerCase();
    f.stripe_session = texto_(f.stripe_session);
  });
  return t.filas;
}

function ajustes_() {
  return parsearAjustes_(tabla_("Ajustes").filas.map(function (f) {
    var k = texto_(f.clave), v = f.valor;
    if (esFecha_(v)) v = fechaIso_(v);
    // Una celda con formato de porcentaje ("30%") llega como 0,3.
    if (k === "senal_pct" && typeof v === "number" && v > 0 && v < 1) v = Math.round(v * 10000) / 100;
    return [k, v];
  }));
}

function catalogo_() {
  return tabla_("Catalogo").filas
    .filter(function (f) { return texto_(f.id) && esVerdadero_(f.activo) && numero_(f.precio, 0) > 0; }) // sin precio no se vende
    .map(function (f) {
      return {
        id: texto_(f.id), nombre: texto_(f.nombre), categoria: texto_(f.categoria), unidad: texto_(f.unidad).toLowerCase(),
        precio: numero_(f.precio, null), personalizado: esVerdadero_(f.personalizado), foto: texto_(f.foto),
        descripcion: texto_(f.descripcion)
      };
    });
}

function carta_() {
  var filas = tabla_("Carta").filas.filter(function (f) { return texto_(f.id); });
  var p = filas.filter(function (f) { return esVerdadero_(f.pieza_semana); })[0];
  return {
    productos: filas.map(function (f) { return texto_(f.id); }),
    pieza: p ? { id: texto_(p.id), unidades: numero_(p.unidades, null) } : null
  };
}

function hornadas_() {
  var r = [];
  tabla_("Horno").filas.forEach(function (f) {
    var t = sinAcentos_(texto_(f.dia).toLowerCase());
    var dia = t !== "" && isFinite(Number(t)) ? Number(t) : DIAS_SEMANA_[t.slice(0, 3)];
    var hora = hora_(f.hora);
    if (dia >= 0 && dia <= 6 && dia % 1 === 0 && hora) r.push({ dia: dia, hora: hora, producto: texto_(f.producto) });
  });
  return r;
}

function quedanAhora_(carta, ajustes, filas, ahora) {
  if (!carta.pieza) return null;
  return quedanPieza_(filas, carta.pieza.id, carta.pieza.unidades, findePieza_(ahora, ajustes));
}

function tienePagoPrevio_(movil) {
  return tabla_("PagoPrevio").filas.some(function (f) {
    return normalizarMovil_(f.movil) === movil && esVerdadero_(f.activo);
  });
}

// ───────────────────────── Utilidades ─────────────────────────

function texto_(v) {
  return String(v == null ? "" : v).trim();
}

function esFecha_(v) {
  return Object.prototype.toString.call(v) === "[object Date]" && isFinite(v.getTime());
}

// Las fechas y horas de las celdas se leen en la zona horaria de la hoja (debe ser Europe/Madrid).
function zonaHoja_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || ZONA_MADRID_;
}

function fechaIso_(v) {
  return esFecha_(v) ? Utilities.formatDate(v, zonaHoja_(), "yyyy-MM-dd") : texto_(v);
}

function hora_(v) {
  if (esFecha_(v)) return Utilities.formatDate(v, zonaHoja_(), "HH:mm");
  if (typeof v === "number" && v >= 0 && v < 1) {
    var min = Math.round(v * 1440);
    return dosCifras_(Math.floor(min / 60)) + ":" + dosCifras_(min % 60);
  }
  var m = /^(\d{1,2})[:.h](\d{2})$/.exec(texto_(v));
  return m && +m[1] <= 23 && +m[2] <= 59 ? dosCifras_(+m[1]) + ":" + m[2] : "";
}

function dosCifras_(n) {
  return (n < 10 ? "0" : "") + n;
}

function fechaLarga_(iso) {
  var n = String(iso).split("-").map(Number);
  var d = new Date(Date.UTC(n[0], n[1] - 1, n[2]));
  return DIAS_ES_[d.getUTCDay()] + " " + n[2] + " de " + MESES_ES_[n[1] - 1];
}

function nombreTienda_(id) {
  return Object.prototype.hasOwnProperty.call(TIENDAS_, id) ? TIENDAS_[id] : id;
}

function euros_(n) {
  return Number(n).toFixed(2).replace(".", ",") + " €";
}
