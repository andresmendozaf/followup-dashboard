import type {
  RespuestaCompletitud,
  RespuestaEstadisticas,
  RespuestaHistorialReportes,
} from "@/tipos/historico";
import type { RespuestaSalud } from "@/tipos/salud";
import {
  esEnteroNoNegativo,
  esEnteroPositivo,
  esFechaIsoUtc,
  esObjeto,
  esPorcentaje,
  instante,
  type Objeto,
  problemaEnDisponibilidad,
  problemaEnRango,
  problemaEnReporte,
} from "./validacionComun.ts";
import { esCursorRespuesta, PATRON_DAEMON_ID } from "./validarRespuestaAlertas.ts";

// Validación en tiempo de ejecución de los contratos de lectura de EA3-A2, EA3-A4 y EA3-A5.
// Se comprueban la forma, los tipos, las enumeraciones, los nulos y las relaciones que la API
// garantiza. Nunca se recalculan valores (estadísticas, completitud, retención): solo se rechaza
// una respuesta que contradice el contrato. Los campos adicionales se toleran, como en /servers.

export type ResultadoValidacion<Respuesta> =
  | { readonly valida: true; readonly respuesta: Respuesta }
  | { readonly valida: false; readonly problema: string };

const invalida = (problema: string) => ({ valida: false, problema }) as const;

function problemaEnCabecera(cuerpo: Objeto): string | null {
  if (typeof cuerpo.daemonId !== "string" || !PATRON_DAEMON_ID.test(cuerpo.daemonId)) return "daemonId inválido";
  return problemaEnRango(cuerpo, "rango") ?? problemaEnDisponibilidad(cuerpo.availability);
}

// --- GET /servers/{daemonId}/reports ---------------------------------------------------------

export function validarRespuestaHistorialReportes(cuerpo: unknown): ResultadoValidacion<RespuestaHistorialReportes> {
  if (!esObjeto(cuerpo)) return invalida("el cuerpo no es un objeto JSON");
  const cabecera = problemaEnCabecera(cuerpo);
  if (cabecera !== null) return invalida(cabecera);
  if (!Array.isArray(cuerpo.reports)) return invalida("reports no es una lista");
  if (!esCursorRespuesta(cuerpo.nextCursor)) return invalida("nextCursor ausente o distinto de texto/null");

  const desde = instante(cuerpo.from as string);
  const hasta = instante(cuerpo.to as string);
  let anterior = Number.POSITIVE_INFINITY;
  for (const [posicion, reporte] of cuerpo.reports.entries()) {
    const problema = problemaEnReporte(reporte);
    if (problema !== null) return invalida(`reports[${posicion}]: ${problema}`);
    const momento = instante((reporte as { resources: { timestamp: string } }).resources.timestamp);
    // Garantías del contrato: from ≤ resources.timestamp < to, del más reciente al más antiguo.
    if (momento < desde || momento >= hasta) return invalida(`reports[${posicion}]: muestra fuera del rango [from, to)`);
    if (momento > anterior) return invalida(`reports[${posicion}]: orden distinto de más reciente a más antiguo`);
    anterior = momento;
  }
  return { valida: true, respuesta: cuerpo as unknown as RespuestaHistorialReportes };
}

// --- GET /servers/{daemonId}/statistics ------------------------------------------------------

export const INTERVALOS_ESTADISTICAS = ["1m", "5m", "15m", "1h", "6h", "1d"] as const;

function problemaEnMetrica(valor: unknown, nombre: string, conMuestras: boolean): string | null {
  if (!esObjeto(valor)) return `${nombre} ausente`;
  const { avg, min, max } = valor;
  if (!conMuestras) {
    // count 0: ausencia de datos, expresada con null (nunca con 0).
    return avg === null && min === null && max === null ? null : `${nombre}: con count 0 avg, min y max deben ser null`;
  }
  if (!esPorcentaje(avg) || !esPorcentaje(min) || !esPorcentaje(max)) {
    return `${nombre}: avg, min y max deben ser porcentajes entre 0 y 100 cuando hay muestras`;
  }
  if (!(min <= avg && avg <= max)) return `${nombre}: no cumple min ≤ avg ≤ max`;
  return null;
}

