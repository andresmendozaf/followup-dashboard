// EA3-D5 fase 2b: repite con condiciones correctas las tres comprobaciones de la fase 2 cuyo
// supuesto de prueba era erróneo (sin página 2 en 24 h, gráfico de 7 días con puntos aislados y
// ráfaga síncrona imposible para una persona). Uso: node fase2b-correcciones.mjs <carpeta> <puerto>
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
const getUrl = async (url) => (await fetch(`${ORIGEN_API}${url}`)).json();
const ultima = (ms, filtro) => desde(ms, filtro).at(-1);
const AYUDAS = `
  window.__fijar = (el, v) => { const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true })); };
  window.__boton = (raiz, texto) => [...raiz.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith(texto)); true`;
await viewport(1366, 768);

// 1. Gráficos de 7 días: el período tiene 2 intervalos con muestras no contiguos → puntos aislados.
await navegar(`${WEB}/dispositivos/${P}-cam-03`);
await hasta(`document.querySelectorAll("section[aria-labelledby=titulo-estadisticas] figure svg path").length > 0`, 15000);
await cdp.evaluar(AYUDAS);
const grafico = `!document.querySelector("[aria-busy=true]") && document.querySelectorAll("section[aria-labelledby=titulo-estadisticas] figure").length === 3 && [...document.querySelectorAll("section[aria-labelledby=titulo-estadisticas] figure")].every((f) => f.querySelector("svg path, svg circle"))`;
for (let i = 0; i < 3; i += 1) {
  await cdp.evaluar(`document.querySelector('input[name="periodo-historico"][value="24h"]').click(); true`);
  await hasta(`!document.querySelector("[aria-busy=true]")`, 10000);
  await esperar(500);
  const t = Date.now();
  await cdp.evaluar(`document.querySelector('input[name="periodo-historico"][value="7d"]').click(); true`);
  await esperar(50);
  await hasta(`${grafico} && !!document.querySelector("section[aria-label='Completitud del monitoreo'] p.text-3xl")`, 15000);
  medir("R2c", "Detalle: cambio a 7 días hasta gráficos y completitud visibles", Date.now() - t, 2500);
}
const est7 = await getUrl(ultima(0, (u) => u.includes("/statistics") && u.includes("bucket=1h")).url);
const conMuestras = est7.buckets.map((b, i) => (b.count > 0 ? i : null)).filter((i) => i !== null);
const puntos = await cdp.evaluar(`[...document.querySelectorAll("section[aria-labelledby=titulo-estadisticas] figure")].map((f) => f.querySelectorAll("svg circle").length)`);
registrar("Gráficos de 7 días con datos reales parciales: intervalos con muestras no contiguos se dibujan como puntos aislados, sin unir el hueco ni dibujar 0", conMuestras.length === 2 && conMuestras[1] - conMuestras[0] > 1 && puntos.every((n) => n >= 2), { intervalosConMuestras: conMuestras, circulosPorGrafico: puntos });
await capturar("48-d5-real-graficos-7d-puntos-1366x768");

// 2. Paginación de registros con 30 días (más de una página de datos reales).
await cdp.evaluar(`document.querySelector('input[name="periodo-historico"][value="30d"]').click(); true`);
await hasta(`!document.querySelector("[aria-busy=true]") && document.querySelector("section[aria-labelledby=titulo-registros] tbody tr")`, 15000);
await esperar(800);
const REG = "section[aria-labelledby=titulo-registros]";
const primera = () => cdp.evaluar(`document.querySelector("${REG} tbody tr time").getAttribute("dateTime")`);
for (let i = 0; i < 3; i += 1) {
  const antes = await primera();
  const t = Date.now();
  await cdp.evaluar(`window.__boton(document.querySelector("${REG}"), "Más antiguos").click(); true`);
  await hasta(`document.querySelector("${REG} tbody tr time").getAttribute("dateTime") !== ${JSON.stringify(antes)} && !document.querySelector("${REG} [aria-busy=true]")`, 10000);
  const s = ultima(t, (u) => u.includes("/reports"));
  medir("R4", `Registros 30 días: página ${i + 2} (clic → tabla)`, Date.now() - t, 1000, { api_ms: Math.round((s.fin - s.t0) * 1000) });
}
const s4 = ultima(0, (u) => u.includes("/reports"));
const r4 = await getUrl(s4.url);
const dom4 = await cdp.evaluar(`[...document.querySelectorAll("${REG} tbody tr")].map((tr) => tr.querySelector("time").getAttribute("dateTime"))`);
const pagina = await cdp.evaluar(`document.querySelector("${REG} nav[aria-label=Paginación] p").textContent`);
registrar("Registros 30 días: la página 4 se pidió con el cursor opaco de la página 3 y es idéntica a la API", s4.url.includes("before=") && JSON.stringify(dom4) === JSON.stringify(r4.reports.map((x) => x.resources.timestamp)) && pagina.startsWith("Página 4"), { filas: dom4.length, pagina, url: s4.url.slice(0, 160) });
const tAtras = Date.now();
await cdp.evaluar(`window.__boton(document.querySelector("${REG}"), "← Más recientes").click(); true`);
await hasta(`document.querySelector("${REG} nav[aria-label=Paginación] p").textContent.startsWith("Página 3") && !document.querySelector("${REG} [aria-busy=true]")`, 10000);
const s3 = ultima(tAtras, (u) => u.includes("/reports"));
const r3 = await getUrl(s3.url);
const dom3 = await cdp.evaluar(`[...document.querySelectorAll("${REG} tbody tr")].map((tr) => tr.querySelector("time").getAttribute("dateTime"))`);
registrar("Registros: «← Más recientes» vuelve a la página 3 con el cursor guardado, idéntica a la API", JSON.stringify(dom3) === JSON.stringify(r3.reports.map((x) => x.resources.timestamp)), { filas: dom3.length });
await cdp.evaluar(`document.querySelector("${REG}").scrollIntoView(); true`);
await capturar("49-d5-real-registros-30d-pagina3-1366x768", false);

