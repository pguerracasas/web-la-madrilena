#!/usr/bin/env python3
"""Optimiza las fotos de la web.

Uso:
    python3 tools/optimizar-imagenes.py ORIGEN DESTINO

Ejemplos:
    python3 tools/optimizar-imagenes.py mockups/img images
    python3 tools/optimizar-imagenes.py images/productos images/productos

Por cada JPG de ORIGEN genera en DESTINO:
    nombre-480.webp, nombre-960.webp, nombre-1600.webp  (WebP, calidad 80)
    nombre.jpg                                         (JPG progresivo, calidad 82)
con un ancho máximo de 1600 px. Nunca amplía: si la foto es más estrecha que un
ancho, ese archivo se genera igualmente, pero con el ancho original.
Los PNG (logos) se copian tal cual.

Necesita Python 3 y Pillow (pip install Pillow).
"""
import shutil
import sys
from pathlib import Path

try:
    from PIL import Image, ImageOps
except ImportError:  # pragma: no cover
    sys.exit("Falta Pillow. Instálalo con: python3 -m pip install Pillow")

ANCHOS = (480, 960, 1600)
ANCHO_MAX = 1600
CALIDAD_JPG = 82
CALIDAD_WEBP = 80
FOTOS = {".jpg", ".jpeg"}


def a_ancho(img, ancho):
    """Reduce la imagen a `ancho` px manteniendo la proporción; nunca amplía."""
    if img.width <= ancho:
        return img
    alto = round(img.height * ancho / img.width)
    return img.resize((ancho, alto), Image.LANCZOS)


def procesar_foto(archivo: Path, destino: Path) -> None:
    with Image.open(archivo) as original:
        img = ImageOps.exif_transpose(original).convert("RGB")
    nombre = archivo.stem.lower()
    for ancho in ANCHOS:
        a_ancho(img, ancho).save(destino / f"{nombre}-{ancho}.webp", "WEBP", quality=CALIDAD_WEBP, method=6)
    jpg = destino / f"{nombre}.jpg"
    # Si el JPG de salida es el mismo archivo de entrada y no hace falta reducirlo,
    # no se vuelve a comprimir (así ejecutar el script dos veces no pierde calidad).
    if jpg.resolve() == archivo.resolve() and img.width <= ANCHO_MAX:
        print(f"  {archivo.name}: WebP generados (JPG original conservado)")
        return
    a_ancho(img, ANCHO_MAX).save(jpg, "JPEG", quality=CALIDAD_JPG, progressive=True, optimize=True)
    print(f"  {archivo.name} -> {nombre}.jpg + WebP {', '.join(map(str, ANCHOS))}")


def main(argv) -> int:
    if len(argv) != 3:
        print(__doc__)
        return 2
    origen, destino = Path(argv[1]), Path(argv[2])
    if not origen.is_dir():
        print(f"No existe la carpeta de origen: {origen}")
        return 1
    destino.mkdir(parents=True, exist_ok=True)
    for archivo in sorted(origen.iterdir()):
        ext = archivo.suffix.lower()
        if not archivo.is_file():
            continue
        if ext in FOTOS:
            procesar_foto(archivo, destino)
        elif ext == ".png":
            salida = destino / archivo.name.lower()
            if salida.resolve() != archivo.resolve():
                shutil.copy2(archivo, salida)
            print(f"  {archivo.name} -> copiado")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
