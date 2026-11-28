# Web de La Madrileña — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** construir la web real de La Madrileña: inicio cinemático, encargos con bandeja y carta del finde, Club 1874 con pasaporte, Desayunos 1874 y pagos con señal en Stripe. Todo conectado a una hoja de Google Sheets.

**Arquitectura:**
- **Web estática multipágina**, con HTML, CSS y módulos ES nativos. Sin compilación y sin dependencias en el navegador.
- **La lógica de negocio va en módulos puros** dentro de `js/lib/`, probados con `node --test`. Las páginas (`js/paginas/*.js`) solo conectan esa lógica con el DOM.
- **El backend es Google Apps Script**, que hace de API, de base de datos (la hoja) y de pasarela con Stripe.
- **Apps Script es la autoridad**: calcula de nuevo los precios, la señal y el stock. El navegador solo los muestra.

**Tecnología:**
- HTML5, CSS con variables y JavaScript ES2022 como módulos nativos.
- Google Fonts: Instrument Serif, Inter y DM Mono.
- Google Apps Script con la API de Stripe Checkout mediante `UrlFetchApp`.
- Pruebas: Node 22 (`node:test`) y Playwright, ya instalado.
- Optimización de imágenes: Python con Pillow.

**Especificación:** `docs/superpowers/specs/2026-11-28-web-redesign-design.md`. Las maquetas aprobadas están en `mockups/` (`a-cinematica`, `b-bandeja`, `c-cuaderno`).

## Restricciones globales

- Idioma: español. La marca es **"La Madrileña"**, y el nombre sale de `CONFIG.marca`.
- **Colores:** rojo de marca `#c8102e`, crema `#f6efe4`, papel `#fffaf2`, tinta `#1f1712`. Sin modo oscuro.
- **Tipografías:** Instrument Serif para los titulares, Inter para el texto y DM Mono para las etiquetas en mayúsculas.
- **Accesibilidad:**
  - texto base de 18 px, contraste AA como mínimo y zonas táctiles de 48 px o más;
  - nada depende de pasar el ratón por encima y el foco es siempre visible;
  - con `prefers-reduced-motion: reduce` no hay animaciones.
- **Diseño:** sin scroll horizontal entre 320 px y 1440 px.
- **Dependencias:** ninguna en el navegador. Ninguna en npm (las pruebas usan el Playwright preinstalado mediante `createRequire`).
- **Seguridad:**
  - **ninguna clave secreta en el repositorio**: la clave de Stripe vive en las propiedades del script de Apps Script;
  - no se sube la presentación ni los datos económicos de la empresa.
- **Zona horaria `Europe/Madrid`** en todos los cálculos de fecha y hora, sea cual sea la zona del dispositivo.
- **Plazos de encargo:** antelación mínima de 48 h, o de 72 h si `temporada` es verdadero.
- **Ventana de la carta del finde:** desde el jueves a las 12:00 hasta el viernes a las 20:00 (valores por defecto, editables en Ajustes).
- **Señal:** el 30 % (`senal_pct`), obligatoria si se da cualquiera de estas condiciones:
  - algún producto es `personalizado`;
  - el total es de 30 € o más (`senal_minimo`);
  - la fecha está en `fechas_fuertes`;
  - el móvil está en la lista de `pago_previo`.
- **Regla visible en la web:** "Te lo guardamos hasta las 13:00 del día de recogida; después sale a la vitrina".
- **Pieza de la semana:** sus unidades son compartidas por las dos tiendas y se descuentan las filas que no estén `cancelado`.
- **Pedidos:**
  - el código tiene el formato `R-` seguido de 4 cifras;
  - la web espera la respuesta de la hoja como máximo 5000 ms;
  - los datos de la hoja se guardan en el navegador durante 5 minutos.
- **Stripe:** se empieza en modo de prueba (claves `sk_test_…`). Sin webhook; el pago se comprueba consultando la API.

## Lo que más vigilar (casos que ninguna prueba "normal" cubre)

1. **Dispositivo con otra zona horaria, o cambio de horario de verano.** Lo esperado: "abierto ahora" y la fecha mínima de encargo se calculan en la hora de Madrid. Lo prueba la Tarea 1.
2. **Doble envío, o volver atrás desde Stripe.** Lo esperado: no se duplica el pedido. El código se genera una vez por bandeja y el servidor ignora un código que ya existe. Lo prueban las Tareas 4 y 8.
3. **Precios manipulados o guardados de antes en el navegador.** Lo esperado: el total y la señal se calculan con el catálogo del servidor y la respuesta trae el total real. Lo prueba la Tarea 4.
4. **La hoja no responde o tarda más de 5 s.** Lo esperado: la web usa los datos de `config.js` y WhatsApp se abre igualmente con el código. Si la señal era obligatoria, se avisa de que el pago queda pendiente. Lo prueba la Tarea 8.
5. **Móviles escritos de formas distintas** (`+34 600 11 22 33`, `0034600112233`, `600-112-233`). Lo esperado: se normalizan siempre a las 9 cifras, para detectar altas duplicadas y la lista de `pago_previo`. Lo prueban las Tareas 2 y 4.

---

## Estructura de archivos

