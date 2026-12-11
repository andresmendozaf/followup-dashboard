// Validación de los contratos de EA3: histórico, estadísticas, completitud y salud.
// Los datos parten de los ejemplos del README de followup-api (secciones EA3-A2, EA3-A4 y EA3-A5)
// y de sus DTO (history-response.dto.ts, health.controller.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validarRespuestaCompletitud,
  validarRespuestaEstadisticas,
  validarRespuestaHistorialReportes,
  validarRespuestaSalud,
} from "../src/servicios/validarRespuestaHistorico.ts";

const copia = (valor) => structuredClone(valor);
function rechaza(validar, cuerpo, patron, nombre) {
  const resultado = validar(cuerpo);
  assert.equal(resultado.valida, false, nombre ?? "debía rechazarse");
  if (patron !== undefined) assert.match(resultado.problema, patron, nombre);
}

const DISPONIBILIDAD = {
  firstSeenAt: "2026-11-26T10:00:05.000Z",
  oldestAvailableAt: "2026-11-26T10:00:00.000Z",
  newestAvailableAt: "2026-11-26T12:59:30.000Z",
  rangeRetention: "retained",
};

const reporte = (timestamp, cpu = 45.2) => ({
  sentAt: timestamp.replace(".000Z", ".012Z"),
  receivedAt: timestamp.replace(".000Z", ".100Z"),
  clockSkewMs: 88,
  resources: { cpuUsagePercent: cpu, memoryUsagePercent: 62.1, diskUsagePercent: 51.8, timestamp },
});

// --- Histórico (README «GET /api/v1/servers/{daemonId}/reports») -----------------------------

const HISTORIAL = {
  daemonId: "followup-local-01-pc-01",
  from: "2026-11-26T12:00:00.000Z",
  to: "2026-11-26T13:00:00.000Z",
  availability: DISPONIBILIDAD,
  reports: [reporte("2026-11-26T12:59:30.000Z"), reporte("2026-11-26T12:59:00.000Z", 0)],
  nextCursor: "eyJ2IjoxLCJkIjoiZm9sbG93dXAtbG9jYWwtMDEtcGMtMDEifQ",
};

test("histórico: acepta una página con cursor y la última página (nextCursor null)", () => {
  const resultado = validarRespuestaHistorialReportes(HISTORIAL);
  assert.equal(resultado.valida, true, resultado.problema);
  assert.deepEqual(resultado.respuesta, HISTORIAL);
  assert.equal(validarRespuestaHistorialReportes({ ...copia(HISTORIAL), nextCursor: null }).valida, true);
});

test("histórico: acepta un dispositivo sin muestras en el rango (lista vacía, no es un error)", () => {
  const vacio = {
    ...copia(HISTORIAL),
    reports: [],
    nextCursor: null,
    availability: { ...DISPONIBILIDAD, rangeRetention: "not-retained", oldestAvailableAt: null, newestAvailableAt: null },
  };
  assert.equal(validarRespuestaHistorialReportes(vacio).valida, true);
});

test("histórico: rechaza estructuras malformadas", () => {
  rechaza(validarRespuestaHistorialReportes, null, /objeto/);
  rechaza(validarRespuestaHistorialReportes, { ...copia(HISTORIAL), reports: {} }, /reports/);
  rechaza(validarRespuestaHistorialReportes, { ...copia(HISTORIAL), daemonId: "con espacio" }, /daemonId/);
  rechaza(validarRespuestaHistorialReportes, { ...copia(HISTORIAL), from: "2026-11-26" }, /from/);
  rechaza(validarRespuestaHistorialReportes, { ...copia(HISTORIAL), from: HISTORIAL.to }, /anterior/);
  const sinCursor = copia(HISTORIAL);
  delete sinCursor.nextCursor;
  rechaza(validarRespuestaHistorialReportes, sinCursor, /nextCursor/);
  rechaza(validarRespuestaHistorialReportes, { ...copia(HISTORIAL), nextCursor: "" }, /nextCursor/);
  rechaza(validarRespuestaHistorialReportes, { ...copia(HISTORIAL), nextCursor: 7 }, /nextCursor/);
});

