import type { EstadoConexionApi, OrigenDatos } from "@/tipos/conexion";
import { formatearHora, formatearIntervalo } from "@/utilidades/formato";

interface PropiedadesIndicadorConexionApi {
  conexion: EstadoConexionApi;
  origenDatos: OrigenDatos;
  /** Intervalo de actualización automática; solo con datos reales. */
  intervaloActualizacionMs?: number;
}

const PUNTOS: Record<EstadoConexionApi["tipo"], string> = {
  cargando: "bg-slate-400 animate-pulse",
  conectada: "bg-emerald-500",
  "sin-conexion": "bg-amber-500",
  "error-consulta": "bg-rose-500",
};

function describirTitulo(conexion: EstadoConexionApi): string {
  switch (conexion.tipo) {
    case "cargando":
      return "Consultando la API…";
    case "conectada":
      return conexion.reconectadaEn === undefined ? "API conectada" : "Conexión restablecida";
    case "sin-conexion":
      return "Sin conexión con la API";
    case "error-consulta":
      return "La API respondió con error";
  }
}

function describirDetalle(conexion: EstadoConexionApi, intervaloMs: number | undefined): string {
  const cada = intervaloMs === undefined ? "" : ` · cada ${formatearIntervalo(intervaloMs)}`;
  switch (conexion.tipo) {
    case "cargando":
      return "Primera consulta en curso";
    case "conectada":
      return `Última consulta: ${formatearHora(conexion.ultimaConsultaExitosa)}${cada}`;
    case "sin-conexion":
    case "error-consulta": {
      const ultimoDato =
        conexion.ultimaConsultaExitosa === null
          ? "Sin datos recibidos"
          : `Último dato válido: ${formatearHora(conexion.ultimaConsultaExitosa)}`;
      return intervaloMs === undefined
        ? ultimoDato
        : `${ultimoDato} · reintento cada ${formatearIntervalo(intervaloMs)}`;
    }
  }
}

/**
 * Estado de la comunicación dashboard → API (no de los equipos).
 * En modo demostración lo indica de forma explícita: ahí no existe una consulta real.
 */
export function IndicadorConexionApi({ conexion, origenDatos, intervaloActualizacionMs }: PropiedadesIndicadorConexionApi) {
  const esDemostracion = origenDatos === "demostracion";
  const titulo = esDemostracion ? `${describirTitulo(conexion)} (simulado)` : describirTitulo(conexion);
  const detalle = esDemostracion
    ? "Escenario ficticio, sin consulta real"
    : describirDetalle(conexion, intervaloActualizacionMs);

  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
      <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${PUNTOS[conexion.tipo]}`} />
      <div className="leading-tight">
        {/* Solo el título es una región anunciada: la hora del detalle cambia en cada consulta. */}
        <p role="status" className="text-sm font-medium text-slate-900 dark:text-slate-100">
          {titulo}
        </p>
        <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{detalle}</p>
      </div>
    </div>
  );
}
