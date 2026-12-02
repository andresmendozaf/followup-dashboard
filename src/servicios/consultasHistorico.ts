import type {
  FiltrosCompletitud,
  FiltrosEstadisticas,
  FiltrosHistorialReportes,
  IntervaloEstadisticas,
} from "@/tipos/historico";
import { esCursorEnviable, esFechaIsoUtc, LONGITUD_MAXIMA_CURSOR, PATRON_DAEMON_ID } from "./validarRespuestaAlertas.ts";

// Validación de parámetros y construcción de rutas de los endpoints por dispositivo (EA3-A2 y
// EA3-A4). Solo se comprueban las restricciones que dependen de los parámetros (formato, rangos,
// límites del contrato); lo que depende de los datos (404, más de 100 000 muestras) lo decide la API.

/** Límites del contrato (history-rules.ts y completeness-rules.ts de la API). */
export const LIMITE_PREDETERMINADO_REPORTES = 100;
export const LIMITE_MAXIMO_REPORTES = 2880;
export const MAXIMO_INTERVALOS_ESTADISTICAS = 1000;
export const INTERVALO_ESTADISTICAS_PREDETERMINADO: IntervaloEstadisticas = "15m";
export const RANGO_MAXIMO_COMPLETITUD_MS = 31 * 24 * 60 * 60_000;

/** Duración de cada intervalo de agrupación (STATISTICS_BUCKETS de la API). */
export const DURACION_INTERVALO_MS: Readonly<Record<IntervaloEstadisticas, number>> = {
  "1m": 60_000,
  "5m": 5 * 60_000,
  "15m": 15 * 60_000,
  "1h": 60 * 60_000,
  "6h": 6 * 60 * 60_000,
  "1d": 24 * 60 * 60_000,
};

export type ResultadoRuta =
  | { readonly valida: true; readonly ruta: string }
  | { readonly valida: false; readonly problema: string };

const invalida = (problema: string): ResultadoRuta => ({ valida: false, problema });

/**
 * Segmento de ruta del dispositivo. El patrón del contrato admite "." y "..", que el navegador
 * resolvería como segmentos de ruta (cambiando el endpoint): se rechazan. El resto se codifica.
 */
function segmentoDispositivo(daemonId: string): string | null {
  if (typeof daemonId !== "string" || !PATRON_DAEMON_ID.test(daemonId)) return null;
  if (daemonId === "." || daemonId === "..") return null;
  return encodeURIComponent(daemonId);
}

/** from/to opcionales: fechas ISO UTC con "Z" y, si vienen ambas, from < to (rango semiabierto). */
function problemaEnRangoOpcional(from: string | undefined, to: string | undefined): string | null {
  if (from !== undefined && !esFechaIsoUtc(from)) return "from no es una fecha ISO UTC con Z";
  if (to !== undefined && !esFechaIsoUtc(to)) return "to no es una fecha ISO UTC con Z";
  if (from !== undefined && to !== undefined && !(Date.parse(from) < Date.parse(to))) {
    return "from debe ser anterior a to";
  }
  return null;
}

function ruta(segmento: string, recurso: string, parametros: URLSearchParams): string {
  const consulta = parametros.toString();
  return `/api/v1/servers/${segmento}/${recurso}${consulta === "" ? "" : `?${consulta}`}`;
}

/**
 * GET /api/v1/servers/{daemonId}/reports. Omite los parámetros ausentes (la API aplica sus
 * valores predeterminados). `before` se envía tal cual: es opaco y no se interpreta.
 */