test("histórico: rechaza reportes inválidos, fuera del rango o desordenados", () => {
  const conMetricaNula = copia(HISTORIAL);
  conMetricaNula.reports[0].resources.cpuUsagePercent = null;
  rechaza(validarRespuestaHistorialReportes, conMetricaNula, /cpuUsagePercent/, "una métrica nula no es válida ni se convierte en 0");
  rechaza(validarRespuestaHistorialReportes, { ...copia(HISTORIAL), reports: [reporte("2026-11-26T13:00:00.000Z")] }, /fuera del rango/, "to es exclusivo");
  rechaza(validarRespuestaHistorialReportes, { ...copia(HISTORIAL), reports: [reporte("2026-11-26T11:59:59.999Z")] }, /fuera del rango/);
  rechaza(
    validarRespuestaHistorialReportes,
    { ...copia(HISTORIAL), reports: [reporte("2026-11-26T12:59:00.000Z"), reporte("2026-11-26T12:59:30.000Z")] },
    /orden/,
  );
  assert.equal(validarRespuestaHistorialReportes({ ...copia(HISTORIAL), reports: [reporte("2026-11-26T12:00:00.000Z")] }).valida, true, "from es inclusivo");
});

test("disponibilidad: valida nulos, enumeración y la relación sin muestras ⇒ not-retained", () => {
  const con = (availability) => ({ ...copia(HISTORIAL), availability });
  rechaza(validarRespuestaHistorialReportes, con({ ...DISPONIBILIDAD, rangeRetention: "complete" }), /rangeRetention/);
  rechaza(validarRespuestaHistorialReportes, con({ ...DISPONIBILIDAD, oldestAvailableAt: null }), /a la vez/);
  rechaza(
    validarRespuestaHistorialReportes,
    con({ ...DISPONIBILIDAD, oldestAvailableAt: null, newestAvailableAt: null, rangeRetention: "retained" }),
    /not-retained/,
  );
  rechaza(validarRespuestaHistorialReportes, con({ ...DISPONIBILIDAD, oldestAvailableAt: "2026-11-27T00:00:00.000Z" }), /posterior/);
  const sinDisponibilidad = copia(HISTORIAL);
  delete sinDisponibilidad.availability;
  rechaza(validarRespuestaHistorialReportes, sinDisponibilidad, /availability/);
  for (const rangeRetention of ["retained", "partially-retained", "not-retained"]) {
    assert.equal(validarRespuestaHistorialReportes(con({ ...DISPONIBILIDAD, rangeRetention })).valida, true, rangeRetention);
  }
});

// --- Estadísticas (README «GET /api/v1/servers/{daemonId}/statistics») -----------------------

const VACIO = { avg: null, min: null, max: null };
const ESTADISTICAS = {
  daemonId: "followup-local-01-pc-01",
  from: "2026-11-26T12:00:00.000Z",
  to: "2026-11-26T12:10:00.000Z",
  bucket: "5m",
  availability: DISPONIBILIDAD,
  buckets: [
    {
      from: "2026-11-26T12:00:00.000Z",
      to: "2026-11-26T12:05:00.000Z",
      partial: false,
      count: 10,
      cpu: { avg: 45.23, min: 30.1, max: 61.8 },
      memory: { avg: 62.14, min: 58.2, max: 66.7 },
      disk: { avg: 51.82, min: 51.7, max: 52 },
    },
    { from: "2026-11-26T12:05:00.000Z", to: "2026-11-26T12:10:00.000Z", partial: false, count: 0, cpu: VACIO, memory: VACIO, disk: VACIO },
  ],
};

test("estadísticas: acepta la serie densa, con intervalos vacíos en null y ceros medidos", () => {
  const resultado = validarRespuestaEstadisticas(ESTADISTICAS);
  assert.equal(resultado.valida, true, resultado.problema);
  assert.deepEqual(resultado.respuesta, ESTADISTICAS);
  const ceros = copia(ESTADISTICAS);
  ceros.buckets[0].cpu = { avg: 0, min: 0, max: 0 };
  assert.equal(validarRespuestaEstadisticas(ceros).valida, true, "0 es una medición válida");
});

test("estadísticas: acepta intervalos parciales en los extremos de un rango no alineado", () => {
  const parcial = {
    ...copia(ESTADISTICAS),
    from: "2026-11-26T12:02:00.000Z",
    to: "2026-11-26T12:07:00.000Z",
    buckets: [
      { ...copia(ESTADISTICAS.buckets[0]), from: "2026-11-26T12:02:00.000Z", partial: true },
      { ...copia(ESTADISTICAS.buckets[1]), to: "2026-11-26T12:07:00.000Z", partial: true },
    ],
  };
  assert.equal(validarRespuestaEstadisticas(parcial).valida, true);
});

