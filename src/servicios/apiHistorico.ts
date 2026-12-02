import { leerConfiguracionApi, type ConfiguracionApi } from "../configuracion/entorno.ts";
import type {
  FiltrosCompletitud,
  FiltrosEstadisticas,
  FiltrosHistorialReportes,
  RespuestaCompletitud,
  RespuestaEstadisticas,
  RespuestaHistorialReportes,
} from "@/tipos/historico";
import type { RespuestaSalud } from "@/tipos/salud";
import { type ClienteHttp, consultarApi, type ResultadoConsulta, type ValidadorRespuesta } from "./consultaApi.ts";
import {
  construirRutaCompletitud,
  construirRutaEstadisticas,
  construirRutaHistorialReportes,
  type ResultadoRuta,
} from "./consultasHistorico.ts";
import {
  validarRespuestaCompletitud,
  validarRespuestaEstadisticas,
  validarRespuestaHistorialReportes,
  validarRespuestaSalud,
} from "./validarRespuestaHistorico.ts";

// Servicios de lectura de EA3 (histórico, estadísticas, completitud y salud). Reutilizan
// consultarApi: tiempo máximo, cancelación, clasificación de fallos y validación. Nunca lanzan
// excepciones. No los ejecuta ninguna pantalla todavía (D2–D4 decidirán cuándo): no hay polling.

/** Opcionales para pruebas o usos especiales; por defecto, la configuración y el fetch del entorno. */
export interface OpcionesServicio {
  readonly configuracion?: ConfiguracionApi;
  readonly clienteHttp?: ClienteHttp;
  readonly tiempoMaximoMs?: number;
}

function mensajeDispositivoInexistente(daemonId: string): string {
  return `El dispositivo ${daemonId} no existe en la API: nunca envió un reporte aceptado.`;
}

async function consultarRecurso<Respuesta>(
  ruta: ResultadoRuta,
  senal: AbortSignal,
  validar: ValidadorRespuesta<Respuesta>,
  opciones: OpcionesServicio,
  recursoNoEncontrado?: string,
): Promise<ResultadoConsulta<Respuesta>> {
  if (!ruta.valida) {
    return { exito: false, fallo: { tipo: "consulta-invalida", mensaje: `Parámetros inválidos (${ruta.problema}).` } };
  }
  return consultarApi({
    configuracion: opciones.configuracion ?? leerConfiguracionApi(),
    ruta: ruta.ruta,
    senal,
    validar,
    clienteHttp: opciones.clienteHttp,
    tiempoMaximoMs: opciones.tiempoMaximoMs,
    recursoNoEncontrado,
  });
}

/**
 * GET /api/v1/servers/{daemonId}/reports: una página del histórico (más reciente primero).
 * Para la siguiente: filtrosPaginaSiguienteHistorial(filtros, respuesta.nextCursor).
 * 404 → { tipo: "no-encontrado" } (el dispositivo nunca reportó). Un dispositivo registrado sin
 * muestras en el rango responde 200 con `reports: []`.
 */
export function obtenerHistorialReportes(
  daemonId: string,
  filtros: FiltrosHistorialReportes,
  senal: AbortSignal,
  opciones: OpcionesServicio = {},
): Promise<ResultadoConsulta<RespuestaHistorialReportes>> {
  return consultarRecurso(
    construirRutaHistorialReportes(daemonId, filtros),
    senal,
    validarRespuestaHistorialReportes,
    opciones,
    mensajeDispositivoInexistente(daemonId),
  );
}

/** GET /api/v1/servers/{daemonId}/statistics: serie densa por intervalos alineados en UTC. */
export function obtenerEstadisticas(
  daemonId: string,
  filtros: FiltrosEstadisticas,
  senal: AbortSignal,
  opciones: OpcionesServicio = {},
): Promise<ResultadoConsulta<RespuestaEstadisticas>> {
  return consultarRecurso(
    construirRutaEstadisticas(daemonId, filtros),
    senal,
    validarRespuestaEstadisticas,
    opciones,
    mensajeDispositivoInexistente(daemonId),
  );
}

/** GET /api/v1/servers/{daemonId}/completeness: completitud calculada por la API (no se recalcula). */
export function obtenerCompletitud(
  daemonId: string,
  filtros: FiltrosCompletitud,
  senal: AbortSignal,
  opciones: OpcionesServicio = {},
): Promise<ResultadoConsulta<RespuestaCompletitud>> {
  return consultarRecurso(
    construirRutaCompletitud(daemonId, filtros),
    senal,
    validarRespuestaCompletitud,
    opciones,
    mensajeDispositivoInexistente(daemonId),
  );
}

/**
 * GET /api/v1/health: siempre público. 200 { status: "ok" }; 503 → { tipo:
 * "almacenamiento-no-disponible" } con la clasificación de siempre.
 */
export function obtenerSalud(senal: AbortSignal, opciones: OpcionesServicio = {}): Promise<ResultadoConsulta<RespuestaSalud>> {
  return consultarRecurso({ valida: true, ruta: "/api/v1/health" }, senal, validarRespuestaSalud, opciones);
}
