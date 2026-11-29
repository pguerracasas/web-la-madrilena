# Manual del despacho

Guía para las personas del mostrador. Todo se hace desde la **hoja de Google** de la web (se llama, por ejemplo, *La Madrileña · Web*) y, para devolver dinero, desde el **panel de Stripe**. No hace falta tocar la web.

**Antes de empezar, tres cosas:**

- La hoja tiene varias **pestañas** abajo del todo: *Catalogo*, *Carta*, *Horno*, *Ajustes*, *Especialidades*, *Socios*, *Encargos*, *Empresas* y *PagoPrevio*.
- Escribe las palabras **tal cual** salen en este manual: en minúsculas, sin tildes y con la barra baja cuando la lleven (por ejemplo, **no_recogido**). Para "sí" escribe **si**, sin tilde.
- Lo que cambias en la hoja tarda **unos 5 minutos** en verse en la web. Si no lo ves, espera un poco y vuelve a cargar la página.

---

## 1. Cambiar la carta del jueves

La carta del finde se abre el **jueves a las 12:00** y se cierra el **viernes a las 20:00**. Cámbiala el jueves por la mañana.

1. Abre la pestaña **Catalogo** y comprueba que los productos de esta semana están ahí y tienen **si** en la columna **activo**. Si falta uno, añádelo en una fila nueva (nombre, precio, **kg** o **ud** en la columna unidad, y **si** en activo).
2. Abre la pestaña **Carta**.
3. En la columna **id** deja **una fila por producto** de la carta de esta semana. El id es el mismo que tiene el producto en *Catalogo* (por ejemplo, **milhojas** o **empanada-atun**). Borra las filas de la semana pasada que ya no van.
4. Elige la **pieza de la semana**: en su fila escribe **si** en la columna **pieza_semana**. En las demás filas, deja esa columna vacía o escribe **no**. Solo puede haber una.
5. En la misma fila de la pieza, escribe en **unidades** cuántas hay para el finde (por ejemplo, **20**). Son para las dos tiendas juntas. La web las va descontando con cada encargo, enseña cuántas quedan y avisa cuando se agotan.
6. Espera 5 minutos y abre la web en el móvil para comprobar que se ve la carta nueva.

Si queréis cambiar el día o la hora de apertura y cierre, está en la pestaña **Ajustes**, en **apertura_carta** (por ejemplo, **jue 12:00**) y **cierre_carta** (por ejemplo, **vie 20:00**).

## 2. Confirmar un encargo por WhatsApp

Cuando alguien encarga en la web, nos llega un **WhatsApp** con su pedido y un **código** que empieza por **R-** (por ejemplo, **R-4821**). A la vez, el encargo aparece en la pestaña **Encargos**.

1. Abre la pestaña **Encargos** y busca la fila con ese código (en el ordenador: Control + F y escribe el código).
2. Mira la columna **pago_estado**:
   - **pagado**: ha pagado la señal en la web. Perfecto.
   - **no_requerido**: este encargo no necesita señal.
   - **pendiente**: tenía que pagar la señal y aún no lo ha hecho. Recuérdaselo en la respuesta; la hoja se pone sola en **pagado** cuando pague.
3. Revisa el pedido (columna **detalle**), la tienda y el día de recogida.
4. Contesta al cliente por WhatsApp confirmando el encargo.
5. En la columna **estado** de esa fila, cambia **nuevo** por **confirmado**.

## 3. Enviar el recordatorio

El día antes de la recogida se le manda un recordatorio a cada cliente.

1. Abre la pestaña **Encargos** y busca los encargos de mañana (columna **fecha**).
2. En cada fila, pulsa el enlace **Enviar recordatorio** de la columna **recordatorio**.
3. Se abre WhatsApp con el mensaje ya escrito, con su nombre, su código, el día, la tienda y la hora límite (las 13:00).
4. Pulsa **enviar** en WhatsApp. No hace falta cambiar nada en la hoja.

Recuerda la regla que ve el cliente: **"Te lo guardamos hasta las 13:00 del día de recogida; después sale a la vitrina"**.

## 4. Marcar un encargo como no recogido

Si a las 13:00 del día de recogida el cliente no ha venido ni ha avisado:

1. Abre la pestaña **Encargos** y busca su fila.
2. En la columna **estado**, escribe **no_recogido**.
3. Listo. La hoja apunta sola su móvil en la pestaña **PagoPrevio**.

**Qué pasa después:** la próxima vez que esa persona encargue en la web, se le pedirá **pagar la señal** antes, aunque sea un pedido pequeño. Si el encargo no se recoge, la señal **no** se devuelve.

**Para quitarle la marca** (por ejemplo, si ha venido a explicarlo o fue un error nuestro):

1. Abre la pestaña **PagoPrevio**.
2. Busca la fila con su móvil.
3. En la columna **activo**, cambia **si** por **no**.

## 5. Devolver una señal en Stripe

Si el cliente **cancela con 48 horas o más** de antelación, se le devuelve la señal. Si cancela más tarde o no viene a recoger, no se devuelve.

1. En la hoja, pestaña **Encargos**, apunta el **código** del encargo (por ejemplo, **R-4821**) y comprueba que **pago_estado** dice **pagado**.
2. Entra en el **panel de Stripe** (dashboard.stripe.com) con la cuenta de la empresa.
3. En el menú de la izquierda, entra en **Pagos**.
4. Busca el pago: escribe el código **R-…** en el buscador de arriba, o busca por el importe y el día.
5. Abre el pago y comprueba que es el del código correcto.
6. Pulsa **Reembolsar**, deja el importe completo y confirma.
7. Vuelve a la hoja y, en la columna **estado** de ese encargo, escribe **cancelado**. Así sus unidades de la pieza de la semana vuelven a quedar libres.
8. Avisa al cliente por WhatsApp de que se le ha devuelto. El dinero tarda unos días en verse en su tarjeta.

