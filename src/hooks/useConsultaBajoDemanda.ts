import { useCallback, useEffect, useRef, useState } from "react";
import type { ResultadoConsulta } from "@/servicios/consultaApi";
import { crearConsultaUnica, type ConsultaUnica } from "./consultaUnica";
import type { FalloReal } from "./estadoFuente";

/** Estado visible de una consulta bajo demanda (histórico, estadísticas, centro de alertas). */
export type EstadoConsulta<Datos> =
  | { readonly tipo: "inactiva" }
  /** Consultando. `anterior`: últimos datos válidos, para mantener el marco mientras recarga. */
  | { readonly tipo: "cargando"; readonly anterior: Datos | null }
  | { readonly tipo: "exito"; readonly datos: Datos }
  | { readonly tipo: "error"; readonly fallo: FalloReal; readonly anterior: Datos | null };

interface Interno<Datos> {
  /** Clave (con el número de intento) de la consulta cuyo resultado se guardó. */
  readonly clave: string | null;
  readonly resultado: ResultadoConsulta<Datos> | null;
  readonly ultimoExito: Datos | null;
}

/**
 * Ejecuta `consultar` cada vez que cambia `clave` (null: no consulta). Gana la última consulta:
 * las anteriores se cancelan y sus resultados tardíos se descartan (consultaUnica). Sin
 * temporizadores ni polling. `consultar` debe estar memorizado (useCallback) con las mismas
 * dependencias que determinan la clave.
 */
export function useConsultaBajoDemanda<Datos>(
  clave: string | null,
  consultar: (senal: AbortSignal) => Promise<ResultadoConsulta<Datos>>,
): { readonly estado: EstadoConsulta<Datos>; readonly reintentar: () => void } {
  const [intento, setIntento] = useState(0);
  const [interno, setInterno] = useState<Interno<Datos>>({ clave: null, resultado: null, ultimoExito: null });
  const consulta = useRef<ConsultaUnica<ResultadoConsulta<Datos>> | null>(null);
  const claveEfectiva = clave === null ? null : `${clave}#${intento}`;

  useEffect(() => {
    consulta.current ??= crearConsultaUnica();
    const actual = consulta.current;
    if (claveEfectiva === null) {
      actual.cancelar();
      return;
    }
    actual.ejecutar(consultar, (resultado) => {
      if (!resultado.exito && resultado.fallo.tipo === "cancelada") return;
      setInterno((anterior) => ({
        clave: claveEfectiva,
        resultado,
        ultimoExito: resultado.exito ? resultado.respuesta : anterior.ultimoExito,
      }));
    });
    return () => actual.cancelar();
  }, [claveEfectiva, consultar]);

  const reintentar = useCallback(() => setIntento((n) => n + 1), []);

  let estado: EstadoConsulta<Datos>;
  if (claveEfectiva === null) {
    estado = { tipo: "inactiva" };
  } else if (interno.clave !== claveEfectiva || interno.resultado === null) {
    estado = { tipo: "cargando", anterior: interno.ultimoExito };
  } else if (interno.resultado.exito) {
    estado = { tipo: "exito", datos: interno.resultado.respuesta };
  } else {
    estado = { tipo: "error", fallo: interno.resultado.fallo as FalloReal, anterior: interno.ultimoExito };
  }
  return { estado, reintentar };
}
