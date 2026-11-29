# Web de La Madrileña (Vigo, desde 1874)

Web de la panadería y pastelería **La Madrileña**: inicio con la carta del finde, **encargos** con señal online, alta en el **Club 1874** con el pasaporte de las 8 especialidades y **Desayunos 1874** para oficinas.

- HTML, CSS y JavaScript (módulos ES) **sin dependencias ni compilación**.
- Los datos que cambian (carta, catálogo, ajustes) y los formularios viven en una **hoja de Google Sheets** con **Apps Script**. Las señales se cobran con **Stripe Checkout**.
- Si la hoja no responde, la web usa los datos de respaldo de `js/config.js` y el encargo sigue saliendo por WhatsApp.
- Coste: 0 € con GitHub Pages y Apps Script; solo se paga el dominio y la comisión de Stripe por cobro.

**Para el despacho:** [docs/manual-despacho.md](docs/manual-despacho.md) (cambiar la carta, confirmar encargos, devoluciones, Club…).

## Estructura

| Ruta | Qué es |
|---|---|
| `index.html` | Inicio: portada, carta del finde, Club, historia, Desayunos y las dos tiendas |
| `encargos.html` | Catálogo y bandeja; envía el encargo a la hoja y a WhatsApp, y lleva a Stripe si hay señal |
| `club.html` | Alta en el Club 1874 (destino del QR del mostrador: `club.html?tienda=churruca` o `?tienda=rosalia`) |
| `empresas.html` | Desayunos 1874: formatos, calculadora por persona y solicitud |
| `pago-ok.html`, `pago-cancelado.html` | Vuelta desde Stripe (no salen en los buscadores) |
| `privacidad.html`, `condiciones.html` | Textos legales (**BORRADOR**, los revisa la empresa) |
| `404.html` | Página de error; funciona con dominio propio y en `usuario.github.io/repositorio/` |
| `css/` | `base.css` (sistema visual común) y una hoja por página |
| `js/config.js` | Marca, tiendas, horario, WhatsApp, URL de la API y **datos de respaldo** |
| `js/lib/` | Lógica compartida: hora de Madrid, reglas de pedido y señal, datos con caché, pagos, pasaporte, DOM |
| `js/paginas/` | El código de cada página |
| `images/` | Fotos optimizadas (WebP 480/960/1600 + JPG). Cómo añadir fotos: [images/README.md](images/README.md) |
| `apps-script/` | Backend: `Code.gs` (API, hoja, Stripe), `Logica.gs` (reglas) y su [README](apps-script/README.md) |
| `tools/optimizar-imagenes.py` | Prepara las fotos (necesita Python 3 y Pillow) |
| `tests/unit/`, `tests/e2e/` | Pruebas unitarias y de navegador |
| `docs/` | Manual del despacho, especificación y plan |
| `mockups/` | Maquetas de dirección visual y capturas finales (`mockups/final/`). Llevan `noindex`, y `robots.txt` las aparta de los buscadores cuando la web está en la raíz de un dominio propio |

## Probar en local

```bash
python3 -m http.server 8000
```

Abre http://localhost:8000. Con `api` vacío en `js/config.js` la web funciona en **modo demo**: enseña los datos de respaldo y no guarda nada.

## Pruebas

```bash
npm test            # todo
npm run test:unit   # solo las unitarias (node:test)
npm run test:e2e    # solo las de navegador
```

No hay que instalar nada con npm: las pruebas de navegador usan el Playwright que ya está instalado en el sistema (se carga con `createRequire`) y un servidor estático propio (`tests/e2e/ayuda.mjs`). La API se simula, así que no tocan la hoja ni Stripe.

Entre otras cosas comprueban: la hora de Madrid en cualquier zona horaria, las reglas de señal y plazos, que no se dupliquen pedidos, el respaldo si la hoja no responde, la accesibilidad básica (48 px, sin scroll horizontal de 320 a 1440 px), el SEO de cada página, que el horario del JSON-LD de `index.html` coincida con `CONFIG.tiendas[].horario` y que no haya ninguna clave secreta de Stripe en el repositorio.

> **Si cambias el horario** en `js/config.js`, cambia también el bloque `application/ld+json` de `index.html` (la prueba avisa si no coinciden).

## Publicar en GitHub Pages