## 6. Ver las altas del Club 1874 y dar la cañita

Cuando alguien se hace socio en la web, en su móvil sale una **tarjeta de bienvenida** con su nombre y su **número de socio** (por ejemplo, **1874-0042**).

1. El cliente te enseña la tarjeta en el móvil.
2. Si quieres comprobarlo, abre la pestaña **Socios** y busca el **número** (o su móvil). Ahí ves también en qué tienda se dio de alta.
3. Dale su **primera cañita**, que es el regalo de bienvenida.
4. Si os sirve para no repetirla, escribe **cañita dada** en la columna **notas** de su fila.
5. Si ha elegido el pasaporte **en papel** (columna **pasaporte**), dáselo y ponle el primer sello si corresponde.

## 7. Pedidos de empresa (Desayunos 1874)

Las oficinas piden desde la web y su pedido aparece en la pestaña **Empresas**, con un código que empieza por **E-**.

1. Abre la pestaña **Empresas** y mira las filas con **estado** **nuevo**.
2. Lee el formato, el número de personas, la fecha y las **notas** (ahí escriben alergias, intolerancias o por dónde entrar).
3. Llama o escribe a la persona de contacto (columnas **contacto**, **telefono** y **email**) para confirmar.
4. Cuando esté hablado, cambia el **estado** a **confirmado**.
5. Las empresas pagan con **una factura al mes** a nombre de la empresa, con su CIF (columna **cif**).

## 8. Temporada (Navidad, Reyes…)

En temporada alta el obrador necesita más tiempo. Con la temporada activada, los encargos se piden con **72 horas** de antelación en lugar de 48.

1. Abre la pestaña **Ajustes**.
2. En la fila **temporada**, escribe **si** en la columna **valor**.
3. Cuando acabe la temporada, vuelve a escribir **no**.

## 9. Fechas fuertes

En las fechas fuertes (San José, Día de la Madre, Todos los Santos, Nochebuena…) **todos** los encargos piden señal.

1. Abre la pestaña **Ajustes**.
2. En la fila **fechas_fuertes**, la columna **valor** tiene las fechas separadas por comas, escritas así: **año-mes-día** (por ejemplo, **2027-12-24** para el 24 de diciembre de 2027).
3. Para añadir una fecha, escribe una coma y la fecha nueva al final. Para quitarla, bórrala junto con su coma.

En **Ajustes** también están el porcentaje de la señal (**senal_pct**, ahora un 30) y a partir de qué total es obligatoria (**senal_minimo**, ahora 30 €).

## 10. Avisos por correo

Si queréis recibir un correo cada vez que entra un encargo nuevo:

1. Abre la pestaña **Ajustes**.
2. En la fila **email_avisos**, escribe el correo en la columna **valor**.
3. Para dejar de recibirlos, deja esa casilla vacía.

## 11. Fotos de los productos

Mientras un producto no tiene foto, la web enseña un recuadro con su nombre. Hay dos formas de poner foto:

- **Con un enlace (lo más rápido):** en la pestaña **Catalogo**, en la columna **foto** del producto, pega el enlace público de la foto (tiene que empezar por **https://**).
- **Con la foto en la web (mejor calidad):** pide a quien lleva la web que suba la foto a la carpeta de fotos de productos (las instrucciones están en *images/README.md*). Después, en la columna **foto** de *Catalogo*, escribe **productos/** seguido del nombre de la foto, sin la extensión. Por ejemplo, **productos/milhojas**.

Consejos: luz de día, sin flash, fondo sencillo y el producto ocupando casi toda la foto.

## 12. Qué hacer si…

**…hay un encargo repetido, o una fila "pendiente" sin pagar después de que el cliente cambiara el pedido o la forma de pago.**
A veces el cliente empieza a pagar, se arrepiente, cambia el pedido y lo vuelve a mandar. Entonces quedan dos filas: la vieja (con **pago_estado** **pendiente**) y la buena.

1. Habla con el cliente y comprueba cuál es el pedido bueno (normalmente, el último).
2. En la fila **vieja**, escribe **cancelado** en la columna **estado**.
3. No borres filas: con **cancelado** basta, y así sus unidades de la pieza de la semana quedan libres.

**…la señal sale muy pequeña.**
Stripe no cobra menos de **0,50 €**. Si la señal sale por debajo, se cobran 0,50 €. Es normal.

**…la web no carga los datos de la hoja (o la hoja va lenta).**
La web no se rompe: enseña los productos y precios **de respaldo** que tiene guardados, y el WhatsApp del encargo se abre igual con su código. Si la señal era obligatoria, el cliente verá que el pago queda pendiente. Comprueba los encargos que lleguen por WhatsApp y avisa a quien lleva la web para que lo revise.

**…un pago no pasa a "pagado".**
La hoja revisa los pagos sola cada 10 minutos. Si al cabo de media hora sigue en **pendiente** y el cliente dice que ha pagado, búscalo en Stripe (**Pagos**, por el código **R-…**). Si está pagado allí, avisa a quien lleva la web.

**…algo no sale como dice este manual.**
No borres nada. Haz una foto de la pantalla y avisa a quien lleva la web.
