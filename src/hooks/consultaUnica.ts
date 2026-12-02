/**
 * Consulta bajo demanda donde **gana la última** (EA3-D2 y D3): cada ejecución cancela la
 * anterior, y un resultado tardío de una consulta reemplazada o cancelada nunca se entrega.
 * Resuelve las respuestas fuera de orden al cambiar rápido de período, filtro o página.
 * No hay temporizadores: las consultas históricas no hacen polling.
 * No depende de React: se prueba con node:test.
 */
export interface ConsultaUnica<Resultado> {
  /** Cancela la consulta en curso (si la hay) y ejecuta esta; solo su resultado se entrega. */
  ejecutar(consultar: (senal: AbortSignal) => Promise<Resultado>, alResultado: (resultado: Resultado) => void): void;
  /** Cancela la consulta en curso; su resultado, si llega, se descarta. */
  cancelar(): void;
}

export function crearConsultaUnica<Resultado>(): ConsultaUnica<Resultado> {
  let controlador: AbortController | null = null;
  let generacion = 0;

  return {
    ejecutar(consultar, alResultado) {
      controlador?.abort();
      const propio = new AbortController();
      controlador = propio;
      generacion += 1;
      const estaGeneracion = generacion;
      const entregar = (resultado: Resultado) => {
        if (estaGeneracion === generacion && !propio.signal.aborted) {
          alResultado(resultado);
        }
      };
      consultar(propio.signal).then(entregar, () => {
        // Los servicios no lanzan; si algo lo hiciera, se ignora en vez de romper la vista.
      });
    },
    cancelar() {
      controlador?.abort();
      controlador = null;
      generacion += 1;
    },
  };
}
