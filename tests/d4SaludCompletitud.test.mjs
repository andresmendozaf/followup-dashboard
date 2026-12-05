// EA3-D4: salud operativa (diagnóstico de /health) y presentación de la completitud.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  diagnosticarSalud,
  INTERVALO_SALUD_MS,
  MAXIMO_REGISTRO_SALUD,
  registrarComprobacion,
  tipoResultadoSalud,
} from "../src/utilidades/salud.ts";
import { aplicarResultadoFuente, ESTADO_FUENTE_INICIAL } from "../src/hooks/estadoFuente.ts";
import {
  consultarConLimite,
  describirPeriodoSinReportes,
  formatearCompletitud,
  formatearConteo,
  motivoSinPorcentaje,
  notasPeriodoSinReportes,
  problemaPeriodoCompletitud,
  resumenPeriodosSinReportes,
  TEXTOS_LIMITACION,
  ETIQUETAS_EVALUACION,
  ETIQUETAS_CORTAS_LIMITACION,
} from "../src/utilidades/completitud.ts";
import { RUTA_COMPLETITUD, RUTA_SALUD } from "../src/utilidades/rutas.ts";

const T = "2026-11-30T12:00:00.000Z";
const exito = { exito: true, respuesta: { status: "ok" } };
const fallo = (tipo, mensaje = "m") => ({ exito: false, fallo: { tipo, mensaje } });
const estadoTras = (...resultados) => resultados.reduce((estado, r) => aplicarResultadoFuente(estado, r, T), ESTADO_FUENTE_INICIAL);

test("salud: sin respuesta todavía se informa «comprobando», no un estado inventado", () => {
  const d = diagnosticarSalud(ESTADO_FUENTE_INICIAL);
  assert.equal(d.tipo, "comprobando");
  assert.equal(d.apiAccesible, null);
});

test("salud: 200 ok es operativa; 503 es un problema informado por una API accesible", () => {
  assert.equal(diagnosticarSalud(estadoTras(exito)).tipo, "operativa");
  const d = diagnosticarSalud(estadoTras(exito, fallo("almacenamiento-no-disponible", "503")));
  assert.equal(d.tipo, "problema-informado");
  assert.equal(d.apiAccesible, true, "la API respondió");
  assert.equal(d.detalle, "503");
});

test("salud: red y tiempo agotado son API inaccesible, distinta de un problema informado", () => {
  for (const tipo of ["red", "tiempo-agotado"]) {
    const d = diagnosticarSalud(estadoTras(fallo(tipo)));
    assert.equal(d.tipo, "inaccesible");
    assert.equal(d.apiAccesible, false);
  }
  for (const tipo of ["http", "respuesta-invalida", "no-encontrado"]) {
    const d = diagnosticarSalud(estadoTras(fallo(tipo)));
    assert.equal(d.tipo, "respuesta-inesperada", tipo);
    assert.equal(d.apiAccesible, true);
  }
  assert.equal(diagnosticarSalud(estadoTras(fallo("configuracion"))).tipo, "configuracion");
});

test("salud: la recuperación vuelve a operativa y conserva la última comprobación satisfactoria", () => {
  const estado = estadoTras(exito, fallo("red"), exito);
  assert.equal(diagnosticarSalud(estado).tipo, "operativa");
  assert.equal(estado.ultimaConsultaExitosa, T);
});

test("salud: registro de la sesión, más reciente primero, acotado; las canceladas no cuentan", () => {
  let registro = [];
  for (let i = 0; i < MAXIMO_REGISTRO_SALUD + 3; i += 1) registro = registrarComprobacion(registro, exito, `t${i}`);
  assert.equal(registro.length, MAXIMO_REGISTRO_SALUD);
  assert.equal(registro[0].instante, `t${MAXIMO_REGISTRO_SALUD + 2}`);
  const antes = registro;
  assert.equal(registrarComprobacion(antes, { exito: false, fallo: { tipo: "cancelada" } }, "x"), antes);
  assert.equal(tipoResultadoSalud(fallo("almacenamiento-no-disponible")), "problema-informado");
  assert.equal(INTERVALO_SALUD_MS, 30_000);
});

const completitud = (cambios = {}) => ({
  daemonId: "followup-local-01-cam-01",
  from: "2026-11-29T10:00:00.000Z",
  to: "2026-11-29T10:05:00.000Z",
  evaluated: { from: "2026-11-29T10:00:00.000Z", to: "2026-11-29T10:05:00.000Z" },
  evaluation: "full",
  availableSamples: 8,
  expectedSamples: 10,
  coveredSamples: 8,
  additionalSamples: 0,
  missingSamples: 2,
  completenessPct: 80,
  declaredIntervalsMs: [30000],
  estimated: false,
  limitations: [],
  gaps: [
    { from: "2026-11-29T10:02:30.000Z", to: "2026-11-29T10:03:30.000Z", durationMs: 60000, missingSamples: 1, intervalMs: 30000, endedByReport: true, intervalChanged: false },
  ],
  gapCount: 1,
  gapsTruncated: false,
  availability: { firstSeenAt: T, oldestAvailableAt: T, newestAvailableAt: T, rangeRetention: "retained" },
  ...cambios,
});

