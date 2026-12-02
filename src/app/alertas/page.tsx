import type { Metadata } from "next";
import { CentroAlertas } from "@/componentes/alertas/CentroAlertas";
import { formularioDesdeEnlace } from "@/utilidades/filtrosCentroAlertas";
import { filtrosEnlaceDesdeParametros } from "@/utilidades/rutas";

export const metadata: Metadata = { title: "FollowUP · Centro de alertas" };

/**
 * Centro avanzado de alertas (EA3-D3). Los filtros iniciales pueden llegar en la URL
 * (?daemonId=&status=&kind=&severity=); se leen en el servidor y se validan antes de usarlos.
 */
export default async function PaginaCentroAlertas({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filtros = filtrosEnlaceDesdeParametros(await searchParams);
  return <CentroAlertas formularioInicial={formularioDesdeEnlace(filtros)} />;
}
