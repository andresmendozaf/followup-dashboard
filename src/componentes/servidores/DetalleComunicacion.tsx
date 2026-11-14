import type { Servidor } from "@/tipos/servidores";
import { interpretarDesfaseReloj } from "@/utilidades/desfaseReloj";
import {
  formatearDuracion,
  formatearFechaHora,
  formatearTiempoRestante,
  formatearTiempoTranscurrido,
} from "@/utilidades/formato";

interface PropiedadesDetalleComunicacion {
  servidor: Servidor;
  /** generatedAt de la respuesta: hora de la API con la que se calcularon los estados. */
  referenciaIso: string;
}

/** Última comunicación del equipo, en forma relativa y absoluta, más el aviso de reloj si corresponde. */
export function UltimaComunicacion({ servidor, referenciaIso }: PropiedadesDetalleComunicacion) {
  return (
    <div>
      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
        {formatearTiempoTranscurrido(servidor.lastContactAt, referenciaIso)}
      </p>
      <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
        <time dateTime={servidor.lastContactAt}>{formatearFechaHora(servidor.lastContactAt)}</time>
      </p>
      <AvisoDesfaseReloj clockSkewMs={servidor.latestReport.clockSkewMs} />
    </div>
  );
}

/** Fecha del primer reporte aceptado del equipo (firstSeenAt). */
export function PrimerRegistro({ servidor }: { servidor: Servidor }) {
  return (
    <time dateTime={servidor.firstSeenAt} className="tabular-nums">
      {formatearFechaHora(servidor.firstSeenAt)}
    </time>
  );
}

/**
 * Nota informativa cuando el reloj del Daemon difiere más de 5 min del de la API
 * (mismo criterio con que la API registra su aviso). No afecta el estado online/offline,
 * que la API calcula solo con su propio reloj.
 */
function AvisoDesfaseReloj({ clockSkewMs }: { clockSkewMs: number }) {
  const sentido = interpretarDesfaseReloj(clockSkewMs);
  if (sentido === null) {
    return null;
  }
  return (
    <p
      title="Diferencia entre la hora de envío declarada por el Daemon y la hora de recepción de la API (incluye la latencia de red). Es informativa: no indica una falla del equipo ni afecta el estado online/offline."
      className="mt-1 w-fit rounded bg-slate-100 px-1.5 py-0.5 text-[0.6875rem] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
    >
      <span aria-hidden="true">ⓘ</span> Reloj del Daemon {sentido}{" "}
      <span className="whitespace-nowrap">≈ {formatearDuracion(clockSkewMs)}</span>
    </p>
  );
}

/**
 * Texto bajo el estado de un equipo online: cuánto falta para que la API lo
 * considere offline si deja de reportar (derivado de offlineAt).
 */
export function AvisoPasoAOffline({ servidor, referenciaIso }: PropiedadesDetalleComunicacion) {
  if (servidor.status !== "online") {
    return null;
  }
  const restante = formatearTiempoRestante(servidor.offlineAt, referenciaIso);
  if (restante === null) {
    return null;
  }
  return (
    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Offline {restante} si no reporta</p>
  );
}
