import type { EstadisticaMetrica, IntervaloEstadistico } from "@/tipos/historico";
import { formatearFechaHora, formatearPorcentaje } from "@/utilidades/formato";

const CABECERA = "px-3 py-2 text-left text-xs font-medium text-slate-500 dark:text-slate-400";
const CELDA = "px-3 py-1.5 text-sm tabular-nums text-slate-700 dark:text-slate-300";

/** "prom. / mín. / máx." tal como los entrega la API; un intervalo sin muestras muestra "—", nunca 0. */
function Metrica({ valor }: { valor: EstadisticaMetrica }) {
  if (valor.avg === null || valor.min === null || valor.max === null) {
    return (
      <>
        <span aria-hidden="true">—</span>
        <span className="sr-only">sin muestras</span>
      </>
    );
  }
  return (
    <>
      <span className="font-medium text-slate-900 dark:text-slate-100">{formatearPorcentaje(valor.avg)}</span>
      <span className="text-xs text-slate-500 dark:text-slate-400">
        {" "}
        ({formatearPorcentaje(valor.min)} – {formatearPorcentaje(valor.max)})
      </span>
    </>
  );
}

/**
 * Vista de tabla de las estadísticas (alternativa accesible a los gráficos). Muestra cada
 * intervalo tal como lo devuelve la API, sin agregados propios. Plegada por defecto.
 */
export function TablaEstadisticas({ intervalos }: { intervalos: readonly IntervaloEstadistico[] }) {
  return (
    <details className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:text-slate-300">
        Ver los {intervalos.length} intervalos en una tabla
      </summary>
      <div className="max-h-[28rem] overflow-auto border-t border-slate-200 dark:border-slate-800">
        <table className="w-full border-collapse">
          <caption className="sr-only">
            Estadísticas por intervalo: muestras y, para CPU, RAM y disco, promedio con mínimo y máximo entre paréntesis.
          </caption>
          <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900">
            <tr>
              <th scope="col" className={CABECERA}>Intervalo</th>
              <th scope="col" className={CABECERA}>Muestras</th>
              <th scope="col" className={CABECERA}>CPU prom. (mín. – máx.)</th>
              <th scope="col" className={CABECERA}>RAM prom. (mín. – máx.)</th>
              <th scope="col" className={CABECERA}>Disco prom. (mín. – máx.)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {intervalos.map((intervalo) => (
              <tr key={intervalo.from}>
                <th scope="row" className={`${CELDA} text-left font-normal`}>
                  <time dateTime={intervalo.from}>{formatearFechaHora(intervalo.from)}</time>
                  {intervalo.partial && <span className="ml-1 text-xs text-slate-500 dark:text-slate-400">(parcial)</span>}
                </th>
                <td className={CELDA}>{intervalo.count}</td>
                <td className={CELDA}><Metrica valor={intervalo.cpu} /></td>
                <td className={CELDA}><Metrica valor={intervalo.memory} /></td>
                <td className={CELDA}><Metrica valor={intervalo.disk} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
