// Utilidades de la validación real EA3-D5 (temporales, fuera del proyecto). Solo lectura: el
// navegador y este script hacen únicamente GET a la API; nunca escriben en la base.
import { writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { conectar, esperar } from "../cdp.mjs";

export { esperar };
export const WEB = "http://localhost:3000";
export const ORIGEN_API = "http://127.0.0.1:3001";
export const API = `${ORIGEN_API}/api/v1`;
export const P = "followup-local-01";
export const DISPOSITIVOS = [`${P}-pc-01`, `${P}-pc-02`, ...Array.from({ length: 8 }, (_, i) => `${P}-cam-0${i + 1}`)];
export const api = async (ruta) => {
  const r = await fetch(`${API}${ruta}`);
  return r.json();
};

export async function iniciar(carpeta, puerto, archivoResultados) {
  const ruta = join(carpeta, archivoResultados);
  const resultados = existsSync(ruta) ? JSON.parse(readFileSync(ruta, "utf8")).resultados : [];
  const cdp = await conectar(puerto, "localhost:3000");
  await cdp.enviar("Runtime.enable");
  await cdp.enviar("Page.enable");
  await cdp.enviar("Network.enable", { maxResourceBufferSize: 20_000_000, maxTotalBufferSize: 100_000_000 });

  // Solicitudes a la API con tiempos del protocolo (segundos monótonos) y cuerpos recibidos.
  const solicitudes = new Map();
  const cuerpos = { servidores: new Map(), activas: new Map(), resueltas: new Map() };
  cdp.al("Network.requestWillBeSent", (p) => {
    if (p.request.url.startsWith(ORIGEN_API) && p.request.method === "GET") {
      solicitudes.set(p.requestId, { url: decodeURIComponent(p.request.url.slice(ORIGEN_API.length)), inicioMs: Date.now(), t0: p.timestamp, t1: null, fin: null, estado: null, cancelada: false });
    }
  });
  cdp.al("Network.responseReceived", (p) => {
    const s = solicitudes.get(p.requestId);
    if (s) { s.estado = p.response.status; s.t1 = p.timestamp; }
  });
  cdp.al("Network.loadingFailed", (p) => {
    const s = solicitudes.get(p.requestId);
    if (s) { s.fin = p.timestamp; s.cancelada = p.canceled === true; s.error = p.errorText; }
  });
  cdp.al("Network.loadingFinished", async (p) => {
    const s = solicitudes.get(p.requestId);
    if (!s) return;
    s.fin = p.timestamp;
    const tipo = s.url === "/api/v1/servers" ? "servidores" : s.url === "/api/v1/alerts?status=active&limit=500" ? "activas" : s.url === "/api/v1/alerts?status=resolved&limit=20" ? "resueltas" : null;
    if (tipo === null || s.estado !== 200) return;
    const r = await cdp.enviar("Network.getResponseBody", { requestId: p.requestId });
    if (r.result?.body) {
      const cuerpo = JSON.parse(r.result.body);
      cuerpos[tipo].set(cuerpo.generatedAt, cuerpo);
    }
  });
  const errores = [];
  cdp.al("Runtime.exceptionThrown", (p) => errores.push(p.exceptionDetails?.text ?? "excepción"));
  cdp.al("Runtime.consoleAPICalled", (p) => {
    if (p.type === "error") errores.push(p.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200));
  });

  const registrar = (caso, aprobado, detalle) => {
    resultados.push({ caso, aprobado, detalle, instante: new Date().toISOString() });
    console.log(`${aprobado ? "OK   " : "FALLA"} ${caso}${detalle === undefined ? "" : ` — ${JSON.stringify(detalle).slice(0, 320)}`}`);
    guardar();
  };
  const guardar = () => {
    const aprobados = resultados.filter((r) => r.aprobado).length;
    writeFileSync(ruta, JSON.stringify({ actualizado: new Date().toISOString(), aprobados, total: resultados.length, resultados }, null, 2));
  };

  async function hasta(expresion, ms = 20000) {
    const limite = Date.now() + ms;
    while (Date.now() < limite) {
      try { if (await cdp.evaluar(expresion)) return true; } catch { /* navegación en curso */ }
      await esperar(150);
    }
    return false;
  }
  async function viewport(ancho, alto, oscuro = false) {
    await cdp.enviar("Emulation.setDeviceMetricsOverride", { width: ancho, height: alto, deviceScaleFactor: 1, mobile: false });
    await cdp.enviar("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: oscuro ? "dark" : "light" }] });
    await esperar(300);
  }
  async function navegar(url) {
    await cdp.enviar("Page.navigate", { url });
    await hasta("document.readyState === 'complete'");
    await esperar(300);
  }
  async function capturar(nombre, completa = true) {
    const ancho = await cdp.evaluar("document.documentElement.clientWidth");
    const alto = completa ? await cdp.evaluar("document.documentElement.scrollHeight") : await cdp.evaluar("window.innerHeight");
    const r = await cdp.enviar("Page.captureScreenshot", { format: "png", captureBeyondViewport: completa, clip: { x: 0, y: completa ? 0 : await cdp.evaluar("window.scrollY"), width: ancho, height: alto, scale: 1 } });
    writeFileSync(join(carpeta, `${nombre}.png`), Buffer.from(r.result.data, "base64"));
  }
  const desde = (ms, filtro) => [...solicitudes.values()].filter((s) => s.inicioMs >= ms && filtro(s.url));

  // --- Comparación del resumen con el cuerpo exacto del mismo generatedAt ----------------------
  async function compararInventario() {
    const dom = await cdp.evaluar(`(() => {
      const sec = document.querySelector("section#inventario");
      return { generatedAt: sec.querySelector("time")?.getAttribute("dateTime"),
        filas: [...sec.querySelectorAll("table tbody tr")].map((tr) => ({
          id: tr.querySelector("th a, th span").textContent.trim(),
          tipo: tr.querySelector("th span[title]")?.textContent.trim(),
          estado: tr.querySelector("td span").textContent.trim(),
          metricas: [...tr.querySelectorAll("[role=meter]")].map((m) => Number(m.getAttribute("aria-valuenow"))),
          anomalas: [...tr.querySelectorAll("[role=meter]")].map((m) => m.getAttribute("aria-label").includes("anomalía")) })) }; })()`);
    const cuerpo = cuerpos.servidores.get(dom.generatedAt);
    if (!cuerpo) return { ok: false, motivo: "sin cuerpo para ese generatedAt", generatedAt: dom.generatedAt };
    const diferencias = [];
    const ids = cuerpo.servers.map((s) => s.daemonId);
    if (JSON.stringify(ids) !== JSON.stringify(dom.filas.map((f) => f.id))) diferencias.push({ ids, dom: dom.filas.map((f) => f.id) });
    for (const s of cuerpo.servers) {
      const f = dom.filas.find((x) => x.id === s.daemonId);
      if (!f) continue;
      const m = [s.latestReport.resources.cpuUsagePercent, s.latestReport.resources.memoryUsagePercent, s.latestReport.resources.diskUsagePercent];
      if (f.estado.toLowerCase() !== s.status || JSON.stringify(f.metricas) !== JSON.stringify(m)) diferencias.push({ id: s.daemonId, api: [s.status, ...m], dom: [f.estado, ...f.metricas] });
    }
    return { ok: diferencias.length === 0, generatedAt: dom.generatedAt, filas: dom.filas.length, diferencias, dom: dom.filas, cuerpo };
  }
  async function compararAlertas(tipo) {
    const id = tipo === "activas" ? "titulo-alertas-activas" : "titulo-alertas-resueltas";
    const dom = await cdp.evaluar(`(() => {
      const sec = document.querySelector("section[aria-labelledby=${id}]");
      return { generatedAt: sec.querySelector("time")?.getAttribute("dateTime"),
        filas: [...sec.querySelectorAll("tbody tr")].map((tr) => ({ id: tr.querySelector("td a, td span.font-mono, td span")?.textContent.trim(),
          detectada: tr.querySelectorAll("time")[0]?.getAttribute("dateTime"), resuelta: tr.querySelectorAll("time")[1]?.getAttribute("dateTime") ?? null })) }; })()`);
    const cuerpo = cuerpos[tipo].get(dom.generatedAt);
    if (!cuerpo) return { ok: false, motivo: "sin cuerpo para ese generatedAt", generatedAt: dom.generatedAt };
    const api = cuerpo.alerts.map((a) => `${a.daemonId}|${a.detectedAt}|${a.resolvedAt}`);
    const enDom = dom.filas.map((f) => `${f.id}|${f.detectada}|${tipo === "activas" ? null : f.resuelta}`);
    return { ok: JSON.stringify(api) === JSON.stringify(enDom), generatedAt: dom.generatedAt, filas: enDom.length, cuerpo, diferencias: api.filter((x, i) => x !== enDom[i]).slice(0, 5) };
  }

  return { cdp, registrar, guardar, hasta, viewport, navegar, capturar, desde, solicitudes, cuerpos, errores, compararInventario, compararAlertas, resultados };
}
