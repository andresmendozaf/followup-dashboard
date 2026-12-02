import type { FalloReal } from "@/hooks/estadoFuente";
import { BotonReintentar } from "./BotonReintentar";
import { MensajeEstado } from "./MensajeEstado";

/** Título de un fallo según su clasificación (consultarApi), sin detalles internos. */
export function tituloFallo(fallo: FalloReal): string {
  switch (fallo.tipo) {
    case "no-encontrado":
      return "No existe en la API";
    case "red":
    case "tiempo-agotado":
      return "No se pudo conectar con la API";
    case "consulta-invalida":
      return "Parámetros inválidos";
    case "http":
      return fallo.estadoHttp === 400 ? "La API rechazó la consulta" : "La API respondió con error";
    default:
      return "La API no entregó datos válidos";
  }
}

/**
 * Error de una consulta bajo demanda (histórico, estadísticas, centro de alertas): título,
 * mensaje, motivos de un 400 si los hay y «Reintentar» (salvo que reintentar no tenga sentido).
 */
export function FalloConsultaVista({ fallo, alReintentar, nombre }: { fallo: FalloReal; alReintentar?: () => void; nombre: string }) {
  const reintentable = fallo.tipo !== "no-encontrado" && fallo.tipo !== "consulta-invalida";
  return (
    <MensajeEstado tipo="error" titulo={`${tituloFallo(fallo)}: ${nombre}`} compacto>
      <p>{fallo.mensaje}</p>
      {fallo.tipo === "http" && fallo.detalles !== undefined && (
        <ul className="mt-2 list-inside list-disc text-left">
          {fallo.detalles.map((detalle) => (
            <li key={detalle}>{detalle}</li>
          ))}
        </ul>
      )}
      {reintentable && alReintentar !== undefined && (
        <div className="mt-4">
          <BotonReintentar alReintentar={alReintentar} />
        </div>
      )}
    </MensajeEstado>
  );
}
