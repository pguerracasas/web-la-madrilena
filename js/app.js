// Lógica común de la web. Sin dependencias ni compilación.
(function () {
  const C = window.CONFIG;
  const $ = (sel, el = document) => el.querySelector(sel);
  const eur = (n) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" });
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- Cabecera y pie compartidos ----------
  function layout() {
    const pagina = document.body.dataset.pagina;
    const links = [
      ["index.html", "inicio", "Inicio"],
      ["club.html", "club", "Club 1874"],
      ["encargos.html", "encargos", "Encargos"],
      ["empresas.html", "empresas", "Empresas"],
    ];
    const nav = links.map(([href, id, txt]) =>
      `<a href="${href}"${id === pagina ? ' aria-current="page"' : ""}>${txt}</a>`).join("");
    document.body.insertAdjacentHTML("afterbegin",
      `<header class="top"><div class="wrap">
         <a class="logo" href="index.html">${esc(C.marca)}<small>DESDE 1874</small></a>
         <nav class="nav" aria-label="Principal">${nav}</nav>
       </div></header>`);
    const tiendas = C.tiendas.map((t) => `<div><b>${esc(t.nombre)}</b><br>${esc(t.direccion)}</div>`).join("");
    document.body.insertAdjacentHTML("beforeend",
      `<footer><div class="wrap">${tiendas}
         <div><a href="https://wa.me/${C.whatsapp}">WhatsApp</a> · <a href="privacidad.html">Privacidad</a></div>
       </div></footer>`);
  }

  // ---------- Envío a Google Sheets (Apps Script) ----------
  // text/plain evita la petición previa CORS que Apps Script no admite.
  async function enviar(tipo, datos) {
    if (!C.appsScriptUrl) return { ok: true, demo: true };
    const res = await fetch(C.appsScriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ tipo, ...datos }),
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || "Error al guardar");
    return json;
  }

  function aviso(el, tipo, html) {
    el.className = "aviso " + tipo;
    el.innerHTML = html;
    el.hidden = false;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  const enlaceWhatsApp = (texto) => `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(texto)}`;

  function fechaMinima() {
    const horas = C.temporada ? 72 : C.antelacionHoras;
    const d = new Date(Date.now() + horas * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }

  const fechaBonita = (iso) =>
    new Date(iso + "T12:00:00").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });

  // ---------- Página de inicio ----------
  function inicio() {
    const caja = $("#carta-finde");
    if (!caja || !C.cartaFinde.visible) return;
    const f = C.cartaFinde;
    const items = f.productos.map((id) => C.catalogo.find((p) => p.id === id)).filter(Boolean)
      .map((p) => `<li>${esc(p.nombre)} <span class="muted">· ${eur(p.precio)}${p.unidad === "kg" ? "/kg" : ""}</span></li>`).join("");
    caja.innerHTML = `
      <span class="tag">Reservas hasta el ${esc(f.cierre)}</span>
      <h2>${esc(f.titulo)}</h2>
      <p><b>${esc(f.piezaSemana.nombre)}</b> — solo ${f.piezaSemana.unidades} unidades · ${eur(f.piezaSemana.precio)}</p>
      <ul>${items}</ul>
      <div class="acciones"><a class="btn" href="encargos.html?finde=1">Reservar mi finde</a></div>`;
    caja.hidden = false;
  }

  // ---------- Club 1874 ----------
  function club() {
    const form = $("#form-club");
    if (!form) return;
    const msg = $("#msg-club");
    if (!C.appsScriptUrl) aviso($("#demo"), "demo", "Modo demo: el formulario funciona pero todavía no guarda en la hoja.");
    $("#tienda-club").innerHTML = C.tiendas.map((t) => `<option value="${t.id}">${esc(t.nombre)}</option>`).join("");
    const param = new URLSearchParams(location.search).get("tienda");
    if (param) $("#tienda-club").value = param;

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const d = Object.fromEntries(new FormData(form));
      d.movil = d.movil.replace(/\D/g, "");
      if (d.movil.length < 9) return aviso(msg, "error", "Revisa el móvil: faltan cifras.");
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      try {
        const r = await enviar("socio", d);
        const wallet = d.pasaporte === "movil" && C.loopyUrl
          ? `<p><a class="btn" href="${C.loopyUrl}">Guardar mi pasaporte en el móvil</a></p>` : "";
        aviso(msg, "ok", `<h3>¡Bienvenido/a a la Familia 1874, ${esc(d.nombre.split(" ")[0])}!</h3>
          <p>Enseña esta pantalla en el mostrador: tu <b>cañita de bienvenida</b> te espera.
          ${d.pasaporte === "papel" ? "Te damos el pasaporte en papel en caja." : ""}</p>${wallet}
          ${r.demo ? '<p class="muted">(Modo demo: no se ha guardado nada.)</p>' : ""}`);
        form.reset();
      } catch (err) {
        aviso(msg, "error", "No se ha podido completar el alta. Inténtalo de nuevo o pídelo en el mostrador.");
      } finally {
        btn.disabled = false;
      }
    });
  }

  // ---------- Encargos ----------
  function encargos() {
    const lista = $("#catalogo");
    if (!lista) return;
    const cantidades = {};
    const paso = (p) => (p.unidad === "kg" ? 0.5 : 1);
    const fmt = (p, q) => (p.unidad === "kg" ? `${q.toLocaleString("es-ES")} kg` : `${q} ud`);

    let cat = "";
    lista.innerHTML = C.catalogo.map((p) => {
      cantidades[p.id] = 0;
      const cab = p.categoria !== cat ? `<div class="categoria">${esc((cat = p.categoria))}</div>` : "";
      return `${cab}<div class="producto">
        <div><div class="nombre">${esc(p.nombre)}${p.estrella ? " ★" : ""}</div>
        <div class="muted">${eur(p.precio)}${p.unidad === "kg" ? " / kg" : " / ud"}</div></div>
        <div class="stepper" data-id="${p.id}">
          <button type="button" data-d="-1" aria-label="Quitar ${esc(p.nombre)}">−</button>
          <output aria-live="polite">${fmt(p, 0)}</output>
          <button type="button" data-d="1" aria-label="Añadir ${esc(p.nombre)}">+</button>
        </div></div>`;
    }).join("");

    lista.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-d]");
      if (!b) return;
      const id = b.parentElement.dataset.id;
      const p = C.catalogo.find((x) => x.id === id);
      cantidades[id] = Math.max(0, +(cantidades[id] + paso(p) * +b.dataset.d).toFixed(1));
      b.parentElement.querySelector("output").textContent = fmt(p, cantidades[id]);
      pintarResumen();
    });

    const elegidos = () => C.catalogo.filter((p) => cantidades[p.id] > 0);
    function pintarResumen() {
      const items = elegidos();
      const total = items.reduce((s, p) => s + p.precio * cantidades[p.id], 0);
      $("#resumen-lista").innerHTML = items.length
        ? items.map((p) => `<div>${fmt(p, cantidades[p.id])} · ${esc(p.nombre)}</div>`).join("")
        : '<span class="muted">Todavía no has elegido nada.</span>';
      $("#total").textContent = eur(total);
      $("#enviar-encargo").disabled = !items.length;
      return total;
    }

    $("#tienda-encargo").innerHTML = C.tiendas.map((t) => `<option value="${t.id}">${esc(t.nombre)}</option>`).join("");
    const fecha = $("#fecha-encargo");
    fecha.min = fechaMinima();
    $("#antelacion").textContent = C.temporada ? "72 h" : `${C.antelacionHoras} h`;
    pintarResumen();

    $("#form-encargo").addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.target;
      if (!form.reportValidity()) return;
      const d = Object.fromEntries(new FormData(form));
      if (d.fecha < fecha.min) return aviso($("#msg-encargo"), "error", `Necesitamos al menos ${$("#antelacion").textContent} de antelación.`);
      const tienda = C.tiendas.find((t) => t.id === d.tienda).nombre;
      const total = pintarResumen();
      const lineas = elegidos().map((p) => `• ${fmt(p, cantidades[p.id])} ${p.nombre}`).join("\n");
      const texto = `Hola, quiero hacer una *reserva*:\n${lineas}\n\nRecojo en: ${tienda}\nDía: ${fechaBonita(d.fecha)}\nA nombre de: ${d.nombre}` +
        (d.notas ? `\nNotas: ${d.notas}` : "") + `\n\nTotal orientativo: ${eur(total)}`;
      // Se registra en la hoja (si está configurada) y se abre WhatsApp para confirmar con el despacho.
      enviar("encargo", { ...d, tienda, detalle: lineas, total: total.toFixed(2) }).catch(() => {});
      location.href = enlaceWhatsApp(texto);
    });
  }

  // ---------- Empresas: Desayunos 1874 ----------
  function empresas() {
    const form = $("#form-empresa");
    if (!form) return;
    const D = C.desayunos;
    $("#formatos").innerHTML = D.formatos.map((f, i) => `
      <label class="opcion"><input type="radio" name="formato" value="${f.id}" ${i === 0 ? "checked" : ""}>
        <span><b>${esc(f.nombre)} · ${eur(f.precio)}/persona</b>${esc(f.incluye)}</span></label>`).join("");
    const personas = $("#personas");
    personas.min = D.minimoPersonas;
    personas.value = Math.max(D.minimoPersonas, 10);
    $("#minimo").textContent = D.minimoPersonas;
    $("#fecha-empresa").min = fechaMinima();
    if (!C.appsScriptUrl) aviso($("#demo"), "demo", "Modo demo: la solicitud se prepara pero todavía no se guarda en la hoja.");

    function calcular() {
      const f = D.formatos.find((x) => x.id === form.formato.value);
      const n = Math.max(D.minimoPersonas, +personas.value || 0);
      const pedido = f.precio * n;
      const semanal = form.frecuencia.value === "semanal";
      $("#calc").innerHTML = `${n} personas × ${eur(f.precio)} = <b>${eur(pedido)}</b>` +
        (semanal ? `<br><span class="muted">Viernes Madrileño: unos ${eur(pedido * 4)} al mes, en una sola factura.</span>` : "");
      return { f, n, pedido };
    }
    form.addEventListener("input", calcular);
    calcular();

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const d = Object.fromEntries(new FormData(form));
      const { f, n, pedido } = calcular();
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      try {
        const r = await enviar("empresa", { ...d, formato: f.nombre, personas: n, importe: pedido.toFixed(2) });
        const texto = `Hola, somos ${d.empresa}. Nos interesa Desayunos 1874: formato ${f.nombre}, ${n} personas` +
          (d.frecuencia === "semanal" ? ", todos los viernes" : `, el ${fechaBonita(d.fecha)}`) +
          (d.prueba ? ". Nos gustaría la bandeja de prueba." : ".") + ` Contacto: ${d.contacto}.`;
        aviso($("#msg-empresa"), "ok", `<h3>¡Gracias, ${esc(d.contacto.split(" ")[0])}!</h3>
          <p>Te contactamos en menos de 24 h laborables para confirmar el pedido.</p>
          <p><a class="btn wa" href="${enlaceWhatsApp(texto)}">Escribirnos ya por WhatsApp</a></p>
          ${r.demo ? '<p class="muted">(Modo demo: no se ha guardado nada.)</p>' : ""}`);
        form.reset();
        calcular();
      } catch (err) {
        aviso($("#msg-empresa"), "error", "No se ha podido enviar. Escríbenos por WhatsApp, por favor.");
      } finally {
        btn.disabled = false;
      }
    });
  }

  layout();
  inicio();
  club();
  encargos();
  empresas();
})();