1. Sube el repositorio a GitHub.
2. En el repositorio, ve a **Settings → Pages**.
3. En *Build and deployment*, elige **Deploy from a branch**, la rama que se publica (por ejemplo, `main`) y la carpeta **/ (root)**. Pulsa **Save**.
4. En unos minutos la web está en `https://USUARIO.github.io/REPOSITORIO/`.
5. **Dominio propio:** en la misma pantalla, escribe el dominio en *Custom domain* y guarda. En el proveedor del dominio crea un registro `CNAME` de `www` a `USUARIO.github.io` (y, para el dominio sin `www`, los registros `A` que indica GitHub). Cuando el certificado esté listo, marca **Enforce HTTPS**.
6. Con el dominio ya conocido:
   - pon la dirección en la propiedad `SITE_URL` de Apps Script (ver abajo). Sin dominio propio, la dirección lleva el repositorio: `https://USUARIO.github.io/REPOSITORIO`;
   - cambia `og:image` de todas las páginas y `image`/`logo` del JSON-LD de `index.html` por direcciones completas (`https://DOMINIO/images/…`);
   - añade al JSON-LD de `index.html` la `url` de la web (`https://DOMINIO/`) y el `telephone` de cada tienda;
   - para el `logo` del JSON-LD usa un **PNG o JPG** (Google no usa SVG), por ejemplo `https://DOMINIO/images/logo-rojo.png`, o el logo definitivo cuando llegue;
   - genera los QR del mostrador: `https://DOMINIO/club.html?tienda=churruca` y `?tienda=rosalia`.

## Poner en marcha la hoja, la API y Stripe

Todo el paso a paso (crear la hoja, pegar el código, la clave de Stripe en las *Propiedades del script*, implementar como aplicación web e instalar las tareas) está en **[apps-script/README.md](apps-script/README.md)**. Al terminar, copia la URL `/exec` en `api` de `js/config.js`.

**Ninguna clave secreta va en el repositorio.** La de Stripe solo vive en las *Propiedades del script*. Se empieza con la clave de prueba (`sk_test_…`).

## Rendimiento

LCP (*Largest Contentful Paint*) medido con Playwright (`PerformanceObserver`) en `index.html` a 390 × 844, servido en local, con la API simulada y mediana de 5 cargas:

| Condiciones | LCP |
|---|---|
| Local, sin limitar | **0,10 s** |
| Simulando un móvil (red *Slow 4G*: 150 ms de latencia y 1,6 Mbit/s; CPU 4 veces más lenta) | **1,38 s** |

El objetivo es 2,5 s o menos. El elemento LCP es el logo de la portada; la foto de fondo ya se precarga con `fetchpriority="high"`. (Medido el 29-11-2026.)

## Datos pendientes del negocio

Nada de esto bloquea la web, pero hay que completarlo antes de lanzarla:

- [ ] **Horario** de cada tienda (ahora es provisional, en `js/config.js` y en el JSON-LD de `index.html`).
- [ ] Número de **WhatsApp Business** (`whatsapp` en `js/config.js`).
- [ ] Enlace de **Loopy Loyalty** (`loopyUrl`).
- [ ] Enlaces de **reseñas de Google** de cada tienda (`resenas`).
- [ ] **Precios y nombres** finales del catálogo (hoja *Catalogo* y respaldo de `js/config.js`).
- [ ] Las **8 especialidades** del pasaporte (ahora son una suposición).
- [ ] **CIF**, correo de contacto y **texto legal** revisado (`privacidad.html`, `condiciones.html`).
- [ ] **Logo** en alta calidad (SVG).
- [ ] Confirmar el **rojo exacto** de la marca (ahora `#c8102e`).
- [ ] **Cuenta de Stripe** a nombre de la empresa (la abre Samuel) y **condiciones de venta revisadas**; después, pasar a la clave real.
- [ ] Cifras de la **señal**: porcentaje, importe mínimo y lista de **fechas fuertes** (hay valores por defecto en *Ajustes*).
- [ ] **Fotos** de producto, de las especialidades y de los formatos de Desayunos (lista en [images/README.md](images/README.md)).
- [ ] **Dominio** y, con él: `SITE_URL` en Apps Script; `og:image` absoluta en todas las páginas; en el JSON-LD de `index.html`, `image` y `logo` absolutos, `url` de la web y `telephone` de cada tienda; el `logo` del JSON-LD en **PNG o JPG** (Google no usa SVG); y los QR del mostrador.
- [ ] **Teléfono** de cada tienda (para el JSON-LD y la ficha de Google).
