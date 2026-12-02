"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RUTA_CENTRO_ALERTAS, RUTA_INVENTARIO, RUTA_RESUMEN, RUTA_SALUD } from "@/utilidades/rutas";

interface ElementoNavegacion {
  readonly etiqueta: string;
  readonly href: string;
  readonly activo: (ruta: string) => boolean;
}

const ELEMENTOS: readonly ElementoNavegacion[] = [
  { etiqueta: "Resumen general", href: RUTA_RESUMEN, activo: (ruta) => ruta === RUTA_RESUMEN },
  { etiqueta: "Dispositivos", href: RUTA_INVENTARIO, activo: (ruta) => ruta.startsWith("/dispositivos") },
  { etiqueta: "Alertas", href: RUTA_CENTRO_ALERTAS, activo: (ruta) => ruta.startsWith(RUTA_CENTRO_ALERTAS) },
  { etiqueta: "Salud operativa", href: RUTA_SALUD, activo: (ruta) => ruta.startsWith(RUTA_SALUD) },
];

/**
 * Navegación principal de escritorio en cuatro áreas (definitiva desde EA3-D4). El área activa se
 * marca con aria-current, peso y subrayado, no solo con color.
 */
export function NavegacionPrincipal() {
  const ruta = usePathname();
  return (
    <nav aria-label="Navegación principal" className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-1 px-4 sm:px-6">
        <Link
          href={RUTA_RESUMEN}
          className="mr-4 flex items-center gap-2 py-3 text-sm font-semibold text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:text-slate-50"
        >
          <span aria-hidden="true" className="grid size-6 place-items-center rounded bg-sky-600 text-xs font-bold text-white dark:bg-sky-500">
            F
          </span>
          FollowUP
        </Link>
        <ul className="flex items-center gap-1">
          {ELEMENTOS.map((elemento) => {
            const activo = elemento.activo(ruta);
            return (
              <li key={elemento.etiqueta}>
                <Link
                  href={elemento.href}
                  aria-current={activo ? "page" : undefined}
                  className={`block border-b-2 px-3 py-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                    activo
                      ? "border-sky-600 font-semibold text-slate-900 dark:border-sky-400 dark:text-slate-50"
                      : "border-transparent font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-100"
                  }`}
                >
                  {elemento.etiqueta}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
