import { formatearPorcentaje } from "@/utilidades/formato";

interface PropiedadesIndicadorPorcentaje {
  /** Nombre de la métrica, por ejemplo "CPU". */
  etiqueta: string;
  /** Porcentaje entre 0 y 100. */
  valor: number;
  /** Muestra la etiqueta junto al valor (en la tabla la etiqueta ya está en la cabecera). */
  mostrarEtiqueta?: boolean;
}

/**
 * Valor porcentual con una barra. La barra usa un color neutro a propósito:
 * el proyecto no define umbrales de alerta y los valores son simulados.
 */
export function IndicadorPorcentaje({ etiqueta, valor, mostrarEtiqueta = false }: PropiedadesIndicadorPorcentaje) {
  const ancho = Math.min(Math.max(valor, 0), 100);
  return (
    <div className="min-w-24">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className={mostrarEtiqueta ? "text-slate-600 dark:text-slate-400" : "sr-only"}>{etiqueta}</span>
        <span className="font-medium tabular-nums text-slate-900 dark:text-slate-100">{formatearPorcentaje(valor)}</span>
      </div>
      <div
        role="meter"
        aria-label={etiqueta}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={valor}
        aria-valuetext={formatearPorcentaje(valor)}
        className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
      >
        <div className="h-full rounded-full bg-sky-600 dark:bg-sky-400" style={{ width: `${ancho}%` }} />
      </div>
    </div>
  );
}
