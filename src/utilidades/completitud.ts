import type { EvaluacionCompletitud, LimitacionCompletitud, PeriodoSinReportes, RespuestaCompletitud } from "@/tipos/historico";
import { RANGO_MAXIMO_COMPLETITUD_MS } from "../servicios/consultasHistorico.ts";
import { formatearDuracion, formatearIntervalo } from "./formato.ts";

/**
 * Presentación de la completitud del monitoreo (EA3-D4). Todo lo calcula la API
 * (GET /api/v1/servers/{daemonId}/completeness): aquí solo se traduce a texto. No se
 * recalculan porcentajes ni conteos, un null nunca se muestra como 0 y los períodos sin
 * reportes son exactamente los que entrega la API (como máximo 100, los más recientes).
 */

export const ETIQUETAS_EVALUACION: Readonly<Record<EvaluacionCompletitud, string>> = {
  full: "Evaluación completa",
  partial: "Evaluación parcial",
  indeterminate: "Indeterminada",
};

export const DESCRIPCIONES_EVALUACION: Readonly<Record<EvaluacionCompletitud, string>> = {
  full: "La API evaluó todo el período.",
  partial: "La API evaluó solo una parte del período (ver la ventana evaluada y las limitaciones).",
  indeterminate: "La API no tiene información suficiente para evaluar el período.",
};

export const TEXTOS_LIMITACION: Readonly<Record<LimitacionCompletitud, string>> = {
  "history-starts-within-range":
    "No hay muestras conservadas antes del inicio: la evaluación empieza en la primera muestra del período. Lo anterior (retención, equipo que aún no reportaba o desconexión) no se cuenta como faltante.",
  "no-history-for-range": "No hay muestras antes ni dentro del período: no se puede evaluar.",
  "range-extends-into-future": "El período termina después del reloj de la API: se evaluó hasta el instante actual.",
  "interval-changed": "El intervalo de reporte cambió dentro de algún período sin reportes: sus faltantes son estimados.",
  "no-expected-samples": "La ventana es más corta que medio intervalo de reporte: no se esperaba ninguna muestra.",
  "history-since-process-start":
    "La API usa almacenamiento en memoria: no conoce nada anterior a su último inicio (no cambia el cálculo).",
};

/** Etiquetas breves para tablas; el texto completo está en TEXTOS_LIMITACION. */
export const ETIQUETAS_CORTAS_LIMITACION: Readonly<Record<LimitacionCompletitud, string>> = {
  "history-starts-within-range": "Sin muestras antes del inicio",
  "no-history-for-range": "Sin historial en el período",
  "range-extends-into-future": "Termina en el futuro",
  "interval-changed": "Cambio de intervalo",
  "no-expected-samples": "Ventana muy corta",
  "history-since-process-start": "Solo desde el inicio de la API",
};

/** Porcentaje tal como lo entrega la API (hasta 2 decimales); null → null, nunca «0 %». */
export function formatearCompletitud(porcentaje: number | null): string | null {
  if (porcentaje === null) return null;
  return `${porcentaje.toLocaleString("es-CL", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} %`;
}

/** Conteo inferido por la API; null → null (no se pudo evaluar), nunca 0. */
export function formatearConteo(valor: number | null): string | null {
  return valor === null ? null : valor.toLocaleString("es-CL");
}

/** Por qué no hay porcentaje, según lo que informa la API. null si sí lo hay. */
export function motivoSinPorcentaje(respuesta: RespuestaCompletitud): string | null {
  if (respuesta.completenessPct !== null) return null;
  if (respuesta.evaluation === "indeterminate" || respuesta.evaluated === null) {
    return "Sin evaluar: no hay información suficiente en el período.";
  }
  if (respuesta.expectedSamples === 0) return "No se esperaba ninguna muestra en la ventana evaluada.";
  return "La API no informó un porcentaje.";
}

/** Descripción de la lista de períodos sin reportes. */
export function resumenPeriodosSinReportes(respuesta: RespuestaCompletitud): string {
  if (respuesta.evaluated === null) return "No se pudo evaluar: no se conocen los períodos sin reportes.";
  if (respuesta.gapCount === 0) return "La API no encontró períodos sin reportes en la ventana evaluada.";
  const total = respuesta.gapCount === 1 ? "1 período sin reportes" : `${respuesta.gapCount.toLocaleString("es-CL")} períodos sin reportes`;
  return respuesta.gapsTruncated
    ? `${total}; la API entrega solo los ${respuesta.gaps.length} más recientes, que son los que se muestran.`
    : `${total}, del más reciente al más antiguo.`;
}

/** Notas de un período sin reportes, tal como las informa la API. */
export function notasPeriodoSinReportes(periodo: PeriodoSinReportes): string[] {
  const notas: string[] = [];
  if (!periodo.endedByReport) notas.push("Sigue abierto al final de la ventana evaluada");
  if (periodo.intervalChanged) notas.push("Faltantes estimados (cambió el intervalo)");
  return notas;
}

export function describirPeriodoSinReportes(periodo: PeriodoSinReportes): string {
  const faltantes = periodo.missingSamples === 1 ? "1 muestra faltante" : `${periodo.missingSamples} muestras faltantes`;
  return `${formatearDuracion(periodo.durationMs)} · ${faltantes} · intervalo de ${formatearIntervalo(periodo.intervalMs)}`;
}

/** Intervalos declarados por el Daemon en el período: "30 s" o "30 s, 1 min". */
export function describirIntervalosDeclarados(intervalosMs: readonly number[]): string | null {
  return intervalosMs.length === 0 ? null : intervalosMs.map(formatearIntervalo).join(", ");
}

/** La API acepta como máximo 31 días. Devuelve el problema o null si el período sirve. */
export function problemaPeriodoCompletitud(from: string, to: string): string | null {
  const duracion = Date.parse(to) - Date.parse(from);
  if (!(duracion > 0)) return "El inicio debe ser anterior al término.";
  if (duracion > RANGO_MAXIMO_COMPLETITUD_MS) return "La completitud admite períodos de hasta 31 días: elige uno más corto.";
  return null;
}

/**
 * Ejecuta `consultar` para cada elemento con a lo sumo `limite` consultas a la vez y devuelve
 * los resultados en el orden de los elementos. Si la señal se cancela, no inicia más consultas
 * (las que estén en curso reciben la misma señal). Evita ráfagas de N consultas simultáneas.
 */
export async function consultarConLimite<Elemento, Resultado>(
  elementos: readonly Elemento[],
  limite: number,
  consultar: (elemento: Elemento, senal: AbortSignal) => Promise<Resultado>,
  senal: AbortSignal,
): Promise<Resultado[]> {
  const resultados = new Array<Resultado>(elementos.length);
  let siguiente = 0;
  async function trabajador(): Promise<void> {
    while (!senal.aborted && siguiente < elementos.length) {
      const indice = siguiente;
      siguiente += 1;
      resultados[indice] = await consultar(elementos[indice], senal);
    }
  }
  const cantidad = Math.max(1, Math.min(limite, elementos.length));
  await Promise.all(Array.from({ length: cantidad }, trabajador));
  return resultados;
}