```
index.html  encargos.html  club.html  empresas.html
privacidad.html  condiciones.html  pago-ok.html  pago-cancelado.html  404.html
css/base.css        tokens, tipografía, botones, formularios, cabecera/pie, animaciones
css/inicio.css  css/encargos.css  css/club.css  css/empresas.css
js/config.js        export const CONFIG: datos de respaldo y ajustes no editables (horarios, WhatsApp, URL API)
js/lib/horario.js   hora de Madrid, estado de tiendas, horno
js/lib/pedido.js    normalizar móvil, totales, señal, plazos, ventana de carta, mensaje WhatsApp, código
js/lib/datos.js     carga con caché y respaldo; envío con timeout
js/lib/dom.js       esc, eur, cabecera/pie, aparición al hacer scroll, sello animado, imagen con hueco
js/paginas/inicio.js  encargos.js  club.js  empresas.js  pago.js
apps-script/Logica.gs   funciones puras (también se cargan en Node para las pruebas)
apps-script/Code.gs     doGet/doPost, hoja, Stripe, tareas programadas
images/              fotos optimizadas (.jpg + .webp, 3 anchos) + images/README.md (fotos que faltan)
images/productos/    fotos de producto (vacía de momento + .gitkeep)
tools/optimizar-imagenes.py
tests/unit/*.test.mjs   tests/e2e/*.test.mjs   tests/e2e/ayuda.mjs
package.json            solo scripts: "test", "test:unit", "test:e2e"
docs/manual-despacho.md
```

Se borran: `js/app.js` y `css/styles.css` del prototipo. `mockups/` se queda como referencia.

---

### Tarea 1: Hora de Madrid y estado de las tiendas

**Archivos:**
- Crear: `package.json`, `js/lib/horario.js`, `tests/unit/horario.test.mjs`

**Interfaces:**
- Produce:
  - `horaMadrid(fecha: Date) -> {anio, mes, dia, diaSemana /*0=domingo*/, h, min, iso /*'YYYY-MM-DD'*/}`
  - `estadoTienda(horario: {[diaSemana]: [["HH:MM","HH:MM"], ...]}, ahora: Date) -> {abierto: boolean, texto: string}`. Ejemplos de texto: `"Abierto · hasta las 21:00"`, `"Cerrado · abre a las 8:00"`, `"Cerrado · abre el lunes a las 8:00"`.
  - `proximaHornada(hornadas: [{dia:number, hora:"HH:MM", producto:string}], ahora: Date) -> {producto, hora} | null`. Devuelve la primera hornada de hoy en la próxima hora o después; `null` si no hay ninguna.

- [ ] **Paso 1:** `package.json` con `{"name":"web-la-madrilena","private":true,"type":"module","scripts":{"test":"node --test tests/","test:unit":"node --test tests/unit/","test:e2e":"node --test --test-concurrency=1 tests/e2e/"}}`.
- [ ] **Paso 2: Escribir las pruebas que fallan** en `tests/unit/horario.test.mjs`:
  - `horaMadrid(new Date("2027-01-07T23:30:00Z"))` → `dia 8, h 0, diaSemana 5`. Es invierno (UTC+1) y ya es viernes en Madrid.
  - `horaMadrid(new Date("2027-07-07T22:30:00Z"))` → `h 0`, `dia 8`. Es verano (UTC+2).
  - Con el horario `{1:[["08:00","14:00"],["17:00","21:00"]]}` y un lunes a las 15:00 en Madrid → `{abierto:false, texto:"Cerrado · abre a las 17:00"}`. El mismo lunes a las 9:00 → `"Abierto · hasta las 14:00"`.
  - Un domingo sin horario → el texto nombra el siguiente día con horario (`"abre el lunes a las 8:00"`).
  - `proximaHornada([{dia:5,hora:"11:20",producto:"Empanada de atún"}], viernes 10:50 Madrid)` → `{producto:"Empanada de atún", hora:"11:20"}`. Ese mismo viernes a las 11:40 → `null`.
- [ ] **Paso 3: Ejecutar** `npm run test:unit`. Resultado esperado: FALLA (el módulo no existe).
- [ ] **Paso 4: Implementar** usando `Intl.DateTimeFormat("es-ES",{timeZone:"Europe/Madrid", ...}).formatToParts`. Nunca `getHours()` local.
- [ ] **Paso 5: Ejecutar** `npm run test:unit`. Resultado esperado: PASA.
- [ ] **Paso 6: Commit** con el mensaje `feat: hora de Madrid y estado de tiendas`.

### Tarea 2: Reglas del pedido (total, señal, plazos, mensaje)

**Archivos:**
- Crear: `js/lib/pedido.js`, `tests/unit/pedido.test.mjs`, `tests/unit/fixtures.mjs` (exporta `catalogo` —con `milhojas` 26 €/kg, `canitas` 1,55 €/ud y `tarta` 22 €/ud `personalizado`—, `ajustes` y `casosSenal`: una lista de `{pedido, pagoPrevio, esperado}` con los casos del Paso 1; la reutilizan las Tareas 3, 4 y 8)

**Interfaces:**
- Consume: `horaMadrid` (Tarea 1).
- Produce:
  - `normalizarMovil(s: string) -> string`: devuelve 9 cifras, o `""` si no es válido.
  - `calcularTotal(lineas: [{id, cantidad}], catalogo: [{id, precio, unidad}]) -> number`: en euros, redondeado a céntimos e ignorando los `id` que no estén en el catálogo.
  - `evaluarSenal({lineas, fecha /*ISO*/, movil}, catalogo, ajustes: {senal_pct, senal_minimo, fechas_fuertes: string[]}, pagoPrevio: boolean) -> {obligatoria: boolean, motivos: string[], importe: number}`. Los motivos posibles son `"personalizado" | "importe" | "fecha_fuerte" | "pago_previo"`, y el importe es `round2(total * senal_pct / 100)`.
  - `fechaMinima(ahora: Date, ajustes: {temporada:boolean}) -> "YYYY-MM-DD"`, en hora de Madrid.
  - `ventanaCarta(ahora: Date, ajustes: {apertura_carta:"jue 12:00", cierre_carta:"vie 20:00"}) -> {abierta: boolean, texto: string}`.
  - `codigoPedido(rand = Math.random) -> "R-1234"`.
  - `mensajeWhatsApp(pedido: {codigo, lineas:[{nombre, cantidad, unidad}], tienda, fecha, nombre, notas, total, senal:{obligatoria, importe, pagada}}) -> string`.

