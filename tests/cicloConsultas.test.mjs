// Ciclo de polling: programación, superposición, limpieza, recuperación y visibilidad.
// Usa temporizadores simulados de node:test, sin esperas reales.
import { test, mock, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { crearCicloConsultas } from "../src/hooks/cicloConsultas.ts";

const INTERVALO = 5000;
const vaciarMicrotareas = () => new Promise((r) => setImmediate(r));

/** Consulta controlable: cada llamada queda pendiente hasta que la prueba la resuelve. */
function crearConsultaControlada() {
  const llamadas = [];
  const consultar = (senal) =>
    new Promise((resolver, rechazar) => {
      llamadas.push({ senal, resolver, rechazar });
    });
  return { llamadas, consultar };
}

function crearVisibilidadFalsa(oculta = false) {
  let estado = oculta;
  const oyentes = new Set();
  return {
    fuente: {
      estaOculta: () => estado,
      suscribir(f) { oyentes.add(f); return () => oyentes.delete(f); },
    },
    cambiar(nuevo) { estado = nuevo; for (const f of oyentes) f(); },
    oyentes,
  };
}

beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
afterEach(() => mock.timers.reset());

test("consulta al iniciar y programa la siguiente solo después de terminar la anterior", async () => {
  const { llamadas, consultar } = crearConsultaControlada();
  const resultados = [];
  const ciclo = crearCicloConsultas({ intervaloMs: INTERVALO, consultar, alObtenerResultado: (r) => resultados.push(r) });

  ciclo.iniciar();
  assert.equal(llamadas.length, 1, "consulta inicial inmediata");

  mock.timers.tick(INTERVALO * 3);
  assert.equal(llamadas.length, 1, "mientras la consulta no termina, no se programa otra");

  llamadas[0].resolver("r1");
  await vaciarMicrotareas();
  assert.deepEqual(resultados, ["r1"]);

  mock.timers.tick(INTERVALO - 1);
  assert.equal(llamadas.length, 1, "aún no se cumple el intervalo");
  mock.timers.tick(1);
  assert.equal(llamadas.length, 2, "segunda consulta exactamente un intervalo después de terminar la primera");
  ciclo.detener();
});

test("no hay consultas superpuestas: consultarAhora durante una consulta se ignora", async () => {
  const { llamadas, consultar } = crearConsultaControlada();
  const ciclo = crearCicloConsultas({ intervaloMs: INTERVALO, consultar, alObtenerResultado: () => {} });
  ciclo.iniciar();
  ciclo.consultarAhora();
  ciclo.consultarAhora();
  assert.equal(llamadas.length, 1);

  llamadas[0].resolver("ok");
  await vaciarMicrotareas();
  ciclo.consultarAhora(); // "Reintentar" con el ciclo en espera: consulta ya y cancela el temporizador pendiente
  assert.equal(llamadas.length, 2);
  mock.timers.tick(INTERVALO);
  assert.equal(llamadas.length, 2, "el temporizador anterior se canceló; no hay consulta duplicada");
  ciclo.detener();
});

test("detener cancela la consulta en curso, limpia el temporizador y no entrega resultados tardíos", async () => {
  const { llamadas, consultar } = crearConsultaControlada();
  const resultados = [];
  const ciclo = crearCicloConsultas({ intervaloMs: INTERVALO, consultar, alObtenerResultado: (r) => resultados.push(r) });
  ciclo.iniciar();
  ciclo.detener();
  assert.equal(llamadas[0].senal.aborted, true, "la señal de la consulta en curso queda abortada");

  llamadas[0].resolver("tardío");
  await vaciarMicrotareas();
  mock.timers.tick(INTERVALO * 10);
  assert.deepEqual(resultados, [], "sin resultados después de detener (equivale a no actualizar estado tras desmontar)");
  assert.equal(llamadas.length, 1, "no se programaron más consultas");
});

test("detener con el ciclo en espera limpia el temporizador", async () => {
  const { llamadas, consultar } = crearConsultaControlada();
  const ciclo = crearCicloConsultas({ intervaloMs: INTERVALO, consultar, alObtenerResultado: () => {} });
  ciclo.iniciar();
  llamadas[0].resolver("ok");
  await vaciarMicrotareas();
  ciclo.detener();
  mock.timers.tick(INTERVALO * 10);
  assert.equal(llamadas.length, 1);
});

test("tras un fallo el ciclo sigue y entrega la recuperación", async () => {
  const { llamadas, consultar } = crearConsultaControlada();
  const resultados = [];
  const ciclo = crearCicloConsultas({ intervaloMs: INTERVALO, consultar, alObtenerResultado: (r) => resultados.push(r) });
  ciclo.iniciar();
  llamadas[0].resolver({ exito: false, fallo: { tipo: "red" } });
  await vaciarMicrotareas();
  mock.timers.tick(INTERVALO);
  llamadas[1].resolver({ exito: false, fallo: { tipo: "almacenamiento-no-disponible" } });
  await vaciarMicrotareas();
  mock.timers.tick(INTERVALO);
  llamadas[2].resolver({ exito: true });
  await vaciarMicrotareas();
  assert.deepEqual(resultados.map((r) => r.exito), [false, false, true]);
  assert.equal(llamadas.length, 3);
  ciclo.detener();
});

test("si la consulta lanza una excepción, el ciclo no se detiene", async () => {
  const { llamadas, consultar } = crearConsultaControlada();
  const ciclo = crearCicloConsultas({ intervaloMs: INTERVALO, consultar, alObtenerResultado: () => {} });
  ciclo.iniciar();
  llamadas[0].rechazar(new Error("inesperado"));
  await vaciarMicrotareas();
  mock.timers.tick(INTERVALO);
  assert.equal(llamadas.length, 2);
  ciclo.detener();
});

test("pestaña oculta: pausa; al volver consulta de inmediato y sin duplicados", async () => {
  const { llamadas, consultar } = crearConsultaControlada();
  const visibilidad = crearVisibilidadFalsa(false);
  const ciclo = crearCicloConsultas({ intervaloMs: INTERVALO, consultar, alObtenerResultado: () => {}, visibilidad: visibilidad.fuente });
  ciclo.iniciar();
  llamadas[0].resolver("ok");
  await vaciarMicrotareas();

  visibilidad.cambiar(true);
  mock.timers.tick(INTERVALO * 20);
  assert.equal(llamadas.length, 1, "oculta: no consulta");

  visibilidad.cambiar(false);
  assert.equal(llamadas.length, 2, "visible: consulta inmediata");
  visibilidad.cambiar(true);
  visibilidad.cambiar(false);
  assert.equal(llamadas.length, 2, "cambios rápidos con una consulta en curso no la duplican");

  llamadas[1].resolver("ok");
  await vaciarMicrotareas();
  mock.timers.tick(INTERVALO);
  assert.equal(llamadas.length, 3, "se reanuda el ciclo normal");
  ciclo.detener();
  assert.equal(visibilidad.oyentes.size, 0, "detener anula la suscripción a visibilitychange");
});

test("se oculta con una consulta en curso: al terminar no programa otra", async () => {
  const { llamadas, consultar } = crearConsultaControlada();
  const visibilidad = crearVisibilidadFalsa(false);
  const ciclo = crearCicloConsultas({ intervaloMs: INTERVALO, consultar, alObtenerResultado: () => {}, visibilidad: visibilidad.fuente });
  ciclo.iniciar();
  visibilidad.cambiar(true);
  llamadas[0].resolver("ok");
  await vaciarMicrotareas();
  mock.timers.tick(INTERVALO * 5);
  assert.equal(llamadas.length, 1);
  ciclo.detener();
});

test("iniciar dos veces no crea dos ciclos", async () => {
  const { llamadas, consultar } = crearConsultaControlada();
  const ciclo = crearCicloConsultas({ intervaloMs: INTERVALO, consultar, alObtenerResultado: () => {} });
  ciclo.iniciar();
  ciclo.iniciar();
  assert.equal(llamadas.length, 1);
  ciclo.detener();
});
