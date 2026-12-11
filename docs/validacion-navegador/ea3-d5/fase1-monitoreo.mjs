// EA3-D5 fase 1: 10 dispositivos, clasificación, actualización, anomalía, desconexión de cam-07,
// regla de 3 intervalos, recuperación y resolución. Uso: node fase1-monitoreo.mjs <carpeta> <puerto>
import { api, DISPOSITIVOS, esperar, iniciar, P, WEB } from "./comun.mjs";

const [CARPETA, PUERTO] = process.argv.slice(2);
const v = await iniciar(CARPETA, PUERTO, "d5-resultados.json");
const { registrar, hasta, viewport, navegar, capturar, compararInventario, compararAlertas, cdp } = v;

async function esperarApi(condicion, ms, descripcion) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    const [s, a] = await Promise.all([api("/servers"), api("/alerts?status=active&limit=500")]);
    if (condicion(s, a)) return { s, a };
    await esperar(3000);
  }
  throw new Error(`Tiempo agotado esperando: ${descripcion}`);
}
async function comparar(fn, intentos = 4) {
  let r;
  for (let i = 0; i < intentos; i += 1) {
    r = await fn();
    if (r.ok) return r;
    await esperar(1500);
  }
  return r;
}
const activa = (a, id, kind) => a.alerts.some((x) => x.daemonId === `${P}-${id}` && x.kind === kind);

await viewport(1366, 768);
await navegar(`${WEB}/`);
await hasta("document.querySelectorAll('section#inventario table tbody tr').length >= 10", 30000);

// 1. Los 10 dispositivos reportando.
const t1 = Date.now();
const { s: s1 } = await esperarApi((s) => DISPOSITIVOS.every((id) => s.servers.find((x) => x.daemonId === id)?.status === "online"), 240_000, "10 online");
registrar("API: los 10 dispositivos simulados online", true, { espera_s: Math.round((Date.now() - t1) / 1000), registros: s1.servers.length });
await esperar(6000);
const inv1 = await comparar(compararInventario);
registrar("Inventario del dashboard idéntico al cuerpo de /servers del mismo generatedAt (ids, orden, estado, CPU, RAM, disco)", inv1.ok, { generatedAt: inv1.generatedAt, filas: inv1.filas, diferencias: inv1.diferencias });
const tipos = inv1.dom.reduce((c, f) => ({ ...c, [f.tipo]: (c[f.tipo] ?? 0) + 1 }), {});
const historicos = inv1.dom.filter((f) => !DISPOSITIVOS.includes(f.id)).map((f) => `${f.id} (${f.tipo}, ${f.estado})`);
registrar("Clasificación: 2 computadores, 8 cámaras IP y los registros históricos «Sin clasificar», sin eliminar ninguno", tipos["Computador"] === 2 && tipos["Cámara IP"] === 8 && inv1.dom.length - 10 === (tipos["Sin clasificar"] ?? 0), { tipos, historicos });
const cifras = await cdp.evaluar(`[...document.querySelectorAll("section[aria-labelledby=titulo-resumen] p.text-3xl")].map((p) => p.textContent.trim())`);
const online1 = inv1.cuerpo.servers.filter((s) => s.status === "online").length;
registrar("Resumen: registrados, online y offline del mismo cuerpo", JSON.stringify(cifras) === JSON.stringify([inv1.cuerpo.servers.length, online1, inv1.cuerpo.servers.length - online1].map(String)), { cifras });
await capturar("32-d5-real-resumen-1366x768");

// 2. Actualización periódica: otra respuesta 35 s después con muestras nuevas de los 10.
await esperar(35_000);
const inv2 = await comparar(compararInventario);
const nuevas = DISPOSITIVOS.filter((id) => {
  const a = inv1.cuerpo.servers.find((x) => x.daemonId === id).latestReport.resources.timestamp;
  const b = inv2.cuerpo?.servers.find((x) => x.daemonId === id)?.latestReport.resources.timestamp;
  return b !== undefined && Date.parse(b) > Date.parse(a);
});
registrar("Actualización periódica sin recargar: 35 s después, muestra nueva de los 10 dispositivos y DOM idéntico al nuevo cuerpo", inv2.ok && nuevas.length === 10, { generatedAt: [inv1.generatedAt, inv2.generatedAt], nuevas: nuevas.length });

