import { PanelEnVivo } from "@/componentes/panel/PanelEnVivo";

/**
 * Página principal (Server Component): dashboard con datos reales de followup-api.
 * La consulta ocurre en el navegador, dentro de PanelEnVivo (componente cliente).
 * Los escenarios ficticios están en /demostracion.
 */
export default function Pagina() {
  return <PanelEnVivo />;
}
