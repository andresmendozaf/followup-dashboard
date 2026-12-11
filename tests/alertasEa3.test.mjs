// Ampliaciones de /alerts en EA3: nextCursor (A3), solapamiento activeFrom/activeTo (A4) y
// paginación con before. Compatibilidad con las consultas existentes del dashboard.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  construirRutaAlertas,
  FILTROS_ALERTAS_ACTIVAS,
  FILTROS_ALERTAS_RESUELTAS,
  filtrosPaginaSiguienteAlertas,
  hayMasAlertas,
  validarRespuestaAlertas,
} from "../src/servicios/validarRespuestaAlertas.ts";

const GENERADA = "2026-11-29T12:00:00.000Z";

test("nextCursor es obligatorio: texto opaco no vacío o null", () => {
  assert.equal(validarRespuestaAlertas({ generatedAt: GENERADA, alerts: [], nextCursor: null }).valida, true);
  assert.equal(validarRespuestaAlertas({ generatedAt: GENERADA, alerts: [], nextCursor: "eyJ2IjoxfQ" }).valida, true);
  for (const nextCursor of [undefined, "", 1, {}, false]) {
    const cuerpo = { generatedAt: GENERADA, alerts: [] };
    if (nextCursor !== undefined) cuerpo.nextCursor = nextCursor;
    const resultado = validarRespuestaAlertas(cuerpo);
    assert.equal(resultado.valida, false, JSON.stringify(nextCursor));
    assert.match(resultado.problema, /nextCursor/);
  }
});

test("hay más alertas solo si la API entrega nextCursor (criterio exacto, no por cantidad)", () => {
  assert.equal(hayMasAlertas({ generatedAt: GENERADA, alerts: [], nextCursor: "c" }), true);
  assert.equal(hayMasAlertas({ generatedAt: GENERADA, alerts: [], nextCursor: null }), false);
});

test("las consultas existentes del dashboard no cambian", () => {
  assert.equal(construirRutaAlertas(FILTROS_ALERTAS_ACTIVAS).ruta, "/api/v1/alerts?status=active&limit=500");
  assert.equal(construirRutaAlertas(FILTROS_ALERTAS_RESUELTAS).ruta, "/api/v1/alerts?status=resolved&limit=20");
});

test("solapamiento: activeFrom y activeTo opcionales, en orden fijo y período no vacío", () => {
  assert.equal(
    construirRutaAlertas({ activeFrom: "2026-11-29T10:00:00Z", activeTo: "2026-11-29T11:00:00Z" }).ruta,
    "/api/v1/alerts?activeFrom=2026-11-29T10%3A00%3A00Z&activeTo=2026-11-29T11%3A00%3A00Z&limit=100",
  );
  assert.equal(construirRutaAlertas({ activeFrom: "2026-11-29T10:00:00Z" }).valida, true, "cada extremo es opcional");
  assert.equal(
    construirRutaAlertas({ status: "resolved", from: "2026-11-29T00:00:00Z", activeTo: "2026-11-29T11:00:00Z" }).ruta,
    "/api/v1/alerts?status=resolved&from=2026-11-29T00%3A00%3A00Z&activeTo=2026-11-29T11%3A00%3A00Z&limit=100",
    "se combina con from/to sobre detectedAt",
  );
  for (const filtros of [
    { activeFrom: "2026-11-29T10:00:00Z", activeTo: "2026-11-29T10:00:00Z" },
    { activeFrom: "2026-11-29T11:00:00Z", activeTo: "2026-11-29T10:00:00Z" },
    { activeFrom: "2026-11-29" },
    { activeTo: "ayer" },
  ]) {
    assert.equal(construirRutaAlertas(filtros).valida, false, JSON.stringify(filtros));
  }
});

test("paginación: before opaco al final, mismos filtros y limit puede cambiar", () => {
  const filtros = { status: "resolved", daemonId: "followup-local-01-cam-07", activeFrom: "2026-11-29T10:00:00Z", limit: 20 };
  const siguiente = filtrosPaginaSiguienteAlertas(filtros, "eyJ2IjoxLCJxIjp7fX0");
  assert.deepEqual(siguiente, { ...filtros, before: "eyJ2IjoxLCJxIjp7fX0" });
  assert.equal(filtros.before, undefined, "no modifica los filtros originales");
  assert.equal(
    construirRutaAlertas(siguiente).ruta,
    "/api/v1/alerts?status=resolved&daemonId=followup-local-01-cam-07&activeFrom=2026-11-29T10%3A00%3A00Z&limit=20&before=eyJ2IjoxLCJxIjp7fX0",
  );
  assert.match(construirRutaAlertas({ ...siguiente, limit: 50 }).ruta, /limit=50&before=/);
  assert.equal(construirRutaAlertas({ before: "" }).valida, false);
  assert.equal(construirRutaAlertas({ before: "x".repeat(513) }).valida, false);
});