// 3. Anomalías de la tendencia programada: CPU de cam-03 y RAM de pc-02.
const { a: a3 } = await esperarApi((s, a) => activa(a, "cam-03", "cpu_high") && activa(a, "pc-02", "memory_high"), 600_000, "anomalías");
const cpu3 = a3.alerts.find((x) => x.daemonId === `${P}-cam-03` && x.kind === "cpu_high");
const ram2 = a3.alerts.find((x) => x.daemonId === `${P}-pc-02` && x.kind === "memory_high");
registrar("API abre cpu_high (cam-03) y memory_high (pc-02) por la tendencia del Daemon", true, { cpu: [cpu3.observedValue, cpu3.threshold, cpu3.detectedAt], ram: [ram2.observedValue, ram2.threshold, ram2.detectedAt] });
await esperar(6000);
const al3 = await comparar(() => compararAlertas("activas"));
registrar("Alertas activas del dashboard idénticas al cuerpo de /alerts del mismo generatedAt", al3.ok, { filas: al3.filas, diferencias: al3.diferencias });
const inv3 = await comparar(compararInventario);
const marca = (id, i) => inv3.dom.find((f) => f.id === `${P}-${id}`)?.anomalas[i];
registrar("«Anomalía» solo en la métrica con alerta activa: CPU de cam-03 y RAM de pc-02", marca("cam-03", 0) === true && marca("pc-02", 1) === true && marca("cam-03", 1) === false, { cam03: inv3.dom.find((f) => f.id === `${P}-cam-03`)?.anomalas, pc02: inv3.dom.find((f) => f.id === `${P}-pc-02`)?.anomalas });
await capturar("33-d5-real-anomalias-1366x768");

// 4. Desconexión programada de cam-07 y regla de más de 3 intervalos.
const { s: s4 } = await esperarApi((s) => s.servers.find((x) => x.daemonId === `${P}-cam-07`)?.status === "offline", 600_000, "cam-07 offline");
const c7 = s4.servers.find((x) => x.daemonId === `${P}-cam-07`);
const regla = Date.parse(c7.offlineAt) - Date.parse(c7.lastContactAt);
registrar("API: cam-07 offline al superar 3 intervalos sin contacto (offlineAt − lastContactAt = 3 × intervalMs) y no antes", regla === 3 * c7.intervalMs && Date.parse(s4.generatedAt) > Date.parse(c7.offlineAt), { lastContactAt: c7.lastContactAt, offlineAt: c7.offlineAt, generatedAt: s4.generatedAt, intervalMs: c7.intervalMs });
await esperar(6000);
const inv4 = await comparar(compararInventario);
registrar("Dashboard muestra cam-07 offline con su última muestra, igual al cuerpo de /servers", inv4.ok && inv4.dom.find((f) => f.id === `${P}-cam-07`)?.estado === "Offline", { generatedAt: inv4.generatedAt, diferencias: inv4.diferencias });
await esperarApi((s, a) => activa(a, "cam-07", "offline"), 120_000, "alerta offline cam-07");
await esperar(6000);
const al4 = await comparar(() => compararAlertas("activas"));
registrar("Alerta «Sin conexión» de cam-07 en el panel, igual al cuerpo de /alerts", al4.ok && al4.cuerpo.alerts.some((x) => x.daemonId === `${P}-cam-07` && x.kind === "offline"), { filas: al4.filas });
await capturar("34-d5-real-desconexion-cam07-1366x768");

// 5. Reconexión y resolución de las tres alertas.
const inicioRec = Date.now();
await esperarApi(
  (s, a) => s.servers.find((x) => x.daemonId === `${P}-cam-07`)?.status === "online" && !activa(a, "cam-07", "offline") && !activa(a, "cam-03", "cpu_high") && !activa(a, "pc-02", "memory_high"),
  600_000,
  "recuperación",
);
registrar("API: cam-07 vuelve online y se resuelven sus alertas offline, cpu_high y memory_high", true, { espera_s: Math.round((Date.now() - inicioRec) / 1000) });
const resueltasApi = await api("/alerts?status=resolved&limit=20");
const offline7 = al4.cuerpo.alerts.find((x) => x.daemonId === `${P}-cam-07` && x.kind === "offline");
const esperadas = [cpu3, ram2, offline7].map((abierta) => resueltasApi.alerts.find((x) => x.id === abierta.id));
await hasta(`[...document.querySelectorAll("section[aria-labelledby=titulo-alertas-resueltas] tbody tr")].length > 0`, 5000);
// Las resueltas se consultan cada 30 s.
await esperar(33_000);
const al5 = await comparar(() => compararAlertas("resueltas"));
const presentes = esperadas.filter(Boolean).every((x) => al5.cuerpo?.alerts.some((y) => y.id === x.id));
registrar("Historial de resueltas del dashboard idéntico al cuerpo de /alerts e incluye las 3 resoluciones con su duración", al5.ok && presentes && esperadas.every(Boolean), {
  filas: al5.filas,
  resueltas: esperadas.filter(Boolean).map((x) => [x.daemonId.replace(`${P}-`, ""), x.kind, x.detectedAt, x.resolvedAt]),
});
const inv5 = await comparar(compararInventario);
registrar("Tras la recuperación: inventario igual a /servers y sin marcas de anomalía", inv5.ok && inv5.dom.every((f) => !f.anomalas.some(Boolean)), { generatedAt: inv5.generatedAt });
await cdp.evaluar(`document.querySelector("section[aria-labelledby=titulo-alertas-resueltas]").scrollIntoView(); true`);
await capturar("35-d5-real-recuperacion-resueltas-1366x768", false);
registrar("Consola del navegador sin errores (fase 1)", v.errores.length === 0, v.errores.slice(0, 5));
cdp.cerrar();
