// Funciones puras de presentación: reciben datos y devuelven texto.
// No consultan la hora actual por sí mismas; quien las usa indica la referencia,
// así el resultado siempre es el mismo para los mismos datos.

const CONFIGURACION_REGIONAL = "es-CL";

const formatoFechaHora = new Intl.DateTimeFormat(CONFIGURACION_REGIONAL, {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const formatoHora = new Intl.DateTimeFormat(CONFIGURACION_REGIONAL, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** "03-11-2026, 12:30:05" en la zona horaria de quien ejecuta el código. */
export function formatearFechaHora(fechaIso: string): string {
  return formatoFechaHora.format(new Date(fechaIso));
}

/** "12:30:05" en la zona horaria de quien ejecuta el código. */
export function formatearHora(fechaIso: string): string {
  return formatoHora.format(new Date(fechaIso));
}

/** Convierte una cantidad de segundos en texto breve: "45 s", "3 min", "2 h 5 min", "4 d". */
function describirDuracion(segundosTotales: number): string {
  if (segundosTotales < 60) {
    return `${segundosTotales} s`;
  }
  const minutos = Math.floor(segundosTotales / 60);
  if (minutos < 60) {
    return `${minutos} min`;
  }
  const horas = Math.floor(minutos / 60);
  if (horas < 24) {
    const minutosRestantes = minutos % 60;
    return minutosRestantes === 0 ? `${horas} h` : `${horas} h ${minutosRestantes} min`;
  }
  return `${Math.floor(horas / 24)} d`;
}

/**
 * Tiempo transcurrido entre dos instantes: "hace 12 s", "hace 3 min".
 * `referenciaIso` suele ser generatedAt de la API, para comparar dos horas del mismo reloj.
 */
export function formatearTiempoTranscurrido(desdeIso: string, referenciaIso: string): string {
  const segundos = Math.floor((Date.parse(referenciaIso) - Date.parse(desdeIso)) / 1000);
  // Una diferencia negativa indicaría relojes distintos; se muestra como "ahora".
  if (segundos <= 0) {
    return "ahora";
  }
  return `hace ${describirDuracion(segundos)}`;
}

/** Tiempo que falta para un instante: "en 45 s". Si ya pasó, devuelve null. */
export function formatearTiempoRestante(hastaIso: string, referenciaIso: string): string | null {
  const segundos = Math.ceil((Date.parse(hastaIso) - Date.parse(referenciaIso)) / 1000);
  if (segundos < 0) {
    return null;
  }
  return `en ${describirDuracion(segundos)}`;
}

/** Duración en milisegundos, sin signo → "45 s", "7 min". */
export function formatearDuracion(milisegundos: number): string {
  return describirDuracion(Math.round(Math.abs(milisegundos) / 1000));
}

/** Intervalo de reporte en milisegundos → "30 s", "5 min". */
export function formatearIntervalo(intervaloMs: number): string {
  return describirDuracion(Math.round(intervaloMs / 1000));
}

/** 25.4 → "25,4 %". */
export function formatearPorcentaje(valor: number): string {
  return `${valor.toLocaleString(CONFIGURACION_REGIONAL, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} %`;
}
