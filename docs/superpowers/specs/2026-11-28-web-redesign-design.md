# Diseño: nueva web de La Madrileña (Club 1874, encargos y Desayunos 1874)

Fecha: 28/11/2026 · Estado: aprobado por Pablo (28/11/2026), con pagos online, opción 2

## 1. Para qué y por qué

La web es la pieza digital del plan de comunicación de GPSC y la van a usar **clientes reales desde el lanzamiento de enero de 2027**. Tiene tres trabajos, por orden de importancia:

1. **Reservar el finde y hacer encargos sin llamar** (segmento C: "Carmen", unos 58 años, compra de vez en cuando, llega desde Instagram, el Canal de WhatsApp o el QR de la tienda).
2. **Hacerse socio del Club 1874 en unos 20 segundos**, de pie en el mostrador tras escanear el QR.
3. **Que una oficina pida Desayunos 1874** (segmento D: "Lucía", administración, llega por el catálogo que deja el gerente o por Google).

Lo que pide Pablo: algo original, moderno, muy visual y elegante, que la gente no haya visto antes, pero **sencillo e intuitivo para un público mayor**. Referencia de estilo: tyshahello.win (foto a pantalla completa, titular editorial con serifa, pequeños datos "en vivo" en letra monoespaciada, la marca en gigante y un botón en forma de píldora). También le gusta nomadgroup.io, que no se ha podido abrir desde este entorno.

### Objetivos
- La reserva del finde se completa en menos de un minuto desde el móvil.
- El alta en el club se completa en unos 20 segundos.
- Cualquier persona del despacho puede cambiar la carta del finde cada jueves **sin tocar código**.
- Coste fijo cercano a 0 € (solo el dominio). Los pagos tienen comisión por operación (Stripe, aprox. 1,5 % + 0,25 € con tarjeta europea), sin cuota mensual.
- Reducir las pérdidas por encargos que no se recogen, sin poner obstáculos a la reserva habitual del finde.
- Se ve impecable aunque falten fotos de producto.

### Fuera de alcance
- Pago online de los pedidos de empresa: siguen con factura mensual.
- Integración directa de Bizum: requiere el TPV virtual del banco; se estudiará más adelante.
- Cuentas de usuario y contraseñas.
- Pasaporte digital propio: ese lo da Loopy Loyalty (Wallet); la web solo enlaza.
- Gallego e inglés (la estructura no lo impide, pero no se hace ahora).

### Lo que haría fracasar el proyecto aunque funcione
- Animaciones que mareen, tarden en cargar o escondan los botones.
- Letra pequeña, poco contraste o botones difíciles de tocar.
- Que cambiar la carta del finde requiera a Pablo o a un programador.
- Que parezca una plantilla genérica o que no respete la marca (logo rojo en letra cursiva).
- Que un encargo se pierda sin que nadie se entere.

## 2. Restricciones
- **Marca:** logo "La Madrileña" en cursiva roja (`logo-rojo.png`) y su versión blanca. Rojo de marca aproximado `#c8102e`, que hay que confirmar con el archivo original. Tonos cálidos de madera y papel.
- **Imágenes disponibles:** fotos reales (fachadas de Churruca y Rosalía, vitrina, obrador, horno, almacén) e imágenes generadas con IA (bandeja de milhojas y cañitas, bandeja en una oficina, pasaporte, rasca, Wallet, carta en WhatsApp, catálogo). **Faltan casi todas las fotos de producto**; se añadirán después.
- **Datos:** todo llega a una hoja de Google Sheets que hace de CRM (diapositiva 67). Ya existe un backend en Apps Script.
- **Alojamiento:** estático (GitHub Pages o similar). Sin servidor propio.
- **Público mayor:** texto base de 18 px, contraste AA como mínimo, zonas táctiles de 48 px o más, nada que dependa de pasar el ratón por encima.

## 3. Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **1. Web estática con HTML, CSS y JS sin dependencias** (elegido) | Coste 0 €, rapidísima, sin compilación, la mantiene cualquiera que sepa algo de web y se integra directamente con la hoja de Google | Las animaciones se programan a mano (con APIs nativas del navegador: View Transitions, IntersectionObserver, scroll-snap) |
| 2. Astro (generador de sitios estáticos) | Componentes reutilizables y optimización automática de imágenes | Necesita Node y un paso de compilación; más difícil de tocar para quien venga detrás |
| 3. Webflow o Framer (sin código) | Animaciones vistosas y fáciles de editar | Unos 15–30 €/mes, dependencia de la plataforma, integración con la hoja peor y menos control sobre la accesibilidad |

