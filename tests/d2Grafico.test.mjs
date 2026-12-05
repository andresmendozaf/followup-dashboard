// EA3-D2: consultas bajo demanda (fuera de orden y cancelación) y geometría de los gráficos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearConsultaUnica } from "../src/hooks/consultaUnica.ts";
import {
  centroIntervalo,
  escalaLineal,
  indiceMasCercano,
  marcasTiempo,
  rutaBanda,
  rutaLinea,
  tramosDeSerie,
} from "../src/utilidades/serieGrafico.ts";

const vaciar = () => new Promise((r) => setImmediate(r));

function controlada() {
  const llamadas = [];
  return {
    llamadas,
    consultar: (senal) =>
      new Promise((resolver) => {
        llamadas.push({ senal, resolver });
      }),
  };
}

test("consulta única: una respuesta tardía fuera de orden no reemplaza a la más reciente", async () => {
  const consulta = crearConsultaUnica();
  const { llamadas, consultar } = controlada();
  const entregados = [];
  consulta.ejecutar(consultar, (r) => entregados.push(r));
  consulta.ejecutar(consultar, (r) => entregados.push(r));
  assert.equal(llamadas[0].senal.aborted, true, "la anterior se cancela");
  llamadas[1].resolver("nueva");
  llamadas[0].resolver("vieja");
  await vaciar();
  assert.deepEqual(entregados, ["nueva"]);
});

test("consulta única: cancelar descarta el resultado y no hay temporizadores", async () => {
  const consulta = crearConsultaUnica();
  const { llamadas, consultar } = controlada();
  const entregados = [];
  consulta.ejecutar(consultar, (r) => entregados.push(r));
  consulta.cancelar();
  llamadas[0].resolver("tardía");
  await vaciar();
  assert.deepEqual(entregados, []);
  assert.equal(llamadas[0].senal.aborted, true);
  assert.equal(llamadas.length, 1, "no se programa ninguna repetición");
  consulta.ejecutar(async () => "otra", (r) => entregados.push(r));
  await vaciar();
  assert.deepEqual(entregados, ["otra"], "sigue funcionando después de cancelar");
});

test("consulta única: una consulta que lanza no rompe la vista", async () => {
  const consulta = crearConsultaUnica();
  const entregados = [];
  consulta.ejecutar(async () => { throw new Error("inesperado"); }, (r) => entregados.push(r));
  await vaciar();
  assert.deepEqual(entregados, []);
});

const VACIO = { avg: null, min: null, max: null };
const intervalo = (desde, hasta, cpu) => ({
  from: desde,
  to: hasta,
  partial: false,
  count: cpu === null ? 0 : 3,
  cpu: cpu === null ? VACIO : { avg: cpu, min: cpu - 5, max: cpu + 5 },
  memory: VACIO,
  disk: VACIO,
});
const SERIE = [
  intervalo("2026-11-30T10:00:00.000Z", "2026-11-30T10:05:00.000Z", 20),
  intervalo("2026-11-30T10:05:00.000Z", "2026-11-30T10:10:00.000Z", 0),
  intervalo("2026-11-30T10:10:00.000Z", "2026-11-30T10:15:00.000Z", null),
  intervalo("2026-11-30T10:15:00.000Z", "2026-11-30T10:20:00.000Z", 40),
  intervalo("2026-11-30T10:20:00.000Z", "2026-11-30T10:25:00.000Z", null),
];

test("gráfico: un intervalo sin muestras corta la línea; 0 es un valor y se dibuja", () => {
  const tramos = tramosDeSerie(SERIE, "cpu");
  assert.equal(tramos.length, 2, "dos tramos separados por el intervalo vacío");
  assert.deepEqual(tramos[0].map((p) => p.avg), [20, 0], "el 0 medido no corta la línea");
  assert.deepEqual(tramos[1].map((p) => p.indice), [3], "intervalo aislado: tramo de un punto, no unido a nada");
  assert.deepEqual(tramosDeSerie(SERIE, "memory"), [], "sin muestras no hay nada que dibujar");
});

test("gráfico: usa los valores de la API sin recalcularlos y ubica cada intervalo en su centro", () => {
  const [primero] = tramosDeSerie(SERIE, "cpu")[0];
  assert.deepEqual({ avg: primero.avg, min: primero.min, max: primero.max }, { avg: 20, min: 15, max: 25 });
  assert.equal(primero.xMs, Date.parse("2026-11-30T10:02:30.000Z"));
  assert.equal(centroIntervalo({ from: "2026-11-30T10:00:00.000Z", to: "2026-11-30T10:01:00.000Z" }), Date.parse("2026-11-30T10:00:30.000Z"));
});

test("gráfico: escalas, rutas SVG y punto más cercano para la cruz de lectura", () => {
  const y = escalaLineal([0, 100], [180, 10]);
  assert.equal(y(0), 180);
  assert.equal(y(100), 10);
  assert.equal(escalaLineal([5, 5], [0, 100])(5), 0, "dominio vacío");
  assert.equal(rutaLinea([[0, 1], [10, 2]]), "M0.0,1.0L10.0,2.0");
  assert.equal(rutaBanda([[0, 1], [10, 2]], [[0, 5], [10, 6]]), "M0.0,1.0L10.0,2.0L10.0,6.0L0.0,5.0Z");
  assert.equal(rutaBanda([], []), "");
  assert.equal(indiceMasCercano([0, 10, 20], 14), 1);
  assert.equal(indiceMasCercano([0, 10, 20], 16), 2);
  assert.equal(indiceMasCercano([0, 10, 20], -50), 0);
  assert.equal(indiceMasCercano([], 3), -1);
});

test("gráfico: marcas de tiempo legibles, alineadas a la hora local y dentro del rango", () => {
  const desde = Date.parse("2026-11-29T12:34:56.000Z");
  const hasta = Date.parse("2026-11-30T12:34:56.000Z");
  const chile = -3 * 3_600_000;
  const { pasoMs, marcas } = marcasTiempo(desde, hasta, 10, chile);
  assert.equal(pasoMs, 3 * 3_600_000, "24 h con como máximo 10 marcas: cada 3 h");
  assert.ok(marcas.length <= 10 && marcas.length >= 7);
  assert.ok(marcas.every((t) => t >= desde && t <= hasta));
  assert.ok(marcas.every((t) => (t + chile) % pasoMs === 0), "alineadas a la hora local");
  assert.equal(marcasTiempo(desde, desde + 3_600_000, 8, 0).pasoMs, 15 * 60_000);
});
