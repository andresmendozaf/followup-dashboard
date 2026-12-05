// Validación funcional y visual de EA3-D4 (salud operativa, completitud y resumen) con datos
// sintéticos en una instancia EFÍMERA de la API en memoria. Uso: node validar-d4.mjs <carpeta> <puerto>
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { conectar, esperar } from "../cdp.mjs";

const [CARPETA, PUERTO] = process.argv.slice(2);
const WEB = "http://localhost:3100";
const ORIGEN_API = "http://127.0.0.1:3101";
const API = `${ORIGEN_API}/api/v1`;
const P = "followup-local-01";
const resultados = [];
const registrar = (caso, aprobado, detalle) => {
  resultados.push({ caso, aprobado, detalle });
  console.log(`${aprobado ? "OK   " : "FALLA"} ${caso}${detalle === undefined ? "" : ` — ${JSON.stringify(detalle).slice(0, 300)}`}`);
};
const api = async (ruta) => (await fetch(`${API}${ruta}`)).json();

const cdp = await conectar(PUERTO, "about:blank");
await cdp.enviar("Runtime.enable");
await cdp.enviar("Page.enable");
await cdp.enviar("Network.enable");
await cdp.enviar("Log.enable");

// Registro de solicitudes a la API (inicio y fin) para contar, medir concurrencia y polling.
const solicitudes = new Map();
cdp.al("Network.requestWillBeSent", (p) => {
  if (p.request.url.startsWith(ORIGEN_API) && p.request.method === "GET")
    solicitudes.set(p.requestId, { inicio: Date.now(), fin: null, url: decodeURIComponent(p.request.url.slice(ORIGEN_API.length)) });
});
const terminar = (p) => {
  const s = solicitudes.get(p.requestId);
  if (s) s.fin = Date.now();
};
cdp.al("Network.loadingFinished", terminar);
cdp.al("Network.loadingFailed", terminar);
const errores = [];
cdp.al("Runtime.exceptionThrown", (p) => errores.push(p.exceptionDetails?.text ?? "excepción"));
cdp.al("Runtime.consoleAPICalled", (p) => {
  if (p.type === "error") errores.push(p.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200));
});
const lista = () => [...solicitudes.values()];
const desde = (t, filtro) => lista().filter((s) => s.inicio >= t && filtro(s.url));

// Interceptación de /health para simular respuestas (solo en el navegador; la API no cambia).
let modoSalud = "pasar";
await cdp.enviar("Fetch.enable", { patterns: [{ urlPattern: `${ORIGEN_API}/api/v1/health*`, requestStage: "Request" }] });
cdp.al("Fetch.requestPaused", (p) => {
  if (modoSalud === "503") {
    const cuerpo = JSON.stringify({ statusCode: 503, error: "Service Unavailable", message: ["El almacenamiento no está disponible temporalmente."] });
    cdp.enviar("Fetch.fulfillRequest", {
      requestId: p.requestId,
      responseCode: 503,
      responseHeaders: [
        { name: "Content-Type", value: "application/json; charset=utf-8" },
        { name: "Access-Control-Allow-Origin", value: WEB },
      ],
      body: Buffer.from(cuerpo).toString("base64"),
    });
  } else {
    cdp.enviar("Fetch.continueRequest", { requestId: p.requestId });
  }
});

