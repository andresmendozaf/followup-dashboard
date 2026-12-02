"use client";

import Link from "next/link";
import { TablaAlertas } from "@/componentes/alertas/TablaAlertas";
import { IndicadorConexionApi } from "@/componentes/panel/IndicadorConexionApi";
import { MensajeEstado } from "@/componentes/panel/MensajeEstado";
import { EtiquetaTipoDispositivo } from "@/componentes/servidores/EtiquetaTipoDispositivo";
import { TarjetaServidor } from "@/componentes/servidores/TarjetaServidor";
import { usePanel } from "@/hooks/usePanel";
import { esConexionFallida } from "@/tipos/conexion";
import { agruparAlertasActivas, alertasDeDispositivo, disponibilidadAlertas } from "@/utilidades/alertas";
import { formatearHora, formatearIntervalo } from "@/utilidades/formato";
import type { PeriodoAplicado } from "@/utilidades/periodos";
import { rutaCentroAlertas, RUTA_INVENTARIO } from "@/utilidades/rutas";
import { SeccionHistorica } from "./SeccionHistorica";

const ENLACE =
  "text-sm font-medium text-sky-700 underline underline-offset-4 hover:text-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:text-sky-300 dark:hover:text-sky-200";

/**
 * Detalle de un dispositivo (EA3-D2). Dos partes claramente separadas:
 * - Estado actual, en vivo: el mismo polling coordinado del panel (inventario y alertas activas,
 *   sin las resueltas), filtrado a este dispositivo.
 * - Histórico, bajo demanda: período elegido, estadísticas y registros paginados.
 */
export function DetalleDispositivo({ daemonId, periodoInicial }: { daemonId: string; periodoInicial: PeriodoAplicado }) {
  const { servidores, alertasActivas, intervaloMs } = usePanel({ incluirResueltas: false });
  const respuesta = servidores.datos;
  const servidor = respuesta?.servers.find((equipo) => equipo.daemonId === daemonId) ?? null;
  const fallidaServidores = esConexionFallida(servidores.conexion);
  const datosAlertas = alertasActivas.datos;
  const disponibilidad = disponibilidadAlertas(datosAlertas !== null, esConexionFallida(alertasActivas.conexion));
  const alertasEquipo =
    datosAlertas === null ? null : alertasDeDispositivo(agruparAlertasActivas(datosAlertas.respuesta.alerts), daemonId);
  const filasAlertas = datosAlertas === null ? [] : datosAlertas.respuesta.alerts.filter((alerta) => alerta.daemonId === daemonId);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <nav aria-label="Ruta de navegación" className="text-sm text-slate-500 dark:text-slate-400">
        <Link href={RUTA_INVENTARIO} className={ENLACE}>
          ← Volver al inventario
        </Link>
      </nav>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Dispositivo</p>
          <h1 className="mt-1 font-mono text-2xl font-semibold [overflow-wrap:anywhere] text-slate-900 dark:text-slate-50">{daemonId}</h1>
          <div className="mt-2">
            <EtiquetaTipoDispositivo daemonId={daemonId} />
          </div>
        </div>
        <IndicadorConexionApi conexion={servidores.conexion} origenDatos="api" intervaloActualizacionMs={intervaloMs} />
      </header>

      <section aria-labelledby="titulo-estado-actual" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="titulo-estado-actual" className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            Estado actual
          </h2>
          <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
            En vivo · se actualiza cada {formatearIntervalo(intervaloMs)}
          </span>
        </div>

        {respuesta === null && !fallidaServidores && (
          <MensajeEstado tipo="cargando" titulo="Consultando el estado actual…" compacto>
            Esperando la primera respuesta de followup-api.
          </MensajeEstado>
        )}
        {respuesta === null && esConexionFallida(servidores.conexion) && (
          <MensajeEstado tipo="error" titulo="No se pudo obtener el estado actual" compacto>
            <p>{servidores.conexion.mensaje}</p>
            <p className="mt-2">Se reintenta automáticamente; el histórico se consulta por separado.</p>
          </MensajeEstado>
        )}
        {respuesta !== null && fallidaServidores && (
          <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
            <strong className="font-semibold">Estado desactualizado.</strong> La última consulta falló; se muestran los datos
            de la API de las {formatearHora(respuesta.generatedAt)}.
          </p>
        )}
        {respuesta !== null && servidor === null && (
          <MensajeEstado tipo="vacio" titulo="No figura en el inventario actual" compacto>
            La API no informa un dispositivo con este identificador. Si nunca envió un reporte aceptado, tampoco tendrá
            histórico.
          </MensajeEstado>
        )}
        {respuesta !== null && servidor !== null && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
            <TarjetaServidor
              servidor={servidor}
              referenciaIso={respuesta.generatedAt}
              alertas={alertasEquipo}
              alertasDesactualizadas={disponibilidad === "desactualizada"}
            />
            <section aria-labelledby="titulo-alertas-dispositivo" className="flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 id="titulo-alertas-dispositivo" className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Alertas activas del dispositivo
                </h3>
                <Link href={rutaCentroAlertas({ daemonId })} className={ENLACE}>
                  Ver su historial en el centro de alertas
                </Link>
              </div>
              {disponibilidad === "desconocida" && (
                <MensajeEstado tipo={esConexionFallida(alertasActivas.conexion) ? "error" : "cargando"} titulo="Alertas activas: estado desconocido" compacto>
                  Todavía no se obtuvieron las alertas activas; no significa que no existan.
                </MensajeEstado>
              )}
              {disponibilidad !== "desconocida" && filasAlertas.length === 0 && (
                <MensajeEstado tipo="vacio" titulo={disponibilidad === "desactualizada" ? "Sin alertas activas en los últimos datos válidos" : "Sin alertas activas"} compacto>
                  La API no informa alertas activas para este dispositivo.
                </MensajeEstado>
              )}
              {datosAlertas !== null && filasAlertas.length > 0 && (
                <TablaAlertas
                  alertas={filasAlertas}
                  referenciaIso={datosAlertas.respuesta.generatedAt}
                  descripcion={`Alertas activas de ${daemonId}: ${filasAlertas.length}.`}
                  daemonIdsInventario={respuesta.servers.map((equipo) => equipo.daemonId)}
                />
              )}
            </section>
          </div>
        )}
      </section>

      <SeccionHistorica daemonId={daemonId} periodoInicial={periodoInicial} />
    </div>
  );
}