- [ ] **Paso 1: Escribir las pruebas que fallan:**
  - `normalizarMovil("+34 600 11 22 33") === "600112233"`, y lo mismo con `"0034600112233"` y `"600-112-233"`. `normalizarMovil("12345") === ""`.
  - `calcularTotal([{id:"milhojas",cantidad:1},{id:"canitas",cantidad:2}], fixtures.catalogo) === 29.10` (26 + 2 × 1,55).
  - **Señal:**
    - total de 29,10 € con producto normal, fecha normal y sin `pago_previo` → `obligatoria:false`;
    - total de 30,00 € → `obligatoria:true` con el motivo `"importe"` e `importe === 9`;
    - una línea con `tarta` (marcada `personalizado`) → incluye el motivo `"personalizado"`;
    - la fecha `"2027-12-24"` dentro de `fechas_fuertes` → incluye `"fecha_fuerte"`;
    - `pagoPrevio=true` → incluye `"pago_previo"`.
  - **Fecha mínima:**
    - `fechaMinima(new Date("2027-01-04T10:00:00Z"), {temporada:false}) === "2027-01-06"`;
    - con `temporada:true` → `"2027-01-07"`.
  - **Ventana de la carta:**
    - jueves a las 12:30 en Madrid → `abierta:true` con el texto `"Reservas hasta el viernes a las 20:00"`;
    - viernes a las 20:01 → `abierta:false` con `"La próxima carta, el jueves a las 12:00"`.
  - **Código:** `codigoPedido(() => 0.1234)` cumple `/^R-\d{4}$/`.
  - **Mensaje de WhatsApp:** contiene el código, cada línea (`"• 1 kg Milhojas"`), la tienda, la fecha en formato largo en español, el nombre, `"Total: 29,10 €"` y la frase `"Te lo guardamos hasta las 13:00"`.
    - Con `senal.obligatoria` y sin pagar → contiene `"Señal pendiente: 9,00 €"`.
    - Con la señal pagada → contiene `"Señal pagada: 9,00 €"`.
- [ ] **Paso 2: Ejecutar** `npm run test:unit`. Resultado esperado: FALLA.
- [ ] **Paso 3: Implementar** `js/lib/pedido.js` con las firmas de arriba. Los importes se formatean con `toLocaleString("es-ES",{style:"currency",currency:"EUR"})`.
- [ ] **Paso 4: Ejecutar** `npm run test:unit`. Resultado esperado: PASA.
- [ ] **Paso 5: Commit** con el mensaje `feat: reglas de pedido, señal y plazos`.

### Tarea 3: Capa de datos con caché, respaldo y timeout

**Archivos:**
- Crear: `js/lib/datos.js`, `tests/unit/datos.test.mjs`
- Reescribir: `js/config.js` como `export const CONFIG = {...}`, con estos campos:
  - `marca`, `whatsapp`, `api` (URL de la aplicación web de Apps Script, vacía = modo demo), `loopyUrl`;
  - `tiendas` (cada una con `id`, `nombre`, `direccion`, `mapa`, `resenas` y `horario` en el formato de la Tarea 1, provisional y marcado como `// PENDIENTE`);
  - `respaldo`: `{catalogo, carta:{productos:[ids], pieza:{id, unidades}}, hornadas, ajustes, especialidades:[8 nombres]}`. Los datos de ejemplo salen de `tests/unit/fixtures.mjs` y del prototipo.

**Interfaces:**
- Produce:
  - `cargarDatos({api, respaldo, storage = localStorage, fetch = globalThis.fetch, ahora = Date.now}) -> Promise<{catalogo, carta, hornadas, ajustes, especialidades, quedan /*number|null*/, origen: "red"|"cache"|"respaldo"}>`
    - Usa la caché `lm-datos` en `storage` durante 300000 ms.
    - Si falla la red o la API está vacía → `respaldo` con `quedan: null`.
  - `enviar(api, accion: string, datos: object, {fetch, timeoutMs = 5000}) -> Promise<object>`
    - Hace POST con `Content-Type: text/plain;charset=utf-8` y cuerpo `JSON.stringify({accion, ...datos})`.
    - Si `api` está vacía → `{ok:true, demo:true}`.
    - Si se agota el tiempo → lanza `Error("timeout")`.
  - `consultar(api, params: object, {fetch, timeoutMs}) -> Promise<object>`: GET `api?accion=...&...`.

- [ ] **Paso 1: Escribir las pruebas que fallan**, con un `fetch` y un `storage` falsos:
  - la caché válida evita la llamada a la red (`origen:"cache"`);
  - con la caché caducada (más de 300 s) se llama a la red y se guarda;
  - si la red lanza un error → `origen:"respaldo"`;
  - `enviar` con un `fetch` que nunca responde y `timeoutMs:50` → rechaza con `"timeout"`;
  - `enviar` con la API vacía → `{ok:true, demo:true}`;
  - el cuerpo enviado incluye `accion`.
- [ ] **Paso 2: Ejecutar.** Resultado esperado: FALLA. **Paso 3: Implementar** (`AbortController` para el timeout; `try/catch` en cada acceso a `storage`). **Paso 4: Ejecutar.** Resultado esperado: PASA.
- [ ] **Paso 5: Commit** con el mensaje `feat: capa de datos con caché y respaldo`.

### Tarea 4: Lógica del servidor (Apps Script puro)

**Archivos:**
- Crear: `apps-script/Logica.gs`, `tests/unit/logica.test.mjs`