export function validarRespuestaEstadisticas(cuerpo: unknown): ResultadoValidacion<RespuestaEstadisticas> {
  if (!esObjeto(cuerpo)) return invalida("el cuerpo no es un objeto JSON");
  const cabecera = problemaEnCabecera(cuerpo);
  if (cabecera !== null) return invalida(cabecera);
  if (!(INTERVALOS_ESTADISTICAS as readonly unknown[]).includes(cuerpo.bucket)) {
    return invalida(`bucket distinto de ${INTERVALOS_ESTADISTICAS.join("/")}`);
  }
  if (!Array.isArray(cuerpo.buckets) || cuerpo.buckets.length === 0) {
    return invalida("buckets debe ser una lista con al menos un intervalo");
  }

  // Serie densa y contigua: del from al to de la respuesta, sin huecos ni solapes.
  let esperadoDesde = instante(cuerpo.from as string);
  for (const [posicion, intervalo] of cuerpo.buckets.entries()) {
    const prefijo = `buckets[${posicion}]`;
    if (!esObjeto(intervalo)) return invalida(`${prefijo}: no es un objeto`);
    const rango = problemaEnRango(intervalo, prefijo);
    if (rango !== null) return invalida(rango);
    if (instante(intervalo.from as string) !== esperadoDesde) return invalida(`${prefijo}: la serie no es contigua`);
    esperadoDesde = instante(intervalo.to as string);
    if (typeof intervalo.partial !== "boolean") return invalida(`${prefijo}.partial no es booleano`);
    if (!esEnteroNoNegativo(intervalo.count)) return invalida(`${prefijo}.count no es un entero ≥ 0`);
    for (const metrica of ["cpu", "memory", "disk"]) {
      const problema = problemaEnMetrica(intervalo[metrica], `${prefijo}.${metrica}`, intervalo.count > 0);
      if (problema !== null) return invalida(problema);
    }
  }
  if (esperadoDesde !== instante(cuerpo.to as string)) return invalida("buckets no termina en el to de la respuesta");
  return { valida: true, respuesta: cuerpo as unknown as RespuestaEstadisticas };
}

// --- GET /servers/{daemonId}/completeness ----------------------------------------------------

export const EVALUACIONES_COMPLETITUD = ["full", "partial", "indeterminate"] as const;
export const LIMITACIONES_COMPLETITUD = [
  "history-starts-within-range",
  "no-history-for-range",
  "range-extends-into-future",
  "interval-changed",
  "no-expected-samples",
  "history-since-process-start",
] as const;
/** Máximo de períodos sin reportes que detalla la API (MAX_COMPLETENESS_GAPS). */
export const MAXIMO_PERIODOS_SIN_REPORTES = 100;

const CONTEOS_INFERIDOS = ["expectedSamples", "coveredSamples", "additionalSamples", "missingSamples"] as const;

function problemaEnPeriodo(periodo: unknown, prefijo: string): string | null {
  if (!esObjeto(periodo)) return `${prefijo}: no es un objeto`;
  const rango = problemaEnRango(periodo, prefijo);
  if (rango !== null) return rango;
  if (!esEnteroPositivo(periodo.durationMs)) return `${prefijo}.durationMs no es un entero ≥ 1`;
  if (!esEnteroPositivo(periodo.missingSamples)) return `${prefijo}.missingSamples no es un entero ≥ 1`;
  if (!esEnteroPositivo(periodo.intervalMs)) return `${prefijo}.intervalMs no es un entero ≥ 1`;
  if (typeof periodo.endedByReport !== "boolean") return `${prefijo}.endedByReport no es booleano`;
  if (typeof periodo.intervalChanged !== "boolean") return `${prefijo}.intervalChanged no es booleano`;
  return null;
}