**Elección: enfoque 1.** La elección es mía: Pablo dejó la parte técnica en mis manos. Se mantiene la base del prototipo actual, que ya funciona y está probada.

## 4. Lo decidido con Pablo
- **Combinación de las tres maquetas** (`mockups/`):
  - **A · Cinemática** para la entrada de la web.
  - **B · Tu bandeja** para encargos y la carta del finde.
  - **C · El pasaporte** para el Club 1874, que es el destino del QR.
- Imágenes: se usan las que ya existen. Donde falte una foto, hay un hueco diseñado que queda bien vacío, y la foto se cambia sustituyendo un solo archivo.

## 5. Diseño propuesto (el detalle es decisión mía salvo lo indicado en el punto 4)

### 5.1 Sistema visual
- **Tipografías:** Instrument Serif para los titulares (editorial y elegante), Inter para el texto (muy legible) y DM Mono para los pequeños datos en mayúsculas ("VIGO · EST. 1874"). Se sirven desde Google Fonts con `display=swap`.
- **Color:** crema `#f6efe4`, papel `#fffaf2`, tinta `#1f1712`, rojo de marca y un verde para "abierto". Sin modo oscuro: la marca es cálida y clara.
- **Lenguaje gráfico propio:** sellos de tinta roja girados (como los del pasaporte), etiquetas de papel con lazo, píldoras con datos en vivo y un ligero grano de papel en los fondos.
- **Movimiento:**
  - Aparición suave al hacer scroll.
  - Transición entre páginas con la View Transitions API.
  - El sello "cae" y se estampa al añadir algo a la bandeja o al darse de alta.
  - Si el sistema tiene activado `prefers-reduced-motion`, todo se desactiva.
  - Nada se mueve de forma continua salvo el punto de "abierto".

### 5.2 Datos "en vivo" (el guiño a la web de referencia)
- **Abierto ahora / cierra a las…** se calcula con el horario de cada tienda guardado en la configuración. **Falta el horario real.**
- **En el horno · X · sale a las HH:MM** sale de un horario de hornadas por día de la semana, guardado en la hoja. Si no hay datos, la píldora no aparece.
- **Quedan N de 20** (pieza de la semana) = unidades menos las reservas registradas en la hoja.

### 5.3 Contenido editable sin código (cambio respecto al prototipo)
La hoja de Google tiene pestañas que edita el despacho:
- **Carta:** la carta del finde (producto, precio, unidad, si está activo esta semana, si es la pieza de la semana y cuántas unidades hay).
- **Catálogo:** todos los productos, con su foto.
- **Horno:** las hornadas.
- **Ajustes:** fecha y hora de cierre de reservas y si estamos en temporada.

La web lee esos datos desde Apps Script (`doGet`) y los guarda en el navegador durante unos minutos. **Si la hoja no responde, usa los datos de `config.js`** para no quedarse nunca en blanco.

### 5.4 Páginas
1. **Inicio (A)**
   - Primera pantalla: foto a pantalla completa, titular, píldoras en vivo, el logo blanco en grande y dos botones ("Reservar mi finde" y "Unirme al Club 1874").
   - Después, por este orden:
     - un adelanto de la carta del finde, que se pasa de lado;
     - el pasaporte en pequeño con una llamada al club;
     - "La casa desde 1874": una historia corta con fotos reales del obrador, el horno y las fachadas;
     - la tarjeta de Desayunos 1874;
     - las dos tiendas con horario, botón "Cómo llegar" a Google Maps y botón de reseñas.
2. **Encargos / carta del finde (B)**
   - Filtros por categoría, vitrina con fichas grandes y el botón "+".
   - La bandeja fija abajo se abre como una hoja deslizante para cambiar cantidades y rellenar nombre, móvil, tienda, día y notas.
   - Al enviar, se registra en la hoja y se abre WhatsApp con el mensaje ya escrito.
   - Antelación de 48 h (72 h en temporada).
   - El carrito se guarda en el navegador por si el cliente sale de la página.
