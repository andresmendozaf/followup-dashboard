"use client";

import { useServidores } from "@/hooks/useServidores";
import { PanelGlobal } from "./PanelGlobal";

/**
 * Conecta PanelGlobal con la API real. Es el único componente cliente del panel:
 * necesita el navegador para consultar la API periódicamente y guardar el estado.
 */
export function PanelEnVivo() {
  const { respuesta, conexion, consultar, intervaloMs, advertenciaConfiguracion } = useServidores();
  return (
    <PanelGlobal
      respuesta={respuesta}
      conexion={conexion}
      origenDatos="api"
      alReintentar={consultar}
      actualizacion={{ intervaloMs, advertenciaConfiguracion }}
    />
  );
}