test("estadísticas: no confunde 0 con null", () => {
  const ceroEnVacio = copia(ESTADISTICAS);
  ceroEnVacio.buckets[1].cpu = { avg: 0, min: 0, max: 0 };
  rechaza(validarRespuestaEstadisticas, ceroEnVacio, /count 0.*null/, "un intervalo sin muestras no puede informar 0");
  const nuloConMuestras = copia(ESTADISTICAS);
  nuloConMuestras.buckets[0].disk = VACIO;
  rechaza(validarRespuestaEstadisticas, nuloConMuestras, /cuando hay muestras/);
});

test("estadísticas: rechaza enumeraciones, conteos, órdenes y series inválidas", () => {
  rechaza(validarRespuestaEstadisticas, { ...copia(ESTADISTICAS), bucket: "2m" }, /bucket/);
  rechaza(validarRespuestaEstadisticas, { ...copia(ESTADISTICAS), buckets: [] }, /al menos un intervalo/);
  const conteo = copia(ESTADISTICAS);
  conteo.buckets[0].count = 1.5;
  rechaza(validarRespuestaEstadisticas, conteo, /count/);
  const orden = copia(ESTADISTICAS);
  orden.buckets[0].cpu = { avg: 70, min: 30.1, max: 61.8 };
  rechaza(validarRespuestaEstadisticas, orden, /min ≤ avg ≤ max/);
  const hueco = copia(ESTADISTICAS);
  hueco.buckets[1].from = "2026-11-26T12:06:00.000Z";
  rechaza(validarRespuestaEstadisticas, hueco, /contigua/);
  const corta = { ...copia(ESTADISTICAS), buckets: [copia(ESTADISTICAS.buckets[0])] };
  rechaza(validarRespuestaEstadisticas, corta, /no termina/);
  const parcialNoBooleano = copia(ESTADISTICAS);
  parcialNoBooleano.buckets[0].partial = "no";
  rechaza(validarRespuestaEstadisticas, parcialNoBooleano, /partial/);
});

// --- Completitud (README «GET /api/v1/servers/{daemonId}/completeness») ----------------------

const COMPLETITUD = {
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
    { from: "2026-11-29T10:01:00.000Z", to: "2026-11-29T10:02:00.000Z", durationMs: 60000, missingSamples: 1, intervalMs: 30000, endedByReport: true, intervalChanged: false },
  ],
  gapCount: 2,
  gapsTruncated: false,
  availability: {
    firstSeenAt: "2026-11-29T09:59:30.500Z",
    oldestAvailableAt: "2026-11-29T09:59:30.000Z",
    newestAvailableAt: "2026-11-29T10:04:30.000Z",
    rangeRetention: "retained",
  },
};

/** Sin muestras antes ni dentro del rango: README «evaluation: indeterminate, evaluated: null». */
const INDETERMINADA = {
  ...copia(COMPLETITUD),
  evaluated: null,
  evaluation: "indeterminate",
  availableSamples: 0,
  expectedSamples: null,
  coveredSamples: null,
  additionalSamples: null,
  missingSamples: null,
  completenessPct: null,
  declaredIntervalsMs: [],
  limitations: ["no-history-for-range"],
  gaps: [],
  gapCount: 0,
  availability: { ...COMPLETITUD.availability, oldestAvailableAt: "2026-11-29T11:00:00.000Z", newestAvailableAt: "2026-11-29T12:00:00.000Z", rangeRetention: "not-retained" },
};

test("completitud: acepta el ejemplo del contrato (full, 80 %, dos períodos sin reportes)", () => {
  const resultado = validarRespuestaCompletitud(COMPLETITUD);
  assert.equal(resultado.valida, true, resultado.problema);
  assert.deepEqual(resultado.respuesta, COMPLETITUD);
});

test("completitud: preserva null en lo indeterminado y no lo convierte en 0 %", () => {
  const resultado = validarRespuestaCompletitud(INDETERMINADA);
  assert.equal(resultado.valida, true, resultado.problema);
  assert.equal(resultado.respuesta.completenessPct, null);
  rechaza(validarRespuestaCompletitud, { ...copia(INDETERMINADA), completenessPct: 0 }, /completenessPct debe ser null/);
  rechaza(validarRespuestaCompletitud, { ...copia(INDETERMINADA), expectedSamples: 0 }, /todos null o todos enteros/);
});