test("completitud: el porcentaje se muestra tal como lo entrega la API y null nunca es 0", () => {
  assert.equal(formatearCompletitud(80), "80 %");
  assert.equal(formatearCompletitud(99.72), "99,72 %");
  assert.equal(formatearCompletitud(0), "0 %", "un 0 real se muestra");
  assert.equal(formatearCompletitud(null), null);
  assert.equal(formatearConteo(null), null);
  assert.equal(formatearConteo(0), "0");
  assert.equal(motivoSinPorcentaje(completitud()), null);
});

test("completitud: indeterminada y sin muestras esperadas explican por qué no hay porcentaje", () => {
  const indeterminada = completitud({
    evaluated: null, evaluation: "indeterminate", availableSamples: 0, expectedSamples: null, coveredSamples: null,
    additionalSamples: null, missingSamples: null, completenessPct: null, gaps: [], gapCount: 0, limitations: ["no-history-for-range"],
  });
  assert.match(motivoSinPorcentaje(indeterminada), /Sin evaluar/);
  assert.match(resumenPeriodosSinReportes(indeterminada), /no se conocen/, "sin evaluar no se afirma que no haya períodos");
  const sinEsperadas = completitud({ expectedSamples: 0, coveredSamples: 0, missingSamples: 0, completenessPct: null, limitations: ["no-expected-samples"] });
  assert.match(motivoSinPorcentaje(sinEsperadas), /No se esperaba/);
});

test("completitud: períodos sin reportes según la API, con truncamiento y notas", () => {
  assert.match(resumenPeriodosSinReportes(completitud()), /^1 período sin reportes, del más reciente/);
  assert.match(resumenPeriodosSinReportes(completitud({ gaps: [], gapCount: 0 })), /no encontró/);
  const truncada = completitud({ gapCount: 140, gapsTruncated: true, gaps: Array.from({ length: 100 }, () => completitud().gaps[0]) });
  assert.match(resumenPeriodosSinReportes(truncada), /140 períodos.*solo los 100 más recientes/);
  const abierto = { ...completitud().gaps[0], endedByReport: false, intervalChanged: true, missingSamples: 3 };
  assert.deepEqual(notasPeriodoSinReportes(abierto), ["Sigue abierto al final de la ventana evaluada", "Faltantes estimados (cambió el intervalo)"]);
  assert.equal(describirPeriodoSinReportes(abierto), "1 min · 3 muestras faltantes · intervalo de 30 s");
});

test("completitud: cada limitación y evaluación del contrato tiene texto", () => {
  for (const l of ["history-starts-within-range", "no-history-for-range", "range-extends-into-future", "interval-changed", "no-expected-samples", "history-since-process-start"]) {
    assert.ok(TEXTOS_LIMITACION[l]?.length > 10, l);
    assert.ok(ETIQUETAS_CORTAS_LIMITACION[l]?.length > 5, l);
  }
  assert.deepEqual(Object.keys(ETIQUETAS_EVALUACION).sort(), ["full", "indeterminate", "partial"]);
});

test("completitud: período de hasta 31 días (límite de la API), con inicio anterior al término", () => {
  const desde = "2026-11-01T00:00:00.000Z";
  assert.equal(problemaPeriodoCompletitud(desde, "2026-12-02T00:00:00.000Z"), null, "31 días exactos");
  assert.match(problemaPeriodoCompletitud(desde, "2026-12-02T00:00:01.000Z"), /31 días/);
  assert.match(problemaPeriodoCompletitud(desde, desde), /anterior/);
});

test("consultarConLimite: respeta el máximo simultáneo, conserva el orden y se detiene al cancelar", async () => {
  let activas = 0;
  let maximo = 0;
  const consultar = async (n) => {
    activas += 1;
    maximo = Math.max(maximo, activas);
    await new Promise((r) => setTimeout(r, 5 - (n % 3)));
    activas -= 1;
    return n * 10;
  };
  const resultados = await consultarConLimite([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 4, consultar, new AbortController().signal);
  assert.deepEqual(resultados, [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110]);
  assert.equal(maximo, 4);

  const controlador = new AbortController();
  let iniciadas = 0;
  await consultarConLimite([1, 2, 3, 4, 5, 6], 2, async () => { iniciadas += 1; await Promise.resolve(); controlador.abort(); }, controlador.signal);
  assert.equal(iniciadas, 2, "tras cancelar no se inician más");
  assert.deepEqual(await consultarConLimite([], 4, consultar, new AbortController().signal), []);
});

test("rutas de Salud operativa", () => {
  assert.equal(RUTA_SALUD, "/salud");
  assert.equal(RUTA_COMPLETITUD, "/salud#completitud");
});
