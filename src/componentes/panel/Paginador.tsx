interface PropiedadesPaginador {
  /** Página actual (1 = primera). */
  numero: number;
  hayAnterior: boolean;
  /** true si la API entregó nextCursor. */
  haySiguiente: boolean;
  alAnterior: () => void;
  alSiguiente: () => void;
  /** Texto de estado, por ejemplo «50 registros en esta página». */
  resumen: string;
  /** Mientras carga una página, los botones se deshabilitan. */
  ocupado?: boolean;
  etiquetaAnterior?: string;
  etiquetaSiguiente?: string;
}

const BOTON =
  "rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800";

/**
 * Navegación por páginas con cursores (EA3-D2 y D3). «Siguiente» solo se habilita si la API
 * informó otra página; «Anterior» vuelve a un cursor ya usado. No hay salto a una página
 * arbitraria: la API no ofrece números de página ni totales.
 */
export function Paginador({
  numero,
  hayAnterior,
  haySiguiente,
  alAnterior,
  alSiguiente,
  resumen,
  ocupado = false,
  etiquetaAnterior = "← Anterior",
  etiquetaSiguiente = "Siguiente →",
}: PropiedadesPaginador) {
  return (
    <nav aria-label="Paginación" className="flex flex-wrap items-center justify-between gap-3">
      <p aria-live="polite" className="text-xs text-slate-600 dark:text-slate-400">
        Página {numero} · {resumen}
        {haySiguiente ? "" : " · no hay más páginas"}
      </p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={alAnterior} disabled={!hayAnterior || ocupado} className={BOTON}>
          {etiquetaAnterior}
        </button>
        <button type="button" onClick={alSiguiente} disabled={!haySiguiente || ocupado} className={BOTON}>
          {etiquetaSiguiente}
        </button>
      </div>
    </nav>
  );
}
