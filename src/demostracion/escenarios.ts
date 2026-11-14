/**
 * DATOS DEMOSTRATIVOS. No provienen de la API ni de PostgreSQL.
 *
 * Se usan solo en la ruta /demostracion, para revisar el diseño en todos sus estados
 * sin depender de la API. Cada respuesta respeta exactamente el contrato
 * RespuestaServidores; los valores de CPU, RAM y disco son inventados.
 */
import type { EstadoConexionApi } from "@/tipos/conexion";
import type { RespuestaServidores, Servidor } from "@/tipos/servidores";

/** Instante fijo del "reloj de la API" demostrativo: hace las pantallas reproducibles. */
const GENERADO_EN = "2026-11-03T15:30:05.000Z";
const INTERVALOS_TOLERADOS = 3;

interface DatosEquipoDemostrativo {
  readonly daemonId: string;
  /** Segundos entre la última comunicación y GENERADO_EN. */
  readonly segundosDesdeUltimoContacto: number;
  readonly horasDesdePrimerRegistro: number;
  readonly intervalMs: number;
  readonly cpu: number;
  readonly ram: number;
  readonly disco: number;
  /** clockSkewMs del último reporte (receivedAt − sentAt). Por defecto 40 ms (solo latencia). */
  readonly desfaseRelojMs?: number;
}

function restarMilisegundos(fechaIso: string, milisegundos: number): string {
  return new Date(Date.parse(fechaIso) - milisegundos).toISOString();
}

/**
 * Construye un equipo coherente con las reglas de la API: offlineAt y status se
 * derivan igual que en followup-api/src/servers/server-status.ts. Solo se usa para
 * fabricar datos demostrativos; con datos reales el estado siempre lo decide la API.
 */
function crearEquipoDemostrativo(datos: DatosEquipoDemostrativo): Servidor {
  const lastContactAt = restarMilisegundos(GENERADO_EN, datos.segundosDesdeUltimoContacto * 1000);
  const offlineAtMs = Date.parse(lastContactAt) + datos.intervalMs * INTERVALOS_TOLERADOS;
  const desfaseRelojMs = datos.desfaseRelojMs ?? 40;
  const sentAt = restarMilisegundos(lastContactAt, desfaseRelojMs);

  return {
    daemonId: datos.daemonId,
    status: Date.parse(GENERADO_EN) <= offlineAtMs ? "online" : "offline",
    firstSeenAt: restarMilisegundos(GENERADO_EN, datos.horasDesdePrimerRegistro * 3_600_000),
    lastContactAt,
    intervalMs: datos.intervalMs,
    offlineAt: new Date(offlineAtMs).toISOString(),
    latestReport: {
      sentAt,
      receivedAt: lastContactAt,
      clockSkewMs: desfaseRelojMs,
      resources: {
        cpuUsagePercent: datos.cpu,
        memoryUsagePercent: datos.ram,
        diskUsagePercent: datos.disco,
        timestamp: restarMilisegundos(sentAt, 250),
      },
    },
  };
}

function crearRespuesta(servidores: Servidor[]): RespuestaServidores {
  return {
    generatedAt: GENERADO_EN,
    offlineAfterMissedIntervals: INTERVALOS_TOLERADOS,
    // El contrato entrega los equipos ordenados por daemonId.
    servers: [...servidores].sort((a, b) => (a.daemonId < b.daemonId ? -1 : 1)),
  };
}

const equipoOnline = crearEquipoDemostrativo({
  daemonId: "followup-local-01",
  segundosDesdeUltimoContacto: 12,
  horasDesdePrimerRegistro: 26,
  intervalMs: 30_000,
  cpu: 25.4,
  ram: 61.8,
  disco: 9.5,
});

const equipoOfflineReciente = crearEquipoDemostrativo({
  daemonId: "followup-local-01",
  segundosDesdeUltimoContacto: 7 * 60,
  horasDesdePrimerRegistro: 26,
  intervalMs: 30_000,
  cpu: 18.2,
  ram: 57.1,
  disco: 9.5,
});

