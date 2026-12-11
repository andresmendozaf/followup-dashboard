// EA3-D5 fase 2: históricos (24 h, 7 y 30 días), estadísticas, paginación, completitud, centro de
// alertas, salud y rendimiento, con datos reales. Uso: node fase2-consultas.mjs <carpeta> <puerto>
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { esperar, iniciar, ORIGEN_API, P, WEB } from "./comun.mjs";

const [CARPETA, PUERTO] = process.argv.slice(2);
const v = await iniciar(CARPETA, PUERTO, "d5-resultados.json");
const { registrar, hasta, viewport, navegar, capturar, desde, cdp } = v;
const medidas = [];
const medir = (id, nombre, ms, referencia, extra = {}) => {
  medidas.push({ id, nombre, ms: Math.round(ms), referencia, cumple: ms <= referencia, ...extra });
  console.log(`  [${id}] ${nombre}: ${Math.round(ms)} ms (ref ${referencia})`);
};
const duracionApi = (s) => (s.fin === null ? null : Math.round((s.fin - s.t0) * 1000));
const getUrl = async (url) => (await fetch(`${ORIGEN_API}${url}`)).json();
const pct1 = (n) => `${n.toLocaleString("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
const pct2 = (n) => (n === null ? "—" : `${n.toLocaleString("es-CL", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} %`);
const ultima = (ms, filtro) => desde(ms, filtro).at(-1);
const AYUDAS = `
  window.__fijar = (el, v) => { const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true })); };
  window.__boton = (raiz, texto) => [...raiz.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith(texto)); true`;

await viewport(1366, 768);

// --- R1: carga inicial del resumen ----------------------------------------------------------
for (let i = 0; i < 3; i += 1) {
  await navegar("about:blank");
  const t = Date.now();
  await cdp.enviar("Page.navigate", { url: `${WEB}/` });
  await hasta("document.querySelectorAll('section#inventario table tbody tr [role=meter]').length >= 30", 15000);
  medir("R1", "Carga inicial de / hasta el inventario con datos", Date.now() - t, 2000);
}

// --- R8: polling del resumen durante 65 s ---------------------------------------------------
await esperar(2000);
let t0 = Date.now();
await esperar(65_000);
const inicios = (f) => desde(t0, f).map((s) => s.inicioMs);
const difs = (xs) => xs.slice(1).map((x, i) => x - xs[i]);
const serv = difs(inicios((u) => u === "/api/v1/servers"));
const act = difs(inicios((u) => u.includes("status=active")));
const res = difs(inicios((u) => u.includes("status=resolved")));
const todas = desde(t0, () => true);
const superpuestas = todas.filter((a) => todas.some((b) => b !== a && b.url === a.url && b.t0 < a.t0 && (b.fin ?? Infinity) > a.t0)).length;
const enRango = (xs, c, tol) => xs.length > 0 && xs.every((x) => Math.abs(x - c) <= tol);
registrar("R8 Polling del resumen (65 s): inventario y activas cada 5 s, resueltas cada 30 s, 0 consultas superpuestas, ninguna de histórico/salud/completitud", enRango(serv, 5000, 500) && enRango(act, 5000, 500) && enRango(res, 30000, 1000) && superpuestas === 0 && todas.every((s) => /\/servers$|\/alerts\?status=(active|resolved)/.test(s.url)), {
  servidores: [Math.min(...serv), Math.max(...serv), serv.length + 1], activas: [Math.min(...act), Math.max(...act)], resueltas: res, superpuestas, total: todas.length,
});

// --- Detalle de cam-03: R2, R3, estadísticas, registros y completitud -------------------------
const DET = `${WEB}/dispositivos/${P}-cam-03`;
const graficosListos = `document.querySelectorAll("section[aria-labelledby=titulo-estadisticas] figure svg path").length > 0 && !document.querySelector("section[aria-labelledby=titulo-estadisticas] [aria-busy=true]")`;
for (let i = 0; i < 3; i += 1) {
  await navegar("about:blank");
  const t = Date.now();
  await cdp.enviar("Page.navigate", { url: DET });
  await hasta(`document.querySelectorAll("[role=meter]").length >= 3`, 15000);
  const tActual = Date.now() - t;
  await hasta(graficosListos, 15000);
  const tGraf = Date.now() - t;
  medir("R2a", "Detalle: estado actual visible", tActual, 2000);
  medir("R2b", "Detalle: tres gráficos de 24 h visibles", tGraf, 2500);
  const est = ultima(t, (u) => u.includes("/statistics"));
  medir("R3a", "API /statistics 24 h", duracionApi(est), 500, { url: est.url });
}
await cdp.evaluar(AYUDAS);

async function compararEstadisticas() { // la etiqueta solo documenta la llamada
  const est = ultima(0, (u) => u.includes("/statistics"));
  const r = await getUrl(est.url);
  await cdp.evaluar(`document.querySelector("section[aria-labelledby=titulo-estadisticas] details").open = true; true`);
  const filas = await cdp.evaluar(`[...document.querySelectorAll("section[aria-labelledby=titulo-estadisticas] details tbody tr")].map((tr) => [tr.querySelector("time").getAttribute("dateTime"), ...[...tr.querySelectorAll("td")].map((td) => td.innerText.replace(/\\s+/g, " ").trim())])`);
  const esperado = r.buckets.map((b) => [b.from, String(b.count), ...["cpu", "memory", "disk"].map((m) => (b[m].avg === null ? "— sin muestras" : `${pct1(b[m].avg)} (${pct1(b[m].min)} – ${pct1(b[m].max)})`))]);
  const dif = esperado.filter((e, i) => JSON.stringify(e) !== JSON.stringify(filas[i]?.map((c) => c.replace(" (parcial)", "")) ?? []));
  const vacios = r.buckets.filter((b) => b.count === 0).length;
  const aviso = await cdp.evaluar(`document.querySelector("section[aria-labelledby=titulo-estadisticas] strong")?.textContent`);
  return { ok: filas.length === r.buckets.length && dif.length === 0, filas: filas.length, intervalos: r.buckets.length, vacios, conMuestras: r.buckets.length - vacios, retencion: r.availability.rangeRetention, aviso, dif: dif.slice(0, 2), url: est.url };
}
const e24 = await compararEstadisticas("24h");
registrar("Estadísticas 24 h de cam-03: cada intervalo (muestras, promedio, mínimo y máximo) idéntico a la API; vacíos como «—»", e24.ok, e24);

async function compararRegistros() {
  const s = ultima(0, (u) => u.includes("/reports"));
  const r = await getUrl(s.url);
  const dom = await cdp.evaluar(`[...document.querySelectorAll("section[aria-labelledby=titulo-registros] tbody tr")].map((tr) => tr.querySelector("time").getAttribute("dateTime"))`);
  return { ok: JSON.stringify(dom) === JSON.stringify(r.reports.map((x) => x.resources.timestamp)), filas: dom.length, nextCursor: r.nextCursor !== null, url: s.url };
}
const reg1 = await compararRegistros();
registrar("Registros 24 h, página 1: muestras idénticas a la API, con página siguiente", reg1.ok && reg1.nextCursor, reg1);
for (let i = 0; i < 3; i += 1) {
  const t = Date.now();
  const antes = await cdp.evaluar(`document.querySelector("section[aria-labelledby=titulo-registros] tbody tr time").getAttribute("dateTime")`);
  await cdp.evaluar(`window.__boton(document.querySelector("section[aria-labelledby=titulo-registros]"), "Más antiguos").click(); true`);
  await hasta(`document.querySelector("section[aria-labelledby=titulo-registros] tbody tr time").getAttribute("dateTime") !== ${JSON.stringify(antes)} && !document.querySelector("section[aria-labelledby=titulo-registros] [aria-busy=true]")`, 10000);
  medir("R4", `Registros: página ${i + 2} (clic → tabla)`, Date.now() - t, 1000);
}
const reg4 = await compararRegistros();
registrar("Registros: la página 4 se pidió con el cursor opaco de la página 3 y es idéntica a la API", reg4.ok && reg4.url.includes("before="), reg4);

// Completitud del detalle (24 h).
async function compararCompletitudDetalle() {
  const s = ultima(0, (u) => u.includes("/completeness"));
  const r = await getUrl(s.url);
  const dom = await cdp.evaluar(`(() => { const c = document.querySelector("section[aria-label='Completitud del monitoreo']");
    return { pct: c.querySelector("p.text-3xl").textContent.trim(), eval: c.querySelector("span.rounded-full")?.textContent.trim(),
      gaps: [...c.querySelectorAll("section[aria-label='Períodos sin reportes'] tbody tr")].map((tr) => tr.querySelector("time").getAttribute("dateTime")),
      cifras: [...c.querySelectorAll("dl dd.text-lg")].map((d) => d.textContent.replace(/sin evaluar/, "").trim()) }; })()`);
  const num = (x) => (x === null ? "—" : x.toLocaleString("es-CL"));
  const esperado = [r.availableSamples, r.expectedSamples, r.coveredSamples, r.missingSamples, r.additionalSamples].map(num);
  const ok = (dom.pct === pct2(r.completenessPct) || (r.completenessPct === null && dom.pct.startsWith("—"))) && JSON.stringify(dom.cifras) === JSON.stringify(esperado) && JSON.stringify(dom.gaps) === JSON.stringify(r.gaps.map((g) => g.from));
  return { ok, api: { pct: r.completenessPct, evaluacion: r.evaluation, esperadas: r.expectedSamples, faltantes: r.missingSamples, gapCount: r.gapCount, limitaciones: r.limitations, retencion: r.availability.rangeRetention }, dom: { pct: dom.pct, cifras: dom.cifras, gaps: dom.gaps.length }, url: s.url, ms: duracionApi(s) };
}
const c24 = await compararCompletitudDetalle();
registrar("Completitud 24 h de cam-03 en el detalle: porcentaje, cinco cifras y períodos sin reportes idénticos a la API", c24.ok, c24);
await capturar("36-d5-real-detalle-24h-1366x768");

// Períodos de 7 y 30 días con el historial real disponible.
for (const [id, nombre, refApi] of [["7d", "7 días", 1000], ["30d", "30 días", 1000]]) {
  const t = Date.now();
  await cdp.evaluar(`document.querySelector('input[name="periodo-historico"][value="${id}"]').click(); true`);
  await hasta(`${graficosListos} && document.querySelector("section[aria-label='Completitud del monitoreo'] p.text-3xl") && !document.querySelector("[aria-busy=true]")`, 20000);
  await esperar(800);
  const tTotal = Date.now() - t;
  const est = ultima(t, (u) => u.includes("/statistics"));
  medir("R3b", `API /statistics ${nombre}`, duracionApi(est), refApi, { url: est.url });
  medir("R2c", `Detalle: cambio a ${nombre} hasta gráficos y completitud visibles`, tTotal, 2500);
  const e = await compararEstadisticas(id);
  registrar(`Estadísticas ${nombre} de cam-03 idénticas a la API; datos parciales reales (${e.conMuestras} intervalos con muestras de ${e.intervalos}), vacíos como «—» y aviso «${e.aviso}»`, e.ok, e);
  const r = await compararRegistros();
  registrar(`Registros ${nombre}: página 1 idéntica a la API`, r.ok, r);
  const c = await compararCompletitudDetalle();
  registrar(`Completitud ${nombre} de cam-03 idéntica a la API (evaluación ${c.api.evaluacion}, retención ${c.api.retencion})`, c.ok, c);
  if (id === "30d") await capturar("37-d5-real-detalle-30d-1366x768");
}
// Sin polling histórico en el detalle.
t0 = Date.now();
await esperar(20_000);
const enDetalle = desde(t0, () => true);
registrar("Detalle sin polling histórico: en 20 s solo inventario y activas (cada 5 s); 0 de estadísticas, registros, completitud o resueltas", enDetalle.length > 0 && enDetalle.every((s) => s.url === "/api/v1/servers" || s.url.includes("status=active")), { total: enDetalle.length });

// R9 en el detalle: cambios rápidos de período.
t0 = Date.now();
await cdp.evaluar(`["1h", "6h", "24h", "7d", "6h"].forEach((p) => document.querySelector('input[name="periodo-historico"][value="' + p + '"]').click()); true`);
await hasta(`${graficosListos} && !document.querySelector("[aria-busy=true]")`, 15000);
await esperar(1500);
const rapidas = desde(t0, (u) => u.includes("/statistics"));
const final = await compararEstadisticas("6h");
registrar("R9 Detalle: 5 cambios rápidos de período; se muestra el último (6 h) idéntico a la API y las consultas anteriores se cancelan o se descartan", final.ok && final.url.includes("bucket=5m"), { consultas: rapidas.length, canceladas: rapidas.filter((s) => s.cancelada).length, final: final.url });

// --- Centro de alertas: filtros, solapamiento, paginación, R5 y R9 ---------------------------
await navegar(`${WEB}/alertas`);
await cdp.evaluar(AYUDAS);
const RES = "section[aria-labelledby=titulo-resultados-alertas]";
const listo = `!document.querySelector("${RES} [aria-busy=true]") && (document.querySelectorAll("${RES} tbody tr").length > 0 || document.body.innerText.includes("Ninguna alerta cumple"))`;
await hasta(listo, 15000);
const filasAlertas = () => cdp.evaluar(`[...document.querySelectorAll("${RES} tbody tr")].map((tr) => tr.querySelector("td a, td span").textContent.trim() + "|" + tr.querySelector("time").getAttribute("dateTime"))`);
const comoFilas = (r) => r.alerts.map((a) => `${a.daemonId}|${a.detectedAt}`);
async function compararCentro() {
  const s = ultima(0, (u) => u.startsWith("/api/v1/alerts?") && !u.includes("status=active&limit=500") && !u.includes("status=resolved&limit=20"));
  const r = await getUrl(s.url);
  const dom = await filasAlertas();
  return { ok: JSON.stringify(dom) === JSON.stringify(comoFilas(r)), filas: dom.length, nextCursor: r.nextCursor !== null, url: s.url, r };
}
const sinFiltro = await compararCentro();
registrar("Centro de alertas sin filtros: página 1 idéntica a la API (historial real)", sinFiltro.ok && sinFiltro.nextCursor, { filas: sinFiltro.filas, url: sinFiltro.url });
for (let i = 0; i < 3; i += 1) {
  const t = Date.now();
  const antes = (await filasAlertas())[0];
  await cdp.evaluar(`window.__boton(document, "Más antiguas").click(); true`);
  await hasta(`${listo} && document.querySelector("${RES} tbody tr td a, ${RES} tbody tr td span").textContent.trim() + "|" + document.querySelector("${RES} tbody tr time").getAttribute("dateTime") !== ${JSON.stringify(antes)}`, 10000);
  medir("R5b", `Centro: página ${i + 2} (clic → resultados)`, Date.now() - t, 1000);
}
const pag4 = await compararCentro();
registrar("Centro: la página 4 se pidió con el cursor opaco y es idéntica a la API", pag4.ok && pag4.url.includes("before="), { filas: pag4.filas, url: pag4.url });

const fijarSelect = (etiqueta, valor) => cdp.evaluar(`(() => { const l = [...document.querySelectorAll("form label")].find((e) => e.firstChild.textContent.trim() === ${JSON.stringify(etiqueta)}); window.__fijar(l.querySelector("select"), ${JSON.stringify(valor)}); return true; })()`);
const fijarFecha = (i, valor) => cdp.evaluar(`(() => { window.__fijar(document.querySelectorAll('form input[type="datetime-local"]')[${i}], ${JSON.stringify(valor)}); return true; })()`);
const aplicar = () => cdp.evaluar(`[...document.querySelectorAll("form button")].find((b) => b.textContent === "Aplicar").click(); true`);
const limpiar = () => cdp.evaluar(`[...document.querySelectorAll("form button")].find((b) => b.textContent === "Limpiar filtros").click(); true`);
const local = (iso) => { const d = new Date(iso); const z = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };

// Filtros combinados (las alertas de la demostración).
const filtros = [["Estado", "resolved"], ["Dispositivo", `${P}-cam-03`], ["Tipo", "cpu_high"]];
for (let i = 0; i < 3; i += 1) {
  await limpiar();
  await hasta(listo, 10000);
  for (const [e, val] of filtros) await fijarSelect(e, val);
  const t = Date.now();
  await aplicar();
  await hasta(`${listo} && [...document.querySelectorAll("${RES} tbody tr")].every((tr) => tr.innerText.includes("cam-03"))`, 10000);
  medir("R5a", "Centro: aplicar filtros combinados (clic → resultados)", Date.now() - t, 1000);
}
const comb = await compararCentro();
registrar("Filtros combinados (resueltas + cam-03 + CPU alta): una consulta con los tres filtros e idéntica a la API", comb.ok && comb.url.includes(`status=resolved&daemonId=${P}-cam-03&kind=cpu_high`) && comb.filas > 0, { filas: comb.filas, url: comb.url });

// Solapamiento frente a detección con la desconexión de cam-07 de la demostración.
const off7 = (await getUrl(`/api/v1/alerts?daemonId=${P}-cam-07&kind=offline&status=resolved&limit=1`)).alerts[0];
const ventanaDesde = new Date(Date.parse(off7.detectedAt) + 60_000).toISOString();
const ventanaHasta = new Date(Date.parse(off7.resolvedAt) + 60_000).toISOString();
await limpiar();
await hasta(listo, 10000);
await fijarSelect("Tipo", "offline");
await fijarFecha(2, local(ventanaDesde));
await fijarFecha(3, local(ventanaHasta));
await aplicar();
await hasta(`${listo} && document.querySelector("${RES}").innerText.includes("Activas en algún momento")`, 10000);
await esperar(500);
const solape = await compararCentro();
registrar("Solapamiento real: «Activas durante» una ventana posterior a la detección incluye la desconexión de cam-07 (detectada antes), idéntico a la API", solape.ok && solape.url.includes("activeFrom=") && solape.r.alerts.some((a) => a.id === off7.id), { filas: solape.filas, url: solape.url, detectada: off7.detectedAt, resuelta: off7.resolvedAt });
await capturar("38-d5-real-centro-solapamiento-1366x768");
await limpiar();
await hasta(listo, 10000);
await fijarSelect("Tipo", "offline");
await fijarFecha(0, local(ventanaDesde));
await fijarFecha(1, local(ventanaHasta));
await aplicar();
await hasta(`${listo} && document.querySelector("${RES}").innerText.includes("Detectadas")`, 10000);
await esperar(500);
const deteccion = await compararCentro();
registrar("Detección en la misma ventana: no incluye la desconexión de cam-07 (se detectó antes), idéntico a la API", deteccion.ok && deteccion.url.includes("from=") && !deteccion.r.alerts.some((a) => a.id === off7.id), { filas: deteccion.filas, url: deteccion.url });

// R9 en el centro: 5 cambios rápidos de filtro aplicados.
await limpiar();
await hasta(listo, 10000);
t0 = Date.now();
await cdp.evaluar(`(() => { const l = [...document.querySelectorAll("form label")].find((e) => e.firstChild.textContent.trim() === "Estado"); const s = l.querySelector("select");
  const ap = [...document.querySelectorAll("form button")].find((b) => b.textContent === "Aplicar");
  for (const valor of ["active", "resolved", "todas", "active", "resolved"]) { window.__fijar(s, valor); ap.click(); } return true; })()`);
await hasta(listo, 10000);
await esperar(1500);
const rapidasC = desde(t0, (u) => u.startsWith("/api/v1/alerts?") && !u.includes("limit=500") && !u.includes("status=resolved&limit=20"));
const finalC = await compararCentro();
registrar("R9 Centro: 5 filtros aplicados en ráfaga; se muestra el último (resueltas), idéntico a la API", finalC.ok && finalC.url.includes("status=resolved") && (await cdp.evaluar(`document.querySelector("${RES}").innerText.includes("Solo resueltas")`)), { consultas: rapidasC.length, canceladas: rapidasC.filter((s) => s.cancelada).length, final: finalC.url });

// --- Salud operativa: R6, R7 y completitud de la flota ---------------------------------------
for (let i = 0; i < 3; i += 1) {
  await navegar("about:blank");
  const t = Date.now();
  await cdp.enviar("Page.navigate", { url: `${WEB}/salud` });
  await hasta(`document.querySelectorAll("section#completitud table tbody tr").length >= 10 && !document.querySelector("section#completitud [aria-busy=true]")`, 20000);
  medir("R6a", "Completitud de la flota 24 h (abrir → tabla)", Date.now() - t, 3000);
  const h = ultima(t, (u) => u.endsWith("/health"));
  medir("R7", "API /health", duracionApi(h), 200);
}
await cdp.evaluar(AYUDAS);
const estadoSalud = await cdp.evaluar(`document.querySelector("section[aria-labelledby=titulo-salud-api] [role=status] p").textContent.trim()`);
registrar("Salud operativa real: «API operativa» con /health = ok y PostgreSQL", estadoSalud === "API operativa" && (await getUrl("/api/v1/health")).status === "ok", { estadoSalud });
async function compararFlota() {
  const filas = await cdp.evaluar(`[...document.querySelectorAll("section#completitud table tbody tr")].map((tr) => ({ id: tr.querySelector("th a, th span").textContent.trim(), celdas: [...tr.querySelectorAll("td")].map((td) => td.textContent.replace(/sin evaluar|sin porcentaje|estimadas|lista truncada/g, "").trim()) }))`);
  const urls = desde(0, (u) => u.includes("/completeness")).slice(-filas.length).map((s) => s.url);
  const dif = [];
  for (const f of filas) {
    const url = urls.find((u) => u.includes(`/servers/${f.id}/`));
    const r = await getUrl(url);
    const num = (x) => (x === null ? "—" : x.toLocaleString("es-CL"));
    const esp = [pct2(r.completenessPct), num(r.availableSamples), num(r.expectedSamples), num(r.missingSamples), r.evaluated === null ? "—" : num(r.gapCount)];
    if (JSON.stringify(esp) !== JSON.stringify(f.celdas.slice(1, 6))) dif.push({ id: f.id, esp, dom: f.celdas.slice(1, 6) });
  }
  return { ok: dif.length === 0, filas: filas.length, dif };
}
const f24 = await compararFlota();
registrar("Completitud de la flota 24 h (11 registros reales, incluido el histórico) idéntica a la API", f24.ok, f24);
await capturar("39-d5-real-salud-completitud-1366x768");
for (let i = 0; i < 3; i += 1) {
  const t = Date.now();
  await cdp.evaluar(`document.querySelector('input[name="periodo-completitud"][value="${i % 2 === 0 ? "30d" : "7d"}"]').click(); true`);
  await esperar(100);
  await hasta(`!document.querySelector("section#completitud [aria-busy=true]") && document.querySelectorAll("section#completitud table tbody tr").length >= 10`, 20000);
  medir("R6b", `Completitud de la flota ${i % 2 === 0 ? "30" : "7"} días (clic → tabla)`, Date.now() - t, 5000);
}
await cdp.evaluar(`document.querySelector('input[name="periodo-completitud"][value="30d"]').click(); true`);
await hasta(`!document.querySelector("section#completitud [aria-busy=true]")`, 20000);
await esperar(1000);
const f30 = await compararFlota();
registrar("Completitud de la flota 30 días idéntica a la API", f30.ok, f30);
for (let i = 0; i < 3; i += 1) {
  const t = Date.now();
  await cdp.evaluar(`window.__fijar(document.querySelector("section#completitud select"), "${P}-cam-0${i + 5}"); true`);
  await hasta(`document.querySelector("section#completitud h3")?.textContent.includes("cam-0${i + 5}") && document.querySelector("section#completitud p.text-3xl") && !document.querySelector("section#completitud [aria-busy=true]")`, 15000);
  medir("R6c", "Completitud de un dispositivo, 30 días (selección → detalle)", Date.now() - t, 1500);
}
await capturar("40-d5-real-completitud-30d-cam07-1366x768");

writeFileSync(join(CARPETA, "d5-rendimiento.json"), JSON.stringify({ fecha: new Date().toISOString(), medidas }, null, 2));
const porId = Object.groupBy(medidas, (m) => m.id);
const resumen = Object.entries(porId).map(([id, ms]) => ({ id, max: Math.max(...ms.map((m) => m.ms)), ref: ms[0].referencia, cumple: ms.every((m) => m.cumple) }));
registrar("R1–R7 rendimiento: todas las mediciones dentro de su referencia", resumen.every((r) => r.cumple), resumen);
registrar("Consola del navegador sin errores (fase 2)", v.errores.length === 0, v.errores.slice(0, 5));
cdp.cerrar();
