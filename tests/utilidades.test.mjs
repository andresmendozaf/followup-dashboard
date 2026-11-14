// Funciones puras de presentación: formato, desfase de reloj y resumen de equipos.
import { test } from "node:test";
import assert from "node:assert/strict";

// La zona horaria se fija antes de importar formato.ts, que crea sus formateadores al cargarse.
process.env.TZ = "UTC";
const {
  formatearDuracion,
  formatearFechaHora,
  formatearHora,
  formatearIntervalo,
  formatearPorcentaje,
  formatearTiempoRestante,
  formatearTiempoTranscurrido,
} = await import("../src/utilidades/formato.ts");
const { interpretarDesfaseReloj } = await import("../src/utilidades/desfaseReloj.ts");
const { resumirServidores } = await import("../src/utilidades/resumen.ts");

test("porcentaje con un decimal y coma de español de Chile, incluidos los extremos", () => {
  assert.equal(formatearPorcentaje(0), "0,0 %");
  assert.equal(formatearPorcentaje(9.5), "9,5 %");
  assert.equal(formatearPorcentaje(25.4), "25,4 %");
  assert.equal(formatearPorcentaje(100), "100,0 %");
});

test("fecha y hora en formato de 24 horas", () => {
  assert.equal(formatearFechaHora("2026-11-03T15:29:53.000Z"), "03-11-2026, 15:29:53");
  assert.equal(formatearHora("2026-11-03T15:29:53.000Z"), "15:29:53");
});

test("tiempo transcurrido respecto de la referencia de la API", () => {
  const referencia = "2026-11-03T15:30:05.000Z";
  assert.equal(formatearTiempoTranscurrido("2026-11-03T15:29:53.000Z", referencia), "hace 12 s");
  assert.equal(formatearTiempoTranscurrido("2026-11-03T15:26:05.000Z", referencia), "hace 4 min");
  assert.equal(formatearTiempoTranscurrido("2026-11-03T13:25:05.000Z", referencia), "hace 2 h 5 min");
  assert.equal(formatearTiempoTranscurrido("2026-11-01T15:30:05.000Z", referencia), "hace 2 d");
  assert.equal(formatearTiempoTranscurrido(referencia, referencia), "ahora");
  assert.equal(formatearTiempoTranscurrido("2026-11-03T15:30:10.000Z", referencia), "ahora");
});

test("tiempo restante hasta offlineAt; null si ya pasó", () => {
  const referencia = "2026-11-03T15:30:05.000Z";
  assert.equal(formatearTiempoRestante("2026-11-03T15:30:50.000Z", referencia), "en 45 s");
  assert.equal(formatearTiempoRestante("2026-11-03T15:30:04.000Z", referencia), null);
});

test("intervalo y duración", () => {
  assert.equal(formatearIntervalo(30_000), "30 s");
  assert.equal(formatearIntervalo(60_000), "1 min");
  assert.equal(formatearDuracion(420_000), "7 min");
  assert.equal(formatearDuracion(-420_000), "7 min");
});

test("desfase de reloj: mismo umbral estricto que la API (más de 5 minutos)", () => {
  assert.equal(interpretarDesfaseReloj(2), null);
  assert.equal(interpretarDesfaseReloj(300_000), null);
  assert.equal(interpretarDesfaseReloj(-300_000), null);
  assert.equal(interpretarDesfaseReloj(300_001), "atrasado");
  assert.equal(interpretarDesfaseReloj(-300_001), "adelantado");
});

test("el resumen solo cuenta el status entregado por la API", () => {
  const servidores = [{ status: "online" }, { status: "online" }, { status: "offline" }];
  assert.deepEqual(resumirServidores(servidores), { registrados: 3, online: 2, offline: 1 });
  assert.deepEqual(resumirServidores([]), { registrados: 0, online: 0, offline: 0 });
});
