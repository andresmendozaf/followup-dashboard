import { useCallback, useEffect, useRef, useState } from "react";
import { obtenerSalud } from "@/servicios/apiHistorico";
import type { ResultadoConsulta } from "@/servicios/consultaApi";
import type { RespuestaSalud } from "@/tipos/salud";
import {
  type ComprobacionSalud,
  diagnosticarSalud,
  type DiagnosticoSalud,
  INTERVALO_SALUD_MS,
  registrarComprobacion,
} from "@/utilidades/salud";
import { crearCicloConsultas, visibilidadDelDocumento, type CicloConsultas } from "./cicloConsultas";
import { aplicarResultadoFuente, ESTADO_FUENTE_INICIAL, type EstadoFuente } from "./estadoFuente";

interface EstadoSalud {
  readonly fuente: EstadoFuente<RespuestaSalud>;
  readonly ultimaComprobacion: string | null;
  readonly registro: readonly ComprobacionSalud[];
  readonly comprobando: boolean;
}

export interface ResultadoUseSalud {
  readonly diagnostico: DiagnosticoSalud;
  readonly ultimaComprobacionExitosa: string | null;
  readonly ultimaComprobacion: string | null;
  readonly registro: readonly ComprobacionSalud[];
  readonly comprobando: boolean;
  readonly intervaloMs: number;
  /** Comprueba de inmediato; si ya hay una comprobación en curso, no hace nada. */
  readonly comprobarAhora: () => void;
}

/**
 * Salud operativa (EA3-D4): GET /api/v1/health al montar y cada 30 s mientras la vista esté
 * abierta, con el mismo ciclo del panel (nunca dos consultas a la vez, pausa con la pestaña
 * oculta, cancelación al desmontar). Solo la vista de Salud operativa lo usa: las demás páginas
 * ya saben si la API responde por su propio polling.
 */
export function useSalud(): ResultadoUseSalud {
  const [estado, setEstado] = useState<EstadoSalud>({
    fuente: ESTADO_FUENTE_INICIAL,
    ultimaComprobacion: null,
    registro: [],
    comprobando: true,
  });
  const ciclo = useRef<CicloConsultas | null>(null);

  useEffect(() => {
    const nuevoCiclo = crearCicloConsultas<ResultadoConsulta<RespuestaSalud>>({
      intervaloMs: INTERVALO_SALUD_MS,
      consultar: (senal) => {
        setEstado((anterior) => (anterior.comprobando ? anterior : { ...anterior, comprobando: true }));
        return obtenerSalud(senal);
      },
      alObtenerResultado: (resultado) => {
        const ahora = new Date().toISOString();
        setEstado((anterior) => ({
          fuente: aplicarResultadoFuente(anterior.fuente, resultado, ahora),
          ultimaComprobacion: resultado.exito || resultado.fallo.tipo !== "cancelada" ? ahora : anterior.ultimaComprobacion,
          registro: registrarComprobacion(anterior.registro, resultado, ahora),
          comprobando: false,
        }));
      },
      visibilidad: visibilidadDelDocumento(),
    });
    ciclo.current = nuevoCiclo;
    nuevoCiclo.iniciar();
    return () => {
      nuevoCiclo.detener();
      ciclo.current = null;
    };
  }, []);

  const comprobarAhora = useCallback(() => ciclo.current?.consultarAhora(), []);

  return {
    diagnostico: diagnosticarSalud(estado.fuente),
    ultimaComprobacionExitosa: estado.fuente.ultimaConsultaExitosa,
    ultimaComprobacion: estado.ultimaComprobacion,
    registro: estado.registro,
    comprobando: estado.comprobando,
    intervaloMs: INTERVALO_SALUD_MS,
    comprobarAhora,
  };
}
