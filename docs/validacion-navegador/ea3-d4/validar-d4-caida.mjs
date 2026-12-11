// EA3-D4: API inaccesible real (instancia efímera detenida) y recuperación. Uso:
// node validar-d4-caida.mjs <carpeta> <puerto> fase   (fase: "caida" o "recuperacion")
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { conectar, esperar } from "../cdp.mjs";

const [CARPETA, PUERTO, FASE] = process.argv.slice(2);
const cdp = await conectar(PUERTO, "localhost:3100");
await cdp.enviar("Runtime.enable");
await cdp.enviar("Page.enable");
const SALUD = "document.querySelector('section[aria-labelledby=titulo-salud-api]')";
const estado = () =>
  cdp.evaluar(`(() => { const s = ${SALUD}; const dd = [...s.querySelectorAll("dd")].map((d) => d.textContent.trim());
    return { titulo: s.querySelector("[role=status] p").textContent.trim(), accesible: dd[0], almacenamiento: dd[1], satisfactoria: dd[3] }; })()`);
async function hasta(expr, ms = 20000) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) { if (await cdp.evaluar(expr)) return true; await esperar(200); }
  return false;
}
const archivo = join(CARPETA, "ea3-d4-caida.json");
const previos = FASE === "recuperacion" ? JSON.parse(readFileSync(archivo, "utf8")) : [];
if (FASE === "preparar") {
  await cdp.enviar("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  await cdp.enviar("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
  await cdp.enviar("Page.navigate", { url: "http://localhost:3100/salud" });
  const ok = await hasta(`${SALUD}?.querySelector("[role=status] p")?.textContent.includes("API operativa")`);
  console.log(JSON.stringify({ preparado: ok }));
} else {
  const boton = `[...${SALUD}.querySelectorAll("button")].find((b) => b.textContent.includes("Comprobar ahora"))`;
  await hasta(`${boton} && !${boton}.disabled`);
  await cdp.evaluar(`${boton}.click(); true`);
  const objetivo = FASE === "caida" ? "API inaccesible" : "API operativa";
  await hasta(`${SALUD}.querySelector("[role=status] p").textContent.includes("${objetivo}")`);
  const e = await estado();
  const aprobado =
    FASE === "caida"
      ? e.titulo === "API inaccesible" && e.accesible === "No respondió" && e.almacenamiento === "Desconocido" && e.satisfactoria !== "Ninguna en esta sesión"
      : e.titulo === "API operativa" && e.accesible === "Sí, respondió";
  const caso = FASE === "caida"
    ? "API detenida de verdad: «API inaccesible», no respondió, almacenamiento desconocido (no se inventa), conserva la última satisfactoria"
    : "API reiniciada: vuelve a «API operativa» con «Comprobar ahora»";
  previos.push({ caso, aprobado, detalle: e });
  console.log(`${aprobado ? "OK   " : "FALLA"} ${caso} — ${JSON.stringify(e)}`);
  if (FASE === "caida") {
    await cdp.evaluar("window.scrollTo(0, 0)");
    const r = await cdp.enviar("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 1366, height: 768, scale: 1 } });
    writeFileSync(join(CARPETA, "31-ea3d4-api-inaccesible-real-1366x768.png"), Buffer.from(r.result.data, "base64"));
  }
  writeFileSync(archivo, JSON.stringify(previos, null, 2));
}
cdp.cerrar();