export function validarRespuestaCompletitud(cuerpo: unknown): ResultadoValidacion<RespuestaCompletitud> {
  if (!esObjeto(cuerpo)) return invalida("el cuerpo no es un objeto JSON");
  const cabecera = problemaEnCabecera(cuerpo);
  if (cabecera !== null) return invalida(cabecera);
  if (!(EVALUACIONES_COMPLETITUD as readonly unknown[]).includes(cuerpo.evaluation)) {
    return invalida("evaluation distinto de full/partial/indeterminate");
  }
  if (cuerpo.evaluated !== null) {
    if (!esObjeto(cuerpo.evaluated)) return invalida("evaluated no es un objeto ni null");
    const rango = problemaEnRango(cuerpo.evaluated, "evaluated");
    if (rango !== null) return invalida(rango);
  }
  if (!esEnteroNoNegativo(cuerpo.availableSamples)) return invalida("availableSamples no es un entero ≥ 0");

  // Conteos inferidos: todos enteros ≥ 0, o todos null (no se pudo evaluar). Nunca se completan con 0.
  const nulos = CONTEOS_INFERIDOS.filter((campo) => cuerpo[campo] === null).length;
  if (nulos !== 0 && nulos !== CONTEOS_INFERIDOS.length) {
    return invalida("expectedSamples, coveredSamples, additionalSamples y missingSamples deben ser todos null o todos enteros");
  }
  for (const campo of CONTEOS_INFERIDOS) {
    if (cuerpo[campo] !== null && !esEnteroNoNegativo(cuerpo[campo])) return invalida(`${campo} no es un entero ≥ 0 ni null`);
  }
  const esperadas = cuerpo.expectedSamples as number | null;
  if (esperadas !== null && esperadas !== (cuerpo.coveredSamples as number) + (cuerpo.missingSamples as number)) {
    return invalida("expectedSamples debe ser coveredSamples + missingSamples");
  }
  if (cuerpo.evaluated === null && (cuerpo.evaluation !== "indeterminate" || esperadas !== null)) {
    return invalida("sin ventana evaluada la evaluación es indeterminate y los conteos inferidos son null");
  }

  // completenessPct: null sin muestras esperadas (también en indeterminate); nunca 0 por defecto.
  const porcentaje = cuerpo.completenessPct;
  if (porcentaje !== null && !esPorcentaje(porcentaje)) return invalida("completenessPct no es un porcentaje ni null");
  const debeSerNulo = esperadas === null || esperadas === 0 || cuerpo.evaluation === "indeterminate";
  if (debeSerNulo && porcentaje !== null) return invalida("completenessPct debe ser null sin muestras esperadas o con evaluación indeterminate");
  if (!debeSerNulo && porcentaje === null) return invalida("completenessPct no puede ser null con muestras esperadas");

  const intervalos = cuerpo.declaredIntervalsMs;
  if (!Array.isArray(intervalos) || !intervalos.every(esEnteroPositivo)) {
    return invalida("declaredIntervalsMs debe ser una lista de enteros ≥ 1");
  }
  if (intervalos.some((valor, i) => i > 0 && valor < intervalos[i - 1])) return invalida("declaredIntervalsMs no está ordenado de menor a mayor");
  if (typeof cuerpo.estimated !== "boolean") return invalida("estimated no es booleano");
  const limitaciones = cuerpo.limitations;
  if (
    !Array.isArray(limitaciones) ||
    !limitaciones.every((l) => (LIMITACIONES_COMPLETITUD as readonly unknown[]).includes(l)) ||
    new Set(limitaciones).size !== limitaciones.length
  ) {
    return invalida("limitations contiene valores desconocidos o repetidos");
  }

  if (!Array.isArray(cuerpo.gaps)) return invalida("gaps no es una lista");
  if (cuerpo.gaps.length > MAXIMO_PERIODOS_SIN_REPORTES) return invalida(`gaps supera ${MAXIMO_PERIODOS_SIN_REPORTES} períodos`);
  let anterior = Number.POSITIVE_INFINITY;
  for (const [posicion, periodo] of cuerpo.gaps.entries()) {
    const problema = problemaEnPeriodo(periodo, `gaps[${posicion}]`);
    if (problema !== null) return invalida(problema);
    const desde = instante((periodo as { from: string }).from);
    if (desde > anterior) return invalida(`gaps[${posicion}]: orden distinto de más reciente a más antiguo`);
    anterior = desde;
  }
  if (!esEnteroNoNegativo(cuerpo.gapCount) || cuerpo.gapCount < cuerpo.gaps.length) {
    return invalida("gapCount no es un entero ≥ la cantidad de gaps");
  }
  if (typeof cuerpo.gapsTruncated !== "boolean") return invalida("gapsTruncated no es booleano");
  if (cuerpo.gapsTruncated !== cuerpo.gapCount > cuerpo.gaps.length) {
    return invalida("gapsTruncated debe indicar si gapCount supera la cantidad de gaps detallados");
  }
  return { valida: true, respuesta: cuerpo as unknown as RespuestaCompletitud };
}

// --- GET /health -----------------------------------------------------------------------------

export function validarRespuestaSalud(cuerpo: unknown): ResultadoValidacion<RespuestaSalud> {
  if (!esObjeto(cuerpo)) return invalida("el cuerpo no es un objeto JSON");
  if (cuerpo.status !== "ok") return invalida('status distinto de "ok"');
  return { valida: true, respuesta: cuerpo as unknown as RespuestaSalud };
}

/** Exportado para pruebas y para validar fechas de entrada con el mismo criterio. */
export { esFechaIsoUtc };
