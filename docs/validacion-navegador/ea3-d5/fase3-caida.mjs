// EA3-D5 fase 3: API real detenida y recuperada con el dashboard abierto. El orquestador detiene la
// API al leer «LISTO_PARA_DETENER» y la reinicia al leer «REINICIAR_API».
import { api, esperar, iniciar, ORIGEN_API, WEB } from "./comun.mjs";

const [CARPETA, PUERTO] = process.argv.slice(2);
const v = await iniciar(CARPETA, PUERTO, "d5-resultados.json");
const { registrar, hasta, viewport, navegar, capturar, compararInventario, cdp } = v;
const apiViva = async () => { try { return (await fetch(`${ORIGEN_API}/api/v1/health`, { signal: AbortSignal.timeout(2000) })).ok; } catch { return false; } };

await viewport(1366, 768);
await navegar(`${WEB}/`);
await hasta("document.querySelectorAll('section#inventario table tbody tr [role=meter]').length >= 30", 20000);
await esperar(6000);
const antes = await compararInventario();
console.log("LISTO_PARA_DETENER");
const tLimite = Date.now() + 120_000;
while ((await apiViva()) && Date.now() < tLimite) await esperar(500);
const tCaida = Date.now();
registrar("API real detenida (proceso finalizado; /health sin respuesta)", !(await apiViva()));
await esperar(12_000);
const dom = await cdp.evaluar(`({ alerta: document.querySelector("[role=alert]")?.innerText ?? "", indicador: document.body.innerText.includes("Sin conexión con la API"),
  estados: [...document.querySelectorAll("section#inventario table tbody tr")].map((tr) => tr.querySelector("th a, th span").textContent.trim() + "|" + tr.querySelector("td span").textContent.trim()),
  metricas: document.querySelectorAll("section#inventario [role=meter]").length, desactualizadas: document.body.innerText.includes("Alertas desactualizadas") || document.body.innerText.includes("desactualizad") })`);
const estadosAntes = antes.dom.map((f) => `${f.id}|${f.estado}`);
const partes = {
  indicador: dom.indicador,
  alerta: dom.alerta.includes("Inventario desactualizado"),
  mismosEstados: JSON.stringify(dom.estados) === JSON.stringify(estadosAntes),
  metricas: dom.metricas === antes.dom.length * 3,
  desactualizadas: dom.desactualizadas,
};
registrar("Con la API caída: «Sin conexión con la API» e «Inventario desactualizado», se conservan los últimos datos y ningún dispositivo pasa a offline", Object.values(partes).every(Boolean), { partes, estadosAntes, estados: dom.estados, metricas: [dom.metricas, antes.dom.length * 3] });
await cdp.evaluar("window.scrollTo(0, 0)");
await capturar("41-d5-real-api-detenida-1366x768", false);

await navegar(`${WEB}/salud`);
await hasta(`document.querySelector("section[aria-labelledby=titulo-salud-api] [role=status] p")?.textContent.includes("API inaccesible")`, 15000);
await esperar(800);
const salud = await cdp.evaluar(`[...document.querySelectorAll("section[aria-labelledby=titulo-salud-api] dd")].map((d) => d.textContent.trim())`);
registrar("Salud operativa con la API detenida de verdad: «API inaccesible», no respondió, almacenamiento desconocido", salud[0] === "No respondió" && salud[1] === "Desconocido", salud);
await capturar("42-d5-real-salud-api-inaccesible-1366x768", false);

await navegar(`${WEB}/`);
await hasta(`document.body.innerText.includes("No se pudo conectar con la API")`, 15000);
registrar("Recarga sin API: error explicado y estado de los equipos desconocido (no se inventan datos)", await cdp.evaluar(`document.body.innerText.includes("El estado de los equipos es desconocido")`));
console.log(`REINICIAR_API caida_s=${Math.round((Date.now() - tCaida) / 1000)}`);
const tEspera = Date.now() + 120_000;
while (!(await apiViva()) && Date.now() < tEspera) await esperar(500);
const tVuelta = Date.now();
registrar("API real reiniciada con su procedimiento habitual", await apiViva(), { caida_s: Math.round((tVuelta - tCaida) / 1000) });
await hasta("document.querySelectorAll('section#inventario table tbody tr [role=meter]').length >= 30", 30000);
const recuperado_s = Math.round((Date.now() - tVuelta) / 1000);
await esperar(1500);
const restablecida = await cdp.evaluar(`document.body.innerText.includes("Conexión restablecida")`);
const despues = await compararInventario();
registrar("Recuperación automática sin recargar ni pulsar «Reintentar»: «Conexión restablecida» e inventario idéntico a /servers", restablecida && despues.ok, { recuperado_s, generatedAt: despues.generatedAt, diferencias: despues.diferencias });
await capturar("43-d5-real-api-recuperada-1366x768", false);
const alertasOffline = (await api("/alerts?status=active&limit=500")).alerts.filter((a) => a.kind === "offline" && a.daemonId !== "followup-local-01").length;
registrar("Caída menor a 3 intervalos: el barrido de arranque no abrió alertas offline masivas", alertasOffline === 0, { activasOffline: alertasOffline });
await navegar(`${WEB}/salud`);
await hasta(`document.querySelector("section[aria-labelledby=titulo-salud-api] [role=status] p")?.textContent.includes("API operativa")`, 15000);
registrar("Salud operativa tras la recuperación: «API operativa»", await cdp.evaluar(`document.querySelector("section[aria-labelledby=titulo-salud-api] [role=status] p").textContent.includes("API operativa")`));
registrar("Consola sin errores no esperados (fase 3: solo los fallos de red de la caída)", v.errores.every((e) => /Failed to fetch|ERR_CONNECTION_REFUSED|net::/i.test(e)), v.errores.slice(0, 3));
console.log("FIN_FASE3");
cdp.cerrar();
