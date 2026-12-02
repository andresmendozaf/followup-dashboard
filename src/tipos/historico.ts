/**
 * Contratos de lectura por dispositivo de followup-api (EA3-A2 y EA3-A4):
 *   GET /api/v1/servers/{daemonId}/reports       histórico paginado
 *   GET /api/v1/servers/{daemonId}/statistics    estadísticas por intervalos
 *   GET /api/v1/servers/{daemonId}/completeness  completitud del monitoreo
 *
 * Fuente: followup-api/src/servers/history/history-response.dto.ts, server-history.service.ts,
 * history-rules.ts y completeness-rules.ts. Los campos conservan el nombre del contrato HTTP.
 * Todas las fechas son ISO 8601 UTC con "Z" y 3 decimales. Todos los rangos son semiabiertos
 * [from, to) sobre resources.timestamp (el instante de la muestra).
 *
 * Semántica de valores que el dashboard debe preservar (nunca convertir uno en otro):
 * - 0 es una medición (count 0: intervalo sin muestras; missingSamples 0: nada faltó).
 * - null es ausencia de datos o un valor que no se pudo calcular (métricas de un intervalo vacío,
 *   completenessPct sin muestras esperadas, conteos inferidos de una evaluación indeterminada).
 * - Una lista vacía es ausencia de registros en el rango, no un error.
 * - rangeRetention informa la retención; lo descartado por ella nunca es "monitoreo perdido".
 */
import type { UltimoReporte } from "./servidores";

// --- Disponibilidad del historial (común a los tres endpoints) ------------------------------

/**
 * Comparación del rango pedido con la muestra más antigua conservada (no es completitud):
 * - retained: from ≥ oldestAvailableAt; nada del rango fue descartado por la retención (puede
 *   haber huecos de muestras que nunca llegaron).
 * - partially-retained: from < oldestAvailableAt < to; antes de oldestAvailableAt pudo haber
 *   muestras descartadas o no haber monitoreo: no se puede distinguir.
 * - not-retained: to ≤ oldestAvailableAt, o no hay muestras: nada del rango está disponible.
 */
export type RetencionRango = "retained" | "partially-retained" | "not-retained";

export interface DisponibilidadHistorial {
  /** Primer reporte aceptado (reloj de la API). Informativo: no se purga. */
  readonly firstSeenAt: string;
  /** Muestra más antigua conservada; null si no se conserva ninguna. */
  readonly oldestAvailableAt: string | null;
  /** Muestra más reciente conservada; null si no se conserva ninguna. */
  readonly newestAvailableAt: string | null;
  readonly rangeRetention: RetencionRango;
}

// --- Histórico de reportes -------------------------------------------------------------------

/** Cuerpo 200 de GET /api/v1/servers/{daemonId}/reports. */
export interface RespuestaHistorialReportes {
  readonly daemonId: string;
  /** Rango efectivo [from, to); con cursor, el de la primera consulta. */
  readonly from: string;
  readonly to: string;
  readonly availability: DisponibilidadHistorial;
  /** Del más reciente al más antiguo; misma forma que latestReport de /servers. Vacío si no hay muestras. */
  readonly reports: readonly UltimoReporte[];
  /** Cursor opaco para `before`; null en la última página. */
  readonly nextCursor: string | null;
}

/** Parámetros de la consulta del histórico. Los omitidos los resuelve la API. */
export interface FiltrosHistorialReportes {
  /** Inicio inclusivo (ISO UTC con "Z"). Por defecto la API usa to − 24 h. */
  readonly from?: string;
  /** Fin exclusivo. Por defecto, el instante actual del reloj de la API. */
  readonly to?: string;
  /** 1 a 2880; por defecto 100. */
  readonly limit?: number;
  /** nextCursor de la página anterior; conserva dispositivo y rango (from/to, si se envían, deben coincidir). */
  readonly before?: string;
}

// --- Estadísticas por intervalos -------------------------------------------------------------

/** Intervalos de agrupación admitidos, alineados en UTC desde 1970-01-01T00:00:00Z. */
export type IntervaloEstadisticas = "1m" | "5m" | "15m" | "1h" | "6h" | "1d";

