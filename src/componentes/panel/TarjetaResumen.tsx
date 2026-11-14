type TonoResumen = "neutro" | "online" | "offline";

const CLASES_TONO: Record<TonoResumen, string> = {
  neutro: "bg-slate-400 dark:bg-slate-500",
  online: "bg-emerald-500",
  offline: "bg-rose-500",
};

interface PropiedadesTarjetaResumen {
  titulo: string;
  /** null mientras no hay datos (se muestra un guion). */
  valor: number | null;
  descripcion: string;
  tono: TonoResumen;
}

/** Cifra del resumen global (registrados, online, offline). */
export function TarjetaResumen({ titulo, valor, descripcion, tono }: PropiedadesTarjetaResumen) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900">
      <p className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400">
        <span aria-hidden="true" className={`size-2 rounded-full ${CLASES_TONO[tono]}`} />
        {titulo}
      </p>
      <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-slate-900 sm:text-4xl dark:text-slate-50">
        {valor ?? "—"}
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{descripcion}</p>
    </div>
  );
}
