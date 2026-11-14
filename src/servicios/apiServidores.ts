import { leerConfiguracionApi } from "@/configuracion/entorno";
import type { RespuestaServidores } from "@/tipos/servidores";
import { validarRespuestaServidores } from "./validarRespuestaServidores";

/** Tiempo máximo de espera de una consulta antes de considerarla fallida. */
export const TIEMPO_MAXIMO_CONSULTA_MS = 10_000;

/**
 * Motivo por el que una consulta no entregó datos. `tipo` permite a la interfaz
 * distinguir "no hubo respuesta" (red) de "la API respondió con un error".
 */
export type FalloConsulta =
  | { readonly tipo: "configuracion"; readonly mensaje: string }
  | { readonly tipo: "red"; readonly mensaje: string }
  | { readonly tipo: "tiempo-agotado"; readonly mensaje: string }
  | { readonly tipo: "almacenamiento-no-disponible"; readonly mensaje: string }
  | { readonly tipo: "http"; readonly estadoHttp: number; readonly mensaje: string }
  | { readonly tipo: "respuesta-invalida"; readonly mensaje: string }
  /** La consulta se canceló a propósito (desmontaje o una consulta más nueva); no es un error. */
  | { readonly tipo: "cancelada" };

export type ResultadoConsultaServidores =
  | { readonly exito: true; readonly respuesta: RespuestaServidores }
  | { readonly exito: false; readonly fallo: FalloConsulta };

function esTiempoAgotado(error: unknown): boolean {
  return error instanceof DOMException && error.name === "TimeoutError";
}

function resultadoTiempoAgotado(urlApi: string): ResultadoConsultaServidores {
  return {
    exito: false,
    fallo: {
      tipo: "tiempo-agotado",
      mensaje: `La API no respondió en ${TIEMPO_MAXIMO_CONSULTA_MS / 1000} s (${urlApi}).`,
    },
  };
}

function mensajeHttp(estadoHttp: number): string {
  if (estadoHttp === 404) {
    return "La API respondió 404: la ruta /api/v1/servers no existe en esa dirección. Revisa NEXT_PUBLIC_URL_API.";
  }
  if (estadoHttp >= 500) {
    return `La API respondió con un error interno (HTTP ${estadoHttp}).`;
  }
  return `La API respondió con un estado inesperado (HTTP ${estadoHttp}).`;
}

/**
 * Consulta GET /api/v1/servers. Nunca lanza excepciones: devuelve un resultado
 * con los datos validados o con el motivo del fallo.
 *
 * @param senal permite cancelar la consulta con un AbortController.
 */
export async function obtenerServidores(senal: AbortSignal): Promise<ResultadoConsultaServidores> {
  const configuracion = leerConfiguracionApi();
  if (!configuracion.valida) {
    return { exito: false, fallo: { tipo: "configuracion", mensaje: configuracion.mensaje } };
  }
  const url = `${configuracion.urlApi}/api/v1/servers`;

  // Se cancela si lo pide quien llama o si se supera el tiempo máximo.
  const senalCombinada = AbortSignal.any([senal, AbortSignal.timeout(TIEMPO_MAXIMO_CONSULTA_MS)]);

  let respuestaHttp: Response;
  try {
    respuestaHttp = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: senalCombinada,
    });
  } catch (error) {
    if (senal.aborted) {
      return { exito: false, fallo: { tipo: "cancelada" } };
    }
    if (esTiempoAgotado(error)) {
      return resultadoTiempoAgotado(configuracion.urlApi);
    }
    // El navegador no distingue (por seguridad) entre API detenida, red caída o CORS rechazado.
    return {
      exito: false,
      fallo: {
        tipo: "red",
        mensaje: `No se pudo contactar con followup-api en ${configuracion.urlApi}. Verifica que la API esté en ejecución y que el dashboard se abra desde un origen permitido por CORS (http://localhost:3000).`,
      },
    };
  }

  if (respuestaHttp.status === 503) {
    return {
      exito: false,
      fallo: {
        tipo: "almacenamiento-no-disponible",
        mensaje:
          "La API está en ejecución, pero su almacenamiento (PostgreSQL) no está disponible temporalmente (HTTP 503).",
      },
    };
  }
  if (!respuestaHttp.ok) {
    return {
      exito: false,
      fallo: { tipo: "http", estadoHttp: respuestaHttp.status, mensaje: mensajeHttp(respuestaHttp.status) },
    };
  }

  let cuerpo: unknown;
  try {
    cuerpo = await respuestaHttp.json();
  } catch (error) {
    if (senal.aborted) {
      return { exito: false, fallo: { tipo: "cancelada" } };
    }
    // El tiempo máximo también puede agotarse mientras llega el cuerpo de la respuesta.
    if (esTiempoAgotado(error)) {
      return resultadoTiempoAgotado(configuracion.urlApi);
    }
    return {
      exito: false,
      fallo: { tipo: "respuesta-invalida", mensaje: "La API respondió 200, pero el cuerpo no es JSON válido." },
    };
  }

  const validacion = validarRespuestaServidores(cuerpo);
  if (!validacion.valida) {
    return {
      exito: false,
      fallo: {
        tipo: "respuesta-invalida",
        mensaje: `La respuesta de la API no tiene la estructura esperada (${validacion.problema}).`,
      },
    };
  }
  return { exito: true, respuesta: validacion.respuesta };
}
