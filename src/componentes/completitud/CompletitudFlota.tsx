"use client";

import { useCallback, useId, useMemo, useState } from "react";
import { SelectorPeriodo } from "@/componentes/dispositivo/SelectorPeriodo";
import { FalloConsultaVista, tituloFallo } from "@/componentes/panel/FalloConsultaVista";
import { MensajeEstado } from "@/componentes/panel/MensajeEstado";
import { EtiquetaTipoDispositivo } from "@/componentes/servidores/EtiquetaTipoDispositivo";
import { IdentificadorDispositivo } from "@/componentes/servidores/IdentificadorDispositivo";
import { InsigniaEstado } from "@/componentes/servidores/InsigniaEstado";
import { useConsultaBajoDemanda } from "@/hooks/useConsultaBajoDemanda";
import type { FalloReal } from "@/hooks/estadoFuente";
import { obtenerCompletitud } from "@/servicios/apiHistorico";
import { obtenerServidores } from "@/servicios/apiServidores";
import type { ResultadoConsulta } from "@/servicios/consultaApi";
import type { RespuestaCompletitud } from "@/tipos/historico";
import {
  consultarConLimite,
  ETIQUETAS_CORTAS_LIMITACION,
  formatearCompletitud,
  problemaPeriodoCompletitud,
  TEXTOS_LIMITACION,
} from "@/utilidades/completitud";
import { formatearHora } from "@/utilidades/formato";
import type { PeriodoAplicado } from "@/utilidades/periodos";
import { CompletitudDispositivo } from "./CompletitudDispositivo";
import { Conteo, InsigniaEvaluacion } from "./DetalleCompletitud";

/** Consultas de completitud simultáneas como máximo: evita una ráfaga de 11 a la vez. */
const CONSULTAS_SIMULTANEAS = 4;

interface FilaCompletitud {
  readonly daemonId: string;
  readonly resultado: ResultadoConsulta<RespuestaCompletitud>;
}

const TODOS = "";

const CAMPO =
  "rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:[color-scheme:dark]";

/**
 * Completitud del monitoreo (EA3-D4): todos los dispositivos o uno, en un período de hasta
 * 31 días. Una consulta por dispositivo (como máximo 4 a la vez), solo al abrir la vista o al
 * cambiar el período o la selección; no hay polling. La conectividad actual se muestra aparte,
 * con la hora de la API, porque no es lo mismo que la completitud del período.
 */
