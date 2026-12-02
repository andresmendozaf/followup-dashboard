/**
 * Navegación por páginas con cursores opacos (EA3-D2 y D3). La API solo entrega el cursor de la
 * página siguiente; para volver atrás se guardan los cursores ya usados. El cursor de la primera
 * página es `undefined` (sin `before`). Los cursores nunca se interpretan ni se construyen.
 * Inmutable: cada operación devuelve un estado nuevo.
 */
export interface EstadoPaginacion {
  /** Cursor (before) de cada página visitada; posición 0 = primera página. */
  readonly cursores: readonly (string | undefined)[];
  readonly indice: number;
}

export const PAGINACION_INICIAL: EstadoPaginacion = { cursores: [undefined], indice: 0 };

/** Cursor a enviar en `before` para la página actual. */
export function cursorActual(estado: EstadoPaginacion): string | undefined {
  return estado.cursores[estado.indice];
}

/** Número de página para mostrar (1 = primera). */
export function numeroPagina(estado: EstadoPaginacion): number {
  return estado.indice + 1;
}

/**
 * Avanza con el nextCursor de la respuesta actual. Descarta lo que hubiera "adelante" (si se
 * retrocedió y los datos cambiaron, el camino nuevo reemplaza al anterior). Con null no avanza.
 */
export function avanzar(estado: EstadoPaginacion, nextCursor: string | null): EstadoPaginacion {
  if (nextCursor === null) return estado;
  return { cursores: [...estado.cursores.slice(0, estado.indice + 1), nextCursor], indice: estado.indice + 1 };
}

export function retroceder(estado: EstadoPaginacion): EstadoPaginacion {
  return estado.indice === 0 ? estado : { ...estado, indice: estado.indice - 1 };
}

export function hayAnterior(estado: EstadoPaginacion): boolean {
  return estado.indice > 0;
}

/** Al cambiar los filtros o el período, la paginación vuelve a la primera página. */
export function reiniciar(): EstadoPaginacion {
  return PAGINACION_INICIAL;
}
