import Link from "next/link";
import { RUTA_CENTRO_ALERTAS, RUTA_COMPLETITUD, RUTA_INVENTARIO, RUTA_SALUD } from "@/utilidades/rutas";

const ACCESOS = [
  {
    titulo: "Dispositivos",
    descripcion: "Inventario y detalle de cada dispositivo: histórico, estadísticas y completitud.",
    href: RUTA_INVENTARIO,
  },
  {
    titulo: "Centro de alertas",
    descripcion: "Historial completo con filtros, períodos y alertas activas durante un período.",
    href: RUTA_CENTRO_ALERTAS,
  },
  {
    titulo: "Salud operativa",
    descripcion: "Estado de la API y completitud del monitoreo de todos los dispositivos.",
    href: RUTA_SALUD,
    secundario: { etiqueta: "Ir a la completitud", href: RUTA_COMPLETITUD },
  },
] as const;

/**
 * Accesos del resumen general a las demás áreas (EA3-D4). Solo enlaces: no consulta nada, así
 * el resumen no suma consultas de completitud ni de salud.
 */
export function AccesosAreas() {
  return (
    <nav aria-label="Explorar" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {ACCESOS.map((acceso) => (
        <div
          key={acceso.titulo}
          className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <Link
            href={acceso.href}
            className="text-sm font-semibold text-sky-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:text-sky-400"
          >
            {acceso.titulo} →
          </Link>
          <p className="text-xs text-slate-600 dark:text-slate-400">{acceso.descripcion}</p>
          {"secundario" in acceso && (
            <Link
              href={acceso.secundario.href}
              className="text-xs font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {acceso.secundario.etiqueta}
            </Link>
          )}
        </div>
      ))}
    </nav>
  );
}