export function construirRutaHistorialReportes(daemonId: string, filtros: FiltrosHistorialReportes = {}): ResultadoRuta {
  const segmento = segmentoDispositivo(daemonId);
  if (segmento === null) return invalida("daemonId inválido");
  const { from, to, limit, before } = filtros;
  const rango = problemaEnRangoOpcional(from, to);
  if (rango !== null) return invalida(rango);
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > LIMITE_MAXIMO_REPORTES)) {
    return invalida(`limit debe ser un entero entre 1 y ${LIMITE_MAXIMO_REPORTES}`);
  }
  if (before !== undefined && !esCursorEnviable(before)) {
    return invalida(`before debe ser un cursor no vacío de hasta ${LONGITUD_MAXIMA_CURSOR} caracteres`);
  }
  const parametros = new URLSearchParams();
  if (from !== undefined) parametros.set("from", from);
  if (to !== undefined) parametros.set("to", to);
  if (limit !== undefined) parametros.set("limit", String(limit));
  if (before !== undefined) parametros.set("before", before);
  return { valida: true, ruta: ruta(segmento, "reports", parametros) };
}

/**
 * Cantidad de intervalos alineados en UTC que toca [from, to), contando los parciales: la regla
 * pública del contrato para el máximo de 1000. Solo se usa para validar la entrada; la serie la
 * genera la API.
 */
export function contarIntervalos(from: string, to: string, intervalo: IntervaloEstadisticas): number {
  const duracion = DURACION_INTERVALO_MS[intervalo];
  return Math.ceil(Date.parse(to) / duracion) - Math.floor(Date.parse(from) / duracion);
}

/** GET /api/v1/servers/{daemonId}/statistics. */
export function construirRutaEstadisticas(daemonId: string, filtros: FiltrosEstadisticas = {}): ResultadoRuta {
  const segmento = segmentoDispositivo(daemonId);
  if (segmento === null) return invalida("daemonId inválido");
  const { from, to, bucket } = filtros;
  const rango = problemaEnRangoOpcional(from, to);
  if (rango !== null) return invalida(rango);
  if (bucket !== undefined && !Object.hasOwn(DURACION_INTERVALO_MS, bucket)) {
    return invalida(`bucket debe ser uno de: ${Object.keys(DURACION_INTERVALO_MS).join(", ")}`);
  }
  // Solo se puede comprobar si ambos extremos son conocidos (sin ellos, la API usa su reloj).
  if (from !== undefined && to !== undefined) {
    const cantidad = contarIntervalos(from, to, bucket ?? INTERVALO_ESTADISTICAS_PREDETERMINADO);
    if (cantidad > MAXIMO_INTERVALOS_ESTADISTICAS) {
      return invalida(`la consulta abarca ${cantidad} intervalos y el máximo es ${MAXIMO_INTERVALOS_ESTADISTICAS}`);
    }
  }
  const parametros = new URLSearchParams();
  if (from !== undefined) parametros.set("from", from);
  if (to !== undefined) parametros.set("to", to);
  if (bucket !== undefined) parametros.set("bucket", bucket);
  return { valida: true, ruta: ruta(segmento, "statistics", parametros) };
}

/** GET /api/v1/servers/{daemonId}/completeness. Como máximo 31 días si se indican ambos extremos. */
export function construirRutaCompletitud(daemonId: string, filtros: FiltrosCompletitud = {}): ResultadoRuta {
  const segmento = segmentoDispositivo(daemonId);
  if (segmento === null) return invalida("daemonId inválido");
  const { from, to } = filtros;
  const rango = problemaEnRangoOpcional(from, to);
  if (rango !== null) return invalida(rango);
  if (from !== undefined && to !== undefined && Date.parse(to) - Date.parse(from) > RANGO_MAXIMO_COMPLETITUD_MS) {
    return invalida("el período (from, to) de la completitud no puede superar 31 días");
  }
  const parametros = new URLSearchParams();
  if (from !== undefined) parametros.set("from", from);
  if (to !== undefined) parametros.set("to", to);
  return { valida: true, ruta: ruta(segmento, "completeness", parametros) };
}

/**
 * Filtros de la página siguiente del histórico: el cursor conserva dispositivo y rango; se
 * mantienen from/to/limit (si se reenvían, la API exige que from/to coincidan) y se agrega before.
 */
export function filtrosPaginaSiguienteHistorial(
  filtros: FiltrosHistorialReportes,
  nextCursor: string,
): FiltrosHistorialReportes {
  return { ...filtros, before: nextCursor };
}
