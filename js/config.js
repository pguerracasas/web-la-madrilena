// ============================================================
//  CONFIGURACIÓN — lo único que hay que tocar en el día a día
// ============================================================
window.CONFIG = {
  marca: "La Madrileña",
  lema: "Pastelería artesana de Vigo desde 1874",

  // Número de WhatsApp Business en formato internacional, sin "+" ni espacios.
  // PENDIENTE: poner el número real.
  whatsapp: "34600000000",

  // URL de la Web App de Google Apps Script (ver README, paso 2).
  // Vacía = modo demo: los formularios funcionan pero no guardan nada.
  appsScriptUrl: "",

  // Enlace de alta en Loopy Loyalty para el pasaporte en el móvil (Wallet).
  loopyUrl: "",

  // Reseñas de Google de cada tienda (enlace "escribir reseña").
  tiendas: [
    { id: "churruca", nombre: "Churruca", direccion: "Rúa Churruca, 5 · Vigo", resenas: "" },
    { id: "rosalia", nombre: "Rosalía de Castro", direccion: "Rúa Rosalía de Castro, 54 · Vigo", resenas: "" },
  ],

  // Antelación mínima de los encargos (horas). En temporada, 72.
  antelacionHoras: 48,
  temporada: false,

  // ---- Carta del finde: se cambia cada jueves ----
  cartaFinde: {
    visible: true,
    titulo: "La carta del finde",
    cierre: "viernes a las 20:00",
    piezaSemana: { nombre: "Pieza de la semana: tarta de Santiago de la casa", unidades: 20, precio: 18 },
    productos: ["milhojas", "canitas", "empanada-atun", "napolitana"],
  },

  // ---- Catálogo de encargos ----
  // unidad: "ud" (por unidades) o "kg" (por medio kilo).
  // PENDIENTE: revisar nombres y precios con el gerente.
  catalogo: [
    { id: "milhojas", nombre: "Milhojas", categoria: "Pastelería", unidad: "kg", precio: 26, estrella: true },
    { id: "canitas", nombre: "Cañitas de crema", categoria: "Pastelería", unidad: "ud", precio: 1.55, estrella: true },
    { id: "pasteles", nombre: "Pasteles variados", categoria: "Pastelería", unidad: "kg", precio: 26 },
    { id: "tarta", nombre: "Tarta con mensaje (8 raciones)", categoria: "Pastelería", unidad: "ud", precio: 22 },
    { id: "empanada-atun", nombre: "Empanada de atún", categoria: "Salado", unidad: "kg", precio: 17 },
    { id: "empanada-carne", nombre: "Empanada de carne", categoria: "Salado", unidad: "kg", precio: 18 },
    { id: "empanada-zamburinas", nombre: "Empanada de zamburiñas", categoria: "Salado", unidad: "kg", precio: 20 },
    { id: "croissant", nombre: "Croissant", categoria: "Bollería", unidad: "ud", precio: 1.6 },
    { id: "napolitana", nombre: "Napolitana de chocolate", categoria: "Bollería", unidad: "ud", precio: 1.6 },
    { id: "barra", nombre: "Barra de pan", categoria: "Pan", unidad: "ud", precio: 1.3 },
  ],

  // ---- Desayunos 1874 para oficinas ----
  desayunos: {
    minimoPersonas: 8,
    formatos: [
      { id: "desayuno", nombre: "Desayuno", precio: 4.5, incluye: "Mini croissant, napolitana y bica" },
      { id: "reunion", nombre: "Reunión", precio: 6, incluye: "Lo del desayuno + empanada y bocaditos salados" },
      { id: "celebracion", nombre: "Celebración", precio: 8, incluye: "Pasteles, milhojas y tarta con mensaje" },
    ],
  },
};