**Interfaces:**
- Produce estas funciones globales de Apps Script. En Node se cargan con `vm.runInNewContext(fs.readFileSync(...))`.
  - `normalizarMovil_(s)`, `calcularTotal_(lineas, catalogo)` y `evaluarSenal_(pedido, catalogo, ajustes, pagoPrevio)`: **las mismas reglas que en la Tarea 2**.
  - `validar_(accion, datos) -> string[]` (campos que faltan):
    - para `socio`: `nombre`, `movil` válido, `cp` de 5 cifras y `rgpd`;
    - para `encargo`: `nombre`, `movil`, `tienda`, `fecha`, `lineas` con al menos 1 y `codigo`;
    - para `empresa`: `empresa`, `contacto`, `telefono`, `direccion` y `rgpd`.
  - `quedanPieza_(filasEncargos: object[], idPieza, unidades) -> number`: suma las cantidades de `idPieza` en las filas cuyo `estado !== "cancelado"`, recorriendo el JSON de `lineas`.
  - `prepararEncargo_(datos, {catalogo, carta, ajustes, filasEncargos, pagoPrevio, ahora}) -> {ok:true, fila, total, senal, quedan} | {ok:false, error}`
    - devuelve `"duplicado"` con la fila existente si el `codigo` ya existe;
    - `"agotada"` si se pide la pieza y `cantidad > quedan`;
    - `"fecha"` si la fecha es anterior a la mínima;
    - el total siempre se calcula con el catálogo del servidor.
  - `limpiar_(v)`: antepone `'` a los valores que empiezan por `= + - @` y los recorta a 1000 caracteres.
  - `parsearAjustes_(filas: [[clave, valor]]) -> ajustes`: `fechas_fuertes` se separa por comas, `temporada` pasa a booleano y los números a número.

- [ ] **Paso 1: Escribir las pruebas que fallan:**
  - **Paridad con la Tarea 2:** para cada caso de `fixtures.casosSenal`, `evaluarSenal_` da exactamente lo mismo que `evaluarSenal` de `js/lib/pedido.js`.
  - **Precios manipulados:** `prepararEncargo_` con un `total:1` enviado por el cliente devuelve el total del servidor (29,10).
  - **Código repetido:** devuelve `{ok:false, error:"duplicado"}`.
  - **Pieza agotada:** con unidades 20 y filas que suman 19 (más una cancelada de 5), pedir 2 → `"agotada"`; pedir 1 → ok, con `quedan` igual a 0 después.
  - **Validación:** `validar_("socio", {nombre:"A", movil:"600", cp:"36201", rgpd:"si"})` incluye `"movil"`.
  - `limpiar_("=IMPORTXML()") === "'=IMPORTXML()"`.
- [ ] **Paso 2: Ejecutar.** Resultado esperado: FALLA. **Paso 3: Implementar** solo con JavaScript compatible con V8 de Apps Script; sin `import` ni APIs del navegador. **Paso 4: Ejecutar.** Resultado esperado: PASA.
- [ ] **Paso 5: Commit** con el mensaje `feat: lógica del servidor con pruebas de paridad`.

### Tarea 5: Apps Script: hoja, API y Stripe

**Archivos:**
- Reescribir: `apps-script/Code.gs`
- Crear: `apps-script/README.md` (puesta en marcha paso a paso)

**Interfaces:**
- Consume: todo lo de `Logica.gs`.
- **Pestañas de la hoja**, que se crean con cabeceras si no existen:
  - `Catalogo(id, nombre, categoria, unidad, precio, personalizado, foto, descripcion, activo)`
  - `Carta(id, pieza_semana, unidades)`
  - `Horno(dia, hora, producto)`
  - `Ajustes(clave, valor)`, con los valores por defecto `apertura_carta=jue 12:00`, `cierre_carta=vie 20:00`, `temporada=no`, `senal_pct=30`, `senal_minimo=30`, `fechas_fuertes=2027-03-19,2027-05-02,2027-11-01,2027-12-24,2027-12-31,2028-01-05`, `email_avisos=`
  - `Especialidades(nombre, descripcion)`
  - `Socios(fecha_alta, numero, nombre, movil, cp, cumple, tienda, pasaporte, rgpd, comunicaciones, sellos, notas)`
  - `Encargos(recibido, codigo, nombre, movil, tienda, fecha, lineas_json, detalle, total, senal_obligatoria, senal_importe, pago_estado /*no_requerido|pendiente|pagado*/, stripe_session, estado /*nuevo|confirmado|recogido|no_recogido|cancelado*/, recordatorio /*fórmula HYPERLINK a wa.me*/, notas)`
  - `Empresas(...)`, igual que en el prototipo más `codigo`
  - `PagoPrevio(movil, motivo, fecha, activo)`
- **API:**
  - `doGet` con `accion=datos` → `{ok, catalogo, carta, hornadas, ajustes, especialidades, quedan}` (solo los productos con `activo=si`).
  - `doGet` con `accion=cliente&movil=` → `{ok, pagoPrevio:boolean}`.
  - `doGet` con `accion=verificar&session_id=` → `{ok, pagado:boolean, codigo}`.
  - `doPost` con `accion=socio` → `{ok, numero, duplicado?}`. El número de socio es correlativo y empieza en `1874-0001`.
  - `doPost` con `accion=encargo` → `{ok, codigo, total, senal, quedan, pagoUrl?}`. Crea la sesión de Stripe si `senal.obligatoria` o si `pagarAhora`. El importe es la señal, o el total si paga entero.
  - `doPost` con `accion=empresa` → `{ok, codigo}`.
- **Stripe:**
  - `crearSesionStripe_(codigo, importeEur, descripcion)` hace POST a `https://api.stripe.com/v1/checkout/sessions`, con `mode=payment`, `currency=eur`, `success_url=SITE_URL/pago-ok.html?session_id={CHECKOUT_SESSION_ID}`, `cancel_url=SITE_URL/pago-cancelado.html?codigo=…`, `metadata[codigo]` y `expires_at` a las 2 h.
  - `verificarSesion_(id)` hace GET a la sesión y considera pagado si `payment_status === "paid"`.
  - **Propiedades del script:** `STRIPE_SECRET_KEY` y `SITE_URL`.
