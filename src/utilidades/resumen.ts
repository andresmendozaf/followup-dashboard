import type { Servidor } from "@/tipos/servidores";

export interface ResumenServidores {
  readonly registrados: number;
  readonly online: number;
  readonly offline: number;
}

/**
 * Cuenta los equipos por estado. El estado lo calculó la API; aquí solo se suma,
 * nunca se recalcula con el reloj del navegador.
 */
export function resumirServidores(servidores: readonly Servidor[]): ResumenServidores {
  const online = servidores.filter((servidor) => servidor.status === "online").length;
  return {
    registrados: servidores.length,
    online,
    offline: servidores.length - online,
  };
}