export function CompletitudFlota({ periodoInicial }: { periodoInicial: PeriodoAplicado }) {
  const [periodo, setPeriodo] = useState(periodoInicial);
  const [seleccion, setSeleccion] = useState(TODOS);
  const idSeleccion = useId();

  const consultarInventario = useCallback((senal: AbortSignal) => obtenerServidores(senal), []);
  const { estado: inventario, reintentar: reintentarInventario } = useConsultaBajoDemanda("inventario", consultarInventario);
  // `datos` conserva su referencia entre renders (el objeto de estado no): evita recrear `consultar`.
  const datosInventario = inventario.tipo === "exito" ? inventario.datos : null;
  const servidores = useMemo(() => datosInventario?.servers ?? [], [datosInventario]);
  const ids = useMemo(() => servidores.map((s) => s.daemonId), [servidores]);

  const problema = problemaPeriodoCompletitud(periodo.from, periodo.to);
  const consultar = useCallback(
    async (senal: AbortSignal): Promise<ResultadoConsulta<FilaCompletitud[]>> => {
      const filas = await consultarConLimite(
        ids,
        CONSULTAS_SIMULTANEAS,
        async (daemonId, s) => ({ daemonId, resultado: await obtenerCompletitud(daemonId, { from: periodo.from, to: periodo.to }, s) }),
        senal,
      );
      return senal.aborted ? { exito: false, fallo: { tipo: "cancelada" } } : { exito: true, respuesta: filas };
    },
    [ids, periodo.from, periodo.to],
  );
  const claveFlota =
    seleccion === TODOS && problema === null && inventario.tipo === "exito" ? `${periodo.from}|${periodo.to}|${ids.join(",")}` : null;
  const { estado, reintentar } = useConsultaBajoDemanda(claveFlota, consultar);
  const filas = estado.tipo === "exito" ? estado.datos : estado.tipo === "cargando" ? estado.anterior : null;
  const cargando = estado.tipo === "cargando";

  return (
    <section id="completitud" aria-labelledby="titulo-completitud" className="flex scroll-mt-4 flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="titulo-completitud" className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            Completitud del monitoreo
          </h2>
          <p className="max-w-3xl text-sm text-slate-600 dark:text-slate-400">
            Compara los reportes que llegaron con los que se esperaban según el intervalo que declaró cada Daemon. La
            calcula la API; el dashboard no la recalcula. Es distinta de la conectividad actual: un dispositivo puede estar
            online ahora y haber tenido faltantes en el período, o al revés.
          </p>
        </div>
        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          Período fijo · no se actualiza solo
        </span>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label htmlFor={idSeleccion} className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
          Dispositivos
          <select id={idSeleccion} value={seleccion} onChange={(e) => setSeleccion(e.target.value)} className={`${CAMPO} min-w-72`}>
            <option value={TODOS}>Todos los dispositivos (resumen)</option>
            {ids.map((id) => (
              <option key={id} value={id}>
                {id} (detalle)
              </option>
            ))}
          </select>
        </label>
      </div>
      <SelectorPeriodo periodo={periodo} alAplicar={setPeriodo} conIntervalo={false} nombre="periodo-completitud" />

      {inventario.tipo === "error" && (
        <FalloConsultaVista fallo={inventario.fallo} alReintentar={reintentarInventario} nombre="lista de dispositivos" />
      )}

      {seleccion !== TODOS ? (
        <CompletitudDispositivo daemonId={seleccion} from={periodo.from} to={periodo.to} titulo={`Detalle de ${seleccion}`} />
      ) : problema !== null ? (
        <MensajeEstado tipo="vacio" titulo="Período no admitido para la completitud" compacto>
          {problema}
        </MensajeEstado>
      ) : (
        <>
          {estado.tipo === "error" && <FalloConsultaVista fallo={estado.fallo} alReintentar={reintentar} nombre="completitud" />}
          {filas === null && (cargando || inventario.tipo === "cargando") && (
            <MensajeEstado tipo="cargando" titulo="Consultando completitud…" compacto>
              Una consulta por dispositivo, como máximo {CONSULTAS_SIMULTANEAS} a la vez.
            </MensajeEstado>
          )}
          {inventario.tipo === "exito" && servidores.length === 0 && (
            <MensajeEstado tipo="vacio" titulo="Sin dispositivos registrados" compacto>
              La API no tiene dispositivos: no hay completitud que mostrar.
            </MensajeEstado>
          )}
          {filas !== null && filas.length > 0 && (
            <div aria-busy={cargando} className={`flex flex-col gap-2 transition-opacity ${cargando ? "opacity-60" : ""}`}>
              <TablaCompletitud
                filas={filas}
                servidores={servidores}
                horaInventario={inventario.tipo === "exito" ? inventario.datos.generatedAt : null}
                alVerDetalle={setSeleccion}
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                «—» indica un valor que la API no pudo evaluar (nunca 0). Los conteos son inferidos del intervalo
                declarado, salvo «Recibidas», que es una medición. Elige un dispositivo para ver sus períodos sin reportes,
                limitaciones y retención.
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function TablaCompletitud({
  filas,
  servidores,
  horaInventario,
  alVerDetalle,
}: {
  filas: readonly FilaCompletitud[];
  servidores: readonly { daemonId: string; status: "online" | "offline" }[];
  horaInventario: string | null;
  alVerDetalle: (daemonId: string) => void;
}) {
  const estadoActual = new Map(servidores.map((s) => [s.daemonId, s.status]));
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Completitud del monitoreo por dispositivo en el período aplicado</caption>
        <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">Dispositivo</th>
            <th scope="col" className="px-3 py-2 font-medium">Evaluación</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Completitud</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Recibidas</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Esperadas</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Faltantes</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Períodos sin reportes</th>
            <th scope="col" className="px-3 py-2 font-medium">
              Conectividad ahora
              {horaInventario !== null && (
                <span className="block font-normal">
                  API, <time dateTime={horaInventario}>{formatearHora(horaInventario)}</time>
                </span>
              )}
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              <span className="sr-only">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {filas.map(({ daemonId, resultado }) => {
            const estado = estadoActual.get(daemonId);
            return (
              <tr key={daemonId} className="align-top text-slate-700 dark:text-slate-300">
                <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-normal">
                  <div className="flex flex-col items-start gap-1">
                    <IdentificadorDispositivo daemonId={daemonId} enlace />
                    <EtiquetaTipoDispositivo daemonId={daemonId} />
                  </div>
                </th>
                {resultado.exito ? (
                  <CeldasCompletitud respuesta={resultado.respuesta} />
                ) : (
                  <td colSpan={6} className="px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
                    <span className="font-semibold">{tituloFallo(resultado.fallo as FalloReal)}.</span>{" "}
                    {"mensaje" in resultado.fallo ? resultado.fallo.mensaje : ""}
                  </td>
                )}
                <td className="px-3 py-2">{estado === undefined ? "—" : <InsigniaEstado estado={estado} />}</td>
                <td className="px-3 py-2 text-right">
                  <button
                    type="button"
                    onClick={() => alVerDetalle(daemonId)}
                    className="whitespace-nowrap rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Ver detalle<span className="sr-only"> de completitud de {daemonId}</span>
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CeldasCompletitud({ respuesta }: { respuesta: RespuestaCompletitud }) {
  const porcentaje = formatearCompletitud(respuesta.completenessPct);
  return (
    <>
      <td className="px-3 py-2">
        <InsigniaEvaluacion evaluacion={respuesta.evaluation} />
        {respuesta.limitations.length > 0 && (
          <ul className="mt-1 text-[0.6875rem] text-slate-500 dark:text-slate-400">
            {respuesta.limitations.map((limitacion) => (
              <li key={limitacion} title={`${TEXTOS_LIMITACION[limitacion]} (${limitacion})`} className="whitespace-nowrap">
                {ETIQUETAS_CORTAS_LIMITACION[limitacion]}
              </li>
            ))}
          </ul>
        )}
      </td>
      <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-50">
        {porcentaje ?? (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr-only">sin porcentaje</span>
          </>
        )}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">
        <Conteo valor={respuesta.availableSamples} />
      </td>
      <td className="px-3 py-2 text-right tabular-nums">
        <Conteo valor={respuesta.expectedSamples} />
      </td>
      <td className="px-3 py-2 text-right tabular-nums">
        <Conteo valor={respuesta.missingSamples} />
        {respuesta.estimated && <span className="block text-[0.6875rem] text-slate-500 dark:text-slate-400">estimadas</span>}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">
        {respuesta.evaluated === null ? (
          <Conteo valor={null} />
        ) : (
          <>
            {respuesta.gapCount.toLocaleString("es-CL")}
            {respuesta.gapsTruncated && <span className="block text-[0.6875rem] text-slate-500 dark:text-slate-400">lista truncada</span>}
          </>
        )}
      </td>
    </>
  );
}
