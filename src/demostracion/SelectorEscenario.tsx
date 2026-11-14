import Link from "next/link";
import { ESCENARIOS_DEMOSTRATIVOS } from "./escenarios";

const RUTA_DEMOSTRACION = "/demostracion";

/**
 * Barra de revisión visual de /demostracion: cambia de escenario con ?escenario=<id>.
 * Usa enlaces normales, así que no necesita estado ni JavaScript propio.
 */
export function SelectorEscenario({ escenarioActual }: { escenarioActual: string }) {
  return (
    <nav
      aria-label="Escenarios demostrativos"
      className="border-b border-amber-300 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:gap-4">
        <p className="text-xs text-amber-900 dark:text-amber-200">
          <strong className="font-semibold">Modo demostración.</strong> Los datos son ficticios y no provienen de
          followup-api.{" "}
          <Link href="/" className="font-semibold underline underline-offset-2">
            Ver datos reales
          </Link>
        </p>
        <ul className="flex flex-wrap gap-1.5">
          {ESCENARIOS_DEMOSTRATIVOS.map((escenario) => {
            const activo = escenario.id === escenarioActual;
            return (
              <li key={escenario.id}>
                <Link
                  href={`${RUTA_DEMOSTRACION}?escenario=${escenario.id}`}
                  aria-current={activo ? "page" : undefined}
                  className={`inline-block rounded-md px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition-colors ${
                    activo
                      ? "bg-amber-600 text-white ring-amber-600 dark:bg-amber-500 dark:text-amber-950 dark:ring-amber-500"
                      : "bg-white text-amber-900 ring-amber-300 hover:bg-amber-100 dark:bg-transparent dark:text-amber-200 dark:ring-amber-500/40 dark:hover:bg-amber-500/20"
                  }`}
                >
                  {escenario.nombre}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
