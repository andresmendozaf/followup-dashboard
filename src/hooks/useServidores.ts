import { useCallback, useEffect, useRef, useState } from "react";
import { leerConfiguracionActualizacion } from "@/configuracion/entorno";
import {
  obtenerServidores,
  type FalloConsulta,
  type ResultadoConsultaServidores,
} from "@/servicios/apiServidores";
import type { EstadoConexionApi } from "@/tipos/conexion";
import type { RespuestaServidores } from "@/tipos/servidores";
import { crearCicloConsultas, visibilidadDelDocumento, type CicloConsultas } from "./cicloConsultas";

/** Se lee una sola vez: NEXT_PUBLIC_* queda fijo al iniciar `next dev` o al compilar. */
const CONFIGURACION_ACTUALIZACION = leerConfiguracionActualizacion();

/** Durante cuánto tiempo se indica "Conexión restablecida" después de recuperarse de un fallo. */
const DURACION_AVISO_RECONEXION_MS = 30_000;

export interface ResultadoUseServidores {
  /** Última respuesta válida recibida; se conserva aunque consultas posteriores fallen. */
  readonly respuesta: RespuestaServidores | null;
  readonly conexion: EstadoConexionApi;
  /** Consulta de inmediato, sin esperar al siguiente ciclo (botón "Reintentar"). */
  readonly consultar: () => void;
  /** Intervalo de actualización automática en uso. */
  readonly intervaloMs: number;
  /** Aviso si la variable de intervalo estaba mal configurada; null si no. */
  readonly advertenciaConfiguracion: string | null;
}

type FalloReal = Exclude<FalloConsulta, { tipo: "cancelada" }>;

interface EstadoInterno {
  readonly respuesta: RespuestaServidores | null;
  /** Hora del navegador en que se recibió la última respuesta válida. */
  readonly ultimaConsultaExitosa: string | null;
  /** Fallo de la última consulta; null si fue exitosa o si aún no termina la primera. */
  readonly fallo: FalloReal | null;
  /** Hora en que una consulta exitosa siguió a un fallo. */
  readonly reconectadaEn: string | null;
}

const ESTADO_INICIAL: EstadoInterno = {
  respuesta: null,
  ultimaConsultaExitosa: null,
  fallo: null,
  reconectadaEn: null,
};

/** Calcula el siguiente estado a partir del anterior y del resultado de una consulta. */
function aplicarResultado(anterior: EstadoInterno, resultado: ResultadoConsultaServidores): EstadoInterno {
  if (resultado.exito) {
    const ahora = new Date().toISOString();
    return {
      respuesta: resultado.respuesta,
      ultimaConsultaExitosa: ahora,
      fallo: null,
      // Si la consulta anterior había fallado, esta es una reconexión.
      reconectadaEn: anterior.fallo !== null ? ahora : anterior.reconectadaEn,
    };
  }
  if (resultado.fallo.tipo === "cancelada") {
    return anterior;
  }
  // Se conserva la respuesta anterior: un fallo de consulta no cambia el estado de los equipos.
  return { ...anterior, fallo: resultado.fallo, reconectadaEn: null };
}

/** Traduce el estado interno al estado de conexión que entiende la interfaz. */
function calcularConexion(estado: EstadoInterno): EstadoConexionApi {
  if (estado.fallo !== null) {
    const sinRespuesta = estado.fallo.tipo === "red" || estado.fallo.tipo === "tiempo-agotado";
    return {
      tipo: sinRespuesta ? "sin-conexion" : "error-consulta",
      mensaje: estado.fallo.mensaje,
      ultimaConsultaExitosa: estado.ultimaConsultaExitosa,
    };
  }
  if (estado.ultimaConsultaExitosa === null) {
    return { tipo: "cargando" };
  }
  const reconexionReciente =
    estado.reconectadaEn !== null &&
    Date.parse(estado.ultimaConsultaExitosa) - Date.parse(estado.reconectadaEn) < DURACION_AVISO_RECONEXION_MS;
  return reconexionReciente && estado.reconectadaEn !== null
    ? { tipo: "conectada", ultimaConsultaExitosa: estado.ultimaConsultaExitosa, reconectadaEn: estado.reconectadaEn }
    : { tipo: "conectada", ultimaConsultaExitosa: estado.ultimaConsultaExitosa };
}

/**
 * Consulta GET /api/v1/servers al montar y luego de forma periódica (A3.6).
 *
 * - El ciclo (cicloConsultas.ts) evita consultas simultáneas, se pausa con la pestaña
 *   oculta y se detiene al desmontar, cancelando la consulta pendiente.
 * - Las actualizaciones periódicas no vuelven a "cargando": la pantalla solo cambia
 *   cuando llega una respuesta o un fallo.
 * - Si una consulta falla, se conserva la última respuesta válida (datos desactualizados)
 *   y el ciclo sigue intentando; al volver la API, la pantalla se recupera sola.
 */
export function useServidores(): ResultadoUseServidores {
  const [estado, setEstado] = useState<EstadoInterno>(ESTADO_INICIAL);
  const ciclo = useRef<CicloConsultas | null>(null);

  useEffect(() => {
    const nuevoCiclo = crearCicloConsultas<ResultadoConsultaServidores>({
      intervaloMs: CONFIGURACION_ACTUALIZACION.intervaloMs,
      consultar: obtenerServidores,
      alObtenerResultado: (resultado) => setEstado((anterior) => aplicarResultado(anterior, resultado)),
      visibilidad: visibilidadDelDocumento(),
    });
    ciclo.current = nuevoCiclo;
    nuevoCiclo.iniciar();
    return () => {
      nuevoCiclo.detener();
      ciclo.current = null;
    };
  }, []);

  const consultar = useCallback(() => {
    ciclo.current?.consultarAhora();
  }, []);

  return {
    respuesta: estado.respuesta,
    conexion: calcularConexion(estado),
    consultar,
    intervaloMs: CONFIGURACION_ACTUALIZACION.intervaloMs,
    advertenciaConfiguracion: CONFIGURACION_ACTUALIZACION.advertencia,
  };
}
