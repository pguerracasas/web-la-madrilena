// Datos de prueba compartidos (solo datos planos).
export const catalogo = [
  { id: "milhojas", nombre: "Milhojas", categoria: "tartas", unidad: "kg", precio: 26, personalizado: false },
  { id: "canitas", nombre: "Canitas", categoria: "bollería", unidad: "ud", precio: 1.55, personalizado: false },
  { id: "empanada", nombre: "Empanada", categoria: "salado", unidad: "ud", precio: 15, personalizado: false },
  { id: "tarta", nombre: "Tarta personalizada", categoria: "tartas", unidad: "ud", precio: 22, personalizado: true },
];

export const ajustes = {
  senal_pct: 30,
  senal_minimo: 30,
  fechas_fuertes: ["2027-12-24"],
  temporada: false,
  apertura_carta: "jue 12:00",
  cierre_carta: "vie 20:00",
};

const FECHA = "2027-01-10";
const MOVIL = "600112233";

export const casosSenal = [
  {
    nombre: "total 29,10 normal: no obligatoria",
    pedido: { lineas: [{ id: "milhojas", cantidad: 1 }, { id: "canitas", cantidad: 2 }], fecha: FECHA, movil: MOVIL },
    pagoPrevio: false,
    esperado: { obligatoria: false, motivos: [], importe: 8.73 },
  },
  {
    nombre: "total 30,00: señal por importe",
    pedido: { lineas: [{ id: "empanada", cantidad: 2 }], fecha: FECHA, movil: MOVIL },
    pagoPrevio: false,
    esperado: { obligatoria: true, motivos: ["importe"], importe: 9 },
  },
  {
    nombre: "producto personalizado",
    pedido: { lineas: [{ id: "tarta", cantidad: 1 }], fecha: FECHA, movil: MOVIL },
    pagoPrevio: false,
    esperado: { obligatoria: true, motivos: ["personalizado"], importe: 6.6 },
  },
  {
    nombre: "fecha fuerte",
    pedido: { lineas: [{ id: "canitas", cantidad: 2 }], fecha: "2027-12-24", movil: MOVIL },
    pagoPrevio: false,
    esperado: { obligatoria: true, motivos: ["fecha_fuerte"], importe: 0.93 },
  },
  {
    nombre: "pago previo",
    pedido: { lineas: [{ id: "canitas", cantidad: 2 }], fecha: FECHA, movil: MOVIL },
    pagoPrevio: true,
    esperado: { obligatoria: true, motivos: ["pago_previo"], importe: 0.93 },
  },
];
