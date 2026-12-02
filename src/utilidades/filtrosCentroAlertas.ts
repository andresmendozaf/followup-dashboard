import type { EstadoAlerta, FiltrosAlertas, SeveridadAlerta, TipoAlerta } from "@/tipos/alertas";
import { isoDesdeLocal } from "./periodos.ts";
import type { FiltrosEnlaceAlertas } from "./rutas.ts";

/**
 * Filtros del centro de alertas (EA3-D3). El formulario se edita libremente y solo se aplica con
 * «Aplicar»: así cada cambio aplicado reinicia la paginación y no se consulta en cada tecla.
 * Solo admite los filtros del contrato de GET /api/v1/alerts (status, daemonId, kind, severity,
 * from/to sobre detectedAt, activeFrom/activeTo de solapamiento y limit). No calcula nada.
 */

export const LIMITES_PAGINA_ALERTAS = [20, 50, 100] as const;

export interface FormularioAlertas {
  readonly status: "todas" | EstadoAlerta;
  /** "" = todos los dispositivos. */
  readonly daemonId: string;
  readonly kind: "todos" | TipoAlerta;
  readonly severity: "todas" | SeveridadAlerta;
  /** Campos datetime-local (hora local del navegador); "" = sin límite. */
  readonly detectadaDesde: string;
  readonly detectadaHasta: string;
  readonly activaDesde: string;
  readonly activaHasta: string;
  readonly limite: number;
}

export const FORMULARIO_INICIAL: FormularioAlertas = {
  status: "todas",
  daemonId: "",
  kind: "todos",
  severity: "todas",
  detectadaDesde: "",
  detectadaHasta: "",
  activaDesde: "",
  activaHasta: "",
  limite: 20,
};

/** Formulario a partir de un enlace (por ejemplo, desde el detalle de un dispositivo). */
export function formularioDesdeEnlace(enlace: FiltrosEnlaceAlertas): FormularioAlertas {
  return {
    ...FORMULARIO_INICIAL,
    ...(enlace.daemonId !== undefined ? { daemonId: enlace.daemonId } : {}),
    ...(enlace.status !== undefined ? { status: enlace.status } : {}),
    ...(enlace.kind !== undefined ? { kind: enlace.kind } : {}),
    ...(enlace.severity !== undefined ? { severity: enlace.severity } : {}),
  };
}

export type ResultadoFiltros =
  | { readonly valido: true; readonly filtros: FiltrosAlertas }
  | { readonly valido: false; readonly problemas: readonly string[] };

function fecha(valor: string, nombre: string, problemas: string[]): string | undefined {
  if (valor === "") return undefined;
  const iso = isoDesdeLocal(valor);
  if (iso === null) problemas.push(`${nombre}: fecha y hora inválidas.`);
  return iso ?? undefined;
}

/**
 * Convierte el formulario en filtros de la API. Reglas del contrato:
 * - Detectadas entre: from y to **incluidos** sobre detectedAt; from no puede ser posterior a to.
 * - Activas durante: solapamiento **semiabierto** [activeFrom, activeTo); activeFrom < activeTo.
 * Cada extremo es opcional; ambos tipos de período pueden combinarse.
 */
export function filtrosDesdeFormulario(formulario: FormularioAlertas): ResultadoFiltros {
  const problemas: string[] = [];
  const from = fecha(formulario.detectadaDesde, "Detectadas desde", problemas);
  const to = fecha(formulario.detectadaHasta, "Detectadas hasta", problemas);
  const activeFrom = fecha(formulario.activaDesde, "Activas desde", problemas);
  const activeTo = fecha(formulario.activaHasta, "Activas hasta", problemas);
  if (from !== undefined && to !== undefined && Date.parse(from) > Date.parse(to)) {
    problemas.push("Detectadas: el inicio no puede ser posterior al término.");
  }
  if (activeFrom !== undefined && activeTo !== undefined && !(Date.parse(activeFrom) < Date.parse(activeTo))) {
    problemas.push("Activas durante: el inicio debe ser anterior al término (el término no se incluye).");
  }
  if (!(LIMITES_PAGINA_ALERTAS as readonly number[]).includes(formulario.limite)) {
    problemas.push("Alertas por página: valor no admitido.");
  }
  if (problemas.length > 0) return { valido: false, problemas };
  return {
    valido: true,
    filtros: {
      ...(formulario.status !== "todas" ? { status: formulario.status } : {}),
      ...(formulario.daemonId !== "" ? { daemonId: formulario.daemonId } : {}),
      ...(formulario.kind !== "todos" ? { kind: formulario.kind } : {}),
      ...(formulario.severity !== "todas" ? { severity: formulario.severity } : {}),
      ...(from !== undefined ? { from } : {}),
      ...(to !== undefined ? { to } : {}),
      ...(activeFrom !== undefined ? { activeFrom } : {}),
      ...(activeTo !== undefined ? { activeTo } : {}),
      limit: formulario.limite,
    },
  };
}

/** Clave estable de los filtros aplicados: si cambia, la paginación vuelve a la primera página. */
export function claveFiltrosAlertas(filtros: FiltrosAlertas): string {
  const { status, daemonId, kind, severity, from, to, activeFrom, activeTo, limit } = filtros;
  return JSON.stringify([status, daemonId, kind, severity, from, to, activeFrom, activeTo, limit]);
}

/** true si hay algún filtro aplicado además del tamaño de página. */
export function hayFiltrosAplicados(filtros: FiltrosAlertas): boolean {
  return Object.entries(filtros).some(([clave, valor]) => clave !== "limit" && clave !== "before" && valor !== undefined);
}

const ESTADO: Record<EstadoAlerta, string> = { active: "activas", resolved: "resueltas" };
const TIPO: Record<TipoAlerta, string> = {
  cpu_high: "CPU alta",
  memory_high: "RAM alta",
  disk_high: "Disco alto",
  offline: "Sin conexión",
};
const SEVERIDAD: Record<SeveridadAlerta, string> = { warning: "advertencia", critical: "crítica" };

/**
 * Descripción legible de los filtros aplicados (una frase por filtro). Las fechas se
 * formatean con la función recibida (hora local).
 */
export function describirFiltros(filtros: FiltrosAlertas, formatearFecha: (iso: string) => string): string[] {
  const partes: string[] = [];
  if (filtros.status !== undefined) partes.push(`Solo ${ESTADO[filtros.status]}`);
  if (filtros.daemonId !== undefined) partes.push(`Dispositivo ${filtros.daemonId}`);
  if (filtros.kind !== undefined) partes.push(`Tipo: ${TIPO[filtros.kind]}`);
  if (filtros.severity !== undefined) partes.push(`Severidad ${SEVERIDAD[filtros.severity]}`);
  if (filtros.from !== undefined || filtros.to !== undefined) {
    partes.push(
      `Detectadas ${filtros.from === undefined ? "" : `desde ${formatearFecha(filtros.from)} `}${
        filtros.to === undefined ? "" : `hasta ${formatearFecha(filtros.to)} `
      }(incluidos)`.replace(/\s+\(/, " ("),
    );
  }
  if (filtros.activeFrom !== undefined || filtros.activeTo !== undefined) {
    partes.push(
      `Activas en algún momento ${filtros.activeFrom === undefined ? "" : `desde ${formatearFecha(filtros.activeFrom)} `}${
        filtros.activeTo === undefined ? "" : `hasta antes de ${formatearFecha(filtros.activeTo)}`
      }`.trim(),
    );
  }
  return partes;
}
