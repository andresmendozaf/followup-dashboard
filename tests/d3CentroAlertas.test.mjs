// EA3-D3: filtros del centro de alertas, consultas temporales, solapamiento y paginación.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  claveFiltrosAlertas,
  describirFiltros,
  FORMULARIO_INICIAL,
  filtrosDesdeFormulario,
  formularioDesdeEnlace,
  hayFiltrosAplicados,
} from "../src/utilidades/filtrosCentroAlertas.ts";
import { construirRutaAlertas, filtrosPaginaSiguienteAlertas } from "../src/servicios/validarRespuestaAlertas.ts";
import { avanzar, cursorActual, PAGINACION_INICIAL } from "../src/utilidades/paginacionCursor.ts";

const filtros = (cambios = {}) => {
  const resultado = filtrosDesdeFormulario({ ...FORMULARIO_INICIAL, ...cambios });
  assert.equal(resultado.valido, true, resultado.problemas?.join(" "));
  return resultado.filtros;
};
const iso = (local) => new Date(local).toISOString();

test("sin filtros: solo el tamaño de página; la consulta no envía filtros vacíos", () => {
  assert.deepEqual(filtros(), { limit: 20 });
  assert.equal(construirRutaAlertas(filtros()).ruta, "/api/v1/alerts?limit=20");
  assert.equal(hayFiltrosAplicados(filtros()), false);
});

test("filtros individuales del contrato: estado, dispositivo, tipo y severidad", () => {
  assert.deepEqual(filtros({ status: "resolved" }), { status: "resolved", limit: 20 });
  assert.deepEqual(filtros({ daemonId: "followup-local-01-cam-07" }), { daemonId: "followup-local-01-cam-07", limit: 20 });
  assert.deepEqual(filtros({ kind: "offline" }), { kind: "offline", limit: 20 });
  assert.deepEqual(filtros({ severity: "critical" }), { severity: "critical", limit: 20 });
  assert.deepEqual(filtros({ limite: 100 }), { limit: 100 });
});

test("filtros combinados en una sola consulta, en el orden del contrato", () => {
  const combinados = filtros({ status: "active", daemonId: "followup-local-01-pc-02", kind: "memory_high", severity: "warning", limite: 50 });
  assert.equal(
    construirRutaAlertas(combinados).ruta,
    "/api/v1/alerts?status=active&daemonId=followup-local-01-pc-02&kind=memory_high&severity=warning&limit=50",
  );
  assert.equal(hayFiltrosAplicados(combinados), true);
});

test("consulta por detección: from y to incluidos sobre detectedAt (iguales es válido)", () => {
  const detectadas = filtros({ detectadaDesde: "2026-11-30T10:00", detectadaHasta: "2026-11-30T11:00" });
  assert.deepEqual(detectadas, { from: iso("2026-11-30T10:00"), to: iso("2026-11-30T11:00"), limit: 20 });
  assert.equal(filtrosDesdeFormulario({ ...FORMULARIO_INICIAL, detectadaDesde: "2026-11-30T10:00", detectadaHasta: "2026-11-30T10:00" }).valido, true);
  const invertido = filtrosDesdeFormulario({ ...FORMULARIO_INICIAL, detectadaDesde: "2026-11-30T11:00", detectadaHasta: "2026-11-30T10:00" });
  assert.equal(invertido.valido, false);
  assert.match(invertido.problemas[0], /posterior/);
  assert.deepEqual(filtros({ detectadaHasta: "2026-11-30T11:00" }), { to: iso("2026-11-30T11:00"), limit: 20 }, "un extremo solo");
});