/** Promedio simple, mínimo y máximo (2 decimales); los tres null si el intervalo no tiene muestras. */
export interface EstadisticaMetrica {
  readonly avg: number | null;
  readonly min: number | null;
  readonly max: number | null;
}

export interface IntervaloEstadistico {
  /** Inicio inclusivo efectivo (recortado al rango pedido). */
  readonly from: string;
  /** Fin exclusivo efectivo. */
  readonly to: string;
  /** true si el rango pedido recorta el intervalo alineado (solo en los extremos). */
  readonly partial: boolean;
  /** Muestras del intervalo; 0 es "sin muestras" (y entonces las métricas son null). */
  readonly count: number;
  readonly cpu: EstadisticaMetrica;
  readonly memory: EstadisticaMetrica;
  readonly disk: EstadisticaMetrica;
}

/** Cuerpo 200 de GET /api/v1/servers/{daemonId}/statistics. */
export interface RespuestaEstadisticas {
  readonly daemonId: string;
  readonly from: string;
  readonly to: string;
  readonly bucket: IntervaloEstadisticas;
  readonly availability: DisponibilidadHistorial;
  /** Serie densa: todos los intervalos que toca el rango, en orden cronológico, incluidos los vacíos. */
  readonly buckets: readonly IntervaloEstadistico[];
}

export interface FiltrosEstadisticas {
  readonly from?: string;
  readonly to?: string;
  /** Por defecto "15m". Como máximo 1000 intervalos por consulta, contando los parciales. */
  readonly bucket?: IntervaloEstadisticas;
}

// --- Completitud del monitoreo (EA3-A4) ------------------------------------------------------

/**
 * full: se evaluó todo el rango. partial: solo la ventana `evaluated`. indeterminate: no hay
 * información suficiente o no se esperaba ninguna muestra (completenessPct null).
 */
export type EvaluacionCompletitud = "full" | "partial" | "indeterminate";

export type LimitacionCompletitud =
  | "history-starts-within-range"
  | "no-history-for-range"
  | "range-extends-into-future"
  | "interval-changed"
  | "no-expected-samples"
  | "history-since-process-start";

/** Período sin reportes con al menos una muestra faltante. No es una desconexión confirmada. */
export interface PeriodoSinReportes {
  readonly from: string;
  readonly to: string;
  readonly durationMs: number;
  /** Faltantes inferidos (≥ 1). */
  readonly missingSamples: number;
  readonly intervalMs: number;
  /** false si el período sigue abierto al final de la ventana evaluada. */
  readonly endedByReport: boolean;
  /** true si el intervalo declarado cambió dentro del período (faltantes estimados). */
  readonly intervalChanged: boolean;
}

/** Cuerpo 200 de GET /api/v1/servers/{daemonId}/completeness. */
export interface RespuestaCompletitud {
  readonly daemonId: string;
  readonly from: string;
  readonly to: string;
  /** Ventana efectivamente evaluada; null si no se pudo evaluar nada del rango. */
  readonly evaluated: { readonly from: string; readonly to: string } | null;
  readonly evaluation: EvaluacionCompletitud;
  /** Medición: muestras conservadas en [from, to). */
  readonly availableSamples: number;
  /** Inferencias; null si no se pudo evaluar. */
  readonly expectedSamples: number | null;
  readonly coveredSamples: number | null;
  readonly additionalSamples: number | null;
  readonly missingSamples: number | null;
  /** coveredSamples / expectedSamples × 100 (2 decimales); null sin muestras esperadas, nunca 0 por defecto. */
  readonly completenessPct: number | null;
  readonly declaredIntervalsMs: readonly number[];
  readonly estimated: boolean;
  readonly limitations: readonly LimitacionCompletitud[];
  /** Del más reciente al más antiguo; como máximo 100. */
  readonly gaps: readonly PeriodoSinReportes[];
  readonly gapCount: number;
  /** true si hay más de 100 períodos y `gaps` solo trae los más recientes. */
  readonly gapsTruncated: boolean;
  readonly availability: DisponibilidadHistorial;
}

export interface FiltrosCompletitud {
  readonly from?: string;
  /** Como máximo 31 días después de from. */
  readonly to?: string;
}
