"use client";

import { useCallback } from "react";
import { FalloConsultaVista } from "@/componentes/panel/FalloConsultaVista";
import { MensajeEstado } from "@/componentes/panel/MensajeEstado";
import { useConsultaBajoDemanda } from "@/hooks/useConsultaBajoDemanda";
import { obtenerCompletitud } from "@/servicios/apiHistorico";
import { problemaPeriodoCompletitud } from "@/utilidades/completitud";
import { DetalleCompletitud } from "./DetalleCompletitud";

/**
 * Completitud del monitoreo de un dispositivo en un período (EA3-D4). Se consulta al cambiar el
 * período o al reintentar; no hay polling. Si el período supera 31 días (límite de la API), no se
 * consulta y se explica por qué.
 */
export function CompletitudDispositivo({
  daemonId,
  from,
  to,
  titulo = "Completitud del monitoreo",
  nivel = 3,
}: {
  daemonId: string;
  from: string;
  to: string;
  titulo?: string;
  nivel?: 2 | 3;
}) {
  const problema = problemaPeriodoCompletitud(from, to);
  const consultar = useCallback((senal: AbortSignal) => obtenerCompletitud(daemonId, { from, to }, senal), [daemonId, from, to]);
  const { estado, reintentar } = useConsultaBajoDemanda(problema === null ? `${daemonId}|${from}|${to}` : null, consultar);
  const datos = estado.tipo === "exito" ? estado.datos : estado.tipo === "cargando" ? estado.anterior : null;
  const cargando = estado.tipo === "cargando";
  const Titulo = nivel === 2 ? "h2" : "h3";

  return (
    <section aria-label={titulo} className="flex flex-col gap-3">
      <div>
        <Titulo
          className={nivel === 2 ? "text-lg font-semibold text-slate-900 dark:text-slate-50" : "text-base font-semibold text-slate-900 dark:text-slate-100"}
        >
          {titulo}
        </Titulo>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Reportes que llegaron frente a los que se esperaban según el intervalo declarado, calculado por la API para el
          mismo período. Lo descartado por la retención nunca cuenta como faltante.
        </p>
      </div>

      {problema !== null && (
        <MensajeEstado tipo="vacio" titulo="Período no admitido para la completitud" compacto>
          {problema}
        </MensajeEstado>
      )}

      {estado.tipo === "error" && <FalloConsultaVista fallo={estado.fallo} alReintentar={reintentar} nombre="completitud" />}

      {datos === null && cargando && (
        <MensajeEstado tipo="cargando" titulo="Consultando completitud…" compacto>
          Pidiendo a la API la completitud del período.
        </MensajeEstado>
      )}

      {datos !== null && (
        <div aria-busy={cargando} className={`transition-opacity ${cargando ? "opacity-60" : ""}`}>
          <DetalleCompletitud respuesta={datos} />
        </div>
      )}
    </section>
  );
}
