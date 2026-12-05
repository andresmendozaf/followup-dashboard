// Servicios HTTP de EA3 (histórico, estadísticas, completitud y salud) con un cliente HTTP
// simulado: paginación por cursor, errores, conectividad, cancelación y validación.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  obtenerCompletitud,
  obtenerEstadisticas,
  obtenerHistorialReportes,
  obtenerSalud,
} from "../src/servicios/apiHistorico.ts";
import { filtrosPaginaSiguienteHistorial } from "../src/servicios/consultasHistorico.ts";

const CONFIGURACION = { valida: true, urlApi: "http://127.0.0.1:3001" };
const ID = "followup-local-01-cam-01";
const DISPONIBILIDAD = {
  firstSeenAt: "2026-11-29T09:59:30.500Z",
  oldestAvailableAt: "2026-11-29T09:59:30.000Z",
  newestAvailableAt: "2026-11-29T10:04:30.000Z",
  rangeRetention: "retained",
};
const reporte = (timestamp) => ({
  sentAt: timestamp,
  receivedAt: timestamp,
  clockSkewMs: 0,
  resources: { cpuUsagePercent: 10, memoryUsagePercent: 20, diskUsagePercent: 30, timestamp },
});
const pagina = (timestamps, nextCursor) => ({
  daemonId: ID,
  from: "2026-11-29T10:00:00.000Z",
  to: "2026-11-29T10:05:00.000Z",
  availability: DISPONIBILIDAD,
  reports: timestamps.map(reporte),
  nextCursor,
});

function respuestaHttp(status, cuerpo) {
  return { ok: status >= 200 && status < 300, status, json: async () => (typeof cuerpo === "function" ? cuerpo() : cuerpo) };
}

/** Cliente que registra las URL y responde con la función indicada. */
function cliente(responder) {
  const urls = [];
  return {
    urls,
    clienteHttp: async (url, init) => {
      urls.push(url);
      return responder(url, init);
    },
  };
}

const opciones = (clienteHttp, extra = {}) => ({ configuracion: CONFIGURACION, clienteHttp, ...extra });
const senal = () => new AbortController().signal;

test("histórico: primera página, página siguiente con el cursor opaco y última página sin cursor", async () => {
  const CURSOR = "eyJ2IjoxLCJiIjoiMjAyNi0xMS0yOVQxMDowNDowMC4wMDBaIn0";
  const { urls, clienteHttp } = cliente((url) =>
    url.includes("before=")
      ? respuestaHttp(200, pagina(["2026-11-29T10:03:30.000Z"], null))
      : respuestaHttp(200, pagina(["2026-11-29T10:04:30.000Z", "2026-11-29T10:04:00.000Z"], CURSOR)),
  );
  const filtros = { from: "2026-11-29T10:00:00Z", to: "2026-11-29T10:05:00Z", limit: 2 };
  const primera = await obtenerHistorialReportes(ID, filtros, senal(), opciones(clienteHttp));
  assert.equal(primera.exito, true);
  assert.equal(primera.respuesta.reports.length, 2);
  assert.equal(primera.respuesta.nextCursor, CURSOR);

  const segunda = await obtenerHistorialReportes(ID, filtrosPaginaSiguienteHistorial(filtros, primera.respuesta.nextCursor), senal(), opciones(clienteHttp));
  assert.equal(segunda.exito, true);
  assert.equal(segunda.respuesta.nextCursor, null, "última página");
  assert.equal(urls[0], `http://127.0.0.1:3001/api/v1/servers/${ID}/reports?from=2026-11-29T10%3A00%3A00Z&to=2026-11-29T10%3A05%3A00Z&limit=2`);
  assert.equal(urls[1], `${urls[0]}&before=${CURSOR}`, "propaga el cursor tal cual, con los mismos filtros");
});

test("histórico: un dispositivo sin muestras en el rango devuelve una lista vacía, no un error", async () => {
  const { clienteHttp } = cliente(() => respuestaHttp(200, pagina([], null)));
  const resultado = await obtenerHistorialReportes(ID, {}, senal(), opciones(clienteHttp));
  assert.equal(resultado.exito, true);
  assert.deepEqual(resultado.respuesta.reports, []);
});

