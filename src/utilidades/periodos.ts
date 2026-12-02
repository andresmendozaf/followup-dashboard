import type { IntervaloEstadisticas } from "@/tipos/historico";
import {
  contarIntervalos,
  DURACION_INTERVALO_MS,
  MAXIMO_INTERVALOS_ESTADISTICAS,
} from "../servicios/consultasHistorico.ts";

/**
 * Selección de períodos para el histórico y las estadísticas de un dispositivo (EA3-D2).
 * Los períodos se envían siempre con from y to explícitos: así las estadísticas y el histórico
 * describen exactamente el mismo rango, y los cursores conservan ese rango entre páginas.
 * No consulta la hora por sí mismo: quien llama entrega `ahoraMs`.
 */

export type IdPeriodo = "1h" | "6h" | "24h" | "7d" | "30d";

export interface PeriodoPredefinido {
  readonly id: IdPeriodo;
  readonly nombre: string;
  readonly duracionMs: number;
  /** Intervalo de agrupación sugerido: entre 60 y 168 puntos, legible en escritorio. */
  readonly intervalo: IntervaloEstadisticas;
}

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;

export const PERIODOS_PREDEFINIDOS: readonly PeriodoPredefinido[] = [
  { id: "1h", nombre: "Última hora", duracionMs: HORA, intervalo: "1m" },
  { id: "6h", nombre: "Últimas 6 horas", duracionMs: 6 * HORA, intervalo: "5m" },
  { id: "24h", nombre: "Últimas 24 horas", duracionMs: DIA, intervalo: "15m" },
  { id: "7d", nombre: "Últimos 7 días", duracionMs: 7 * DIA, intervalo: "1h" },
  { id: "30d", nombre: "Últimos 30 días", duracionMs: 30 * DIA, intervalo: "6h" },
];

export const PERIODO_PREDETERMINADO: IdPeriodo = "24h";

/** Período aplicado: rango [from, to) en ISO UTC y el intervalo de las estadísticas. */
export interface PeriodoAplicado {
  readonly from: string;
  readonly to: string;
  readonly intervalo: IntervaloEstadisticas;
  /** Período predefinido de origen, o null si es personalizado. */
  readonly predefinido: IdPeriodo | null;
}

/** to = ahora truncado al segundo; from = to − duración. */
export function periodoDesdePredefinido(id: IdPeriodo, ahoraMs: number): PeriodoAplicado {
  const periodo = PERIODOS_PREDEFINIDOS.find((p) => p.id === id) ?? PERIODOS_PREDEFINIDOS[2];
  const hasta = Math.floor(ahoraMs / 1000) * 1000;
  return {
    from: new Date(hasta - periodo.duracionMs).toISOString(),
    to: new Date(hasta).toISOString(),
    intervalo: periodo.intervalo,
    predefinido: periodo.id,
  };
}

const ORDEN_INTERVALOS = Object.keys(DURACION_INTERVALO_MS) as IntervaloEstadisticas[];

/** Intervalos que la API acepta para el rango (como máximo 1000 intervalos, regla del contrato). */
export function intervalosValidos(from: string, to: string): IntervaloEstadisticas[] {
  return ORDEN_INTERVALOS.filter((intervalo) => contarIntervalos(from, to, intervalo) <= MAXIMO_INTERVALOS_ESTADISTICAS);
}

/** Máximo de puntos que se consideran legibles en un gráfico de escritorio. */
export const PUNTOS_LEGIBLES = 240;

/** El intervalo más fino con hasta 240 puntos; si ninguno, el más fino que la API acepte. */
export function intervaloSugerido(from: string, to: string): IntervaloEstadisticas {
  const validos = intervalosValidos(from, to);
  return validos.find((intervalo) => contarIntervalos(from, to, intervalo) <= PUNTOS_LEGIBLES) ?? validos[0] ?? "1d";
}

// --- Rango personalizado (campos datetime-local, en la hora local del navegador) ------------

const PATRON_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

/** "2026-11-30T10:00" (hora local) → ISO UTC con "Z"; null si no es una fecha válida. */
export function isoDesdeLocal(valor: string): string | null {
  if (!PATRON_LOCAL.test(valor)) return null;
  const instante = new Date(valor).getTime();
  return Number.isNaN(instante) ? null : new Date(instante).toISOString();
}

/** ISO UTC → valor para un campo datetime-local ("YYYY-MM-DDTHH:mm", hora local). */
export function localDesdeIso(iso: string): string {
  const fecha = new Date(iso);
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}T${dos(fecha.getHours())}:${dos(fecha.getMinutes())}`;
}

export type ResultadoPeriodoPersonalizado =
  | { readonly valido: true; readonly periodo: PeriodoAplicado }
  | { readonly valido: false; readonly problema: string };

/**
 * Valida un rango personalizado. El intervalo pedido se usa si la API lo acepta para ese rango;
 * si no se indica, se sugiere uno.
 */
export function periodoPersonalizado(
  desdeLocal: string,
  hastaLocal: string,
  intervalo?: IntervaloEstadisticas,
): ResultadoPeriodoPersonalizado {
  const from = isoDesdeLocal(desdeLocal);
  const to = isoDesdeLocal(hastaLocal);
  if (from === null) return { valido: false, problema: "Indica una fecha y hora de inicio válidas." };
  if (to === null) return { valido: false, problema: "Indica una fecha y hora de término válidas." };
  if (!(Date.parse(from) < Date.parse(to))) return { valido: false, problema: "El inicio debe ser anterior al término." };
  const validos = intervalosValidos(from, to);
  if (validos.length === 0) return { valido: false, problema: "El período es demasiado largo para agruparlo (máximo 1000 días)." };
  if (intervalo !== undefined && !validos.includes(intervalo)) {
    return { valido: false, problema: `Con ese período, la API no acepta intervalos de ${intervalo}: elige uno mayor.` };
  }
  return { valido: true, periodo: { from, to, intervalo: intervalo ?? intervaloSugerido(from, to), predefinido: null } };
}

/** Clave estable de un período (para reiniciar consultas y paginación al cambiarlo). */
export function clavePeriodo(periodo: PeriodoAplicado): string {
  return `${periodo.from}|${periodo.to}|${periodo.intervalo}`;
}