test("solapamiento: activeFrom/activeTo semiabierto, distinto de la detección", () => {
  const activas = filtros({ activaDesde: "2026-11-30T10:00", activaHasta: "2026-11-30T11:00" });
  assert.deepEqual(activas, { activeFrom: iso("2026-11-30T10:00"), activeTo: iso("2026-11-30T11:00"), limit: 20 });
  assert.equal(activas.from, undefined, "no se confunde con el filtro por detección");
  const vacio = filtrosDesdeFormulario({ ...FORMULARIO_INICIAL, activaDesde: "2026-11-30T10:00", activaHasta: "2026-11-30T10:00" });
  assert.equal(vacio.valido, false, "período vacío: el término no se incluye");
  assert.match(vacio.problemas[0], /término no se incluye/);
  const ambos = filtros({ status: "resolved", detectadaDesde: "2026-11-30T09:00", activaDesde: "2026-11-30T10:00", activaHasta: "2026-11-30T11:00" });
  assert.equal(
    construirRutaAlertas(ambos).ruta,
    `/api/v1/alerts?status=resolved&from=${encodeURIComponent(iso("2026-11-30T09:00"))}&activeFrom=${encodeURIComponent(iso("2026-11-30T10:00"))}&activeTo=${encodeURIComponent(iso("2026-11-30T11:00"))}&limit=20`,
    "ambos tipos de período se combinan",
  );
});

test("fechas inválidas y tamaños no admitidos se rechazan sin consultar, con todos los motivos", () => {
  const resultado = filtrosDesdeFormulario({ ...FORMULARIO_INICIAL, detectadaDesde: "ayer", activaHasta: "2026-13-01T00:00", limite: 7 });
  assert.equal(resultado.valido, false);
  assert.equal(resultado.problemas.length, 3);
});

test("cambiar un filtro cambia la clave (reinicia la paginación); el cursor no forma parte de ella", () => {
  const base = filtros({ status: "resolved" });
  assert.notEqual(claveFiltrosAlertas(base), claveFiltrosAlertas(filtros({ status: "active" })));
  assert.notEqual(claveFiltrosAlertas(base), claveFiltrosAlertas(filtros({ status: "resolved", limite: 50 })));
  assert.equal(claveFiltrosAlertas(base), claveFiltrosAlertas(filtrosPaginaSiguienteAlertas(base, "cursor-opaco")));
});

test("paginación: la página siguiente repite exactamente los filtros y agrega el cursor opaco", () => {
  const aplicados = filtros({ status: "resolved", daemonId: "followup-local-01-cam-01", activaDesde: "2026-11-30T10:00", limite: 20 });
  const pagina = avanzar(PAGINACION_INICIAL, "eyJ2IjoxfQ");
  const consulta = { ...aplicados, before: cursorActual(pagina) };
  const ruta = construirRutaAlertas(consulta).ruta;
  assert.ok(ruta.startsWith(construirRutaAlertas(aplicados).ruta), "mismos filtros");
  assert.ok(ruta.endsWith("&before=eyJ2IjoxfQ"));
  assert.equal(cursorActual(PAGINACION_INICIAL), undefined, "la primera página no envía before");
});

test("filtros iniciales desde un enlace y descripción legible de lo aplicado", () => {
  const formulario = formularioDesdeEnlace({ daemonId: "followup-local-01-cam-07", status: "resolved" });
  assert.deepEqual(formulario, { ...FORMULARIO_INICIAL, daemonId: "followup-local-01-cam-07", status: "resolved" });
  const descripcion = describirFiltros(
    filtros({ ...formulario, kind: "offline", severity: "critical", activaDesde: "2026-11-30T10:00", activaHasta: "2026-11-30T11:00" }),
    () => "F",
  );
  assert.deepEqual(descripcion, [
    "Solo resueltas",
    "Dispositivo followup-local-01-cam-07",
    "Tipo: Sin conexión",
    "Severidad crítica",
    "Activas en algún momento desde F hasta antes de F",
  ]);
  assert.deepEqual(describirFiltros(filtros({ detectadaDesde: "2026-11-30T10:00" }), () => "F"), ["Detectadas desde F (incluidos)"]);
});
