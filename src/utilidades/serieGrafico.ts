import type { IntervaloEstadistico } from "@/tipos/historico";

/**
 * Geometría de los gráficos históricos (EA3-D2). Solo transforma lo que entrega la API en
 * posiciones de dibujo: **no calcula estadísticas**. Reglas:
 * - Cada intervalo se dibuja en su centro temporal, con el promedio (línea) y el mínimo–máximo
 *   (banda) que informó la API.
 * - Un intervalo sin muestras (count 0, métricas null) **corta** la línea: nunca se dibuja como 0
 *   ni se une a través del hueco.
 */

export type MetricaGrafico = "cpu" | "memory" | "disk";

export interface PuntoSerie {
  /** Posición del intervalo en la respuesta (para el tooltip y la tabla). */
  readonly indice: number;
  /** Centro temporal del intervalo, en ms. */
  readonly xMs: number;
  readonly avg: number;
  readonly min: number;
  readonly max: number;
}

/** Tramos de intervalos consecutivos con datos; cada intervalo sin datos inicia un tramo nuevo. */
export function tramosDeSerie(intervalos: readonly IntervaloEstadistico[], metrica: MetricaGrafico): PuntoSerie[][] {
  const tramos: PuntoSerie[][] = [];
  let actual: PuntoSerie[] = [];
  intervalos.forEach((intervalo, indice) => {
    const { avg, min, max } = intervalo[metrica];
    if (avg === null || min === null || max === null) {
      if (actual.length > 0) tramos.push(actual);
      actual = [];
      return;
    }
    actual.push({ indice, xMs: centroIntervalo(intervalo), avg, min, max });
  });
  if (actual.length > 0) tramos.push(actual);
  return tramos;
}

export function centroIntervalo(intervalo: Pick<IntervaloEstadistico, "from" | "to">): number {
  return (Date.parse(intervalo.from) + Date.parse(intervalo.to)) / 2;
}

/** Escala lineal de un dominio a un rango de píxeles. Un dominio vacío se ubica al inicio. */
export function escalaLineal(
  [d0, d1]: readonly [number, number],
  [r0, r1]: readonly [number, number],
): (valor: number) => number {
  const ancho = d1 - d0;
  return (valor) => (ancho === 0 ? r0 : r0 + ((valor - d0) / ancho) * (r1 - r0));
}

/** Pasos posibles de las marcas del eje temporal, de menor a mayor. */
const PASOS_MS = [
  60_000, 5 * 60_000, 15 * 60_000, 30 * 60_000,
  3_600_000, 3 * 3_600_000, 6 * 3_600_000, 12 * 3_600_000,
  86_400_000, 2 * 86_400_000, 7 * 86_400_000,
];

/**
 * Marcas del eje temporal: el paso más fino con como máximo `maximo` marcas, alineadas a la hora
 * local (desfaseZonaMs = ms que la hora local adelanta a UTC; en Chile, −3 h). Devuelve el paso y
 * los instantes dentro de [desde, hasta].
 */
export function marcasTiempo(
  desdeMs: number,
  hastaMs: number,
  maximo: number,
  desfaseZonaMs: number,
): { readonly pasoMs: number; readonly marcas: number[] } {
  const span = Math.max(hastaMs - desdeMs, 1);
  const pasoMs = PASOS_MS.find((paso) => span / paso <= maximo) ?? PASOS_MS[PASOS_MS.length - 1];
  const primera = Math.ceil((desdeMs + desfaseZonaMs) / pasoMs) * pasoMs - desfaseZonaMs;
  const marcas: number[] = [];
  for (let t = primera; t <= hastaMs; t += pasoMs) marcas.push(t);
  return { pasoMs, marcas };
}

/** Marcas fijas del eje de porcentaje. */
export const MARCAS_PORCENTAJE = [0, 25, 50, 75, 100] as const;

/** Índice del punto con el centro más cercano a x (búsqueda binaria; puntos ordenados por x). */
export function indiceMasCercano(xs: readonly number[], x: number): number {
  if (xs.length === 0) return -1;
  let bajo = 0;
  let alto = xs.length - 1;
  while (alto - bajo > 1) {
    const medio = (bajo + alto) >> 1;
    if (xs[medio] <= x) bajo = medio;
    else alto = medio;
  }
  return Math.abs(xs[alto] - x) < Math.abs(xs[bajo] - x) ? alto : bajo;
}

/** Atributo `d` de una polilínea SVG. */
export function rutaLinea(puntos: readonly (readonly [number, number])[]): string {
  return puntos.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
}

/** Atributo `d` de la banda: borde superior (máximos) de ida y borde inferior (mínimos) de vuelta. */
export function rutaBanda(
  superior: readonly (readonly [number, number])[],
  inferior: readonly (readonly [number, number])[],
): string {
  if (superior.length === 0) return "";
  const ida = rutaLinea(superior);
  const vuelta = [...inferior].reverse().map(([x, y]) => `L${x.toFixed(1)},${y.toFixed(1)}`).join("");
  return `${ida}${vuelta}Z`;
}