- **Tareas programadas:**
  - `revisarPagosPendientes()` cada 10 minutos;
  - `alEditar(e)`, instalable: si `estado` pasa a `no_recogido`, añade el móvil a `PagoPrevio` con `activo=si`;
  - `instalarDisparadores()`, que se ejecuta una sola vez.
- Todos los `doPost` usan `LockService` y `limpiar_`. Si `email_avisos` tiene valor, se envía un correo con `MailApp` por cada encargo.

- [ ] **Paso 1: Implementar** `Code.gs` con las firmas de arriba.
- [ ] **Paso 2: Verificar la sintaxis** con `node -e "new Function(require('fs').readFileSync('apps-script/Code.gs','utf8'))"` y lo mismo con `Logica.gs`. Resultado esperado: sin errores.
- [ ] **Paso 3: Escribir** `apps-script/README.md`: crear la hoja, pegar los dos archivos, las propiedades del script, implementar como aplicación web ("Ejecutar como: yo"; "Acceso: cualquiera"), ejecutar `instalarDisparadores` y probar con la tarjeta `4242 4242 4242 4242`. Añadir una **lista de comprobación manual**: alta de socio, alta duplicada, encargo sin señal, encargo con señal → pago de prueba → fila `pagado`, marcar `no_recogido` → el siguiente encargo exige señal.
- [ ] **Paso 4: Commit** con el mensaje `feat: API de Apps Script con Stripe Checkout`.

### Tarea 6: Sistema visual común, imágenes y banco de pruebas en el navegador

**Archivos:**
- Crear: `css/base.css`, `js/lib/dom.js`, `404.html`, `condiciones.html` (esqueleto), `tools/optimizar-imagenes.py`, `images/README.md`, `images/productos/.gitkeep`, `tests/e2e/ayuda.mjs`, `tests/e2e/comun.test.mjs`
- Mover: `mockups/img/*` → genera `images/` con el script.

**Interfaces:**
- **`dom.js` produce:**
  - `esc(s)` y `eur(n)`;
  - `montarMarco(paginaActual: "inicio"|"encargos"|"club"|"empresas"|"")`, que pinta la cabecera (logo, navegación y menú desplegable en el móvil con un botón de 48 px) y el pie (tiendas, WhatsApp, privacidad y condiciones);
  - `activarApariciones()`, con `IntersectionObserver` y la clase `.aparece`, que no hace nada si se pide menos movimiento;
  - `estampar(el)`, que reproduce la animación del sello: escala de 1,4 a 1, rotación a −8° y 300 ms;
  - `imagen({src, alt, clase, ratio})`, que devuelve el HTML de `<picture>` con WebP de 480, 960 y 1600 px y JPG de respaldo. Si `src` está vacío, devuelve el **hueco diseñado**: rayas color crema con el nombre del producto en Instrument Serif. Si `src` empieza por `http`, devuelve un `<img>` directo.
- `css/base.css` define los tokens de las restricciones globales, `.btn`, `.btn--sec`, `.btn--wa`, `.pildora`, `.mono`, `.campo`, `.opcion`, `.hoja` (hoja deslizante desde abajo), `.sello`, `.hueco` y `@view-transition { navigation: auto; }`.
- `optimizar-imagenes.py ORIGEN DESTINO` genera `nombre-480.webp`, `-960.webp`, `-1600.webp` y `nombre.jpg` (calidad 82, ancho máximo de 1600). Las imágenes de entrada son: `bandeja-milhojas`, `bandeja-vertical`, `fachada-churruca`, `fachada-rosalia`, `vitrina`, `obrador`, `pasaporte`, `oficina-bandeja`, más los logos en PNG.
- `tests/e2e/ayuda.mjs` produce:
  - `abrir(pagina, {ancho=390, alto=844, api="https://api.test/exec", respuestas={}})`, que sirve el repositorio con `node:http` en un puerto libre, inyecta `window.__API__` con `addInitScript` y simula la API con `page.route`;
  - `sinErrores(page)`;
  - `sinScrollHorizontal(page)`.
  - `config.js` usa `window.__API__ ?? ""` como valor por defecto de `api`.

- [ ] **Paso 1: Escribir la prueba que falla** en `comun.test.mjs`: para `index`, `encargos`, `club`, `empresas`, `privacidad`, `condiciones` y `404`, con anchos de 320, 390 y 1440, comprobar que no hay errores de consola, no hay scroll horizontal, la cabecera tiene un enlace a cada sección y los botones `.btn` miden 48 px o más de alto.
- [ ] **Paso 2: Ejecutar** `npm run test:e2e`. Resultado esperado: FALLA.
- [ ] **Paso 3: Implementar** `base.css`, `dom.js`, `404.html` y un esqueleto mínimo de cada página: `<main>`, cargar `js/paginas/X.js` como `type="module"` y llamar a `montarMarco`. Ejecutar el script de imágenes y escribir `images/README.md` con la tabla de fotos que faltan (nombre de archivo, proporción y qué debe salir).
- [ ] **Paso 4: Ejecutar** `npm test`. Resultado esperado: todo PASA.
- [ ] **Paso 5: Commit** con el mensaje `feat: sistema visual común, imágenes y pruebas de navegador`.

### Tarea 7: Página de inicio (maqueta A)

**Archivos:**
- Crear: `css/inicio.css`, `js/paginas/inicio.js`, `tests/e2e/inicio.test.mjs`
- Modificar: `index.html`

