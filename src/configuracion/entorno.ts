/**
 * Configuración del dashboard leída de variables de entorno.
 *
 * NEXT_PUBLIC_URL_API se incrusta en el código del navegador al iniciar `next dev`
 * o al ejecutar `next build`: después de cambiarla hay que reiniciar el servidor.
 * Por ser pública, nunca debe contener secretos.
 */

const EJEMPLO_URL_API = "http://127.0.0.1:3001";

export type ConfiguracionApi =
  | { readonly valida: true; readonly urlApi: string }
  | { readonly valida: false; readonly mensaje: string };

/**
 * Valida la URL base de followup-api: http(s), sin credenciales, sin ruta,
 * sin parámetros ni fragmentos. Devuelve el origen normalizado (sin "/" final).
 */
export function validarUrlApi(valor: string | undefined): ConfiguracionApi {
  const nombre = "NEXT_PUBLIC_URL_API";
  if (valor === undefined || valor.trim() === "") {
    return {
      valida: false,
      mensaje: `Falta la variable ${nombre}. Defínela en .env.local (por ejemplo ${nombre}=${EJEMPLO_URL_API}) y reinicia el dashboard.`,
    };
  }

  let url: URL;
  try {
    url = new URL(valor.trim());
  } catch {
    return { valida: false, mensaje: `${nombre} no es una URL válida (ejemplo: ${EJEMPLO_URL_API}).` };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { valida: false, mensaje: `${nombre} debe comenzar con http:// o https://.` };
  }
  if (url.username !== "" || url.password !== "") {
    return { valida: false, mensaje: `${nombre} no debe incluir usuario ni contraseña.` };
  }
  if (url.pathname !== "/" || url.search !== "" || url.hash !== "") {
    return {
      valida: false,
      mensaje: `${nombre} debe contener solo el origen de la API, sin ruta (/api/v1…), parámetros ni fragmentos. Ejemplo: ${EJEMPLO_URL_API}.`,
    };
  }

  return { valida: true, urlApi: url.origin };
}

/** Intervalo entre el fin de una consulta y el inicio de la siguiente, si no se configura otro. */
export const INTERVALO_ACTUALIZACION_PREDETERMINADO_MS = 5_000;
/** Límites: menos de 2 s satura la API sin aportar (el Daemon reporta cada 30 s); más de 60 s retrasa demasiado los cambios. */
export const INTERVALO_ACTUALIZACION_MINIMO_MS = 2_000;
export const INTERVALO_ACTUALIZACION_MAXIMO_MS = 60_000;

export interface ConfiguracionActualizacion {
  readonly intervaloMs: number;
  /** Mensaje si el valor configurado era inválido y se usa el predeterminado; null si todo está bien. */
  readonly advertencia: string | null;
}

/**
 * Valida NEXT_PUBLIC_INTERVALO_ACTUALIZACION_MS.
 * - Ausente o vacía: se usa el predeterminado (5000 ms), sin advertencia.
 * - Inválida o fuera de rango: se usa el predeterminado y se devuelve una advertencia visible.
 * Un intervalo mal escrito no debe dejar al dashboard sin datos.
 */
export function validarIntervaloActualizacion(valor: string | undefined): ConfiguracionActualizacion {
  const predeterminado = INTERVALO_ACTUALIZACION_PREDETERMINADO_MS;
  if (valor === undefined || valor.trim() === "") {
    return { intervaloMs: predeterminado, advertencia: null };
  }
  const texto = valor.trim();
  const numero = Number(texto);
  if (
    !/^\d+$/.test(texto) ||
    numero < INTERVALO_ACTUALIZACION_MINIMO_MS ||
    numero > INTERVALO_ACTUALIZACION_MAXIMO_MS
  ) {
    return {
      intervaloMs: predeterminado,
      advertencia: `NEXT_PUBLIC_INTERVALO_ACTUALIZACION_MS debe ser un entero entre ${INTERVALO_ACTUALIZACION_MINIMO_MS} y ${INTERVALO_ACTUALIZACION_MAXIMO_MS} (milisegundos); se usa ${predeterminado}.`,
    };
  }
  return { intervaloMs: numero, advertencia: null };
}

export function leerConfiguracionActualizacion(): ConfiguracionActualizacion {
  return validarIntervaloActualizacion(process.env.NEXT_PUBLIC_INTERVALO_ACTUALIZACION_MS);
}

/**
 * Configuración de la API para este build. El acceso a process.env debe ser literal
 * (process.env.NEXT_PUBLIC_URL_API) para que Next.js pueda reemplazarlo por su valor.
 */
export function leerConfiguracionApi(): ConfiguracionApi {
  return validarUrlApi(process.env.NEXT_PUBLIC_URL_API);
}