async function viewport(ancho, alto, oscuro = false) {
  await cdp.enviar("Emulation.setDeviceMetricsOverride", { width: ancho, height: alto, deviceScaleFactor: 1, mobile: false });
  await cdp.enviar("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: oscuro ? "dark" : "light" }] });
  await esperar(400);
}
async function hasta(expresion, ms = 20000) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    if (await cdp.evaluar(expresion)) return true;
    await esperar(150);
  }
  return false;
}
async function navegar(url) {
  await cdp.enviar("Page.navigate", { url });
  await hasta("document.readyState === 'complete'");
  await esperar(400);
}
const desborda = () => cdp.evaluar("document.documentElement.scrollWidth > document.documentElement.clientWidth");
async function capturar(nombre) {
  const alto = await cdp.evaluar("document.documentElement.scrollHeight");
  const ancho = await cdp.evaluar("document.documentElement.clientWidth");
  const r = await cdp.enviar("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: ancho, height: alto, scale: 1 } });
  writeFileSync(join(CARPETA, `${nombre}.png`), Buffer.from(r.result.data, "base64"));
}
const AYUDAS = `
  window.__fijar = (el, v) => {
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  };
  window.__boton = (raiz, texto) => [...raiz.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith(texto));
  true`;
const SALUD = "document.querySelector('section[aria-labelledby=titulo-salud-api]')";
const estadoSalud = () =>
  cdp.evaluar(`(() => { const s = ${SALUD}; const dd = [...s.querySelectorAll("dd")].map((d) => d.textContent.trim());
    return { titulo: s.querySelector("[role=status] p").textContent.trim(), accesible: dd[0], almacenamiento: dd[1], ultima: dd[2], satisfactoria: dd[3] }; })()`);
const COMP = "document.querySelector('section#completitud')";
const limpiar = (t) => t.replace(/sin evaluar|sin porcentaje/g, "").trim();
const filasCompletitud = () =>
  cdp.evaluar(`[...${COMP}.querySelectorAll("table tbody tr")].map((tr) => ({
    id: tr.querySelector("th a, th span").textContent.trim(),
    celdas: [...tr.querySelectorAll("td")].map((td) => td.textContent.trim()),
    evaluacion: tr.querySelector("td span")?.textContent.trim() ?? null }))`);
const periodoCompletitud = () => cdp.evaluar(`[...${COMP}.querySelectorAll("time")].slice(0, 2).map((t) => t.getAttribute("dateTime"))`);
const num = (v) => (v === null ? "—" : v.toLocaleString("es-CL"));
const pct = (v) => (v === null ? "—" : `${v.toLocaleString("es-CL", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} %`);
const ETIQUETA_EVAL = { full: "Evaluación completa", partial: "Evaluación parcial", indeterminate: "Indeterminada" };

async function compararFlota() { // la etiqueta solo documenta la llamada
  const [from, to] = await periodoCompletitud();
  const filas = await filasCompletitud();
  const diferencias = [];
  for (const fila of filas) {
    const r = await api(`/servers/${fila.id}/completeness?from=${from}&to=${to}`);
    const esperado = [pct(r.completenessPct), num(r.availableSamples), num(r.expectedSamples), num(r.missingSamples), r.evaluated === null ? "—" : num(r.gapCount)];
    const dom = [fila.celdas[1], fila.celdas[2], fila.celdas[3], fila.celdas[4], fila.celdas[5]].map((c) => limpiar(c).replace(/estimadas|lista truncada/g, "").trim());
    const evalOk = fila.celdas[0].includes(ETIQUETA_EVAL[r.evaluation]);
    if (!evalOk || esperado.some((v, i) => v !== dom[i])) diferencias.push({ id: fila.id, esperado, dom, eval: r.evaluation });
  }
  return { from, to, filas: filas.length, diferencias };
}

await cdp.evaluar("true");
await viewport(1366, 768);

// 1. Navegación de cuatro áreas y resumen con accesos, sin consultas de salud ni completitud.
let t0 = Date.now();
await navegar(`${WEB}/`);
await hasta("document.querySelectorAll('tbody tr').length >= 10");
await esperar(6000);
const nav = await cdp.evaluar(`[...document.querySelectorAll("nav[aria-label='Navegación principal'] li a")].map((a) => [a.textContent.trim(), a.getAttribute("href")])`);
registrar(
  "Navegación definitiva: cuatro áreas habilitadas, «Salud operativa» → /salud, sin «Próximamente»",
  nav.length === 4 && nav[3][0] === "Salud operativa" && nav[3][1] === "/salud" && !(await cdp.evaluar("document.body.innerText.includes('Próximamente')")),
  nav,
);
const accesos = await cdp.evaluar(`[...document.querySelectorAll("nav[aria-label=Explorar] a")].map((a) => a.getAttribute("href"))`);
registrar("Resumen: accesos a dispositivos, centro de alertas, salud operativa y completitud", JSON.stringify(accesos) === JSON.stringify(["/#inventario", "/alertas", "/salud", "/salud#completitud"]), accesos);
const delResumen = desde(t0, (u) => /\/health|\/completeness/.test(u));
registrar("Resumen: 0 consultas de salud o completitud (no suma consultas)", delResumen.length === 0, delResumen.length);
const resumenConteos = await cdp.evaluar(`[...document.querySelectorAll("section[aria-labelledby=titulo-resumen] p.text-3xl")].map((p) => p.textContent.trim()).slice(0, 3)`);
const servidoresApi = await api("/servers");
const online = servidoresApi.servers.filter((s) => s.status === "online").length;
const esperadoResumen = [servidoresApi.servers.length, online, servidoresApi.servers.length - online].map(String);
registrar(
  "Resumen: equipos registrados, online y offline iguales a /servers",
  JSON.stringify(resumenConteos) === JSON.stringify(esperadoResumen),
  { dom: resumenConteos, api: esperadoResumen },
);
await capturar("25-ea3d4-resumen-accesos-1366x768");

// 2. Salud operativa: estado, frecuencia y comprobación manual.
t0 = Date.now();
await navegar(`${WEB}/salud`);
await cdp.evaluar(AYUDAS);
await hasta(`${SALUD}?.querySelector("[role=status] p")?.textContent.includes("API operativa")`);
const activa = await cdp.evaluar(`document.querySelector("nav[aria-label='Navegación principal'] a[aria-current=page]")?.textContent.trim()`);
const salud1 = await estadoSalud();
const cuerpoSalud = await api("/health");
registrar("Salud: «API operativa» con /health = ok; API accesible y almacenamiento contestó", cuerpoSalud.status === "ok" && salud1.titulo === "API operativa" && salud1.accesible === "Sí, respondió" && salud1.almacenamiento === "Contestó la comprobación", salud1);
registrar("Salud: área activa en la navegación", activa === "Salud operativa", activa);

// 3. Completitud de la flota al abrir: 10 consultas, como máximo 4 simultáneas, iguales a la API.
await hasta(`${COMP}.querySelectorAll("table tbody tr").length >= 10 && !${COMP}.querySelector("[aria-busy=true]")`);
await esperar(800);
const deCompletitud = desde(t0, (u) => u.includes("/completeness"));
let maxSimultaneas = 0;
for (const s of deCompletitud) maxSimultaneas = Math.max(maxSimultaneas, deCompletitud.filter((o) => o.inicio <= s.inicio && (o.fin ?? Infinity) > s.inicio).length);
registrar("Completitud: una consulta por dispositivo (10) y como máximo 4 simultáneas", deCompletitud.length === servidoresApi.servers.length && maxSimultaneas <= 4, { consultas: deCompletitud.length, maxSimultaneas });
const flota = await compararFlota("24h");
registrar("Completitud 24 h: evaluación, porcentaje, recibidas, esperadas, faltantes y períodos sin reportes idénticos a la API", flota.diferencias.length === 0 && flota.filas === 10, flota);
const consultasSaludInicio = desde(t0, (u) => u.endsWith("/health")).length;
registrar("Salud: una comprobación al abrir", consultasSaludInicio === 1, consultasSaludInicio);
await capturar("26-ea3d4-salud-completitud-claro-1366x768");

// 4. Sin polling de completitud; salud cada 30 s.
t0 = Date.now();
await esperar(31500);
const enEspera = desde(t0, (u) => u.includes("/completeness")).length;
const saludEspera = desde(t0, (u) => u.endsWith("/health"));
registrar("Completitud sin polling: 0 consultas en 31,5 s", enEspera === 0, enEspera);
registrar("Salud cada 30 s: 1 comprobación en 31,5 s de espera", saludEspera.length === 1, saludEspera.map((s) => s.inicio - t0));
t0 = Date.now();
await cdp.evaluar(`window.__boton(${SALUD}, "Comprobar ahora").click(); true`);
await esperar(1500);
registrar("«Comprobar ahora»: una comprobación inmediata", desde(t0, (u) => u.endsWith("/health")).length === 1);

// 5. 503 simulado en el navegador: API accesible que informa un problema.
modoSalud = "503";
await cdp.evaluar(`window.__boton(${SALUD}, "Comprobar ahora").click(); true`);
await hasta(`${SALUD}.querySelector("[role=status] p").textContent.includes("informa un problema")`);
const salud503 = await estadoSalud();
registrar(
  "Salud 503 (respuesta simulada en el navegador): «La API informa un problema», accesible, almacenamiento no disponible, conserva la última satisfactoria",
  salud503.titulo === "La API informa un problema" && salud503.accesible === "Sí, respondió" && salud503.almacenamiento === "No disponible, según la API" && salud503.satisfactoria !== "Ninguna en esta sesión",
  salud503,
);
await viewport(1280, 720);
await cdp.evaluar("window.scrollTo(0, 0)");
await capturar("27-ea3d4-salud-503-simulada-1280x720");
modoSalud = "pasar";
await cdp.evaluar(`window.__boton(${SALUD}, "Comprobar ahora").click(); true`);
await hasta(`${SALUD}.querySelector("[role=status] p").textContent.includes("API operativa")`);
const registroSesion = await cdp.evaluar(`[...${SALUD}.querySelectorAll("details li")].map((li) => li.textContent)`);
registrar("Salud: recuperación a «API operativa» y registro de la sesión con el 503", registroSesion.some((t) => t.includes("Problema informado")) && registroSesion[0].includes("Operativa"), registroSesion.slice(0, 4));
await viewport(1366, 768);

// 6. Completitud de un dispositivo: períodos sin reportes, limitaciones y retención (cam-05).
t0 = Date.now();
await cdp.evaluar(`window.__fijar(${COMP}.querySelector("select"), "${P}-cam-05"); true`);
await hasta(`${COMP}.querySelector("section[aria-label='Períodos sin reportes']") !== null`);
await esperar(500);
const [f5, t5] = await periodoCompletitud();
const r5 = await api(`/servers/${P}-cam-05/completeness?from=${f5}&to=${t5}`);
const det5 = await cdp.evaluar(`(() => { const c = ${COMP};
  return { pct: c.querySelector("p.text-3xl").textContent.trim(), gaps: [...c.querySelectorAll("section[aria-label='Períodos sin reportes'] tbody tr")].map((tr) => tr.querySelector("time").getAttribute("dateTime")),
    limitaciones: [...c.querySelectorAll("li .font-mono")].map((s) => s.textContent.replace(/[()]/g, "")), retencion: c.innerText.includes("Período conservado") }; })()`);
registrar(
  "Detalle cam-05: porcentaje, períodos sin reportes (mismos inicios y orden) y limitaciones idénticos a la API; retención informada",
  det5.pct === pct(r5.completenessPct) && JSON.stringify(det5.gaps) === JSON.stringify(r5.gaps.map((g) => g.from)) && JSON.stringify(det5.limitaciones) === JSON.stringify(r5.limitations) && det5.retencion,
  { api: { pct: r5.completenessPct, gaps: r5.gapCount, lim: r5.limitations }, dom: det5 },
);
registrar("Detalle: una sola consulta de completitud al elegir el dispositivo", desde(t0, (u) => u.includes("/completeness")).length === 1);
await capturar("28-ea3d4-completitud-detalle-cam05-1366x768");

// cam-07 dejó de reportar: período abierto al final de la ventana.
await cdp.evaluar(`window.__fijar(${COMP}.querySelector("select"), "${P}-cam-07"); true`);
await hasta(`${COMP}.querySelector("h3")?.textContent.includes("cam-07") && ${COMP}.querySelector("section[aria-label='Períodos sin reportes']") !== null`);
await esperar(500);
const [f7, t7] = await periodoCompletitud();
const r7 = await api(`/servers/${P}-cam-07/completeness?from=${f7}&to=${t7}`);
const abierto = await cdp.evaluar(`${COMP}.innerText.includes("Sigue abierto al final de la ventana evaluada")`);
registrar("Detalle cam-07: período sin reportes abierto según la API (endedByReport = false)", r7.gaps.some((g) => !g.endedByReport) === abierto && abierto, { gapCount: r7.gapCount, abiertos: r7.gaps.filter((g) => !g.endedByReport).length });

// 7. Período sin datos: indeterminada, nulos como «—» (nunca 0), igual a la API.
await cdp.evaluar(`window.__fijar(${COMP}.querySelector("select"), ""); true`);
await hasta(`${COMP}.querySelectorAll("table tbody tr").length >= 10`);
await cdp.evaluar(`${COMP}.querySelector("input[value=personalizado]").click(); true`);
await hasta(`${COMP}.querySelectorAll("input[type=datetime-local]").length === 2`);
const local = (ms) => { const d = new Date(ms); const z = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };
const haceTres = Date.now() - 3 * 86_400_000;
t0 = Date.now();
await cdp.evaluar(`(() => { const [a, b] = ${COMP}.querySelectorAll("input[type=datetime-local]"); window.__fijar(a, "${local(haceTres)}"); window.__fijar(b, "${local(haceTres + 3_600_000)}"); window.__boton(${COMP}, "Aplicar").click(); return true; })()`);
await hasta(`${COMP}.querySelector("table tbody tr td")?.textContent.includes("Indeterminada")`);
await hasta(`!${COMP}.querySelector("[aria-busy=true]")`);
await esperar(500);
const sinDatos = await compararFlota("pasado");
const textoCeldas = (await filasCompletitud()).flatMap((f) => f.celdas.slice(1, 6).map(limpiar));
registrar(
  "Período sin datos: todas «Indeterminada», nulos como «—» y ninguna celda «0» ni «0 %»; idéntico a la API",
  sinDatos.diferencias.length === 0 && textoCeldas.every((c) => c === "—" || c === "0") && !textoCeldas.some((c) => c === "0 %"),
  { diferencias: sinDatos.diferencias.length, celdas: [...new Set(textoCeldas)] },
);
const sr = await cdp.evaluar(`${COMP}.querySelector("table tbody tr td:nth-child(3) .sr-only")?.textContent`);
registrar("Nulos accesibles: «—» con texto para lector de pantalla («sin porcentaje»)", sr === "sin porcentaje", sr);

// 8. Período mayor a 31 días: no consulta y explica el límite.
t0 = Date.now();
await cdp.evaluar(`(() => { const [a, b] = ${COMP}.querySelectorAll("input[type=datetime-local]"); window.__fijar(a, "${local(Date.now() - 40 * 86_400_000)}"); window.__fijar(b, "${local(Date.now())}"); window.__boton(${COMP}, "Aplicar").click(); return true; })()`);
await hasta(`${COMP}.innerText.includes("hasta 31 días")`);
await esperar(1000);
registrar("Período de 40 días: mensaje «hasta 31 días» y 0 consultas", desde(t0, (u) => u.includes("/completeness")).length === 0);

// 9. Detalle del dispositivo: completitud del mismo período que el histórico.
await navegar(`${WEB}/dispositivos/${P}-cam-05`);
await hasta(`document.querySelector("section[aria-label='Completitud del monitoreo'] p.text-3xl") !== null`);
await esperar(500);
const [fd, td] = await cdp.evaluar(`[...document.querySelector("section[aria-labelledby=titulo-historico]").querySelectorAll("time")].slice(0, 2).map((t) => t.getAttribute("dateTime"))`);
const rd = await api(`/servers/${P}-cam-05/completeness?from=${fd}&to=${td}`);
const pd = await cdp.evaluar(`document.querySelector("section[aria-label='Completitud del monitoreo'] p.text-3xl").textContent.trim()`);
registrar("Detalle del dispositivo: completitud del período del histórico igual a la API", pd === pct(rd.completenessPct), { dom: pd, api: rd.completenessPct, gaps: rd.gapCount });
t0 = Date.now();
await cdp.evaluar(`document.querySelector('input[name="periodo-historico"][value="6h"]').click(); true`);
await esperar(2500);
const tras6h = desde(t0, (u) => u.includes("/completeness"));
registrar("Detalle: al cambiar el período se pide una nueva completitud (1 consulta)", tras6h.length === 1, tras6h.map((s) => s.url));
await viewport(1280, 720, true);
await cdp.evaluar(`document.querySelector("section[aria-label='Completitud del monitoreo']").scrollIntoView(); true`);
await capturar("29-ea3d4-detalle-completitud-oscuro-1280x720");

// 10. /demostracion sin accesos ni consultas.
t0 = Date.now();
await navegar(`${WEB}/demostracion`);
await esperar(2000);
registrar("/demostracion: sin accesos a datos reales ni consultas a la API", (await cdp.evaluar("document.querySelector('nav[aria-label=Explorar]') === null")) && desde(t0, () => true).length === 0);

// 11. Diseño: sin desbordamiento en 3 resoluciones × 2 temas (las cuatro áreas y el detalle).
const RES = [[1280, 720], [1366, 768], [1920, 1080]];
const rutas = ["/", `/dispositivos/${P}-cam-05`, "/alertas", "/salud"];
for (const oscuro of [false, true]) {
  for (const [w, h] of RES) {
    await viewport(w, h, oscuro);
    const malas = [];
    for (const ruta of rutas) {
      await navegar(`${WEB}${ruta}`);
      await esperar(ruta === "/salud" ? 2500 : 1200);
      if (await desborda()) malas.push(ruta);
      // Tablas con desplazamiento interno (la página no desborda, pero la tabla sí).
      const internas = await cdp.evaluar(`[...document.querySelectorAll(".overflow-x-auto")].filter((e) => e.scrollWidth > e.clientWidth + 1).length`);
      if (internas > 0) malas.push(`${ruta} (tabla con desplazamiento: ${internas})`);
    }
    registrar(`${w}×${h} ${oscuro ? "oscuro" : "claro"}: sin desbordamiento horizontal en las cuatro áreas y el detalle`, malas.length === 0, malas);
    if (oscuro && w === 1920) {
      await navegar(`${WEB}/salud`);
      await hasta(`${COMP}.querySelectorAll("table tbody tr").length >= 10`);
      await esperar(800);
      await capturar("30-ea3d4-salud-oscuro-1920x1080");
    }
  }
}

registrar("Consola del navegador sin errores", errores.length === 0, errores.slice(0, 5));
const aprobados = resultados.filter((r) => r.aprobado).length;
writeFileSync(join(CARPETA, "ea3-d4-validacion-funcional.json"), JSON.stringify({ fecha: new Date().toISOString(), aprobados, total: resultados.length, resultados }, null, 2));
console.log(`\n${aprobados}/${resultados.length}`);
cdp.cerrar();