**Interfaces:**
- Consume: `cargarDatos` (Tarea 3), `estadoTienda`, `proximaHornada` (Tarea 1), `ventanaCarta` (Tarea 2) y las funciones de `dom.js` (Tarea 6).

**Estructura de la página** (textos según la maqueta A):
1. **Portada:** `bandeja-milhojas` a pantalla completa, con el degradado de la maqueta.
   - Arriba, en DM Mono: "VIGO · EST. 1874 / CHURRUCA · ROSALÍA" y, a la derecha, el estado de la tienda más cercana a abrir o la que esté abierta.
   - El titular "El dulce de *los domingos*, desde 1874.", un texto de entrada y la píldora del horno (solo si `proximaHornada` no es `null`).
   - El logo blanco y los botones "Reservar mi finde" (→ `encargos.html#carta`) y "Unirme al Club 1874" (→ `club.html`).
2. **Carta del finde:** el texto de `ventanaCarta`, la pieza de la semana con "Quedan N de U" (si `quedan` no es `null`) y una vitrina horizontal de la carta que enlaza a encargos.
3. **Club:** un pasaporte en pequeño (8 sellos, 2 estampados como demostración) y el botón.
4. **"La casa desde 1874":** tres bloques con foto real (obrador, vitrina y fachada) y un texto breve de historia (de la Reboreda a la familia Carballo).
5. **Desayunos 1874:** la imagen de la oficina, "Desde 4,50 €/persona" y el enlace.
6. **Las dos tiendas:** foto de la fachada, `estadoTienda`, horario completo, "Cómo llegar" (`mapa`) y "Déjanos una reseña" (`resenas`). Los botones se ocultan si falta el enlace.

- [ ] **Paso 1: Escribir las pruebas que fallan:**
  - con la hora fijada (`page.clock.setFixedTime("2027-01-08T09:50:00Z")`) y la API simulando una hornada a las 11:20, la píldora contiene "11:20";
  - sin hornadas, la píldora no aparece;
  - con `quedan: 7` aparece "Quedan 7 de 20";
  - con la API que falla, la carta se pinta desde el respaldo y no aparece "Quedan";
  - "Reservar mi finde" lleva a `encargos.html#carta`;
  - con `reducedMotion:"reduce"`, los elementos `.aparece` son visibles sin hacer scroll.
- [ ] **Paso 2: Ejecutar.** Resultado esperado: FALLA. **Paso 3: Implementar.** **Paso 4: Ejecutar** `npm test`. Resultado esperado: PASA.
- [ ] **Paso 5: Capturar** la página a 390 y 1440 px con `deviceScaleFactor` 2 en `mockups/final/inicio-*.png` y compararla con la maqueta A. Las diferencias deben estar justificadas.
- [ ] **Paso 6: Commit** con el mensaje `feat: página de inicio`.

### Tarea 8: Encargos: vitrina, bandeja y envío (maqueta B), sin pagos

**Archivos:**
- Crear: `css/encargos.css`, `js/paginas/encargos.js`, `tests/e2e/encargos.test.mjs`
- Modificar: `encargos.html`

**Interfaces:**
- Consume: `cargarDatos`, `enviar` y `consultar` (Tarea 3); `calcularTotal`, `evaluarSenal`, `fechaMinima`, `ventanaCarta`, `codigoPedido`, `mensajeWhatsApp` y `normalizarMovil` (Tarea 2); `imagen` y `estampar` (Tarea 6).
- Produce:
  - un estado de bandeja guardado en `localStorage` con la clave `lm-bandeja`: `{codigo, lineas:[{id, cantidad}], actualizado}`. El `codigo` se genera una vez y se reutiliza hasta que el pedido se envía bien;
  - la función `enviarEncargo(formulario) -> Promise<respuesta>`, que reutiliza la Tarea 9.

**Comportamiento:**
- **Ancla `#carta`:** el filtro "Del finde" aparece activo mientras la ventana de la carta está abierta.
- **Filtros:** Del finde, Pastelería, Empanadas, Bollería y Pan.
- **Fichas de producto:**
  - foto con `imagen()`, nombre, precio por unidad o por kilo, y botón "+" de 52 px;
  - el paso es de 0,5 por kilo o de 1 por unidad;
  - la pieza de la semana lleva la etiqueta "Quedan N de U", y con N igual a 0 muestra "Agotada" con el botón desactivado.
- **Bandeja fija abajo:** miniaturas, número de piezas y total, con el botón "Reservar".
  - Al tocarla se abre la `.hoja` con las líneas editables (− y +, eliminar), nombre, móvil, tienda, día (`min = fechaMinima`), notas, la regla de las 13:00 y el resumen de la señal.
  - Al añadir un producto, el contador hace `estampar`.
- **Al enviar:**
  1. `enviar(api, "encargo", {...})` con un máximo de 5000 ms.
  2. Si `ok` → se vacía la bandeja y se navega a `wa.me` con `mensajeWhatsApp` usando el total del servidor.
  3. Si es `duplicado` → se trata como `ok`.
  4. Si es `agotada` → se muestra un aviso, se actualiza la cantidad que queda y no se navega.
  5. Si hay `timeout` o error de red → se navega a WhatsApp con el código y el texto "(no registrado en la web)".

- [ ] **Paso 1: Escribir las pruebas que fallan:**
  - añadir 2 × 0,5 kg de milhojas y 1 cañita → la bandeja muestra 2 productos y "27,55 €";
  - al recargar la página, la bandeja se conserva;
  - con la API simulada respondiendo `{ok:true, total:27.55, senal:{obligatoria:false}}`, el envío navega a una URL `wa.me` cuyo texto contiene el código `R-` y "Te lo guardamos hasta las 13:00";
  - si se envía dos veces seguidas, la API recibe el mismo `codigo` (y una sola navegación);
  - con la API sin responder (con un `page.route` que no responde nunca), el envío navega igualmente a WhatsApp en 6 s o menos con "(no registrado en la web)";
  - si la API responde `agotada`, se ve el aviso y la URL sigue siendo `encargos.html`;
  - el campo de fecha no acepta una fecha anterior a `fechaMinima`;
  - **flujo completo en menos de 60 s:** 3 productos, rellenar la hoja y enviar, con una espera entre pasos que simule a una persona.
