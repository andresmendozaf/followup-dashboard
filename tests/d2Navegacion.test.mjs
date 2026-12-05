// EA3-D2: navegación al detalle, selección temporal y paginación por cursor.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  daemonIdDesdeSegmento,
  esDaemonIdNavegable,
  filtrosEnlaceDesdeParametros,
  rutaCentroAlertas,
  rutaDetalleDispositivo,
  RUTA_INVENTARIO,
} from "../src/utilidades/rutas.ts";
import {
  clavePeriodo,
  intervaloSugerido,
  intervalosValidos,
  isoDesdeLocal,
  localDesdeIso,
  periodoDesdePredefinido,
  periodoPersonalizado,
  PERIODOS_PREDEFINIDOS,
} from "../src/utilidades/periodos.ts";
import { contarIntervalos } from "../src/servicios/consultasHistorico.ts";
import {
  avanzar,
  cursorActual,
  hayAnterior,
  numeroPagina,
  PAGINACION_INICIAL,
  reiniciar,
  retroceder,
} from "../src/utilidades/paginacionCursor.ts";

test("navegación: el inventario enlaza con /dispositivos/{daemonId} y el detalle vuelve al inventario", () => {
  assert.equal(rutaDetalleDispositivo("followup-local-01-cam-03"), "/dispositivos/followup-local-01-cam-03");
  assert.equal(RUTA_INVENTARIO, "/#inventario");
  for (const id of ["followup-local-01", "followup-local-01-pc-02", "a.b_c-d"]) {
    assert.equal(daemonIdDesdeSegmento(rutaDetalleDispositivo(id).split("/")[2]), id, "ida y vuelta");
  }
});

test("navegación: segmentos inválidos o peligrosos no llegan a una consulta", () => {
  for (const segmento of ["..", ".", "%2E%2E", "con%20espacio", "a%2Fb", "%E0%A4%A", "x".repeat(65), ""]) {
    assert.equal(daemonIdDesdeSegmento(segmento), null, segmento);
  }
  assert.equal(daemonIdDesdeSegmento("followup%2Dlocal-01"), "followup-local-01", "decodifica una vez");
  assert.equal(esDaemonIdNavegable(".."), false);
});

test("enlaces al centro de alertas: solo filtros admitidos y valores válidos", () => {
  assert.equal(rutaCentroAlertas(), "/alertas");
  assert.equal(rutaCentroAlertas({ daemonId: "followup-local-01-cam-07", status: "resolved" }), "/alertas?daemonId=followup-local-01-cam-07&status=resolved");
  assert.deepEqual(
    filtrosEnlaceDesdeParametros({ daemonId: "followup-local-01-cam-07", status: "active", kind: "offline", severity: "critical" }),
    { daemonId: "followup-local-01-cam-07", status: "active", kind: "offline", severity: "critical" },
  );
  assert.deepEqual(
    filtrosEnlaceDesdeParametros({ daemonId: "..", status: "abierta", kind: ["cpu_high", "offline"], severity: "info", otro: "x" }),
    {},
    "valores inválidos, repetidos o desconocidos se ignoran",
  );
});

const AHORA = Date.parse("2026-11-30T12:34:56.789Z");

test("períodos predefinidos: from/to explícitos, to truncado al segundo e intervalo aceptado por la API", () => {
  const periodo = periodoDesdePredefinido("24h", AHORA);
  assert.deepEqual(periodo, { from: "2026-11-29T12:34:56.000Z", to: "2026-11-30T12:34:56.000Z", intervalo: "15m", predefinido: "24h" });
  for (const { id, intervalo } of PERIODOS_PREDEFINIDOS) {
    const p = periodoDesdePredefinido(id, AHORA);
    const cantidad = contarIntervalos(p.from, p.to, intervalo);
    assert.ok(cantidad <= 1000 && cantidad >= 60 && cantidad <= 241, `${id}: ${cantidad} intervalos legibles y válidos`);
    assert.ok(Date.parse(p.from) < Date.parse(p.to));
  }
});

test("intervalos válidos según la regla de 1000 del contrato e intervalo sugerido legible", () => {
  const dia = periodoDesdePredefinido("24h", AHORA);
  assert.deepEqual(intervalosValidos(dia.from, dia.to), ["5m", "15m", "1h", "6h", "1d"], "1m daría 1441 intervalos");
  assert.equal(intervaloSugerido(dia.from, dia.to), "15m");
  const hora = periodoDesdePredefinido("1h", AHORA);
  assert.equal(intervaloSugerido(hora.from, hora.to), "1m");
  const mes = periodoDesdePredefinido("30d", AHORA);
  assert.equal(intervaloSugerido(mes.from, mes.to), "6h");
});

test("período personalizado: hora local a ISO UTC, validaciones e intervalo aceptado", () => {
  const iso = isoDesdeLocal("2026-11-30T10:00");
  assert.equal(new Date(iso).getHours(), 10, "interpreta la hora local del navegador");
  assert.equal(localDesdeIso(iso), "2026-11-30T10:00", "ida y vuelta");
  assert.equal(isoDesdeLocal("30-11-2026 10:00"), null);
  assert.equal(isoDesdeLocal("2026-13-30T10:00"), null);

  const valido = periodoPersonalizado("2026-11-30T10:00", "2026-11-30T12:00");
  assert.equal(valido.valido, true);
  assert.equal(valido.periodo.predefinido, null);
  assert.equal(valido.periodo.intervalo, "1m");

  assert.match(periodoPersonalizado("", "2026-11-30T12:00").problema, /inicio/);
  assert.match(periodoPersonalizado("2026-11-30T12:00", "2026-11-30T12:00").problema, /anterior/);
  assert.match(periodoPersonalizado("2026-11-01T00:00", "2026-11-30T00:00", "1m").problema, /no acepta intervalos de 1m/);
  assert.equal(periodoPersonalizado("2026-11-01T00:00", "2026-11-30T00:00", "1h").valido, true);
  assert.notEqual(clavePeriodo(valido.periodo), clavePeriodo({ ...valido.periodo, intervalo: "5m" }), "cambiar el intervalo cambia la clave");
});

test("paginación por cursor: primera página sin before, avance, retroceso, fin y reinicio", () => {
  let estado = PAGINACION_INICIAL;
  assert.equal(cursorActual(estado), undefined);
  assert.equal(numeroPagina(estado), 1);
  assert.equal(hayAnterior(estado), false);

  estado = avanzar(estado, "c1");
  estado = avanzar(estado, "c2");
  assert.equal(cursorActual(estado), "c2");
  assert.equal(numeroPagina(estado), 3);

  assert.equal(avanzar(estado, null), estado, "sin nextCursor no avanza");
  estado = retroceder(estado);
  assert.equal(cursorActual(estado), "c1");
  estado = avanzar(estado, "c2-nuevo");
  assert.deepEqual(estado.cursores, [undefined, "c1", "c2-nuevo"], "el camino nuevo reemplaza al anterior");
  assert.equal(retroceder(retroceder(retroceder(estado))).indice, 0, "no retrocede antes de la primera");
  assert.deepEqual(reiniciar(), PAGINACION_INICIAL);
  assert.deepEqual(PAGINACION_INICIAL, { cursores: [undefined], indice: 0 }, "inmutable");
});
