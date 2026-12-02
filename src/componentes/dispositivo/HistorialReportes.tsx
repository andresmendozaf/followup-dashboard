"use client";

import { useCallback, useId, useState } from "react";
import { FalloConsultaVista } from "@/componentes/panel/FalloConsultaVista";
import { MensajeEstado } from "@/componentes/panel/MensajeEstado";
import { Paginador } from "@/componentes/panel/Paginador";
import { useConsultaBajoDemanda } from "@/hooks/useConsultaBajoDemanda";
import { obtenerHistorialReportes } from "@/servicios/apiHistorico";
import { formatearFechaHora, formatearPorcentaje } from "@/utilidades/formato";
import {
  avanzar,
  cursorActual,
  hayAnterior,
  numeroPagina,
  PAGINACION_INICIAL,
  retroceder,
  reiniciar,
} from "@/utilidades/paginacionCursor";
import type { PeriodoAplicado } from "@/utilidades/periodos";

const TAMANOS = [25, 50, 100] as const;
const CABECERA = "px-3 py-2 text-left text-xs font-medium text-slate-500 dark:text-slate-400";
const CELDA = "px-3 py-1.5 text-sm tabular-nums text-slate-700 dark:text-slate-300";

/**
 * Registros históricos de un dispositivo en el período (EA3-D2), del más reciente al más
 * antiguo, paginados con el cursor opaco de la API. Debe montarse con `key` del período: al
 * cambiarlo, la paginación vuelve a la primera página. Sin polling.
 */
export function HistorialReportes({ daemonId, periodo }: { daemonId: string; periodo: PeriodoAplicado }) {
  const [paginacion, setPaginacion] = useState(PAGINACION_INICIAL);
  const [limite, setLimite] = useState<number>(50);
  const idTamano = useId();
  const cursor = cursorActual(paginacion);

  const consultar = useCallback(
    (senal: AbortSignal) =>
      obtenerHistorialReportes(daemonId, { from: periodo.from, to: periodo.to, limit: limite, before: cursor }, senal),
    [daemonId, periodo.from, periodo.to, limite, cursor],
  );
  const { estado, reintentar } = useConsultaBajoDemanda(
    `${daemonId}|${periodo.from}|${periodo.to}|${limite}|${cursor ?? "primera"}`,
    consultar,
  );

  const datos = estado.tipo === "exito" ? estado.datos : estado.tipo === "inactiva" ? null : estado.anterior;
  const cargando = estado.tipo === "cargando";

  return (
    <section aria-labelledby="titulo-registros" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 id="titulo-registros" className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Registros del período
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cada muestra recibida, de la más reciente a la más antigua. Las páginas se piden a la API con su cursor.
          </p>
        </div>
        <label htmlFor={idTamano} className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
          Registros por página
          <select
            id={idTamano}
            value={limite}
            onChange={(evento) => {
              setLimite(Number(evento.target.value));
              setPaginacion(reiniciar());
            }}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {TAMANOS.map((tamano) => (
              <option key={tamano} value={tamano}>
                {tamano}
              </option>
            ))}
          </select>
        </label>
      </div>

      {estado.tipo === "error" && <FalloConsultaVista fallo={estado.fallo} alReintentar={reintentar} nombre="registros históricos" />}

      {datos === null && cargando && (
        <MensajeEstado tipo="cargando" titulo="Consultando registros…" compacto>
          Pidiendo la página a la API.
        </MensajeEstado>
      )}

      {datos !== null && estado.tipo !== "error" && datos.reports.length === 0 && (
        <MensajeEstado tipo="vacio" titulo="Sin registros en el período" compacto>
          La API no tiene muestras de este dispositivo entre esas fechas.
        </MensajeEstado>
      )}

      {datos !== null && estado.tipo !== "error" && datos.reports.length > 0 && (
        <div aria-busy={cargando} className={`flex flex-col gap-3 transition-opacity ${cargando ? "opacity-60" : ""}`}>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full border-collapse">
              <caption className="sr-only">
                Registros históricos de {daemonId}, página {numeroPagina(paginacion)}: instante de la muestra, recepción y
                porcentajes de CPU, RAM y disco (valores simulados).
              </caption>
              <thead className="bg-slate-50 dark:bg-slate-900/60">
                <tr>
                  <th scope="col" className={CABECERA}>Muestra (reloj del Daemon)</th>
                  <th scope="col" className={CABECERA}>Recepción (reloj de la API)</th>
                  <th scope="col" className={CABECERA}>CPU</th>
                  <th scope="col" className={CABECERA}>RAM</th>
                  <th scope="col" className={CABECERA}>Disco</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {datos.reports.map((reporte) => (
                  <tr key={reporte.resources.timestamp}>
                    <th scope="row" className={`${CELDA} text-left font-normal`}>
                      <time dateTime={reporte.resources.timestamp}>{formatearFechaHora(reporte.resources.timestamp)}</time>
                    </th>
                    <td className={CELDA}>
                      <time dateTime={reporte.receivedAt}>{formatearFechaHora(reporte.receivedAt)}</time>
                    </td>
                    <td className={CELDA}>{formatearPorcentaje(reporte.resources.cpuUsagePercent)}</td>
                    <td className={CELDA}>{formatearPorcentaje(reporte.resources.memoryUsagePercent)}</td>
                    <td className={CELDA}>{formatearPorcentaje(reporte.resources.diskUsagePercent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Paginador
            numero={numeroPagina(paginacion)}
            hayAnterior={hayAnterior(paginacion)}
            haySiguiente={datos.nextCursor !== null}
            alAnterior={() => setPaginacion(retroceder)}
            alSiguiente={() => setPaginacion((actual) => avanzar(actual, datos.nextCursor))}
            resumen={`${datos.reports.length} ${datos.reports.length === 1 ? "registro" : "registros"} en esta página`}
            ocupado={cargando}
            etiquetaAnterior="← Más recientes"
            etiquetaSiguiente="Más antiguos →"
          />
        </div>
      )}
    </section>
  );
}