- [ ] **Paso 2: Ejecutar.** Resultado esperado: FALLA. **Paso 3: Implementar.** **Paso 4: Ejecutar** `npm test`. Resultado esperado: PASA.
- [ ] **Paso 5: Capturar** a 390 px con la hoja abierta y la bandeja llena, y compararlo con la maqueta B.
- [ ] **Paso 6: Commit** con el mensaje `feat: encargos con bandeja y envío por WhatsApp`.

### Tarea 9: Pagos con señal en los encargos

**Archivos:**
- Crear: `pago-ok.html`, `pago-cancelado.html`, `js/paginas/pago.js`, `tests/e2e/pagos.test.mjs`
- Modificar: `js/paginas/encargos.js`, `css/encargos.css`, `condiciones.html` (el esqueleto lo crea la Tarea 6)

**Interfaces:**
- Consume: `evaluarSenal` (Tarea 2); `consultar(api, {accion:"cliente", movil})` y `consultar(api, {accion:"verificar", session_id})` (Tarea 3); y las respuestas de la API de la Tarea 5.

**Comportamiento:**
- **En la hoja de encargo:**
  - al salir del campo del móvil se llama a `cliente` y el resultado se guarda en `pagoPrevio`;
  - si `evaluarSenal(...).obligatoria`, se muestra el bloque "Este encargo necesita una señal de X €" con el motivo en lenguaje claro y el botón "Pagar señal y reservar";
  - si no es obligatoria, se ofrece elegir entre "Pagar al recoger" (marcado por defecto) y "Pagar ahora".
- **Al enviar:** si la respuesta trae `pagoUrl`, se guarda `{codigo, mensaje}` en `sessionStorage` con la clave `lm-pago` y se navega a `pagoUrl`.
- **`pago-ok.html`:**
  - lee `session_id`, llama a `verificar` con hasta 3 reintentos separados 2 s;
  - si `pagado` → muestra la tarjeta "Señal pagada", el botón "Enviar el encargo por WhatsApp" (el mensaje con `senal.pagada=true`) y la regla de las 13:00;
  - si no → "Estamos comprobando tu pago", con el botón de WhatsApp indicando que el pago está pendiente.
- **`pago-cancelado.html`:** "No se ha cobrado nada", con los botones "Volver a mi bandeja" (que está intacta) y "Escribirnos por WhatsApp".
- **`condiciones.html`** es una plantilla marcada como BORRADOR que recoge:
  - la señal del 30 % en tartas personalizadas, pedidos de 30 € o más y fechas fuertes;
  - la devolución si se cancela con 48 h o más;
  - que la señal no se devuelve si no se recoge;
  - el "hasta las 13:00";
  - los datos de la empresa, marcados como PENDIENTES.
  - Se enlaza junto al botón de pagar.

- [ ] **Paso 1: Escribir las pruebas que fallan:**
  - con la API respondiendo `pagoPrevio:true` para el móvil 600112233, la hoja muestra la señal obligatoria aunque el total sea de 10 €;
  - con `pagoUrl:"https://checkout.test/x"`, el envío navega a esa URL y `sessionStorage["lm-pago"]` contiene el código;
  - `pago-ok.html?session_id=cs_test` con `verificar → {pagado:true}` muestra "Señal pagada" y un enlace `wa.me` que contiene "Señal pagada: 9,00 €";
  - con `verificar → {pagado:false}` tres veces → aparece "Estamos comprobando tu pago";
  - en `pago-cancelado.html`, "Volver a mi bandeja" abre `encargos.html` con la bandeja intacta.
- [ ] **Paso 2: Ejecutar.** Resultado esperado: FALLA. **Paso 3: Implementar.** **Paso 4: Ejecutar** `npm test`. Resultado esperado: PASA.
- [ ] **Paso 5: Commit** con el mensaje `feat: señal con Stripe en encargos de riesgo`.

### Tarea 10: Club 1874 (maqueta C)

**Archivos:**
- Crear: `css/club.css`, `js/paginas/club.js`, `tests/e2e/club.test.mjs`
- Modificar: `club.html`

**Interfaces:**
- Consume: `cargarDatos` (para las especialidades), `enviar(api, "socio", ...)`, `normalizarMovil`, `estampar` e `imagen`.

**Comportamiento:**
- **Franja superior** con el estado de las tiendas, el logo, el titular "8 especialidades. Un *pasaporte*." y el texto de entrada.
- **Pasaporte con 8 sellos:**
  - cada sello es un `<button>`; al tocarlo se abre una pequeña ficha con la descripción;
  - 2 aparecen estampados como demostración, con el texto alternativo "ejemplo".
- **Formulario de alta:** nombre, móvil, código postal, cumpleaños (opcional), papel o móvil, consentimiento RGPD (obligatorio) y comunicaciones (opcional).
  - La tienda **no se pregunta**: se toma de `?tienda=` (`churruca`|`rosalia`; cualquier otro valor se trata como vacío).
- **Si sale bien:** la **tarjeta de bienvenida** a pantalla completa, con el sello que se estampa, "¡Bienvenido/a a la Familia 1874, {nombre}!", el número de socio, la fecha y la hora en Madrid, y "Enseña esta pantalla en el mostrador: tu cañita te espera". Si eligió el pasaporte en el móvil y hay `loopyUrl`, el botón de Wallet.
- **Si ya era socio:** la tarjeta "Ya eres de la casa", sin cañita ni número nuevo.
- **Si hay un error:** un aviso que invita a darse de alta en el mostrador.
- **Modo demo** (API vacía): tarjeta con el número `1874-DEMO`.

