# Fotos de la web

Esta carpeta guarda las fotos ya preparadas para la web. **No hace falta saber programar** para cambiar o añadir una foto.

Mientras falte una foto, la web enseña un **hueco diseñado** (rayas color crema con el nombre del producto), así que nunca se ve una imagen rota.

## Fotos de productos que faltan

Todas van en la carpeta `images/productos/`, en **JPG**, con **proporción 4:5** (vertical, como un retrato) y **al menos 1600 píxeles de ancho** (por ejemplo, 1600 × 2000).

### Catálogo (encargos)

| Archivo | Qué debe salir |
| --- | --- |
| `milhojas.jpg` | Una milhojas entera o un buen trozo, con el hojaldre y la crema bien visibles y el azúcar glas por encima. |
| `canitas.jpg` | Varias cañitas de crema en una bandeja, con alguna partida para ver el relleno. |
| `pasteles.jpg` | Una bandeja de pasteles variados de la casa, vista un poco desde arriba. |
| `tarta.jpg` | Una tarta con mensaje escrito (por ejemplo, «Felicidades»), entera y de frente. |
| `empanada-atun.jpg` | Empanada de atún con un trozo cortado para ver el relleno. |
| `empanada-carne.jpg` | Empanada de carne con un trozo cortado para ver el relleno. |
| `empanada-zamburinas.jpg` | Empanada de zamburiñas con un trozo cortado; si se puede, con alguna concha al lado. |
| `croissant.jpg` | Dos o tres croissants recién hechos, dorados. |
| `napolitana.jpg` | Napolitanas de chocolate, con una partida para ver el chocolate. |
| `barra.jpg` | Barras de pan del día, en el cesto o sobre la mesa del obrador. |

### Las 8 especialidades (Club 1874 · pasaporte) · para más adelante (la web aún no las muestra)

Estas fotos no corren prisa: hoy la web no las enseña. Se dejan apuntadas para cuando el pasaporte las use.

| Archivo | Qué debe salir |
| --- | --- |
| `milhojas.jpg` | La misma foto de la milhojas del catálogo (no hace falta repetirla). |
| `canitas.jpg` | La misma foto de las cañitas del catálogo. |
| `empanada.jpg` | La empanada «de siempre», entera, con un trozo servido en un plato. |
| `bica.jpg` | Una bica entera y una porción cortada, para ver la miga esponjosa. |
| `roscon.jpg` | Un roscón entero con su fruta escarchada; mejor en temporada. |
| `palmera.jpg` | Dos o tres palmeras de hojaldre caramelizado. |
| `tarta-santiago.jpg` | Tarta de Santiago con la cruz de azúcar glas bien marcada. |
| `pan-maiz.jpg` | Un pan de maíz entero y otro partido, para ver la corteza y la miga. |

### Desayunos 1874 (empresas · los 3 formatos)

Estas tres van **en horizontal, con proporción 4:3** (por ejemplo, 1600 × 1200), también en `images/productos/`. Son las bandejas tal como llegan a la oficina, vistas un poco desde arriba.

| Archivo | Qué debe salir |
| --- | --- |
| `desayuno.jpg` | La bandeja del formato Desayuno: mini croissants, napolitanas y bica cortada, sobre una mesa de oficina. |
| `reunion.jpg` | La bandeja del formato Reunión: la bollería del desayuno más empanada en porciones y bocaditos salados. |
| `celebracion.jpg` | La bandeja del formato Celebración: pasteles variados, milhojas y una tarta con mensaje (por ejemplo, «¡Enhorabuena!»). |

Después de subirlas (paso 1 de abajo), hay que decirle a la web que ya existen: en `js/config.js`, dentro de `desayunos`, cambia `foto: ""` por `foto: "desayuno"` (y lo mismo con `reunion` y `celebracion`; `"productos/desayuno"` también vale). Mientras tanto, la página enseña el hueco con el nombre del formato.

**Consejos para que queden bien:** luz natural de día (cerca de una ventana, sin flash), fondo sencillo (mármol, madera o el papel de la casa), el producto ocupando casi toda la foto y, si se puede, con la cinta o la etiqueta de La Madrileña.

## Cómo añadir o cambiar una foto

Hay dos maneras:

**1. Subir el archivo (la mejor calidad).**

1. Copia la foto en `images/productos/` con el nombre exacto de la tabla (en minúsculas, sin tildes ni espacios). Por ejemplo: `images/productos/bica.jpg`.
2. Ejecuta el script que prepara los tamaños para móvil y ordenador:

   ```
   python3 tools/optimizar-imagenes.py images/productos images/productos
   ```

   El script crea `bica-480.webp`, `bica-960.webp` y `bica-1600.webp` al lado de la foto, y deja el JPG con un ancho máximo de 1600 píxeles. Necesita Python 3 y Pillow (`python3 -m pip install Pillow`).
3. Sube los archivos nuevos al repositorio.
4. Si es una foto del catálogo: en la hoja de Google, pestaña **Catalogo**, escribe en la columna `foto` del producto solo el nombre del archivo, sin la extensión (por ejemplo, `bica`). En unos minutos se ve en la web.

**2. Poner un enlace en la hoja de Google.** En la pestaña **Catálogo**, en la columna `foto`, pega el enlace público de la imagen (tiene que empezar por `https://`). Es más rápido, pero la foto no se adapta al móvil, así que conviene que no pese mucho.

## Fotos generales de la web

Las fotos de la portada, las tiendas y el obrador (`bandeja-milhojas`, `bandeja-vertical`, `fachada-churruca`, `fachada-rosalia`, `vitrina`, `obrador`, `pasaporte`, `oficina-bandeja`) y los logos se generan desde `mockups/img/` con:

```
python3 tools/optimizar-imagenes.py mockups/img images
```

Para cambiar una, sustituye el JPG original en `mockups/img/` (con el mismo nombre) y vuelve a ejecutar el script.
