import type { ReactNode } from "react";
import { AvisoDisponibilidad } from "@/componentes/dispositivo/AvisoDisponibilidad";
import type { EvaluacionCompletitud, RespuestaCompletitud } from "@/tipos/historico";
import {
  DESCRIPCIONES_EVALUACION,
  describirIntervalosDeclarados,
  describirPeriodoSinReportes,
  ETIQUETAS_EVALUACION,
  formatearCompletitud,
  formatearConteo,
  motivoSinPorcentaje,
  notasPeriodoSinReportes,
  resumenPeriodosSinReportes,
  TEXTOS_LIMITACION,
} from "@/utilidades/completitud";
import { formatearFechaHora } from "@/utilidades/formato";

const ESTILO_EVALUACION: Record<EvaluacionCompletitud, string> = {
  full: "border-slate-300 bg-white text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200",
  partial: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200",
  indeterminate:
    "border-dashed border-slate-400 bg-slate-50 text-slate-600 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-300",
};

const ICONO_EVALUACION: Record<EvaluacionCompletitud, string> = { full: "●", partial: "◐", indeterminate: "?" };

export function InsigniaEvaluacion({ evaluacion }: { evaluacion: EvaluacionCompletitud }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${ESTILO_EVALUACION[evaluacion]}`}
    >
      <span aria-hidden="true">{ICONO_EVALUACION[evaluacion]}</span>
      {ETIQUETAS_EVALUACION[evaluacion]}
    </span>
  );
}

/** Un conteo de la API; null → «—» con su motivo para lectores de pantalla (nunca 0). */
export function Conteo({ valor }: { valor: number | null }) {
  const texto = formatearConteo(valor);
  if (texto === null) {
    return (
      <>
        <span aria-hidden="true">—</span>
        <span className="sr-only">sin evaluar</span>
      </>
    );
  }
  return <>{texto}</>;
}

function Dato({ termino, nota, children }: { termino: string; nota: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
      <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{termino}</dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50">{children}</dd>
      <dd className="text-[0.6875rem] text-slate-500 dark:text-slate-400">{nota}</dd>
    </div>
  );
}

/**
 * Completitud de un dispositivo en un período, tal como la calcula la API (EA3-D4). Distingue
 * lo medido (muestras recibidas) de lo inferido (esperadas, cubiertas, faltantes), no convierte
 * nulos en 0 y lista solo los períodos sin reportes que entrega la API.
 */
export function DetalleCompletitud({ respuesta }: { respuesta: RespuestaCompletitud }) {
  const porcentaje = formatearCompletitud(respuesta.completenessPct);
  const motivo = motivoSinPorcentaje(respuesta);
  const intervalos = describirIntervalosDeclarados(respuesta.declaredIntervalsMs);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Completitud</p>
          {porcentaje !== null ? (
            <p className="text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{porcentaje}</p>
          ) : (
            <p className="text-3xl font-semibold text-slate-400 dark:text-slate-500">
              <span aria-hidden="true">—</span>
              <span className="sr-only">Sin porcentaje</span>
            </p>
          )}
          <p className="max-w-md text-xs text-slate-600 dark:text-slate-400">
            {motivo ?? "Posiciones cubiertas sobre las esperadas, calculado por la API."}
          </p>
        </div>
        <div className="flex max-w-md flex-col items-end gap-1 text-right">
          <InsigniaEvaluacion evaluacion={respuesta.evaluation} />
          <p className="text-xs text-slate-600 dark:text-slate-400">{DESCRIPCIONES_EVALUACION[respuesta.evaluation]}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ventana evaluada:{" "}
            {respuesta.evaluated === null ? (
              "ninguna"
            ) : (
              <>
                <time dateTime={respuesta.evaluated.from}>{formatearFechaHora(respuesta.evaluated.from)}</time> →{" "}
                <time dateTime={respuesta.evaluated.to}>{formatearFechaHora(respuesta.evaluated.to)}</time>
              </>
            )}
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-2 md:grid-cols-5">
        <Dato termino="Recibidas" nota="Medidas: muestras conservadas en el período">
          <Conteo valor={respuesta.availableSamples} />
        </Dato>
        <Dato termino="Esperadas" nota="Inferidas del intervalo declarado">
          <Conteo valor={respuesta.expectedSamples} />
        </Dato>
        <Dato termino="Cubiertas" nota="Posiciones esperadas con muestra">
          <Conteo valor={respuesta.coveredSamples} />
        </Dato>
        <Dato termino="Faltantes" nota={respuesta.estimated ? "Inferidas · algunas estimadas" : "Inferidas"}>
          <Conteo valor={respuesta.missingSamples} />
        </Dato>
        <Dato termino="Adicionales" nota="Llegaron antes de medio intervalo; no cubren posiciones">
          <Conteo valor={respuesta.additionalSamples} />
        </Dato>
      </dl>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Intervalo de reporte declarado por el Daemon: {intervalos ?? "ninguno en el período"}. La completitud mide si
        llegaron los reportes del período; no es la conectividad actual del dispositivo, que se ve en el inventario.
      </p>

      {respuesta.limitations.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <p className="font-semibold">Limitaciones informadas por la API</p>
          <ul className="mt-1 list-disc pl-4">
            {respuesta.limitations.map((limitacion) => (
              <li key={limitacion}>
                {TEXTOS_LIMITACION[limitacion]} <span className="font-mono text-[0.6875rem] opacity-80">({limitacion})</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <AvisoDisponibilidad disponibilidad={respuesta.availability} />

      <section aria-label="Períodos sin reportes" className="flex flex-col gap-2">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Períodos sin reportes</h4>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {resumenPeriodosSinReportes(respuesta)} Un período sin reportes no es una desconexión confirmada: puede ser una
          pausa, un reinicio o un rechazo.
        </p>
        {respuesta.gaps.length > 0 && (
          <div className="max-h-80 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Períodos sin reportes informados por la API, del más reciente al más antiguo</caption>
              <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Desde (última muestra)</th>
                  <th scope="col" className="px-3 py-2 font-medium">Hasta</th>
                  <th scope="col" className="px-3 py-2 font-medium">Duración y faltantes</th>
                  <th scope="col" className="px-3 py-2 font-medium">Notas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {respuesta.gaps.map((periodo) => (
                  <tr key={`${periodo.from}|${periodo.to}`} className="text-slate-700 dark:text-slate-300">
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                      <time dateTime={periodo.from}>{formatearFechaHora(periodo.from)}</time>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                      <time dateTime={periodo.to}>{formatearFechaHora(periodo.to)}</time>
                    </td>
                    <td className="px-3 py-2">{describirPeriodoSinReportes(periodo)}</td>
                    <td className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                      {notasPeriodoSinReportes(periodo).join(" · ") || "Cerrado por un reporte"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
