/**
 * Umbral a partir del cual la API registra un aviso de desfase de reloj.
 * Copia de CLOCK_SKEW_WARNING_MS en followup-api/src/reports/reports.service.ts
 * (la API no lo expone en el contrato HTTP; si cambia allí, debe cambiarse aquí).
 */
export const UMBRAL_AVISO_DESFASE_RELOJ_MS = 5 * 60_000;

export type SentidoDesfase = "atrasado" | "adelantado";

/**
 * Interpreta latestReport.clockSkewMs (receivedAt − sentAt: desfase de reloj más latencia de red).
 * Devuelve null si no supera el umbral; es información sobre el reloj del Daemon,
 * no un problema del equipo ni de su comunicación.
 *
 * - Positivo: la API recibió el reporte "más tarde" de lo que dice el Daemon → reloj del Daemon atrasado.
 * - Negativo: el Daemon declara un envío posterior a la recepción → reloj del Daemon adelantado.
 */
export function interpretarDesfaseReloj(clockSkewMs: number): SentidoDesfase | null {
  // Misma comparación que la API: Math.abs(clockSkewMs) > CLOCK_SKEW_WARNING_MS.
  if (Math.abs(clockSkewMs) <= UMBRAL_AVISO_DESFASE_RELOJ_MS) {
    return null;
  }
  return clockSkewMs > 0 ? "atrasado" : "adelantado";
}