test("404 de un dispositivo inexistente se informa como no-encontrado, sin culpar a la configuración", async () => {
  const { clienteHttp } = cliente(() =>
    respuestaHttp(404, { statusCode: 404, error: "Not Found", message: [`No existe el dispositivo ${ID}`] }),
  );
  for (const consulta of [
    () => obtenerHistorialReportes(ID, {}, senal(), opciones(clienteHttp)),
    () => obtenerEstadisticas(ID, {}, senal(), opciones(clienteHttp)),
    () => obtenerCompletitud(ID, {}, senal(), opciones(clienteHttp)),
  ]) {
    const resultado = await consulta();
    assert.equal(resultado.fallo.tipo, "no-encontrado");
    assert.match(resultado.fallo.mensaje, /no existe en la API: nunca envió un reporte aceptado/);
    assert.equal(resultado.fallo.mensaje.includes("NEXT_PUBLIC_URL_API"), false);
  }
});

test("400 conserva los motivos de la API (por ejemplo, un cursor de otra consulta)", async () => {
  const motivo = "before corresponde a otra consulta: el cursor solo sirve con el mismo dispositivo y el mismo rango (from, to)";
  const { clienteHttp } = cliente(() => respuestaHttp(400, { statusCode: 400, error: "Bad Request", message: [motivo] }));
  const resultado = await obtenerHistorialReportes(ID, { before: "otro" }, senal(), opciones(clienteHttp));
  assert.equal(resultado.fallo.tipo, "http");
  assert.equal(resultado.fallo.estadoHttp, 400);
  assert.deepEqual(resultado.fallo.detalles, [motivo]);
});

test("errores previstos: 503, 500, red, tiempo agotado, JSON y estructura inválidos", async () => {
  const casos = [
    [() => respuestaHttp(503, {}), "almacenamiento-no-disponible"],
    [() => respuestaHttp(500, {}), "http"],
    [() => { throw new TypeError("Failed to fetch"); }, "red"],
    [() => { throw new DOMException("tiempo", "TimeoutError"); }, "tiempo-agotado"],
    [() => respuestaHttp(200, () => { throw new SyntaxError("no JSON"); }), "respuesta-invalida"],
    [() => respuestaHttp(200, { daemonId: ID }), "respuesta-invalida"],
  ];
  for (const [responder, tipo] of casos) {
    const { clienteHttp } = cliente(responder);
    const resultado = await obtenerEstadisticas(ID, { bucket: "5m" }, senal(), opciones(clienteHttp));
    assert.equal(resultado.exito, false, tipo);
    assert.equal(resultado.fallo.tipo, tipo);
  }
});

test("parámetros inválidos no generan ninguna solicitud", async () => {
  const { urls, clienteHttp } = cliente(() => respuestaHttp(200, {}));
  const resultados = [
    await obtenerHistorialReportes("..", {}, senal(), opciones(clienteHttp)),
    await obtenerEstadisticas(ID, { bucket: "2m" }, senal(), opciones(clienteHttp)),
    await obtenerCompletitud(ID, { from: "2026-11-01T00:00:00Z", to: "2026-12-05T00:00:00Z" }, senal(), opciones(clienteHttp)),
  ];
  for (const resultado of resultados) assert.equal(resultado.fallo.tipo, "consulta-invalida");
  assert.equal(urls.length, 0);
});

test("cancelación: una consulta cancelada no es un error", async () => {
  const controlador = new AbortController();
  const { clienteHttp } = cliente(
    (_, init) =>
      new Promise((_, rechazar) => init.signal.addEventListener("abort", () => rechazar(init.signal.reason), { once: true })),
  );
  const pendiente = obtenerCompletitud(ID, {}, controlador.signal, opciones(clienteHttp));
  controlador.abort();
  assert.deepEqual(await pendiente, { exito: false, fallo: { tipo: "cancelada" } });
});

test("configuración inválida: no consulta", async () => {
  const { urls, clienteHttp } = cliente(() => respuestaHttp(200, {}));
  const resultado = await obtenerSalud(senal(), { configuracion: { valida: false, mensaje: "Falta NEXT_PUBLIC_URL_API" }, clienteHttp });
  assert.equal(resultado.fallo.tipo, "configuracion");
  assert.equal(urls.length, 0);
});

test("salud: 200 ok y 503 con la clasificación de almacenamiento no disponible", async () => {
  const ok = cliente(() => respuestaHttp(200, { status: "ok" }));
  assert.deepEqual(await obtenerSalud(senal(), opciones(ok.clienteHttp)), { exito: true, respuesta: { status: "ok" } });
  assert.equal(ok.urls[0], "http://127.0.0.1:3001/api/v1/health");
  const caido = cliente(() =>
    respuestaHttp(503, { statusCode: 503, error: "Service Unavailable", message: ["El almacenamiento no está disponible temporalmente"] }),
  );
  assert.equal((await obtenerSalud(senal(), opciones(caido.clienteHttp))).fallo.tipo, "almacenamiento-no-disponible");
});