const variosEquipos = [
  equipoOnline,
  crearEquipoDemostrativo({
    daemonId: "followup-local-02",
    segundosDesdeUltimoContacto: 4,
    horasDesdePrimerRegistro: 3,
    intervalMs: 30_000,
    cpu: 91.2,
    ram: 88.7,
    disco: 47.3,
  }),
  crearEquipoDemostrativo({
    daemonId: "followup-tienda-03",
    segundosDesdeUltimoContacto: 4 * 60,
    horasDesdePrimerRegistro: 72,
    intervalMs: 30_000,
    cpu: 33.0,
    ram: 45.6,
    disco: 71.9,
    // Reloj del Daemon atrasado 7 min: muestra el aviso informativo de desfase.
    desfaseRelojMs: 7 * 60_000,
  }),
  crearEquipoDemostrativo({
    daemonId: "followup-tienda-04",
    segundosDesdeUltimoContacto: 2 * 24 * 3600,
    horasDesdePrimerRegistro: 240,
    intervalMs: 60_000,
    // Valores extremos (0 % y 100 %) para revisar barras y formato en ambos límites.
    cpu: 0,
    ram: 22.4,
    disco: 100,
  }),
];

const conexionCorrecta: EstadoConexionApi = {
  tipo: "conectada",
  ultimaConsultaExitosa: GENERADO_EN,
};

export interface EscenarioDemostrativo {
  readonly id: string;
  readonly nombre: string;
  readonly respuesta: RespuestaServidores | null;
  readonly conexion: EstadoConexionApi;
}

export const ESCENARIOS_DEMOSTRATIVOS: readonly EscenarioDemostrativo[] = [
  {
    id: "varios",
    nombre: "Varios equipos",
    respuesta: crearRespuesta(variosEquipos),
    conexion: conexionCorrecta,
  },
  {
    id: "online",
    nombre: "Un equipo online",
    respuesta: crearRespuesta([equipoOnline]),
    conexion: conexionCorrecta,
  },
  {
    id: "offline",
    nombre: "Un equipo offline",
    respuesta: crearRespuesta([equipoOfflineReciente]),
    conexion: conexionCorrecta,
  },
  {
    id: "vacio",
    nombre: "Sin equipos",
    respuesta: crearRespuesta([]),
    conexion: conexionCorrecta,
  },
  {
    id: "cargando",
    nombre: "Cargando",
    respuesta: null,
    conexion: { tipo: "cargando" },
  },
  {
    id: "error",
    nombre: "Error de conexión",
    respuesta: null,
    conexion: {
      tipo: "sin-conexion",
      mensaje:
        "No se pudo contactar con followup-api en http://127.0.0.1:3001. Verifica que la API esté en ejecución.",
      ultimaConsultaExitosa: null,
    },
  },
  {
    id: "error-api",
    nombre: "Error de la API (503)",
    respuesta: null,
    conexion: {
      tipo: "error-consulta",
      mensaje:
        "La API está en ejecución, pero su almacenamiento (PostgreSQL) no está disponible temporalmente (HTTP 503).",
      ultimaConsultaExitosa: null,
    },
  },
  {
    id: "desactualizado",
    nombre: "Datos desactualizados",
    respuesta: crearRespuesta(variosEquipos),
    conexion: {
      tipo: "sin-conexion",
      mensaje: "No se pudo contactar con followup-api en http://127.0.0.1:3001.",
      ultimaConsultaExitosa: GENERADO_EN,
    },
  },
];

/** Devuelve el escenario pedido o, si no existe, el primero ("Varios equipos"). */
export function obtenerEscenario(id: string | undefined): EscenarioDemostrativo {
  return ESCENARIOS_DEMOSTRATIVOS.find((escenario) => escenario.id === id) ?? ESCENARIOS_DEMOSTRATIVOS[0];
}
