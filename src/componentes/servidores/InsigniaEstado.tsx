import type { EstadoServidor } from "@/tipos/servidores";

const ESTILOS: Record<EstadoServidor, { texto: string; clases: string; punto: string }> = {
  online: {
    texto: "Online",
    clases:
      "bg-emerald-50 text-emerald-800 ring-emerald-600/25 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30",
    punto: "bg-emerald-500",
  },
  offline: {
    texto: "Offline",
    clases:
      "bg-rose-50 text-rose-800 ring-rose-600/25 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30",
    punto: "bg-rose-500",
  },
};

/** Estado online/offline de un equipo. Usa texto además de color para ser accesible. */
export function InsigniaEstado({ estado }: { estado: EstadoServidor }) {
  const estilo = ESTILOS[estado];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${estilo.clases}`}
    >
      <span aria-hidden="true" className={`size-2 rounded-full ${estilo.punto}`} />
      {estilo.texto}
    </span>
  );
}
