// Datos sintéticos reproducibles para una instancia EFÍMERA de followup-api en memoria.
// Usa solo el mecanismo existente POST /api/v1/reports. Uso:
//   node datos-sinteticos.mjs <urlApi> <archivoClave> <carpetaSalida>
// La clave se lee de un archivo temporal (nunca se imprime). Antes de enviar nada, verifica que
// la URL sea local y distinta del puerto de la API real (3001).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [URL_API, ARCHIVO_CLAVE, SALIDA] = process.argv.slice(2);
const url = new URL(URL_API);
if (url.hostname !== "127.0.0.1" || url.port === "3001") throw new Error("Solo se admite una instancia local efímera distinta de :3001");
const CLAVE = readFileSync(ARCHIVO_CLAVE, "utf8").trim();
const P = "followup-local-01";
const DISPOSITIVOS = [`${P}-pc-01`, `${P}-pc-02`, ...Array.from({ length: 8 }, (_, i) => `${P}-cam-0${i + 1}`)];
const INTERVALO = 30_000;
const MUESTRAS = 720; // 6 h

// Generador congruencial lineal con semilla fija: los valores son reproducibles.
let semilla = 20261130;
const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
const redondear = (v) => Math.round(Math.min(Math.max(v, 0), 100) * 10) / 10;

async function enviar(daemonId, timestampMs, metricas, intervalMs = INTERVALO) {
  const timestamp = new Date(timestampMs).toISOString();
  const r = await fetch(`${URL_API}/api/v1/reports`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${CLAVE}` },
    body: JSON.stringify({
      schemaVersion: 1,
      daemonId,
      sentAt: new Date(Math.max(timestampMs, Date.now() - 1000)).toISOString(),
      intervalMs,
      resources: { cpuUsagePercent: metricas.cpu, memoryUsagePercent: metricas.ram, diskUsagePercent: metricas.disco, timestamp },
    }),
  });
  if (r.status !== 201 && r.status !== 200) throw new Error(`${daemonId} ${timestamp}: HTTP ${r.status} ${await r.text()}`);
  return r.status;
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const resumen = { inicio: new Date().toISOString(), enviados: 0, porDispositivo: {} };
const base = Math.floor((Date.now() - MUESTRAS * INTERVALO) / INTERVALO) * INTERVALO;

for (const [n, daemonId] of DISPOSITIVOS.entries()) {
  let enviados = 0;
  for (let k = 0; k < MUESTRAS; k += 1) {
    // cam-05: 30 minutos sin reportes (k 300–359) para validar los nulos y los cortes.
    if (daemonId.endsWith("cam-05") && k >= 300 && k < 360) continue;
    let cpu = 25 + 12 * Math.sin((k + n * 37) / 40) + azar() * 8;
    let ram = 45 + 8 * Math.sin((k + n * 11) / 90) + azar() * 6;
    let disco = 30 + n * 4 + k / 200 + azar();
    // cam-01: tres rachas de CPU alta (6 muestras) seguidas de normalidad → 3 alertas resueltas.
    if (daemonId.endsWith("cam-01") && [400, 450, 500].some((i) => k >= i && k < i + 6)) cpu = 90 + azar() * 5;
    // cam-03: una racha de CPU alta → alerta resuelta.
    if (daemonId.endsWith("cam-03") && k >= 600 && k < 606) cpu = 88 + azar() * 5;
    // pc-02: RAM alta al final → alerta activa. cam-04: disco alto al final → alerta activa.
    if (daemonId.endsWith("pc-02") && k >= MUESTRAS - 8) ram = 91 + azar() * 4;
    if (daemonId.endsWith("cam-04") && k >= MUESTRAS - 8) disco = 95 + azar() * 3;
    await enviar(daemonId, base + k * INTERVALO, { cpu: redondear(cpu), ram: redondear(ram), disco: redondear(disco) });
    enviados += 1;
  }
  resumen.porDispositivo[daemonId] = enviados;
  resumen.enviados += enviados;
}

// Conectividad: cam-07 declara 1 s y deja de reportar (offline activa). cam-08 queda offline y
// luego vuelve (offline resuelta). Lo decide el barrido de la API (ALERT_SWEEP_INTERVAL_MS = 1000).
await enviar(`${P}-cam-07`, Date.now(), { cpu: 20, ram: 40, disco: 50 }, 1000);
await enviar(`${P}-cam-08`, Date.now(), { cpu: 20, ram: 40, disco: 50 }, 1000);
await esperar(6000);
await enviar(`${P}-cam-08`, Date.now(), { cpu: 21, ram: 41, disco: 50 });
resumen.fin = new Date().toISOString();
writeFileSync(join(SALIDA, "datos-sinteticos-resumen.json"), JSON.stringify(resumen, null, 2));
console.log(JSON.stringify(resumen));

// Mantiene en línea a los demás (no a cam-07) mientras dura la validación.
if (process.argv.includes("--mantener")) {
  for (;;) {
    await esperar(15_000);
    for (const daemonId of DISPOSITIVOS.filter((d) => !d.endsWith("cam-07"))) {
      // pc-02 y cam-04 conservan su anomalía para que sus alertas sigan activas.
      const ram = daemonId.endsWith("pc-02") ? 93 : redondear(40 + azar() * 5);
      const disco = daemonId.endsWith("cam-04") ? 96 : 50;
      await enviar(daemonId, Date.now(), { cpu: redondear(20 + azar() * 10), ram, disco });
    }
  }
}
