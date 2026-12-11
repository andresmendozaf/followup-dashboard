// Construcción y validación de los parámetros de los endpoints por dispositivo (EA3-A2 y EA3-A4).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  construirRutaCompletitud,
  construirRutaEstadisticas,
  construirRutaHistorialReportes,
  contarIntervalos,
  filtrosPaginaSiguienteHistorial,
  LIMITE_MAXIMO_REPORTES,
} from "../src/servicios/consultasHistorico.ts";

const ID = "followup-local-01-pc-01";
const ruta = (r) => {
  assert.equal(r.valida, true, r.problema);
  return r.ruta;
};

test("histórico: sin filtros omite todos los parámetros (la API aplica sus valores predeterminados)", () => {
  assert.equal(ruta(construirRutaHistorialReportes(ID)), `/api/v1/servers/${ID}/reports`);
});

test("histórico: filtros combinados en orden fijo y fechas tal cual el contrato", () => {
  assert.equal(
    ruta(construirRutaHistorialReportes(ID, { from: "2026-11-26T12:00:00Z", to: "2026-11-26T13:00:00.000Z", limit: 2 })),
    `/api/v1/servers/${ID}/reports?from=2026-11-26T12%3A00%3A00Z&to=2026-11-26T13%3A00%3A00.000Z&limit=2`,
  );
});

test("histórico: límites del contrato para limit (1 a 2880, entero)", () => {
  assert.equal(construirRutaHistorialReportes(ID, { limit: 1 }).valida, true);
  assert.equal(construirRutaHistorialReportes(ID, { limit: LIMITE_MAXIMO_REPORTES }).valida, true);
  for (const limit of [0, LIMITE_MAXIMO_REPORTES + 1, 2.5, Number.NaN]) {
    assert.equal(construirRutaHistorialReportes(ID, { limit }).valida, false, String(limit));
  }
});

test("rangos: fechas ISO UTC con Z y from < to (semiabierto: from = to es vacío)", () => {
  const invalidos = [
    { from: "2026-11-26" },
    { to: "2026-11-26T12:00:00+00:00" },
    { from: "2026-13-01T00:00:00Z" },
    { from: "2026-11-26T12:00:00Z", to: "2026-11-26T12:00:00Z" },
    { from: "2026-11-26T13:00:00Z", to: "2026-11-26T12:00:00Z" },
  ];
  for (const filtros of invalidos) {
    assert.equal(construirRutaHistorialReportes(ID, filtros).valida, false, JSON.stringify(filtros));
    assert.equal(construirRutaEstadisticas(ID, filtros).valida, false, JSON.stringify(filtros));
    assert.equal(construirRutaCompletitud(ID, filtros).valida, false, JSON.stringify(filtros));
  }
  assert.equal(construirRutaHistorialReportes(ID, { from: "2026-11-26T12:00:00Z" }).valida, true, "un extremo solo es válido");
});

test("cursores: se envían opacos, codificados y sin interpretarlos; la página siguiente conserva los filtros", () => {
  const cursor = "eyJ2IjoxLCJkIjoiZm9sbG93dXAifQ_-";
  const filtros = { from: "2026-11-26T12:00:00Z", to: "2026-11-26T13:00:00Z", limit: 50 };
  const siguiente = filtrosPaginaSiguienteHistorial(filtros, cursor);
  assert.deepEqual(siguiente, { ...filtros, before: cursor });
  assert.deepEqual(filtros, { from: "2026-11-26T12:00:00Z", to: "2026-11-26T13:00:00Z", limit: 50 }, "no modifica los filtros originales");
  assert.match(ruta(construirRutaHistorialReportes(ID, siguiente)), /&limit=50&before=eyJ2IjoxLCJkIjoiZm9sbG93dXAifQ_-$/);
  // Un cursor con caracteres reservados (no generado por la API) se codifica, no se altera.
  assert.match(ruta(construirRutaHistorialReportes(ID, { before: "a+b/c=&d" })), /before=a%2Bb%2Fc%3D%26d$/);
  assert.equal(construirRutaHistorialReportes(ID, { before: "" }).valida, false);
  assert.equal(construirRutaHistorialReportes(ID, { before: "x".repeat(513) }).valida, false);
  assert.equal(construirRutaHistorialReportes(ID, { before: "x".repeat(512) }).valida, true);
});

test("daemonId: patrón del contrato, codificación del segmento y rechazo de '.' y '..'", () => {
  assert.equal(ruta(construirRutaCompletitud("a.b_c-d")), "/api/v1/servers/a.b_c-d/completeness");
  for (const id of ["", ".", "..", "con espacio", "a/b", "x".repeat(65), "cámara"]) {
    assert.equal(construirRutaHistorialReportes(id).valida, false, JSON.stringify(id));
    assert.equal(construirRutaEstadisticas(id).valida, false, JSON.stringify(id));
    assert.equal(construirRutaCompletitud(id).valida, false, JSON.stringify(id));
  }
});

test("estadísticas: bucket del enumerado y máximo de 1000 intervalos con la alineación UTC del contrato", () => {
  assert.equal(
    ruta(construirRutaEstadisticas(ID, { from: "2026-11-26T12:00:00Z", to: "2026-11-26T12:10:00Z", bucket: "5m" })),
    `/api/v1/servers/${ID}/statistics?from=2026-11-26T12%3A00%3A00Z&to=2026-11-26T12%3A10%3A00Z&bucket=5m`,
  );
  assert.equal(construirRutaEstadisticas(ID, { bucket: "2m" }).valida, false);
  // Rango no alineado: cuenta los intervalos parciales de los extremos.
  assert.equal(contarIntervalos("2026-11-26T12:02:00Z", "2026-11-26T12:07:00Z", "5m"), 2);
  assert.equal(contarIntervalos("2026-11-26T12:00:00Z", "2026-11-26T12:10:00Z", "5m"), 2);
  // 1000 intervalos de 1m exactos son válidos; uno más no.
  assert.equal(construirRutaEstadisticas(ID, { from: "2026-11-26T00:00:00Z", to: "2026-11-26T16:40:00Z", bucket: "1m" }).valida, true);
  const excedido = construirRutaEstadisticas(ID, { from: "2026-11-26T00:00:00Z", to: "2026-11-26T16:40:30Z", bucket: "1m" });
  assert.equal(excedido.valida, false);
  assert.match(excedido.problema, /1001 intervalos/);
  // Sin bucket rige el predeterminado (15m): 31 días son 2976 intervalos.
  assert.equal(construirRutaEstadisticas(ID, { from: "2026-11-01T00:00:00Z", to: "2026-12-02T00:00:00Z" }).valida, false);
});

test("completitud: como máximo 31 días (31 días exactos son válidos)", () => {
  assert.equal(construirRutaCompletitud(ID, { from: "2026-11-01T00:00:00Z", to: "2026-12-02T00:00:00Z" }).valida, true);
  const excedido = construirRutaCompletitud(ID, { from: "2026-11-01T00:00:00Z", to: "2026-12-02T00:00:00.001Z" });
  assert.equal(excedido.valida, false);
  assert.match(excedido.problema, /31 días/);
  assert.equal(ruta(construirRutaCompletitud(ID, { to: "2026-11-29T11:00:00Z" })), `/api/v1/servers/${ID}/completeness?to=2026-11-29T11%3A00%3A00Z`);
});
