# Backend de La Madrileña (Google Sheets + Apps Script + Stripe)

Este backend recibe los formularios de la web: altas del Club, encargos y pedidos de empresa. Lo guarda todo en una hoja de Google Sheets, que hace de CRM, y cobra las señales con **Stripe Checkout**.

- `Logica.gs`: las reglas (precios, señal, plazos y pieza de la semana). Son las mismas que usa la web.
- `Code.gs`: la API, las pestañas de la hoja, Stripe y las tareas programadas.

> **Importante sobre las claves**
> - Empieza **siempre** con las claves de prueba de Stripe (`sk_test_…`). No se cobra dinero de verdad.
> - La clave secreta **solo** se guarda en las *Propiedades del script*. **Nunca** se escribe en el código, en `config.js` ni en ningún archivo del repositorio, y nunca se envía por WhatsApp ni por correo.
> - Si alguna vez se sube una clave por error, entra en Stripe y **regenera la clave** en ese mismo momento.

---

## 1. Crear la hoja

1. Entra en [Google Sheets](https://sheets.google.com) con la cuenta de la empresa y crea una hoja en blanco. Llámala, por ejemplo, *La Madrileña · Web*.
2. Ve a *Archivo → Configuración* y, en **Zona horaria**, elige **(GMT+01:00) Madrid** (`Europe/Madrid`). **Es obligatorio**: las fechas y las horas de la hoja se leen en esa zona, y con otra los días de recogida, la carta del finde y la pieza de la semana pueden salir con un día de diferencia. En el editor de Apps Script, comprueba también en *Configuración del proyecto* que la zona horaria es `Europe/Madrid`.

No hace falta crear las pestañas a mano: se crean solas, con sus cabeceras, en el paso 5.

**¿Ya tenéis la hoja del prototipo?** Se puede usar la misma, sin copiar nada:

1. Ábrela y comprueba la zona horaria (punto 2).
2. Sigue desde el paso 2 de esta guía en *Extensiones → Apps Script* de esa hoja.
3. En el paso 5, `instalarDisparadores` crea las pestañas que falten. En las que ya existen (por ejemplo, *Encargos*), **añade solas al final las columnas que falten**, con su cabecera. No se borra ni se mueve nada.
4. Revisa después que *Catalogo* y *Carta* tienen los `id` y los precios que usa la web.

## 2. Pegar los dos archivos

1. En la hoja, ve a *Extensiones → Apps Script*. Se abre el editor en otra pestaña.
2. Ya hay un archivo llamado `Código.gs`. Borra lo que tenga y pega el contenido de `apps-script/Code.gs`.
3. Pulsa el **+** que está junto a *Archivos*, elige **Secuencia de comandos** y llámalo `Logica`. Pega el contenido de `apps-script/Logica.gs`.
4. Pulsa el icono de **guardar** (el disquete).

## 3. Propiedades del script (la clave de Stripe)

1. En [Stripe](https://dashboard.stripe.com), activa el **Modo de prueba** (el interruptor de arriba a la derecha).
2. Ve a *Desarrolladores → Claves de API* y copia la **clave secreta**, que empieza por `sk_test_`.
3. En el editor de Apps Script, abre *Configuración del proyecto* (el engranaje de la izquierda).
4. Baja hasta **Propiedades del script**, pulsa *Añadir propiedad del script* y crea estas dos:

| Propiedad | Valor de ejemplo | Qué es |
|---|---|---|
| `STRIPE_SECRET_KEY` | `sk_test_51…` | La clave secreta de Stripe. Primero la de prueba. |
| `SITE_URL` | `https://www.ejemplo.es` | La dirección de la web, sin la barra final. Stripe devuelve al cliente a `SITE_URL/pago-ok.html` o a `SITE_URL/pago-cancelado.html`. Si la web está en GitHub Pages sin dominio propio, **incluye el nombre del repositorio**: `https://USUARIO.github.io/REPOSITORIO` (sin él, Stripe devuelve a una página que no existe). |

5. Pulsa **Guardar propiedades del script**.

Si falta alguna de las dos, los encargos se guardan igual, pero no se puede pagar online: la respuesta lleva `pagoError: true` y la fila queda en `pendiente`.

## 4. Implementar como aplicación web

1. En el editor, pulsa **Implementar → Nueva implementación**.
2. En el engranaje de *Seleccionar tipo*, elige **Aplicación web**.
3. Rellena así:
   - *Descripción*: `Web La Madrileña`;
   - **Ejecutar como: yo** (tu cuenta);
   - **Quién tiene acceso: cualquiera**.
4. Pulsa **Implementar**. Google pide permisos la primera vez: *Revisar permisos → tu cuenta → Configuración avanzada → Ir a … (no seguro) → Permitir*. Es normal: el script es tuyo.
5. Copia la **URL de la aplicación web** (acaba en `/exec`) y pégala en `api` de `js/config.js`.

> Cada vez que cambies el código, ve a *Implementar → Gestionar implementaciones → editar (lápiz) → Versión: nueva versión → Implementar*. Así la URL no cambia.

## 5. Ejecutar `instalarDisparadores` (una sola vez)

1. En el editor, arriba, elige la función **`instalarDisparadores`** en el desplegable y pulsa **Ejecutar**.
2. Acepta los permisos si los pide.
3. Esto hace dos cosas:
   - crea todas las pestañas con sus cabeceras: *Catalogo, Carta, Horno, Ajustes, Especialidades, Socios, Encargos, Empresas y PagoPrevio*. *Ajustes* viene ya con los valores por defecto;
   - instala dos tareas: `revisarPagosPendientes`, que se ejecuta **cada 10 minutos**, y `alEditar`, que se ejecuta **al editar la hoja**.
4. Compruébalo en *Activadores* (el reloj de la izquierda): tiene que haber exactamente dos. Si lo ejecutas otra vez no se duplican.

## 6. Rellenar el catálogo y la carta

- **Catalogo:** una fila por producto. `precio` es un número mayor que 0 (`26` o `1,55`). En `unidad` va `kg` o `ud`. En `personalizado` y `activo` va `si` o `no`. Solo se ven en la web los que tienen `activo = si` **y un precio válido**: una fila con el precio vacío, a 0 o con texto ("a consultar") no se enseña ni se puede encargar.
- **Carta:** los `id` de la carta del finde. En la pieza de la semana pon `pieza_semana = si` y las `unidades` (por ejemplo, `20`). Las unidades se reparten entre las dos tiendas y **solo cuentan los encargos de la pieza para el sábado y el domingo** que siguen a la última apertura de la carta (hora de Madrid). Para otros días, la pieza se puede encargar sin límite.
- **Horno:** `dia` (0 = domingo, 1 = lunes… 6 = sábado), `hora` (`11:20`) y `producto`.
- **Especialidades:** las 8 especialidades del pasaporte.
- **Ajustes:**

| clave | por defecto | qué hace |
|---|---|---|
| `apertura_carta` | `jue 12:00` | Cuándo se abre la carta del finde |
| `cierre_carta` | `vie 20:00` | Cuándo se cierra |
| `temporada` | `no` | Con `si`, la antelación mínima pasa de 48 h a 72 h |
| `senal_pct` | `30` | Porcentaje de la señal. También vale una celda con `30%` |
| `senal_minimo` | `30` | A partir de este total (en €) la señal es obligatoria |
| `fechas_fuertes` | `2027-03-19,2027-05-02,…` | Días con señal obligatoria, separados por comas (AAAA-MM-DD) |
| `email_avisos` | *(vacío)* | Si pones un correo, llega un aviso por cada encargo nuevo (con lo que se cobra con tarjeta y lo que falta al recoger) |

> **Rellena `email_avisos` antes del lanzamiento.** Si un cliente paga con tarjeta pero no manda el WhatsApp, el encargo solo está en la hoja; el correo es la forma de enterarse enseguida. El manual del despacho pide además revisar cada día las filas en `nuevo`.

En *Encargos*, cada encargo con pago con tarjeta guarda lo que se cobra: `pago_tipo` (`senal` o `total`) e `importe_cobrado` (en euros, ya con el mínimo de Stripe). Si se vuelve a enviar el mismo pedido, se cobra eso mismo. Un código `R-` solo se tiene en cuenta 30 días: pasado ese tiempo puede volver a salir en otro encargo.

Stripe no admite cobros de menos de 0,50 €, así que si la señal sale por debajo (por ejemplo, el 30 % de 1 €), se cobran 0,50 €.

## 7. Probar un pago con la tarjeta de prueba

Con la clave `sk_test_…`, haz un encargo de 30 € o más en la web. Te llevará a Stripe. Paga con:

- Tarjeta: **4242 4242 4242 4242**
- Caducidad: cualquier fecha futura (por ejemplo, `12/34`)
- CVC: cualquier número de 3 cifras (`123`)
- Nombre y código postal: cualquiera

Al volver a `pago-ok.html`, la fila del encargo tiene que pasar a `pago_estado = pagado`. Si cierras la ventana antes de volver, lo marca la tarea de cada 10 minutos.

---

## Lista de comprobación manual

Hazla entera con la clave de prueba antes de pasar a la clave real (`sk_live_…`).

- [ ] **Alta de socio:** date de alta en `club.html?tienda=churruca`. Sale la tarjeta de bienvenida con el número `1874-0001`, y en *Socios* aparece la fila con `tienda = churruca`.
- [ ] **Alta duplicada:** repite el alta con el mismo móvil escrito de otra forma (`+34 6xx xx xx xx`). Sale "Ya eres de la casa", no hay número nuevo y no se crea otra fila.
- [ ] **Encargo sin señal:** encarga menos de 30 € de productos normales, para una fecha normal. En *Encargos* aparece la fila con `pago_estado = no_requerido` y `estado = nuevo`. El enlace *Enviar recordatorio* abre WhatsApp con el texto ya escrito.
- [ ] **Encargo con señal → pago de prueba → fila `pagado`:** encarga 30 € o más (o una tarta personalizada). La web te lleva a Stripe. Paga con `4242 4242 4242 4242` y vuelves a `pago-ok.html`. La fila pasa de `pendiente` a `pagado`, y en Stripe (modo de prueba) se ve el pago con el código `R-…` en los metadatos.
- [ ] **Cancelar en Stripe:** empieza otro encargo con señal y pulsa la flecha de volver en Stripe. Llegas a `pago-cancelado.html`, la fila sigue `pendiente` y, si vuelves a enviar la misma bandeja, no se crea otra fila.
- [ ] **Tiempo de un encargo con señal:** con la clave de prueba, cronometra desde que pulsas *Pagar señal y reservar* hasta que se abre Stripe. Si tarda más de unos 4 segundos, ten en cuenta que la web solo espera 5: si no llega la respuesta, abre WhatsApp con el pedido «(no registrado en la web)», pero el encargo **sí** llega a la hoja. Revísalo y, si pasa a menudo, avisa a quien lleva la web.
- [ ] **Lo cobrado queda en la fila:** en la fila del encargo con señal, `pago_tipo = senal` e `importe_cobrado` es la señal. Haz otro de menos de 30 € con *Pagar ahora con tarjeta*: `pago_tipo = total` e `importe_cobrado` es el total. El correo de aviso y el mensaje de WhatsApp dicen lo mismo («Señal pagada: X €» o «Pagado con tarjeta: X €»).
- [ ] **Marcar `no_recogido` → el siguiente encargo exige señal:** en *Encargos*, cambia el `estado` de una fila a `no_recogido`. En *PagoPrevio* aparece su móvil con `activo = si`. Haz otro encargo pequeño con ese móvil: al enviarlo, la web dice «Falta pagar la señal» (la web no lo sabe antes de enviar). Para quitar la marca, pon `activo = no` en *PagoPrevio*.
- [ ] **Empresas:** envía el formulario de `empresas.html`. En *Empresas* aparece la fila con un código `E-…`.
- [ ] **Aviso por correo:** pon tu correo en `email_avisos` y haz un encargo. Llega el correo "Nuevo encargo R-…".

## Si algo falla

- **La web dice que no se ha registrado:** abre *Ejecuciones* en el editor de Apps Script. Ahí se ven los errores (nunca se muestra la clave).
- **`pagoError` o no lleva a Stripe:** revisa las dos propiedades del script y que la clave sea de prueba si estás en el modo de prueba.
- **Un pago no se marca como `pagado`:** comprueba en *Activadores* que existe `revisarPagosPendientes`. Si no, ejecuta `instalarDisparadores` otra vez.
- **Las horas o las fechas salen mal:** revisa que la zona horaria de la hoja sea Madrid (paso 1).

## Pasar a cobros reales

Solo cuando la cuenta de Stripe esté a nombre de la empresa y las condiciones de venta estén revisadas:

1. En Stripe, sal del modo de prueba y copia la clave secreta real (`sk_live_…`).
2. Cámbiala en la propiedad del script `STRIPE_SECRET_KEY`. No hace falta tocar el código ni volver a implementar.
3. Haz un encargo real pequeño y devuélvelo desde el panel de Stripe.