test("completitud: acepta partial por retención y no-expected-samples (0 esperadas, porcentaje null)", () => {
  const parcial = {
    ...copia(COMPLETITUD),
    evaluation: "partial",
    evaluated: { from: "2026-11-29T10:01:00.000Z", to: "2026-11-29T10:05:00.000Z" },
    limitations: ["history-starts-within-range"],
    availability: { ...COMPLETITUD.availability, rangeRetention: "partially-retained", oldestAvailableAt: "2026-11-29T10:01:00.000Z" },
  };
  assert.equal(validarRespuestaCompletitud(parcial).valida, true, "lo anterior a la retención no cuenta como faltante");
  const sinEsperadas = {
    ...copia(COMPLETITUD),
    evaluation: "indeterminate",
    evaluated: { from: "2026-11-29T10:04:50.000Z", to: "2026-11-29T10:05:00.000Z" },
    availableSamples: 1,
    expectedSamples: 0,
    coveredSamples: 0,
    additionalSamples: 0,
    missingSamples: 0,
    completenessPct: null,
    limitations: ["no-expected-samples"],
    gaps: [],
    gapCount: 0,
  };
  assert.equal(validarRespuestaCompletitud(sinEsperadas).valida, true);
});

test("completitud: rechaza relaciones del contrato incumplidas", () => {
  rechaza(validarRespuestaCompletitud, { ...copia(COMPLETITUD), expectedSamples: 11 }, /coveredSamples \+ missingSamples/);
  rechaza(validarRespuestaCompletitud, { ...copia(COMPLETITUD), completenessPct: null }, /no puede ser null/);
  rechaza(validarRespuestaCompletitud, { ...copia(COMPLETITUD), completenessPct: 100.5 }, /porcentaje/);
  rechaza(validarRespuestaCompletitud, { ...copia(COMPLETITUD), evaluated: null }, /indeterminate/);
  rechaza(validarRespuestaCompletitud, { ...copia(COMPLETITUD), evaluation: "complete" }, /evaluation/);
  rechaza(validarRespuestaCompletitud, { ...copia(COMPLETITUD), limitations: ["lost"] }, /limitations/);
  rechaza(validarRespuestaCompletitud, { ...copia(COMPLETITUD), limitations: ["interval-changed", "interval-changed"] }, /repetidos/);
  rechaza(validarRespuestaCompletitud, { ...copia(COMPLETITUD), declaredIntervalsMs: [60000, 30000] }, /ordenado/);
  rechaza(validarRespuestaCompletitud, { ...copia(COMPLETITUD), availableSamples: -1 }, /availableSamples/);
  rechaza(validarRespuestaCompletitud, { ...copia(COMPLETITUD), estimated: "no" }, /estimated/);
});

test("completitud: valida períodos sin reportes, su orden y el truncado", () => {
  rechaza(validarRespuestaCompletitud, { ...copia(COMPLETITUD), gaps: [...copia(COMPLETITUD.gaps)].reverse() }, /orden/);
  const sinFaltantes = copia(COMPLETITUD);
  sinFaltantes.gaps[0].missingSamples = 0;
  rechaza(validarRespuestaCompletitud, sinFaltantes, /missingSamples/);
  const abierto = copia(COMPLETITUD);
  abierto.gaps[0].endedByReport = "sí";
  rechaza(validarRespuestaCompletitud, abierto, /endedByReport/);
  rechaza(validarRespuestaCompletitud, { ...copia(COMPLETITUD), gapCount: 1 }, /gapCount/);
  rechaza(validarRespuestaCompletitud, { ...copia(COMPLETITUD), gapCount: 5 }, /gapsTruncated/, "más períodos que los detallados exige gapsTruncated");
  assert.equal(validarRespuestaCompletitud({ ...copia(COMPLETITUD), gapCount: 5, gapsTruncated: true }).valida, true);
  rechaza(validarRespuestaCompletitud, { ...copia(COMPLETITUD), gapsTruncated: true }, /gapsTruncated/);
});

// --- Salud (README «GET /api/v1/health») ----------------------------------------------------

test("salud: solo acepta { status: \"ok\" }", () => {
  assert.deepEqual(validarRespuestaSalud({ status: "ok" }), { valida: true, respuesta: { status: "ok" } });
  for (const cuerpo of [null, [], {}, { status: "OK" }, { status: "degraded" }, "ok"]) {
    assert.equal(validarRespuestaSalud(cuerpo).valida, false, JSON.stringify(cuerpo));
  }
});
