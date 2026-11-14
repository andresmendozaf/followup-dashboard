// Validación en tiempo de ejecución de la respuesta de GET /api/v1/servers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validarRespuestaServidores } from "../src/servicios/validarRespuestaServidores.ts";

const RECURSOS = {
  cpuUsagePercent: 25.4,
  memoryUsagePercent: 61.8,
  diskUsagePercent: 9.5,
  timestamp: "2026-11-03T18:00:01.744Z",
};

function crearEquipo(cambios = {}, recursos = RECURSOS) {
  return {
    daemonId: "followup-local-01",
    status: "online",
    firstSeenAt: "2026-11-03T17:30:51.130Z",
    lastContactAt: "2026-11-03T18:00:01.747Z",
    intervalMs: 30000,
    offlineAt: "2026-11-03T18:01:31.747Z",
    latestReport: {
      sentAt: "2026-11-03T18:00:01.745Z",
      receivedAt: "2026-11-03T18:00:01.747Z",
      clockSkewMs: 2,
      resources: recursos,
    },
    ...cambios,
  };
}

function crearRespuesta(servers) {
  return { generatedAt: "2026-11-03T18:27:38.896Z", offlineAfterMissedIntervals: 3, servers };
}

function sinCampo(objeto, campo) {
  const copia = { ...objeto };
  delete copia[campo];
  return copia;
}

test("acepta una respuesta válida y devuelve el mismo contenido", () => {
  const cuerpo = crearRespuesta([crearEquipo()]);
  const resultado = validarRespuestaServidores(cuerpo);
  assert.equal(resultado.valida, true);
  assert.deepEqual(resultado.respuesta, cuerpo);
});

test("acepta una lista vacía de equipos", () => {
  assert.equal(validarRespuestaServidores(crearRespuesta([])).valida, true);
});

test("acepta los valores extremos 0 y 100", () => {
  const recursos = { ...RECURSOS, cpuUsagePercent: 0, diskUsagePercent: 100 };
  assert.equal(validarRespuestaServidores(crearRespuesta([crearEquipo({}, recursos)])).valida, true);
});

test("tolera campos adicionales no usados por la interfaz", () => {
  assert.equal(validarRespuestaServidores(crearRespuesta([crearEquipo({ campoNuevo: true })])).valida, true);
});

test("rechaza métricas que incumplen el contrato, sin convertirlas en 0", () => {
  const invalidas = [
    ["nula", null],
    ["texto", "50"],
    ["sobre el máximo", 100.1],
    ["bajo el mínimo", -0.1],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
  ];
  for (const [nombre, valor] of invalidas) {
    const recursos = { ...RECURSOS, cpuUsagePercent: valor };
    const resultado = validarRespuestaServidores(crearRespuesta([crearEquipo({}, recursos)]));
    assert.equal(resultado.valida, false, nombre);
    assert.match(resultado.problema, /cpuUsagePercent/, nombre);
  }
  const sinCpu = validarRespuestaServidores(crearRespuesta([crearEquipo({}, sinCampo(RECURSOS, "cpuUsagePercent"))]));
  assert.equal(sinCpu.valida, false);
});

test("rechaza un equipo sin último reporte o con estado desconocido", () => {
  const sinReporte = validarRespuestaServidores(crearRespuesta([sinCampo(crearEquipo(), "latestReport")]));
  assert.equal(sinReporte.valida, false);
  assert.match(sinReporte.problema, /latestReport/);

  const estado = validarRespuestaServidores(crearRespuesta([crearEquipo({ status: "desconocido" })]));
  assert.equal(estado.valida, false);
  assert.match(estado.problema, /status/);
});

test("rechaza daemonId repetidos e indica la posición", () => {
  const otro = crearEquipo({ daemonId: "followup-local-02" });
  const resultado = validarRespuestaServidores(crearRespuesta([crearEquipo(), otro, crearEquipo()]));
  assert.equal(resultado.valida, false);
  assert.match(resultado.problema, /servers\[2\].*repetido/);
});

test("rechaza cuerpos que no tienen la forma del contrato", () => {
  const cuerpos = [
    null,
    "texto",
    [],
    { servers: [] },
    { generatedAt: "no es fecha", offlineAfterMissedIntervals: 3, servers: [] },
    { generatedAt: "2026-11-03T18:27:38.896Z", servers: [] },
    { generatedAt: "2026-11-03T18:27:38.896Z", offlineAfterMissedIntervals: 3, servers: {} },
  ];
  for (const cuerpo of cuerpos) {
    assert.equal(validarRespuestaServidores(cuerpo).valida, false, JSON.stringify(cuerpo));
  }
});
