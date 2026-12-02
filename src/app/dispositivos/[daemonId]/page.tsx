import type { Metadata } from "next";
import Link from "next/link";
import { DetalleDispositivo } from "@/componentes/dispositivo/DetalleDispositivo";
import { MensajeEstado } from "@/componentes/panel/MensajeEstado";
import { PERIODO_PREDETERMINADO, periodoDesdePredefinido } from "@/utilidades/periodos";
import { daemonIdDesdeSegmento, RUTA_INVENTARIO } from "@/utilidades/rutas";

interface PropiedadesPagina {
  params: Promise<{ daemonId: string }>;
}

export async function generateMetadata({ params }: PropiedadesPagina): Promise<Metadata> {
  const daemonId = daemonIdDesdeSegmento((await params).daemonId);
  return { title: daemonId === null ? "FollowUP · Dispositivo" : `FollowUP · ${daemonId}` };
}

/** Instante de la solicitud: fija el período inicial igual en el servidor y en el navegador. */
function instanteSolicitud(): number {
  return Date.now();
}

/**
 * Detalle de un dispositivo (EA3-D2). Se renderiza por solicitud: el período inicial
 * (últimas 24 h) se calcula aquí y se entrega al componente cliente, así el HTML del servidor y
 * la hidratación coinciden. Las consultas a la API las hace el navegador.
 */
export default async function PaginaDispositivo({ params }: PropiedadesPagina) {
  const daemonId = daemonIdDesdeSegmento((await params).daemonId);
  if (daemonId === null) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <MensajeEstado tipo="error" titulo="Identificador de dispositivo inválido">
          <p>El identificador de la dirección no cumple el formato de la API (letras sin tilde, dígitos, «.», «_» o «-»).</p>
          <p className="mt-3">
            <Link href={RUTA_INVENTARIO} className="font-medium text-sky-700 underline underline-offset-4 dark:text-sky-300">
              Volver al inventario
            </Link>
          </p>
        </MensajeEstado>
      </div>
    );
  }
  return (
    <DetalleDispositivo
      daemonId={daemonId}
      periodoInicial={periodoDesdePredefinido(PERIODO_PREDETERMINADO, instanteSolicitud())}
    />
  );
}