// 3. Ráfaga de filtros en el centro con eventos separados (0 ms y 80 ms entre cada acción).
await navegar(`${WEB}/alertas`);
await cdp.evaluar(AYUDAS);
const RES = "section[aria-labelledby=titulo-resultados-alertas]";
const listo = `!document.querySelector("${RES} [aria-busy=true]") && (document.querySelectorAll("${RES} tbody tr").length > 0 || document.body.innerText.includes("Ninguna alerta cumple"))`;
await hasta(listo, 15000);
for (const pausa of [0, 80]) {
  const t0 = Date.now();
  await cdp.evaluar(`(async () => { const l = [...document.querySelectorAll("form label")].find((e) => e.firstChild.textContent.trim() === "Estado"); const s = l.querySelector("select");
    const espera = () => new Promise((r) => setTimeout(r, ${pausa}));
    for (const valor of ["active", "resolved", "todas", "active", "resolved"]) {
      window.__fijar(s, valor); await espera();
      [...document.querySelectorAll("form button")].find((b) => b.textContent === "Aplicar").click(); await espera();
    } return true; })()`);
  await hasta(listo, 10000);
  await esperar(1500);
  const consultas = desde(t0, (u) => u.startsWith("/api/v1/alerts?"));
  const ultimaC = consultas.at(-1);
  const r = await getUrl(ultimaC.url);
  const dom = await cdp.evaluar(`[...document.querySelectorAll("${RES} tbody tr")].map((tr) => tr.querySelector("td a, td span").textContent.trim() + "|" + tr.querySelector("time").getAttribute("dateTime"))`);
  const descripcion = await cdp.evaluar(`document.querySelector("${RES}").innerText.includes("Solo resueltas")`);
  const aplicadas = consultas.filter((s) => !s.cancelada);
  registrar(`R9 Centro: 5 filtros aplicados en ráfaga (${pausa} ms entre acciones); se muestra el último (resueltas), idéntico a la API, y ninguna respuesta obsoleta queda aplicada`, ultimaC.url.includes("status=resolved") && !ultimaC.cancelada && descripcion && JSON.stringify(dom) === JSON.stringify(r.alerts.map((a) => `${a.daemonId}|${a.detectedAt}`)), { pausa, consultas: consultas.length, canceladas: consultas.filter((s) => s.cancelada).length, completadas: aplicadas.map((s) => s.url.replace("/api/v1/alerts?", "")) });
  await cdp.evaluar(`[...document.querySelectorAll("form button")].find((b) => b.textContent === "Limpiar filtros").click(); true`);
  await hasta(listo, 10000);
  await esperar(500);
}
writeFileSync(join(CARPETA, "d5-rendimiento-2.json"), JSON.stringify({ fecha: new Date().toISOString(), medidas }, null, 2));
registrar("R2c y R4 repetidos con la condición correcta: dentro de su referencia", medidas.every((m) => m.cumple), medidas.map((m) => [m.id, m.ms]));
registrar("Consola del navegador sin errores (fase 2b)", v.errores.length === 0, v.errores.slice(0, 5));
cdp.cerrar();