- [ ] **Paso 1: Escribir las pruebas que fallan:**
  - `club.html?tienda=rosalia`: el envío lleva `tienda:"rosalia"` y no hay ningún campo de tienda visible;
  - `?tienda=<script>` → `tienda:""`;
  - el móvil `+34 600 11 22 33` se envía como `600112233`;
  - sin consentimiento, no se envía y el foco va al campo;
  - con la respuesta `{ok:true, numero:"1874-0042"}`, la tarjeta muestra "1874-0042" y el nombre;
  - con `{ok:true, duplicado:true}` aparece "Ya eres de la casa" y no "cañita";
  - tocar el sello "Empanada" muestra su descripción;
  - **alta en menos de 20 s** con escritura simulada (`type` con `delay:60`).
- [ ] **Paso 2: Ejecutar.** Resultado esperado: FALLA. **Paso 3: Implementar.** **Paso 4: Ejecutar** `npm test`. Resultado esperado: PASA.
- [ ] **Paso 5: Capturar** a 390 px (formulario y tarjeta de bienvenida) y compararlo con la maqueta C.
- [ ] **Paso 6: Commit** con el mensaje `feat: Club 1874 con pasaporte y tarjeta de bienvenida`.

### Tarea 11: Empresas (Desayunos 1874)

**Archivos:**
- Crear: `css/empresas.css`, `js/paginas/empresas.js`, `tests/e2e/empresas.test.mjs`
- Modificar: `empresas.html`

**Interfaces:**
- Consume: `enviar(api, "empresa", ...)`, `fechaMinima`, `imagen`, y `CONFIG.desayunos` (`minimoPersonas:8` y los formatos Desayuno 4,50 €, Reunión 6 € y Celebración 8 €, con los textos del prototipo).

**Comportamiento:**
- **Tono más sobrio**, con crema y tinta y menos rojo.
- Portada con `oficina-bandeja` y el titular "Desayunos y reuniones con producto del día, en tu oficina antes de las 9".
- Los 3 formatos como tarjetas seleccionables con foto (o hueco).
- **Calculadora:**
  - el número de personas tiene botones − y +, con un mínimo de 8;
  - la frecuencia es "Puntual" o "Cada viernes";
  - el texto muestra "N personas × X € = Y €" y, si es semanal, "unos Y×4 € al mes, en una sola factura".
- El formulario es el del prototipo, más la bandeja de prueba gratis (marcada por defecto).
- Al terminar, el mensaje de gracias con el código y el botón de WhatsApp.

- [ ] **Paso 1: Escribir las pruebas que fallan:**
  - "Reunión" con 12 personas → "72,00 €"; con "Cada viernes" → "288,00 €";
  - al escribir 3 personas y salir del campo, se corrige a 8;
  - el envío lleva `formato:"Reunión"`, `personas:12` e `importe:"72.00"`;
  - con la respuesta `ok`, se ve el agradecimiento y un enlace `wa.me` con el nombre de la empresa.
- [ ] **Paso 2: Ejecutar.** Resultado esperado: FALLA. **Paso 3: Implementar.** **Paso 4: Ejecutar** `npm test`. Resultado esperado: PASA.
- [ ] **Paso 5: Commit** con el mensaje `feat: Desayunos 1874 para empresas`.

### Tarea 12: Acabado: buscadores, textos legales, documentación y limpieza

**Archivos:**
- Modificar: todas las páginas HTML (`<title>`, `description`, Open Graph con `images/bandeja-milhojas-1600.jpg`, `link rel=icon` con el logo) y `privacidad.html` (añadir Stripe como proveedor y el `movil` en los encargos)
- Añadir a `index.html`: un JSON-LD `Bakery` con `name`, `address` para las dos tiendas, `openingHoursSpecification` desde `CONFIG` y `foundingDate: "1874"`.
- Crear: `docs/manual-despacho.md`. Es la guía para el despacho, sin tecnicismos y con pasos numerados:
  - cambiar la carta del jueves;
  - confirmar un encargo;
  - enviar el recordatorio;
  - marcar `no_recogido`;
  - devolver una señal en Stripe;
  - ver las altas del club.
- Reescribir: `README.md`: estructura, cómo probar (`npm test`; `python3 -m http.server`), cómo publicar en GitHub Pages y la lista de datos pendientes del punto 6 de la especificación.
- Borrar: `js/app.js` y `css/styles.css`.
- Crear: `tests/e2e/seo.test.mjs`.

- [ ] **Paso 1: Escribir la prueba que falla:** cada página tiene un `<title>` único y `meta description`; `index.html` tiene un JSON-LD válido (`JSON.parse`) con `@type:"Bakery"`; todas las `<img>` tienen `alt`; ninguna página carga `app.js`; `grep -r "sk_live\|sk_test_[A-Za-z0-9]\{10,\}"` sobre el repositorio no devuelve nada.
- [ ] **Paso 2: Ejecutar.** Resultado esperado: FALLA. **Paso 3: Implementar.** **Paso 4: Ejecutar** `npm test`. Resultado esperado: todo PASA.
- [ ] **Paso 5: Revisar el rendimiento** con la auditoría de Lighthouse en móvil. Lighthouse no está instalado: se ejecuta mediante Chromium con `--headless`, o bien se mide el LCP (`largest-contentful-paint`) con Playwright a 390 px y se exige que sea de 2,5 s o menos en local. Resultado esperado: se anota el valor en el README.
- [ ] **Paso 6: Commit** con el mensaje `chore: SEO, textos legales, documentación y limpieza`. Después, `git push`.
