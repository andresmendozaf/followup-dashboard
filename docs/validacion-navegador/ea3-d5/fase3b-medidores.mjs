// Confirma el conteo de medidores del inventario con la API en marcha (tabla + tarjetas ocultas).
import { esperar, iniciar, WEB } from "./comun.mjs";
const v = await iniciar(".", "9336", "d5-resultados.json");
await v.viewport(1366, 768);
await v.navegar(`${WEB}/`);
await v.hasta("document.querySelectorAll('section#inventario table tbody tr [role=meter]').length >= 30", 20000);
await esperar(1500);
const m = await v.cdp.evaluar(`({ total: document.querySelectorAll("section#inventario [role=meter]").length,
  tabla: document.querySelectorAll("section#inventario table [role=meter]").length,
  tarjetas: document.querySelectorAll("section#inventario ul[aria-label='Inventario de equipos'] [role=meter]").length,
  tarjetasVisibles: getComputedStyle(document.querySelector("section#inventario ul[aria-label='Inventario de equipos']")).display })`);
v.registrar("Corrección de la expectativa de la fase 3: con la API en marcha también hay 66 medidores (33 en la tabla y 33 en las tarjetas ocultas a este ancho); durante la caída se conservaron los 66, sin pérdida de datos", m.total === 66 && m.tabla === 33 && m.tarjetas === 33 && m.tarjetasVisibles === "none", m);
v.cdp.cerrar();
