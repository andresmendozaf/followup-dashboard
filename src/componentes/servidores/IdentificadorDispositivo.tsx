import Link from "next/link";
import { rutaDetalleDispositivo } from "@/utilidades/rutas";

/**
 * daemonId del inventario. Con `enlace`, lleva al detalle del dispositivo (EA3-D2); el nombre
 * accesible lo aclara. Sin enlace (modo demostración), solo texto.
 */
export function IdentificadorDispositivo({ daemonId, enlace }: { daemonId: string; enlace: boolean }) {
  const clases = "block font-mono text-sm font-semibold [overflow-wrap:anywhere] text-slate-900 dark:text-slate-100";
  if (!enlace) {
    return <span className={clases}>{daemonId}</span>;
  }
  return (
    <Link
      href={rutaDetalleDispositivo(daemonId)}
      aria-label={`${daemonId}: ver detalle e histórico`}
      className={`${clases} underline decoration-slate-300 underline-offset-4 hover:text-sky-700 hover:decoration-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:decoration-slate-600 dark:hover:text-sky-300`}
    >
      {daemonId}
    </Link>
  );
}
