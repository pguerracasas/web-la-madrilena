// Hora de Madrid y estado de las tiendas. Módulo puro, sin DOM.
const ZONA = "Europe/Madrid";
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const SEMANA = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

const fmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: ZONA, hourCycle: "h23", weekday: "short",
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});

export function horaMadrid(fecha) {
  const p = {};
  for (const { type, value } of fmt.formatToParts(fecha)) p[type] = value;
  const anio = +p.year, mes = +p.month, dia = +p.day;
  const dos = (n) => String(n).padStart(2, "0");
  return {
    anio, mes, dia,
    diaSemana: SEMANA[p.weekday],
    h: +p.hour % 24, min: +p.minute,
    iso: `${anio}-${dos(mes)}-${dos(dia)}`,
  };
}

const aMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const sinCero = (hhmm) => { const [h, m] = hhmm.split(":"); return `${+h}:${m}`; };
const tramosDe = (horario, d) => (horario?.[d] ?? horario?.[String(d)] ?? [])
  .slice().sort((a, b) => aMin(a[0]) - aMin(b[0]));

export function estadoTienda(horario, ahora) {
  const t = horaMadrid(ahora);
  const nowMin = t.h * 60 + t.min;
  const hoy = tramosDe(horario, t.diaSemana);
  for (const [ini, fin] of hoy) {
    if (nowMin >= aMin(ini) && nowMin < aMin(fin)) {
      return { abierto: true, texto: `Abierto · hasta las ${sinCero(fin)}` };
    }
  }
  const siguiente = hoy.find(([ini]) => aMin(ini) > nowMin);
  if (siguiente) {
    return { abierto: false, texto: `Cerrado · abre a las ${sinCero(siguiente[0])}` };
  }
  for (let i = 1; i <= 7; i++) {
    const d = (t.diaSemana + i) % 7;
    const tr = tramosDe(horario, d);
    if (tr.length) {
      const cuando = `el ${DIAS[d]}`;
      return { abierto: false, texto: `Cerrado · abre ${cuando} a las ${sinCero(tr[0][0])}` };
    }
  }
  return { abierto: false, texto: "Cerrado" };
}

export function proximaHornada(hornadas, ahora) {
  const t = horaMadrid(ahora);
  const nowMin = t.h * 60 + t.min;
  const c = (hornadas ?? [])
    .filter((x) => Number(x.dia) === t.diaSemana && aMin(x.hora) >= nowMin && aMin(x.hora) <= nowMin + 60)
    .sort((a, b) => aMin(a.hora) - aMin(b.hora))[0];
  return c ? { producto: c.producto, hora: c.hora } : null;
}
