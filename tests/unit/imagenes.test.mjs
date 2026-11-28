// Prueba del script de imágenes. Se salta si no hay Python 3 con Pillow.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, existsSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../../tools/optimizar-imagenes.py", import.meta.url));
const hayPillow = spawnSync("python3", ["-c", "import PIL"]).status === 0;

const py = (codigo, ...args) => execFileSync("python3", ["-c", codigo, ...args], { encoding: "utf8" }).trim();

test("optimizar-imagenes.py genera WebP 480/960/1600 y JPG sin ampliar nunca", { skip: !hayPillow && "sin Pillow" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "lm-img-"));
  try {
    const origen = join(dir, "origen");
    const destino = join(dir, "destino");
    py(`import os,sys
from PIL import Image
os.makedirs(sys.argv[1])
Image.new("RGB", (2400, 3000), (200, 150, 100)).save(os.path.join(sys.argv[1], "grande.jpg"))
Image.new("RGB", (700, 900), (100, 150, 200)).save(os.path.join(sys.argv[1], "pequena.jpg"))
Image.new("RGBA", (300, 120), (200, 16, 46, 255)).save(os.path.join(sys.argv[1], "logo.png"))`, origen);
    writeFileSync(join(origen, "nota.txt"), "no es una imagen");
    execFileSync("python3", [SCRIPT, origen, destino], { encoding: "utf8" });
    const ancho = (f) => Number(py("import sys\nfrom PIL import Image\nprint(Image.open(sys.argv[1]).width)", join(destino, f)));
    assert.equal(ancho("grande-480.webp"), 480);
    assert.equal(ancho("grande-960.webp"), 960);
    assert.equal(ancho("grande-1600.webp"), 1600);
    assert.equal(ancho("grande.jpg"), 1600);
    assert.equal(ancho("pequena-480.webp"), 480);
    assert.equal(ancho("pequena-960.webp"), 700);
    assert.equal(ancho("pequena-1600.webp"), 700);
    assert.equal(ancho("pequena.jpg"), 700);
    assert.equal(py("import sys\nfrom PIL import Image\nprint(Image.open(sys.argv[1]).info.get('progressive', 0))", join(destino, "grande.jpg")), "1");
    assert.ok(existsSync(join(destino, "logo.png")));
    assert.ok(!existsSync(join(destino, "nota.txt")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("las imágenes de la web están generadas en images/", () => {
  const raiz = fileURLToPath(new URL("../../images/", import.meta.url));
  const nombres = ["bandeja-milhojas", "bandeja-vertical", "fachada-churruca", "fachada-rosalia",
    "vitrina", "obrador", "pasaporte", "oficina-bandeja"];
  for (const n of nombres) {
    for (const f of [`${n}.jpg`, `${n}-480.webp`, `${n}-960.webp`, `${n}-1600.webp`]) {
      assert.ok(existsSync(join(raiz, f)), `falta images/${f}`);
    }
  }
  assert.ok(existsSync(join(raiz, "logo-rojo.png")));
  assert.ok(existsSync(join(raiz, "logo-blanco.png")));
});
