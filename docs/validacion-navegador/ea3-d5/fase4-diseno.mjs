// EA3-D5 fase 4: todas las áreas en 1280×720, 1366×768 y 1920×1080, claro y oscuro, con datos reales.
import { esperar, iniciar, P, WEB } from "./comun.mjs";

const [CARPETA, PUERTO] = process.argv.slice(2);
const v = await iniciar(CARPETA, PUERTO, "d5-resultados.json");
const { registrar, hasta, viewport, navegar, capturar, cdp } = v;
const AREAS = [
  ["Resumen general", "/", "document.querySelectorAll('section#inventario [role=meter]').length >= 30"],
  ["Detalle", `/dispositivos/${P}-cam-03`, `document.querySelectorAll("figure svg path, figure svg circle").length > 0 && !!document.querySelector("section[aria-label='Completitud del monitoreo'] p.text-3xl") && !!document.querySelector("section[aria-labelledby=titulo-registros] tbody tr")`],
  ["Centro de alertas", "/alertas", `document.querySelectorAll("section[aria-labelledby=titulo-resultados-alertas] tbody tr").length > 0`],
  ["Salud operativa", "/salud", `document.querySelectorAll("section#completitud table tbody tr").length >= 10 && !document.querySelector("[aria-busy=true]")`],
];
const CAPTURAS = {
  "oscuro-1920-Resumen general": "44-d5-real-resumen-oscuro-1920x1080",
  "oscuro-1280-Centro de alertas": "45-d5-real-centro-oscuro-1280x720",
  "claro-1920-Detalle": "46-d5-real-detalle-claro-1920x1080",
  "oscuro-1366-Detalle": "47-d5-real-detalle-oscuro-1366x768",
};
for (const oscuro of [false, true]) {
  for (const [ancho, alto] of [[1280, 720], [1366, 768], [1920, 1080]]) {
    await viewport(ancho, alto, oscuro);
    const problemas = [];
    for (const [nombre, ruta, listo] of AREAS) {
      await navegar(`${WEB}${ruta}`);
      const ok = await hasta(listo, 20000);
      await esperar(600);
      const m = await cdp.evaluar(`({ pagina: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        tablas: [...document.querySelectorAll(".overflow-x-auto")].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
        activa: document.querySelector("nav[aria-label='Navegación principal'] a[aria-current=page]")?.textContent.trim() ?? null,
        fondo: getComputedStyle(document.body).backgroundColor })`);
      if (!ok) problemas.push(`${nombre}: no cargó`);
      if (m.pagina) problemas.push(`${nombre}: desborda la página`);
      if (m.tablas > 0) problemas.push(`${nombre}: ${m.tablas} tabla(s) con desplazamiento`);
      const esperadaActiva = nombre === "Detalle" ? "Dispositivos" : nombre === "Centro de alertas" ? "Alertas" : nombre;
      if (m.activa !== esperadaActiva) problemas.push(`${nombre}: área activa ${m.activa}`);
      const oscuroReal = m.fondo !== "rgb(248, 250, 252)" && m.fondo !== "rgb(255, 255, 255)";
      if (oscuroReal !== oscuro) problemas.push(`${nombre}: tema ${m.fondo}`);
      const clave = `${oscuro ? "oscuro" : "claro"}-${ancho}-${nombre}`;
      if (CAPTURAS[clave]) await capturar(CAPTURAS[clave]);
    }
    registrar(`${ancho}×${alto} ${oscuro ? "oscuro" : "claro"}: las cuatro áreas y el detalle cargan con datos reales, sin desbordamiento de página ni de tablas, con el área activa y el tema correctos`, problemas.length === 0, problemas);
  }
}
registrar("Consola del navegador sin errores (fase 4)", v.errores.length === 0, v.errores.slice(0, 5));
cdp.cerrar();
