import type { Metadata } from "next";
import { connection } from "next/server";
import { CompletitudFlota } from "@/componentes/completitud/CompletitudFlota";
import { EstadoSaludApi } from "@/componentes/salud/EstadoSaludApi";
import { PERIODO_PREDETERMINADO, periodoDesdePredefinido } from "@/utilidades/periodos";

export const metadata: Metadata = { title: "FollowUP · Salud operativa" };

/** Instante de la solicitud: fija el período inicial igual en el servidor y en el navegador. */
function instanteSolicitud(): number {
  return Date.now();
}

/**
 * Salud operativa (EA3-D4): estado de la API (GET /api/v1/health) y completitud del monitoreo
 * por dispositivo. Se renderiza por solicitud (connection) porque el período inicial depende de la
 * hora; las consultas a la API las hace el navegador.
 */
export default async function PaginaSalud() {
  await connection();
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-6 sm:px-6 sm:py-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Salud operativa</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-400">
          Si la API responde y cuán completo fue el monitoreo de cada dispositivo. Son preguntas distintas de la
          conectividad actual, que se ve en el resumen general.
        </p>
      </header>
      <EstadoSaludApi />
      <CompletitudFlota periodoInicial={periodoDesdePredefinido(PERIODO_PREDETERMINADO, instanteSolicitud())} />
    </div>
  );
}
