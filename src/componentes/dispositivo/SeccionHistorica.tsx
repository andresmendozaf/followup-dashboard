"use client";

import { useCallback, useState } from "react";
import { CompletitudDispositivo } from "@/componentes/completitud/CompletitudDispositivo";
import { FalloConsultaVista } from "@/componentes/panel/FalloConsultaVista";
import { MensajeEstado } from "@/componentes/panel/MensajeEstado";
import { useConsultaBajoDemanda } from "@/hooks/useConsultaBajoDemanda";
import { obtenerEstadisticas } from "@/servicios/apiHistorico";
import { clavePeriodo, type PeriodoAplicado } from "@/utilidades/periodos";
import { AvisoDisponibilidad } from "./AvisoDisponibilidad";
import { GraficoMetrica } from "./GraficoMetrica";
import { HistorialReportes } from "./HistorialReportes";
import { nombreIntervalo, SelectorPeriodo } from "./SelectorPeriodo";
import { TablaEstadisticas } from "./TablaEstadisticas";

const METRICAS = [
  { metrica: "cpu", titulo: "CPU" },
  { metrica: "memory", titulo: "RAM" },
  { metrica: "disk", titulo: "Disco" },
] as const;

/**
 * Histórico de un dispositivo en un período elegido (EA3-D2): estadísticas por intervalos de la
 * API (gráficos y tabla) y registros paginados. Se consulta al elegir el período; no hay polling.
 * Las estadísticas se muestran tal como las calcula la API, sin agregados propios.
 */
export function SeccionHistorica({ daemonId, periodoInicial }: { daemonId: string; periodoInicial: PeriodoAplicado }) {
  const [periodo, setPeriodo] = useState(periodoInicial);
  const consultar = useCallback(
    (senal: AbortSignal) =>
      obtenerEstadisticas(daemonId, { from: periodo.from, to: periodo.to, bucket: periodo.intervalo }, senal),
    [daemonId, periodo.from, periodo.to, periodo.intervalo],
  );
  const { estado, reintentar } = useConsultaBajoDemanda(`${daemonId}|${clavePeriodo(periodo)}`, consultar);
  const datos = estado.tipo === "exito" ? estado.datos : estado.tipo === "inactiva" ? null : estado.anterior;
  const cargando = estado.tipo === "cargando";
  const dispositivoInexistente = estado.tipo === "error" && estado.fallo.tipo === "no-encontrado";
  const sinMuestras = datos !== null && datos.buckets.every((intervalo) => intervalo.count === 0);

  return (
    <section aria-labelledby="titulo-historico" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="titulo-historico" className="text-lg font-semibold text-slate-900 dark:text-slate-50">
          Histórico
        </h2>
        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          Período fijo · no se actualiza solo
        </span>
      </div>

      <SelectorPeriodo periodo={periodo} alAplicar={setPeriodo} />

      <section aria-labelledby="titulo-estadisticas" className="flex flex-col gap-3">
        <div>
          <h3 id="titulo-estadisticas" className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Estadísticas por intervalo
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Promedio, mínimo y máximo de cada intervalo calculados por la API. Los cortes en las líneas son intervalos
            sin muestras: no se dibujan como 0. Valores simulados por followup-daemon.
          </p>
        </div>

        {estado.tipo === "error" && <FalloConsultaVista fallo={estado.fallo} alReintentar={reintentar} nombre="estadísticas" />}

        {datos === null && cargando && (
          <MensajeEstado tipo="cargando" titulo="Consultando estadísticas…" compacto>
            Pidiendo los intervalos del período a la API.
          </MensajeEstado>
        )}

        {datos !== null && estado.tipo !== "error" && (
          <div aria-busy={cargando} className={`flex flex-col gap-3 transition-opacity ${cargando ? "opacity-60" : ""}`}>
            <AvisoDisponibilidad disponibilidad={datos.availability} />
            {sinMuestras ? (
              <MensajeEstado tipo="vacio" titulo="Sin muestras en el período" compacto>
                Ningún intervalo tiene muestras. Elige otro período.
              </MensajeEstado>
            ) : (
              <>
                <div className="grid gap-3">
                  {METRICAS.map(({ metrica, titulo }) => (
                    <GraficoMetrica
                      key={metrica}
                      titulo={titulo}
                      metrica={metrica}
                      intervalos={datos.buckets}
                      desde={datos.from}
                      hasta={datos.to}
                      nombreIntervalo={nombreIntervalo(datos.bucket)}
                    />
                  ))}
                </div>
                <TablaEstadisticas intervalos={datos.buckets} />
              </>
            )}
          </div>
        )}
      </section>

      {!dispositivoInexistente && <CompletitudDispositivo daemonId={daemonId} from={periodo.from} to={periodo.to} />}

      {!dispositivoInexistente && <HistorialReportes key={`${daemonId}|${periodo.from}|${periodo.to}`} daemonId={daemonId} periodo={periodo} />}
    </section>
  );
}