3. **Club 1874 (C)**
   - El pasaporte de 8 especialidades se puede tocar para ver qué es cada una.
   - Le sigue el formulario de alta en 20 segundos.
   - Al terminar aparece una "tarjeta de bienvenida" con el sello estampándose, que se enseña en el mostrador para recibir la cañita, y el enlace a Wallet si eligió el pasaporte en el móvil.
   - El parámetro `?tienda=` del QR queda registrado.
4. **Empresas (Desayunos 1874)**
   - Tono más sobrio: la imagen de la oficina, los tres formatos como tarjetas con foto, la calculadora por persona, el Viernes Madrileño y el formulario.
   - Al enviar, se guarda en la hoja y se ofrece el botón de WhatsApp.
5. **Privacidad y condiciones de venta**: plantillas que tiene que revisar la empresa. Las condiciones de venta incluyen la señal, las cancelaciones y las devoluciones.
5b. **Pago completado / cancelado**: páginas de vuelta desde Stripe.
6. **404**: página de error con la marca.

### 5.5 Calidad
- Diseño pensado primero para el móvil; funciona desde 320 px de ancho hasta escritorio grande.
- HTML semántico, etiquetas en todos los campos, foco visible, alt en las imágenes y anuncios para lectores de pantalla.
- Imágenes en WebP con tamaños responsive (`srcset`) y carga diferida.
- Objetivo de Lighthouse: 90 o más en móvil.
- Metadatos para compartir (Open Graph) con imagen, y datos estructurados `Bakery` para Google.
- Pruebas automáticas con Playwright: carga de cada página sin errores, sin scroll horizontal y flujos de reserva, alta y empresa.
- `images/README.md` con la lista de fotos que faltan, su nombre de archivo y su proporción.

### 5.6 Reglas de funcionamiento (decisiones mías tras la revisión; se pueden corregir)
1. **El pedido es el mensaje de WhatsApp, y la hoja es su registro**, como dice la diapositiva 68: el despacho confirma por WhatsApp. Para que no se pierda nada:
   - la web **espera** a que la hoja confirme la fila (hasta unos 5 s) antes de abrir WhatsApp;
   - cada pedido lleva un código corto (por ejemplo `R-4821`) que aparece en la fila y en el mensaje;
   - si la hoja no responde, se abre WhatsApp igualmente con el código, y la fila queda marcada para revisarla.
   - Apps Script puede enviar un correo al despacho por cada pedido nuevo (se activa en la configuración).
   - La pantalla final dice "Te confirmamos por WhatsApp" y no promete nada más.
2. **Qué se puede encargar y cuándo:**
   - todo el catálogo, cualquier día, con 48 h de antelación (72 h en temporada);
   - la **carta del finde** es una selección destacada que hace referencia a productos del catálogo por su `id` (no repite precios), se publica el jueves a las 12:00 y cierra el viernes a las 20:00;
   - fuera de esa ventana, la vitrina muestra el catálogo y un aviso: "La próxima carta, el jueves a las 12:00".
3. **Pieza de la semana:**
   - unidades compartidas entre las dos tiendas;
   - cuentan las filas que no estén en estado `cancelado`;
   - el pedido guarda las líneas en un formato estructurado (JSON) además del texto;
   - Apps Script comprueba lo que queda, con bloqueo para evitar dos reservas a la vez, y rechaza la pieza si está agotada;
   - la web muestra "Agotada" y desactiva el botón.
4. **Marca: la real, "La Madrileña"**, porque la web es para clientes reales. El nombre ficticio solo hace falta en la entrega académica y se cambia en la configuración.
5. **Alta en el club:**
   - campos del plan: nombre, móvil, código postal, cumpleaños (opcional), tipo de pasaporte y consentimiento;
   - la tienda se toma del QR y no se pregunta;
   - si el móvil ya existe, se muestra "Ya eres de la casa" **sin** tarjeta de bienvenida;
   - la tarjeta de bienvenida muestra el nombre, la fecha y la hora y un número de socio, y la dependienta lo apunta al dar la cañita.
6. **Fotos:**
   - la columna `foto` del catálogo admite un nombre de archivo de `images/productos/` o una URL completa (por ejemplo, una imagen pública), así el despacho puede poner una foto sin tocar código;
   - las fotos del repositorio se sirven en WebP con varios tamaños;
   - las que vengan por URL se muestran tal cual.
