/**
 * Contrato de GET /api/v1/health (followup-api, EA3-A5). Siempre público y sin parámetros.
 * 200 { "status": "ok" } si la API y su almacenamiento responden; 503 con el cuerpo de error
 * habitual si el almacenamiento no está disponible. No informa versiones ni configuración.
 * Fuente: followup-api/src/health/health.controller.ts (HealthDto).
 */
export interface RespuestaSalud {
  readonly status: "ok";
}
