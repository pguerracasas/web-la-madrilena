// ============================================================
//  CONFIGURACIÓN — datos de la marca y datos de respaldo
//  (se usan si la hoja no responde o si la API está vacía)
// ============================================================
const maps = (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

// PENDIENTE: horario provisional, confirmar con el gerente.
const horarioProvisional = {
  0: [["08:30", "14:30"]],
  1: [["08:00", "14:30"], ["17:00", "21:00"]],
  2: [["08:00", "14:30"], ["17:00", "21:00"]],
  3: [["08:00", "14:30"], ["17:00", "21:00"]],
  4: [["08:00", "14:30"], ["17:00", "21:00"]],
  5: [["08:00", "14:30"], ["17:00", "21:00"]],
  6: [["08:00", "14:30"], ["17:00", "21:00"]],
};
const copiaHorario = () => JSON.parse(JSON.stringify(horarioProvisional));

export const CONFIG = {
  marca: "La Madrileña",
  // QUITAR AL LANZAR: true muestra la franja "Versión de prueba". Al ponerlo en false,
  // quita también <meta name="robots" content="noindex"> de las páginas públicas.
  pruebas: true,
  // PENDIENTE: poner el número real (formato internacional, sin "+").
  whatsapp: "34600000000",
  // URL de la Web App de Apps Script. Vacía = modo demo. Los tests la inyectan con window.__API__.
  api: globalThis.__API__ ?? "",
  loopyUrl: "",

  tiendas: [
    {
      id: "churruca", nombre: "Churruca", corto: "Churruca", direccion: "Rúa Churruca, 5 · Vigo",
      mapa: maps("La Madrileña, Rúa Churruca 5, Vigo"), resenas: "",
      horario: copiaHorario(), // PENDIENTE
    },
    {
      id: "rosalia", nombre: "Rosalía de Castro", corto: "Rosalía", direccion: "Rúa Rosalía de Castro, 54 · Vigo",
      mapa: maps("La Madrileña, Rúa Rosalía de Castro 54, Vigo"), resenas: "",
      horario: copiaHorario(), // PENDIENTE
    },
  ],

  desayunos: {
    minimoPersonas: 8,
    // foto: vacía = hueco diseñado. Con la foto subida, "productos/desayuno" (ver images/README.md).
    formatos: [
      { id: "desayuno", nombre: "Desayuno", precio: 4.5, foto: "", incluye: "Mini croissant, napolitana y bica" },
      { id: "reunion", nombre: "Reunión", precio: 6, foto: "", incluye: "Lo del desayuno + empanada y bocaditos salados" },
      { id: "celebracion", nombre: "Celebración", precio: 8, foto: "", incluye: "Pasteles, milhojas y tarta con mensaje" },
    ],
  },

  respaldo: {
    // PENDIENTE: confirmar precios con el gerente
    catalogo: [
      { id: "milhojas", nombre: "Milhojas", categoria: "Pastelería", unidad: "kg", precio: 26, personalizado: false, foto: "", descripcion: "Hojaldre crujiente con crema y azúcar glas." },
      { id: "canitas", nombre: "Cañitas de crema", categoria: "Pastelería", unidad: "ud", precio: 1.55, personalizado: false, foto: "", descripcion: "Cañitas de hojaldre rellenas de crema pastelera." },
      { id: "pasteles", nombre: "Pasteles variados", categoria: "Pastelería", unidad: "kg", precio: 26, personalizado: false, foto: "", descripcion: "Surtido de pasteles de la casa, por peso." },
      { id: "tarta", nombre: "Tarta con mensaje (8 raciones)", categoria: "Pastelería", unidad: "ud", precio: 22, personalizado: true, foto: "", descripcion: "Tarta personalizada con tu mensaje." },
      { id: "empanada-atun", nombre: "Empanada de atún", categoria: "Empanadas", unidad: "kg", precio: 17, personalizado: false, foto: "", descripcion: "Empanada gallega de atún." },
      { id: "empanada-carne", nombre: "Empanada de carne", categoria: "Empanadas", unidad: "kg", precio: 18, personalizado: false, foto: "", descripcion: "Empanada gallega de carne." },
      { id: "empanada-zamburinas", nombre: "Empanada de zamburiñas", categoria: "Empanadas", unidad: "kg", precio: 20, personalizado: false, foto: "", descripcion: "Empanada gallega de zamburiñas." },
      { id: "croissant", nombre: "Croissant", categoria: "Bollería", unidad: "ud", precio: 1.6, personalizado: false, foto: "", descripcion: "Croissant de mantequilla." },
      { id: "napolitana", nombre: "Napolitana de chocolate", categoria: "Bollería", unidad: "ud", precio: 1.6, personalizado: false, foto: "", descripcion: "Napolitana rellena de chocolate." },
      { id: "barra", nombre: "Barra de pan", categoria: "Pan", unidad: "ud", precio: 1.3, personalizado: false, foto: "", descripcion: "Barra de pan del día." },
    ],
    carta: { productos: ["milhojas", "canitas", "empanada-atun", "napolitana"], pieza: { id: "milhojas", unidades: 20 } },
    hornadas: [],
    ajustes: {
      apertura_carta: "jue 12:00",
      cierre_carta: "vie 20:00",
      temporada: false,
      senal_pct: 30,
      senal_minimo: 30,
      fechas_fuertes: ["2027-03-19", "2027-05-02", "2027-11-01", "2027-12-24", "2027-12-31", "2028-01-05"],
    },
    // PENDIENTE: revisar descripciones con el gerente.
    // El id coincide con la foto de images/productos/ (ver images/README.md).
    especialidades: [
      { id: "milhojas", nombre: "Milhojas", descripcion: "Hojaldre crujiente, crema y azúcar glas." },
      { id: "canitas", nombre: "Cañitas", descripcion: "Hojaldre relleno de crema pastelera." },
      { id: "empanada", nombre: "Empanada", descripcion: "Masa fina y relleno jugoso, a la gallega." },
      { id: "bica", nombre: "Bica", descripcion: "Bizcocho esponjoso de siempre." },
      { id: "roscon", nombre: "Roscón", descripcion: "Roscón artesano de temporada." },
      { id: "palmera", nombre: "Palmera", descripcion: "Hojaldre caramelizado." },
      { id: "tarta-santiago", nombre: "Tarta de Santiago", descripcion: "Almendra, huevo y limón." },
      { id: "pan-maiz", nombre: "Pan de maíz", descripcion: "Pan de corteza crujiente y miga densa." },
    ],
  },
};
