import type { ReactNode } from "react";

interface PropiedadesEncabezado {
  /** Área reservada a la derecha: estado de conexión con la API y origen de los datos. */
  children?: ReactNode;
}

/** Encabezado del dashboard: identidad de FollowUP y descripción breve. */
export function Encabezado({ children }: PropiedadesEncabezado) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <div
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-lg bg-sky-600 text-lg font-bold text-white dark:bg-sky-500"
        >
          F
        </div>
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-50">
            FollowUP
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Monitoreo de la comunicación y los recursos de los equipos que reportan a la API central.
          </p>
        </div>
      </div>
      {children !== undefined && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
