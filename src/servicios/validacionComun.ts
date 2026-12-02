// Comprobaciones compartidas por los validadores de los contratos de EA3 (histórico, estadísticas,
// completitud). Importa con extensión .ts para que node:test pueda cargarlo sin el alias "@/".
import { esFechaIsoUtc } from "./validarRespuestaAlertas.ts";

export { esFechaIsoUtc };

export type Objeto = Record<string, unknown>;

export function esObjeto(valor: unknown): valor is Objeto {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

export function esNumeroFinito(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isFinite(valor);
}

export function esEnteroNoNegativo(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isInteger(valor) && valor >= 0;
}

export function esEnteroPositivo(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isInteger(valor) && valor >= 1;
}

export function esPorcentaje(valor: unknown): valor is number {
  return esNumeroFinito(valor) && valor >= 0 && valor <= 100;
}

/** Instante de una fecha ya validada con esFechaIsoUtc. */
export const instante = (fechaIso: string): number => Date.parse(fechaIso);

/** Rango [from, to) con fechas válidas y from < to. Devuelve el problema o null. */
export function problemaEnRango(valor: Objeto, nombre = "rango"): string | null {
  if (!esFechaIsoUtc(valor.from)) return `${nombre}.from no es una fecha ISO UTC`;
  if (!esFechaIsoUtc(valor.to)) return `${nombre}.to no es una fecha ISO UTC`;
  if (!(instante(valor.from) < instante(valor.to))) return `${nombre}.from debe ser anterior a ${nombre}.to`;
  return null;
}

/**
 * Reporte con la forma de latestReport de GET /servers (LatestReportView): sentAt, receivedAt,
 * clockSkewMs y resources con las tres métricas obligatorias entre 0 y 100.
 */
export function problemaEnReporte(reporte: unknown): string | null {
  if (!esObjeto(reporte)) return "no es un objeto";
  if (!esFechaIsoUtc(reporte.sentAt) || !esFechaIsoUtc(reporte.receivedAt)) return "sentAt o receivedAt inválidos";
  if (!esNumeroFinito(reporte.clockSkewMs)) return "clockSkewMs no es un número";
  const recursos = reporte.resources;
  if (!esObjeto(recursos)) return "resources ausente";
  for (const campo of ["cpuUsagePercent", "memoryUsagePercent", "diskUsagePercent"]) {
    if (!esPorcentaje(recursos[campo])) return `${campo} no es un porcentaje entre 0 y 100`;
  }
  if (!esFechaIsoUtc(recursos.timestamp)) return "resources.timestamp no es una fecha";
  return null;
}

const RETENCIONES = new Set(["retained", "partially-retained", "not-retained"]);

/**
 * availability (HistoryAvailability): firstSeenAt obligatorio; oldest/newestAvailableAt fecha o
 * null (ambos a la vez); rangeRetention del enumerado. Sin muestras conservadas el rango solo
 * puede ser not-retained. No se recalcula rangeRetention: se comprueba solo esa relación del contrato.
 */
export function problemaEnDisponibilidad(valor: unknown): string | null {
  if (!esObjeto(valor)) return "availability ausente";
  if (!esFechaIsoUtc(valor.firstSeenAt)) return "availability.firstSeenAt no es una fecha";
  const { oldestAvailableAt: antigua, newestAvailableAt: reciente } = valor;
  if (antigua !== null && !esFechaIsoUtc(antigua)) return "availability.oldestAvailableAt no es fecha ni null";
  if (reciente !== null && !esFechaIsoUtc(reciente)) return "availability.newestAvailableAt no es fecha ni null";
  if ((antigua === null) !== (reciente === null)) {
    return "availability: oldestAvailableAt y newestAvailableAt deben ser null a la vez";
  }
  if (antigua !== null && reciente !== null && instante(antigua) > instante(reciente)) {
    return "availability.oldestAvailableAt es posterior a newestAvailableAt";
  }
  if (typeof valor.rangeRetention !== "string" || !RETENCIONES.has(valor.rangeRetention)) {
    return "availability.rangeRetention distinto de retained/partially-retained/not-retained";
  }
  if (antigua === null && valor.rangeRetention !== "not-retained") {
    return "availability: sin muestras conservadas rangeRetention debe ser not-retained";
  }
  return null;
}
