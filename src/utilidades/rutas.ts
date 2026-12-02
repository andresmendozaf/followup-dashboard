import type { EstadoAlerta, SeveridadAlerta, TipoAlerta } from "@/tipos/alertas";

/**
 * Rutas de navegación del dashboard (EA3-D2 y D3). Navegación de escritorio en cuatro áreas:
 * Resumen general (/), Dispositivos (inventario y /dispositivos/{daemonId}), Alertas (/alertas)
 * y Salud operativa (/salud, EA3-D4: salud de la API y completitud del monitoreo).
 */

export const RUTA_RESUMEN = "/";
/** El inventario está en el resumen; el ancla lleva directo a él. */
export const RUTA_INVENTARIO = "/#inventario";
export const RUTA_CENTRO_ALERTAS = "/alertas";
export const RUTA_SALUD = "/salud";
/** Ancla de la completitud dentro de Salud operativa. */
export const RUTA_COMPLETITUD = "/salud#completitud";

/** Patrón de daemonId del contrato; "." y ".." se excluyen porque alteran la ruta. */
const PATRON_DAEMON_ID = /^[A-Za-z0-9._-]{1,64}$/;

export function esDaemonIdNavegable(valor: string): boolean {
  return PATRON_DAEMON_ID.test(valor) && valor !== "." && valor !== "..";
}

/** /dispositivos/{daemonId}, con el identificador codificado como segmento de ruta. */
export function rutaDetalleDispositivo(daemonId: string): string {
  return `/dispositivos/${encodeURIComponent(daemonId)}`;
}

/**
 * Segmento recibido en la ruta dinámica. Puede llegar codificado según el origen de la
 * navegación; se decodifica una vez y, si no es válido, devuelve null (página de inexistente).
 */
export function daemonIdDesdeSegmento(segmento: string): string | null {
  let valor = segmento;
  try {
    valor = decodeURIComponent(segmento);
  } catch {
    return null;
  }
  return esDaemonIdNavegable(valor) ? valor : null;
}

/** Filtros iniciales del centro de alertas que se pueden fijar desde un enlace. */
export interface FiltrosEnlaceAlertas {
  readonly daemonId?: string;
  readonly status?: EstadoAlerta;
  readonly kind?: TipoAlerta;
  readonly severity?: SeveridadAlerta;
}

const ESTADOS: readonly string[] = ["active", "resolved"];
const TIPOS: readonly string[] = ["cpu_high", "memory_high", "disk_high", "offline"];
const SEVERIDADES: readonly string[] = ["warning", "critical"];

/** /alertas con filtros iniciales opcionales (solo los admitidos por la API, en orden fijo). */
export function rutaCentroAlertas(filtros: FiltrosEnlaceAlertas = {}): string {
  const parametros = new URLSearchParams();
  if (filtros.daemonId !== undefined) parametros.set("daemonId", filtros.daemonId);
  if (filtros.status !== undefined) parametros.set("status", filtros.status);
  if (filtros.kind !== undefined) parametros.set("kind", filtros.kind);
  if (filtros.severity !== undefined) parametros.set("severity", filtros.severity);
  const consulta = parametros.toString();
  return consulta === "" ? RUTA_CENTRO_ALERTAS : `${RUTA_CENTRO_ALERTAS}?${consulta}`;
}

/**
 * Lee los filtros iniciales de los searchParams de /alertas. Ignora valores desconocidos,
 * repetidos (arreglos) o mal formados: un enlace manipulado nunca produce una consulta inválida.
 */
export function filtrosEnlaceDesdeParametros(
  parametros: Readonly<Record<string, string | string[] | undefined>>,
): FiltrosEnlaceAlertas {
  const texto = (clave: string): string | undefined => {
    const valor = parametros[clave];
    return typeof valor === "string" ? valor : undefined;
  };
  const daemonId = texto("daemonId");
  const status = texto("status");
  const kind = texto("kind");
  const severity = texto("severity");
  return {
    ...(daemonId !== undefined && esDaemonIdNavegable(daemonId) ? { daemonId } : {}),
    ...(status !== undefined && ESTADOS.includes(status) ? { status: status as EstadoAlerta } : {}),
    ...(kind !== undefined && TIPOS.includes(kind) ? { kind: kind as TipoAlerta } : {}),
    ...(severity !== undefined && SEVERIDADES.includes(severity) ? { severity: severity as SeveridadAlerta } : {}),
  };
}
