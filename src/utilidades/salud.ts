import type { EstadoFuente } from "@/hooks/estadoFuente";
import type { ResultadoConsulta } from "@/servicios/consultaApi";
import type { RespuestaSalud } from "@/tipos/salud";

/**
 * Salud operativa (EA3-D4). GET /api/v1/health solo informa si la API responde y si su
 * almacenamiento contesta (200 { status: "ok" } o 503). El dashboard no deduce nada más:
 * ni el estado de PostgreSQL por dentro, ni el del Daemon, ni el de los dispositivos.
 * Solo hay importaciones de tipos: las pruebas con node:test cargan este archivo directamente.
 */

/**
 * Cada cuánto se comprueba la salud mientras la vista está abierta. 30 s: es el intervalo de
 * reporte del Daemon, así que comprobar más a menudo no aporta información operativa nueva, y la
 * vista sigue detectando una caída en menos de un intervalo. Se pausa con la pestaña oculta.
 */
export const INTERVALO_SALUD_MS = 30_000;

/** Cuántas comprobaciones de la sesión se muestran (solo en memoria; se pierden al recargar). */
export const MAXIMO_REGISTRO_SALUD = 10;

/**
 * - comprobando: aún no termina la primera comprobación.
 * - operativa: 200 { status: "ok" }.
 * - problema-informado: la API respondió y avisó que su almacenamiento no está disponible (503).
 * - respuesta-inesperada: la API respondió, pero con otro código o un cuerpo fuera del contrato.
 * - inaccesible: no hubo respuesta (red, CORS o tiempo agotado). No se sabe nada de la API.
 * - configuracion: el dashboard no tiene una URL válida de la API; no se consultó.
 */
export type TipoDiagnosticoSalud =
  | "comprobando"
  | "operativa"
  | "problema-informado"
  | "respuesta-inesperada"
  | "inaccesible"
  | "configuracion";

export interface DiagnosticoSalud {
  readonly tipo: TipoDiagnosticoSalud;
  /** ¿Respondió la API en la última comprobación? null mientras no se sabe. */
  readonly apiAccesible: boolean | null;
  readonly titulo: string;
  readonly descripcion: string;
  /** Mensaje técnico de la última comprobación fallida, tal como lo clasificó consultarApi. */
  readonly detalle: string | null;
}

export function diagnosticarSalud(estado: EstadoFuente<RespuestaSalud>): DiagnosticoSalud {
  const fallo = estado.fallo;
  if (fallo === null) {
    if (estado.ultimaConsultaExitosa === null) {
      return {
        tipo: "comprobando",
        apiAccesible: null,
        titulo: "Comprobando…",
        descripcion: "Esperando la primera respuesta de GET /api/v1/health.",
        detalle: null,
      };
    }
    return {
      tipo: "operativa",
      apiAccesible: true,
      titulo: "API operativa",
      descripcion: "La API respondió y su almacenamiento contestó la comprobación (status «ok»).",
      detalle: null,
    };
  }
  switch (fallo.tipo) {
    case "almacenamiento-no-disponible":
      return {
        tipo: "problema-informado",
        apiAccesible: true,
        titulo: "La API informa un problema",
        descripcion:
          "La API responde, pero informa que su almacenamiento no está disponible (HTTP 503). Las consultas de datos fallarán hasta que se recupere.",
        detalle: fallo.mensaje,
      };
    case "red":
    case "tiempo-agotado":
      return {
        tipo: "inaccesible",
        apiAccesible: false,
        titulo: "API inaccesible",
        descripcion:
          "El navegador no obtuvo respuesta de la API: puede estar detenida, sin red o rechazando el origen (CORS). No se sabe nada de su estado interno.",
        detalle: fallo.mensaje,
      };
    case "configuracion":
      return {
        tipo: "configuracion",
        apiAccesible: null,
        titulo: "Configuración del dashboard",
        descripcion: "El dashboard no tiene una URL válida de la API, así que no pudo comprobarla.",
        detalle: fallo.mensaje,
      };
    default:
      return {
        tipo: "respuesta-inesperada",
        apiAccesible: true,
        titulo: "Respuesta inesperada",
        descripcion: "La API respondió, pero no como indica el contrato de /health.",
        detalle: fallo.mensaje,
      };
  }
}

/** Una comprobación de esta sesión del navegador. */
export interface ComprobacionSalud {
  readonly instante: string;
  readonly tipo: Exclude<TipoDiagnosticoSalud, "comprobando">;
}

/** Tipo de diagnóstico de un único resultado (sin considerar el historial). */
export function tipoResultadoSalud(resultado: ResultadoConsulta<RespuestaSalud>): ComprobacionSalud["tipo"] | null {
  if (resultado.exito) return "operativa";
  switch (resultado.fallo.tipo) {
    case "cancelada":
      return null;
    case "almacenamiento-no-disponible":
      return "problema-informado";
    case "red":
    case "tiempo-agotado":
      return "inaccesible";
    case "configuracion":
      return "configuracion";
    default:
      return "respuesta-inesperada";
  }
}

/** Agrega una comprobación al principio y conserva como máximo `maximo`. Una cancelada no cuenta. */
export function registrarComprobacion(
  registro: readonly ComprobacionSalud[],
  resultado: ResultadoConsulta<RespuestaSalud>,
  instante: string,
  maximo: number = MAXIMO_REGISTRO_SALUD,
): readonly ComprobacionSalud[] {
  const tipo = tipoResultadoSalud(resultado);
  if (tipo === null) return registro;
  return [{ instante, tipo }, ...registro].slice(0, maximo);
}

export const ETIQUETAS_COMPROBACION: Readonly<Record<ComprobacionSalud["tipo"], string>> = {
  operativa: "Operativa",
  "problema-informado": "Problema informado (503)",
  "respuesta-inesperada": "Respuesta inesperada",
  inaccesible: "Inaccesible",
  configuracion: "Sin configuración",
};
