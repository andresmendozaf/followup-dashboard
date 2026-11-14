import type { RespuestaServidores } from "@/tipos/servidores";

// Comprobación en tiempo de ejecución de la respuesta de GET /api/v1/servers.
// TypeScript solo verifica tipos al compilar; lo que llega por la red puede ser cualquier cosa.
// Se comprueban los campos que usa la interfaz, sin rechazar campos adicionales.

type Objeto = Record<string, unknown>;

function esObjeto(valor: unknown): valor is Objeto {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function esFecha(valor: unknown): boolean {
  return typeof valor === "string" && !Number.isNaN(Date.parse(valor));
}

function esNumero(valor: unknown): boolean {
  return typeof valor === "number" && Number.isFinite(valor);
}

function esPorcentaje(valor: unknown): boolean {
  return esNumero(valor) && (valor as number) >= 0 && (valor as number) <= 100;
}

/** Devuelve la descripción del primer problema encontrado, o null si el servidor es válido. */
function problemaEnServidor(servidor: unknown): string | null {
  if (!esObjeto(servidor)) return "no es un objeto";
  if (typeof servidor.daemonId !== "string" || servidor.daemonId === "") return "daemonId ausente";
  if (servidor.status !== "online" && servidor.status !== "offline") return "status distinto de online/offline";
  for (const campo of ["firstSeenAt", "lastContactAt", "offlineAt"]) {
    if (!esFecha(servidor[campo])) return `${campo} no es una fecha`;
  }
  if (!esNumero(servidor.intervalMs)) return "intervalMs no es un número";

  const reporte = servidor.latestReport;
  if (!esObjeto(reporte)) return "latestReport ausente";
  if (!esFecha(reporte.sentAt) || !esFecha(reporte.receivedAt)) return "fechas de latestReport inválidas";
  if (!esNumero(reporte.clockSkewMs)) return "clockSkewMs no es un número";

  const recursos = reporte.resources;
  if (!esObjeto(recursos)) return "latestReport.resources ausente";
  for (const campo of ["cpuUsagePercent", "memoryUsagePercent", "diskUsagePercent"]) {
    if (!esPorcentaje(recursos[campo])) return `${campo} no es un porcentaje entre 0 y 100`;
  }
  if (!esFecha(recursos.timestamp)) return "resources.timestamp no es una fecha";
  return null;
}

export type ResultadoValidacion =
  | { readonly valida: true; readonly respuesta: RespuestaServidores }
  | { readonly valida: false; readonly problema: string };

export function validarRespuestaServidores(cuerpo: unknown): ResultadoValidacion {
  if (!esObjeto(cuerpo)) {
    return { valida: false, problema: "el cuerpo no es un objeto JSON" };
  }
  if (!esFecha(cuerpo.generatedAt)) {
    return { valida: false, problema: "generatedAt ausente o inválido" };
  }
  if (!esNumero(cuerpo.offlineAfterMissedIntervals)) {
    return { valida: false, problema: "offlineAfterMissedIntervals ausente" };
  }
  if (!Array.isArray(cuerpo.servers)) {
    return { valida: false, problema: "servers no es una lista" };
  }
  const identificadoresVistos = new Set<string>();
  for (const [posicion, servidor] of cuerpo.servers.entries()) {
    const problema = problemaEnServidor(servidor);
    if (problema !== null) {
      return { valida: false, problema: `servers[${posicion}]: ${problema}` };
    }
    // daemonId identifica al equipo (y es la key de React): no puede repetirse.
    const daemonId = (servidor as Objeto).daemonId as string;
    if (identificadoresVistos.has(daemonId)) {
      return { valida: false, problema: `servers[${posicion}]: daemonId "${daemonId}" repetido` };
    }
    identificadoresVistos.add(daemonId);
  }
  // Tras las comprobaciones anteriores, la forma coincide con el contrato.
  return { valida: true, respuesta: cuerpo as unknown as RespuestaServidores };
}
