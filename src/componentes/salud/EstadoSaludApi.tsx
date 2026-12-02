"use client";

import Link from "next/link";
import { useSalud } from "@/hooks/useSalud";
import { formatearHora, formatearIntervalo } from "@/utilidades/formato";
import { RUTA_INVENTARIO } from "@/utilidades/rutas";
import { ETIQUETAS_COMPROBACION, MAXIMO_REGISTRO_SALUD, type TipoDiagnosticoSalud } from "@/utilidades/salud";

const ESTILOS: Record<TipoDiagnosticoSalud, { borde: string; icono: string; simbolo: string }> = {
  comprobando: {
    borde: "border-slate-200 dark:border-slate-800",
    icono: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
    simbolo: "…",
  },
  operativa: {
    borde: "border-emerald-300 dark:border-emerald-500/40",
    icono: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
    simbolo: "✓",
  },
  "problema-informado": {
    borde: "border-amber-300 dark:border-amber-500/40",
    icono: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300",
    simbolo: "!",
  },
  "respuesta-inesperada": {
    borde: "border-amber-300 dark:border-amber-500/40",
    icono: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300",
    simbolo: "?",
  },
  inaccesible: {
    borde: "border-rose-300 dark:border-rose-500/40",
    icono: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
    simbolo: "✕",
  },
  configuracion: {
    borde: "border-rose-300 dark:border-rose-500/40",
    icono: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
    simbolo: "✕",
  },
};

/** Qué se sabe del almacenamiento según la última comprobación (solo lo que dice /health). */
function textoAlmacenamiento(tipo: TipoDiagnosticoSalud): string {
  switch (tipo) {
    case "operativa":
      return "Contestó la comprobación";
    case "problema-informado":
      return "No disponible, según la API";
    default:
      return "Desconocido";
  }
}

function textoAccesible(accesible: boolean | null): string {
  return accesible === null ? "Desconocido" : accesible ? "Sí, respondió" : "No respondió";
}

function Hora({ iso, vacio }: { iso: string | null; vacio: string }) {
  return iso === null ? <>{vacio}</> : <time dateTime={iso}>{formatearHora(iso)}</time>;
}

/**
 * Salud operativa de la API (EA3-D4), según GET /api/v1/health: si responde y si su
 * almacenamiento contesta. Distingue una API inaccesible (no se sabe nada) de una API que
 * responde e informa un problema (503). No muestra indicadores que el endpoint no entrega.
 */
export function EstadoSaludApi() {
  const { diagnostico, ultimaComprobacion, ultimaComprobacionExitosa, registro, comprobando, intervaloMs, comprobarAhora } =
    useSalud();
  const estilo = ESTILOS[diagnostico.tipo];

  return (
    <section aria-labelledby="titulo-salud-api" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="titulo-salud-api" className="text-lg font-semibold text-slate-900 dark:text-slate-50">
          Estado de la API
        </h2>
        <span className="rounded-md bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-800 dark:bg-sky-500/10 dark:text-sky-300">
          En vivo · se comprueba cada {formatearIntervalo(intervaloMs)}
        </span>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className={`flex flex-col gap-4 rounded-xl border bg-white p-4 shadow-sm dark:bg-slate-900 ${estilo.borde}`}>
          <div role="status" aria-live="polite" className="flex items-start gap-3">
            <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-full text-lg font-bold ${estilo.icono}`}>
              {estilo.simbolo}
            </span>
            <div>
              <p className="text-base font-semibold text-slate-900 dark:text-slate-50">{diagnostico.titulo}</p>
              <p className="text-sm text-slate-600 dark:text-slate-400">{diagnostico.descripcion}</p>
              {diagnostico.detalle !== null && (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Detalle: {diagnostico.detalle}</p>
              )}
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-4">
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">API accesible</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{textoAccesible(diagnostico.apiAccesible)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Almacenamiento</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{textoAlmacenamiento(diagnostico.tipo)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Última comprobación</dt>
              <dd className="font-medium tabular-nums text-slate-900 dark:text-slate-100">
                <Hora iso={ultimaComprobacion} vacio="En curso" />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Última satisfactoria</dt>
              <dd className="font-medium tabular-nums text-slate-900 dark:text-slate-100">
                <Hora iso={ultimaComprobacionExitosa} vacio="Ninguna en esta sesión" />
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={comprobarAhora}
              disabled={comprobando}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300"
            >
              {comprobando ? "Comprobando…" : "Comprobar ahora"}
            </button>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Se pausa con la pestaña oculta y nunca hay dos comprobaciones a la vez. Horas del navegador.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          <p className="font-semibold text-slate-900 dark:text-slate-100">Qué comprueba GET /api/v1/health</p>
          <p className="mt-1">
            Solo que la API responde y que su almacenamiento contesta una consulta trivial. No informa versiones,
            configuración, datos ni el estado del Daemon o de los dispositivos.
          </p>
          <p className="mt-2">
            Para saber si los dispositivos reportan, ver la conectividad en el{" "}
            <Link href={RUTA_INVENTARIO} className="font-medium text-sky-700 underline-offset-2 hover:underline dark:text-sky-400">
              inventario
            </Link>{" "}
            y la completitud más abajo.
          </p>
        </div>
      </div>

      <details className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <summary className="cursor-pointer font-medium text-slate-700 dark:text-slate-300">
          Comprobaciones de esta sesión ({registro.length})
        </summary>
        {registro.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Todavía no termina ninguna comprobación.</p>
        ) : (
          <ol className="mt-2 flex flex-col gap-1 text-xs">
            {registro.map((comprobacion) => (
              <li key={comprobacion.instante} className="flex gap-3 tabular-nums text-slate-600 dark:text-slate-400">
                <time dateTime={comprobacion.instante}>{formatearHora(comprobacion.instante)}</time>
                <span className="font-medium text-slate-800 dark:text-slate-200">{ETIQUETAS_COMPROBACION[comprobacion.tipo]}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Las {MAXIMO_REGISTRO_SALUD} más recientes, solo en este navegador; se pierden al recargar.
        </p>
      </details>
    </section>
  );
}