7. **Sin analítica ni cookies** (así no hace falta banner de cookies). Los objetivos se miden con la hoja (altas, pedidos y tiendas) y con pruebas de tiempo en Playwright.

### 5.7 Pagos online y encargos no recogidos (aprobado por Pablo: opción 2)
**Por qué:** que la panadería no pierda dinero cuando alguien encarga algo y no viene a recogerlo. **Cómo:** se paga solo donde hay riesgo real, y la reserva normal del finde sigue siendo sin pago.

1. **Cuándo es obligatorio pagar.** Se pide una **señal** (por defecto el 30 % del total) si se cumple cualquiera de estas condiciones:
   - el pedido incluye un producto marcado como `personalizado` en el catálogo (por ejemplo, una tarta con mensaje);
   - el total es igual o mayor que el importe mínimo (por defecto 30 €);
   - el día de recogida está en la lista de **fechas fuertes** (Nochebuena, Reyes, Día de la Madre…);
   - el móvil está marcado como `pago_previo` porque **no recogió un encargo anterior**.
   El porcentaje, el importe mínimo y las fechas se cambian desde la pestaña **Ajustes** de la hoja.
2. **En el resto de pedidos**, el cliente elige entre "Pagar al recoger" (opción por defecto) y "Pagar ahora".
3. **Medio de pago: Stripe Checkout**, con tarjeta, Apple Pay y Google Pay.
   - Apps Script crea la sesión de pago con la clave secreta guardada en las propiedades del script, **nunca en el repositorio**.
   - La web redirige a Stripe y Stripe devuelve al cliente a `pago-ok.html` o `pago-cancelado.html`.
4. **Comprobar el pago sin servidor propio.** Apps Script no puede leer las cabeceras de un webhook, así que no hay webhook. En su lugar:
   - al volver a `pago-ok.html`, la web pide a Apps Script que consulte el pago en la API de Stripe y marque la fila como `pagado`;
   - además, una tarea programada cada 10 minutos revisa los pagos pendientes, por si el cliente cerró la ventana antes de volver.
   - Un pedido con señal obligatoria **no se confirma hasta estar pagado**: el mensaje de WhatsApp lo indica y la hoja lo muestra en su columna.
5. **Encargos no recogidos.**
   - La regla se muestra en la web y en la confirmación: "Te lo guardamos hasta las 13:00 del día de recogida; después sale a la vitrina".
   - **Recordatorio:** cada fila de la hoja tiene un enlace de WhatsApp con el recordatorio ya escrito, que el despacho envía con un toque el día antes.
   - El despacho marca la fila como `no_recogido` cuando alguien no viene. Ese móvil pasa a `pago_previo`, y la próxima vez la web pide la señal sola. La marca se puede quitar a mano.
   - **Cancelaciones:** con 48 h o más de antelación, se devuelve la señal (el despacho lo hace desde el panel de Stripe). Si el pedido no se recoge, la señal no se devuelve.
6. **Lanzamiento por fases:** primero en **modo de prueba de Stripe**, con tarjetas de prueba. Se pasa a modo real cuando Samuel haya abierto la cuenta de Stripe a nombre de la empresa y se hayan revisado las condiciones de venta.

## 6. Pendiente de datos del negocio (no bloquea el desarrollo)
- Horario de cada tienda.
- Número de WhatsApp Business.
- Enlace de Loopy Loyalty.
- Enlaces de reseñas de Google.
- Precios y nombres finales.
- Las 8 especialidades del pasaporte (ahora mismo son una suposición).
- CIF y texto legal.
- Logo en alta calidad (SVG).
- Confirmar el rojo exacto de la marca.
- Cuenta de Stripe a nombre de la empresa (la abre Samuel) y condiciones de venta revisadas.
- Cifras de la señal: porcentaje, importe mínimo y lista de fechas fuertes (hay valores por defecto).

## 7. A criterio de quien lo construya
- La estructura exacta de los archivos CSS y JS.
- Los textos secundarios.
- La duración de las animaciones.
- Cuánto tiempo se guardan en el navegador los datos de la hoja.
- Las herramientas de las pruebas.
