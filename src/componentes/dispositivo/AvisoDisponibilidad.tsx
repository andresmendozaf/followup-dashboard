import type { DisponibilidadHistorial } from "@/tipos/historico";
import { formatearFechaHora } from "@/utilidades/formato";

/**
 * Disponibilidad del historial según la API (rangeRetention). Solo explica lo que la API
 * informa: no infiere pérdidas de monitoreo a partir de la retención.
 */
export function AvisoDisponibilidad({ disponibilidad }: { disponibilidad: DisponibilidadHistorial }) {
  const { rangeRetention, oldestAvailableAt, newestAvailableAt, firstSeenAt } = disponibilidad;
  const texto =
    rangeRetention === "retained"
      ? "Ninguna muestra del período fue descartada por la retención. Puede haber huecos de muestras que nunca llegaron."
      : rangeRetention === "partially-retained"
        ? `Parte del período es anterior a la muestra más antigua conservada${
            oldestAvailableAt === null ? "" : ` (${formatearFechaHora(oldestAvailableAt)})`
          }. Antes de esa fecha pudo haber datos eliminados por la retención o no haber monitoreo: no se puede distinguir.`
        : "No hay muestras conservadas para este período.";
  const etiqueta =
    rangeRetention === "retained" ? "Período conservado" : rangeRetention === "partially-retained" ? "Período conservado en parte" : "Período no disponible";

  return (
    <div
      className={`rounded-lg border px-3 py-2 text-xs ${
        rangeRetention === "retained"
          ? "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
      }`}
    >
      <p>
        <strong className="font-semibold">{etiqueta}.</strong> {texto}
      </p>
      <p className="mt-1 text-slate-500 dark:text-slate-400">
        Primer reporte aceptado: {formatearFechaHora(firstSeenAt)} · Muestras conservadas:{" "}
        {oldestAvailableAt === null || newestAvailableAt === null
          ? "ninguna"
          : `${formatearFechaHora(oldestAvailableAt)} a ${formatearFechaHora(newestAvailableAt)}`}
      </p>
    </div>
  );
}
