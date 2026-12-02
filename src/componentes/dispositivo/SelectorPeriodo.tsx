"use client";

import { useId, useState } from "react";
import { GrupoOpciones } from "@/componentes/panel/GrupoOpciones";
import type { IntervaloEstadisticas } from "@/tipos/historico";
import { formatearFechaHora, formatearIntervalo } from "@/utilidades/formato";
import {
  type IdPeriodo,
  intervalosValidos,
  localDesdeIso,
  type PeriodoAplicado,
  periodoDesdePredefinido,
  periodoPersonalizado,
  PERIODOS_PREDEFINIDOS,
} from "@/utilidades/periodos";
import { DURACION_INTERVALO_MS } from "@/servicios/consultasHistorico";

type Modo = IdPeriodo | "personalizado";

const OPCIONES_MODO: readonly { valor: Modo; etiqueta: string }[] = [
  ...PERIODOS_PREDEFINIDOS.map((p) => ({ valor: p.id as Modo, etiqueta: p.nombre })),
  { valor: "personalizado", etiqueta: "Personalizado" },
];

const NOMBRES_INTERVALO = Object.keys(DURACION_INTERVALO_MS) as IntervaloEstadisticas[];

export function nombreIntervalo(intervalo: IntervaloEstadisticas): string {
  return formatearIntervalo(DURACION_INTERVALO_MS[intervalo]);
}

const CAMPO =
  "rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:[color-scheme:dark]";

/**
 * Selección del período del histórico (EA3-D2). Los predefinidos se aplican al elegirlos; el
 * personalizado, con «Aplicar». Solo ofrece intervalos que la API acepta para el rango (como
 * máximo 1000). No consulta nada: entrega el período a quien lo usa.
 */
export function SelectorPeriodo({
  periodo,
  alAplicar,
  conIntervalo = true,
  nombre = "periodo-historico",
}: {
  /** Nombre del grupo de radios; distinto si hay más de un selector en la página. */
  nombre?: string;
  periodo: PeriodoAplicado;
  alAplicar: (periodo: PeriodoAplicado) => void;
  /** false (completitud, EA3-D4): sin el intervalo de las estadísticas. */
  conIntervalo?: boolean;
}) {
  const [modo, setModo] = useState<Modo>(periodo.predefinido ?? "personalizado");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [problema, setProblema] = useState<string | null>(null);
  const idDesde = useId();
  const idHasta = useId();
  const idIntervalo = useId();
  const validos = intervalosValidos(periodo.from, periodo.to);

  function cambiarModo(nuevo: Modo) {
    setModo(nuevo);
    setProblema(null);
    if (nuevo === "personalizado") {
      // Parte del período aplicado, en la hora local del navegador.
      setDesde(localDesdeIso(periodo.from));
      setHasta(localDesdeIso(periodo.to));
      return;
    }
    alAplicar(periodoDesdePredefinido(nuevo, Date.now()));
  }

  function aplicarPersonalizado() {
    const resultado = periodoPersonalizado(desde, hasta);
    if (!resultado.valido) {
      setProblema(resultado.problema);
      return;
    }
    setProblema(null);
    alAplicar(resultado.periodo);
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <GrupoOpciones leyenda="Período" nombre={nombre} opciones={OPCIONES_MODO} valor={modo} alCambiar={cambiarModo} />
        <div className="flex items-end gap-3">
          {conIntervalo && (
            <label htmlFor={idIntervalo} className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
              Intervalo de las estadísticas
              <select
                id={idIntervalo}
                value={periodo.intervalo}
                onChange={(evento) => alAplicar({ ...periodo, intervalo: evento.target.value as IntervaloEstadisticas })}
                className={CAMPO}
              >
                {NOMBRES_INTERVALO.map((intervalo) => (
                  <option key={intervalo} value={intervalo} disabled={!validos.includes(intervalo)}>
                    {nombreIntervalo(intervalo)}
                    {validos.includes(intervalo) ? "" : " (demasiados intervalos)"}
                  </option>
                ))}
              </select>
            </label>
          )}
          {periodo.predefinido !== null && (
            <button
              type="button"
              onClick={() => alAplicar({ ...periodoDesdePredefinido(periodo.predefinido as IdPeriodo, Date.now()), intervalo: periodo.intervalo })}
              className="rounded-md border border-slate-300 px-3 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Actualizar al instante actual
            </button>
          )}
        </div>
      </div>

      {modo === "personalizado" && (
        <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <label htmlFor={idDesde} className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
            Desde (incluido)
            <input id={idDesde} type="datetime-local" value={desde} onChange={(e) => setDesde(e.target.value)} className={CAMPO} />
          </label>
          <label htmlFor={idHasta} className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
            Hasta (excluido)
            <input id={idHasta} type="datetime-local" value={hasta} onChange={(e) => setHasta(e.target.value)} className={CAMPO} />
          </label>
          <button
            type="button"
            onClick={aplicarPersonalizado}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300"
          >
            Aplicar
          </button>
          {problema !== null && (
            <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
              {problema}
            </p>
          )}
        </div>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Período aplicado (hora local):{" "}
        <time dateTime={periodo.from} suppressHydrationWarning className="font-medium text-slate-700 dark:text-slate-300">
          {formatearFechaHora(periodo.from)}
        </time>{" "}
        →{" "}
        <time dateTime={periodo.to} suppressHydrationWarning className="font-medium text-slate-700 dark:text-slate-300">
          {formatearFechaHora(periodo.to)}
        </time>{" "}
        · inicio incluido, término excluido
        {conIntervalo ? ` · estadísticas cada ${nombreIntervalo(periodo.intervalo)}. El histórico no se actualiza solo.` : ". No se actualiza solo."}
      </p>
    </div>
  );
}
