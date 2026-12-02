# EA3-D5: validación integral y cierre definitivo del dashboard

**Fecha:** 2026-11-30 (línea base y D4) y 2026-12-01 (UTC, validación real). **Destinatario:** IA_CEO (informe consolidado de D4 y D5). **Estado:** 21/21 criterios cumplidos, con las limitaciones de datos de la sección 7.

## 1. Resumen

FollowUP funcionó como sistema integrado: Daemon → API → PostgreSQL 19.0 → Dashboard, todos reales y con sus procedimientos habituales.

**Escenario:** el Daemon corrió con su intervalo nominal de 30 s y el archivo [escenario-demostracion.json](escenario-demostracion.json):
- tendencia de CPU en cam-03 y de RAM en pc-02;
- desconexión programada de cam-07 con reconexión automática;
- sin anomalías automáticas, para que la demostración fuera predecible.

**Qué se comprobó en el navegador** (Edge 158 sin interfaz, build de producción):
- monitoreo de los 10 dispositivos, anomalías, desconexión, regla de 3 intervalos, recuperación y resolución;
- históricos de 24 h, 7 y 30 días; estadísticas; paginación;
- centro de alertas con filtros y solapamiento; completitud; salud operativa;
- dos caídas reales de la API; rendimiento; diseño en 3 resoluciones × 2 temas.

**Comparación:** contra el cuerpo exacto de la API del mismo `generatedAt`, o contra la misma URL vuelta a pedir.

| Verificación | Resultado |
|---|---|
| Comprobaciones reales vigentes | **58/58** (86 registros; 11 invalidados por errores del script, cada uno repetido y aprobado; sección 5.3) |
| Rendimiento | **13/13** referencias cumplidas, fijadas antes de medir |
| Pruebas automatizadas | **186/186** (sin cambios de código en D5) |
| TypeScript, lint y build | Sin errores (lint sin avisos) |
| Defectos del dashboard encontrados en D5 | **Ninguno** |
| Entorno | Restaurado a su estado operativo inicial |

## 2. Línea base verificada (antes de D4)

| Verificación | Resultado |
|---|---|
| Git | `main`, HEAD `5085939` (= `origin/main`), 23 modificados y 49 sin seguimiento: igual a lo informado al cierre de D3 |
| Respaldo `ea3-d1-d2-d3-20261130-205614` | Hash del manifiesto `5e8b091f…510c95` confirmado; **143 entradas verificadas, 0 errores** |
| 141 archivos frente a 143 entradas | El manifiesto cubre los **141 archivos** del proyecto (`archivos/`) **más 2 archivos de metadatos** del respaldo: `estado-git.txt` y `cambios-locales-sobre-HEAD.patch`. No hay diferencia de contenido |
| Pruebas, TypeScript, lint y build | 174/174 y sin errores |
| Documentos | Cierres D1–D3 y matriz contractual revisados; contratos de `/health` y `/completeness` confirmados contra el README de la API (solo lectura) |

## 3. Preparación del entorno real

### 3.1 Estado inicial registrado

| Elemento | Estado inicial |
|---|---|
| Node.js / npm | 26.13.1 / 11.20.0 |
| PostgreSQL | Servicio `postgresql-x64-19` en ejecución (automático), puerto 5432; versión 19.0, esquema versión 2 |
| Base `followup` (`npm run db:check`, solo lectura) | `servers=11`, `reports=3082`, `alerts=94` |
| Puertos 3000 y 3001 | Libres; ningún proceso Node |
| API | `dist/` posterior a `src/`; Git `b0533f2` con 51 cambios locales |
| Daemon | `dist/` posterior a `src/`; Git `02f5391` con 28 cambios locales |
| Archivos de entorno | Existen `.env` (API y Daemon) y `.env.local` (dashboard). **No se abrieron**; cada proceso los cargó con su mecanismo habitual |

### 3.2 Efectos automáticos del arranque (identificados en la documentación de la API antes de iniciar)

- **Retención:** al iniciar y cada hora, la API borra las muestras de más de `REPORT_RETENTION_DAYS` (30 días por defecto). Conserva las últimas de cada servidor y **nunca borra alertas**. Todo el historial disponible era del 20-11 o posterior, dentro de esos 30 días, así que ninguna muestra cumplía la condición de purga.
- **Barrido de conectividad al iniciar (B5-D2):** abre alertas `offline` de los dispositivos sin contacto por más de 3 intervalos. Las 11 ya tenían su alerta `offline` activa del 27-11, así que no abrió alertas nuevas. Las de los 10 dispositivos se resolvieron con su primer reporte.
- **Caídas de la API durante la demostración:** de unos 17 s cada una, menos de 3 intervalos, así que el barrido de arranque no abrió alertas. Comprobado: 0 alertas `offline` nuevas.

### 3.3 Arranque (procedimientos habituales)

| Orden | Componente | Comando | Hora (UTC) |
|---|---|---|---|
| 1 | API | `npm run start:prod`: PostgreSQL, CORS `http://localhost:3000`, lectura pública | 00:23:33 |
| 2 | Dashboard | `npm start` (build de producción normal) | Entre la API y el Daemon (hora exacta no registrada) |
| 3 | Daemon | `npm start` con `SCENARIO_FILE` como variable **del proceso**. Su registro mostró `MONITOR_INTERVAL_MS=30000`, `DAEMON_API_KEY=[clave oculta]` y el escenario | 00:24:07 |

No se modificó ningún archivo de la API, del Daemon ni de PostgreSQL. Ninguna operación manual escribió en la base.

## 4. Escenario de la demostración

| Hora (UTC) | Hecho observado en la API | Dashboard |
|---|---|---|
| 00:24:22 | 11 registros: los 10 dispositivos online y `followup-local-01` offline | Idéntico al cuerpo de `/servers` |
| 00:27:12 | `cpu_high` de cam-03 (92,4 %, umbral 85) y `memory_high` de pc-02 (92,6 %, umbral 85) | Alertas idénticas; «Anomalía» solo en esas dos métricas |
| 00:28:14 | Último contacto de cam-07 (ventana de desconexión, ticks 10–15) | — |
| 00:29:44 | cam-07 **offline**: `offlineAt − lastContactAt = 90 000 ms = 3 × intervalMs`, estado calculado después de `offlineAt` | Offline con su última muestra; alerta «Sin conexión» (Crítica) |
| 00:31:18 | Se resuelven `cpu_high` y `memory_high` | Pasan al historial con su duración |
| 00:31:48 | cam-07 vuelve (tick 16) y se resuelve su alerta | Las 3 resoluciones en «últimas 20», idénticas al cuerpo |
| 00:41 y 00:42 | API detenida y reiniciada (≈ 17 s cada vez) | Ver sección 5.2, fase 3 |

## 5. Validación integral real

### 5.1 Los 18 puntos de la orden

| # | Punto | Resultado y evidencia |
|---|---|---|
| 1 | Registro y monitoreo de los 10 dispositivos | 10 online; inventario idéntico al cuerpo de `/servers` (ids, orden, estado, CPU, RAM y disco) en 6 comparaciones. Capturas 32 y 44 |
| 2 | 2 computadores y 8 cámaras IP | 2 / 8 / 1. `followup-local-01`, histórico, aparece «Sin clasificar» y offline, distinguido y no eliminado |
| 3 | Actualización periódica | 35 s después, muestra nueva de los 10 sin recargar; inventario cada 5,015–5,033 s |
| 4 | Correspondencia API–pantalla | 0 diferencias en todas las comparaciones (inventario, activas, resueltas, estadísticas, registros, completitud y centro) |
| 5–6 | Anomalía y su alerta | `cpu_high` y `memory_high` por tendencia del Daemon; panel idéntico; captura 33 |
| 7–8 | Desconexión y regla de más de 3 intervalos | cam-07 offline exactamente a los 90 s; alerta crítica; captura 34 |
| 9–10 | Reconexión, resolución e histórico | 3 alertas resueltas en el historial, idénticas al cuerpo; sin marcas de anomalía; captura 35 |
| 11 | Histórico individual | Registros de cam-03 idénticos a la API en 24 h, 7 y 30 días |
| 12 | Estadísticas | 24 h: 97 intervalos; 7 días: 169; 30 días: 121. Muestras, promedio, mínimo y máximo de cada uno idénticos a la API; vacíos como «—» |
| 13 | Paginación de históricos | 30 días: páginas 2, 3 y 4 con el cursor opaco y vuelta a la 3, idénticas a la API; captura 49 |
| 14 | Filtros avanzados | Resueltas + cam-03 + CPU alta: una consulta con los tres filtros, 4 alertas idénticas; páginas 2–4 del historial con cursor |
| 15 | Solapamiento | Ventana 00:30–00:32 (posterior a la detección de cam-07, 00:29:44). «Activas durante» la incluye y «Detectadas entre» no, ambas idénticas a la API; captura 38 |
| 16 | Completitud | cam-03 en 24 h, 7 y 30 días, y la flota (11 registros) en 24 h y 30 días: idénticas a la API; capturas 39 y 40 |
| 17 | Salud operativa | «API operativa» con PostgreSQL; `/health` en 5–8 ms |
| 18 | Indisponibilidad y recuperación | API detenida de verdad: «Sin conexión», «Inventario desactualizado», datos conservados y ningún dispositivo offline. Salud: «API inaccesible». Al reiniciar, «Conexión restablecida» en 2 s sin recargar e inventario idéntico; 0 alertas offline masivas. Capturas 41–43 |

### 5.2 Coordinación de consultas

| Comprobación | Resultado |
|---|---|
| Polling del resumen (65 s) | `/servers` y activas cada 5,015–5,033 s; resueltas cada 30,115 s; **0 superpuestas**; ninguna consulta de histórico, salud ni completitud |
| Detalle en espera (20 s) | Solo inventario y activas; **0** de estadísticas, registros, completitud o resueltas |
| 5 cambios rápidos de período | Se muestra el último (6 h), idéntico a la API; 4 de 5 consultas canceladas |
| 5 filtros aplicados en ráfaga en el centro | Con 0 ms entre acciones: 5 consultas, 2 canceladas, se muestra el último. Con 80 ms: las 5 completan en orden y se muestra el último. Ninguna respuesta obsoleta queda aplicada |
| Consola del navegador | Sin errores en las fases 1, 2, 2b y 4. En la fase 3, solo los fallos de red esperables de la caída (ninguno registrado como error de consola) |

### 5.3 Comprobaciones invalidadas (errores del script)

El registro [`ea3-d5-validacion-real.json`](evidencias/ea3-d5-validacion-real.json) contiene las 86 entradas sin editar. Las 11 fallidas llevan su causa y su reemplazo. **Ninguna fue un defecto del dashboard:**

| Causa del script | Entradas | Reemplazo (aprobado) |
|---|---|---|
| Supuso página 2 en 24 h, pero había 19 muestras reales | 2 | Paginación de 30 días (páginas 2–4 y vuelta) |
| Ráfaga en un bucle síncrono y filtro de URL que excluía la consulta propia del centro (`status=resolved&limit=20`) | 3 | Ráfagas de 0 ms y 80 ms |
| Contó los `svg` de las leyendas como gráficos | 1 | Gráficos de 7 días: 2 puntos aislados por gráfico |
| Condición de espera que devolvía un elemento DOM no serializable | 2 | R2c y R4 repetidos con condición booleana |
| Resumen de rendimiento que incluía las dos mediciones anteriores | 1 | Resumen consolidado (sección 6) |
| Esperaba 33 medidores, pero hay 66 (tabla y tarjetas ocultas a ese ancho) | 2 | 66 medidores con la API en marcha: nada se perdió en la caída |

## 6. Rendimiento

**Referencias fijadas antes de medir** (00:30 UTC, [`ea3-d5-referencias-rendimiento.md`](evidencias/ea3-d5-referencias-rendimiento.md)). Se justifican así:
- un solo equipo local y uso académico de una persona;
- 1 s mantiene el flujo de una interacción y 2 s es aceptable para una carga completa;
- en cada medición deben cumplir las 3 repeticiones.

| ID | Medición | Referencia | Medido (mín.–máx.) | Cumple |
|---|---|---|---|---|
| R1 | Carga inicial de `/` hasta el inventario con datos | ≤ 2 000 ms | 178–187 ms | Sí |
| R2a | Detalle: estado actual visible | ≤ 2 000 ms | 192–241 ms | Sí |
| R2b | Detalle: tres gráficos de 24 h | ≤ 2 500 ms | 193–241 ms | Sí |
| R2c | Detalle: cambio a 7 días / 30 días hasta gráficos y completitud | ≤ 2 500 ms | 64–69 ms / 966 ms | Sí |
| R3a | API `/statistics` 24 h | ≤ 500 ms | 12–14 ms | Sí |
| R3b | API `/statistics` 7 y 30 días | ≤ 1 000 ms | 8 y 9 ms (una medición por período) | Sí |
| R4 | Página siguiente de registros | ≤ 1 000 ms | 166–167 ms | Sí |
| R5a | Aplicar filtros combinados | ≤ 1 000 ms | 158–161 ms | Sí |
| R5b | Página siguiente del centro | ≤ 1 000 ms | 160–166 ms | Sí |
| R6a | Completitud de la flota 24 h (abrir → tabla) | ≤ 3 000 ms | 188–202 ms | Sí |
| R6b | Completitud de la flota 7 y 30 días | ≤ 5 000 ms | 117–119 ms | Sí |
| R6c | Completitud de un dispositivo, 30 días | ≤ 1 500 ms | 165–168 ms | Sí |
| R7 | API `/health` | ≤ 200 ms | 5–8 ms | Sí |
| R8 | Polling coordinado | Exacto | Sección 5.2 | Sí |
| R9 | Cambios rápidos | Exacto | Sección 5.2 | Sí |

**API frente a representación.** La API respondió en 5–14 ms en todas las consultas medidas, así que casi todo el tiempo de interacción corresponde al dashboard (representación y espera del script).

**Resolución de la medición.** El script consulta el DOM cada 150 ms. Por eso los tiempos de interacción de unos 160 ms son **cotas superiores** y la representación real puede ser menor.

**Datos y alcance.** Se midió con el volumen real: unos 3 400 reportes y 97 alertas. No se repitieron sobre la base real las pruebas masivas de A5 (892 800 reportes).

Datos: [`ea3-d5-rendimiento.json`](evidencias/ea3-d5-rendimiento.json). Incluye las 2 mediciones excluidas y su motivo.

## 7. Períodos de 7 y 30 días (datos reales parciales)

**Cobertura real.** Los 10 dispositivos existen desde el 23-11-2026 y reportaron en sesiones discontinuas: 23-11, 27-11 y la demostración del 01-12. No se generaron reportes antiguos ni se eludió la restricción de 24 h de la API.

| Período (cam-03) | Estadísticas | Completitud | Disponibilidad |
|---|---|---|---|
| 24 h (`15m`) | 97 intervalos, 2 con muestras | 0,66 %, `full`: hay muestras anteriores, así que el silencio desde el 27-11 cuenta como faltante; 2 879 esperadas | `retained` |
| 7 días (`1h`) | 169 intervalos, 2 con muestras, **no contiguos**: se dibujan como 2 puntos aislados, sin unir el hueco | 0,18 %, `full`; 2 períodos sin reportes de 3 días | `retained` («Período conservado») |
| 30 días (`6h`) | 121 intervalos, 4 con muestras | 1,39 %, `partial`, con `history-starts-within-range` e `interval-changed`; 10 períodos sin reportes | `partially-retained` («Período conservado en parte») |

**Qué se comprobó:**
- la construcción de las consultas (`from`/`to` explícitos y el intervalo de agrupación sugerido) y el límite de 1000 intervalos;
- los intervalos vacíos como «—» y los cortes en los gráficos;
- la retención y la completitud según la API;
- la paginación de 30 días, con 328 muestras y más de 6 páginas.

**No es una validación con historiales completos:** no existen 30 días continuos de datos en el entorno.

## 8. Diseño de escritorio

Las cuatro áreas y el detalle, con datos reales, en 1280×720, 1366×768 y 1920×1080, en claro y en oscuro: **6/6**. En todas:
- carga con datos, sin desbordamiento de página ni tablas con desplazamiento interno;
- área activa y tema correctos.

Capturas 44–47. Se revisaron visualmente las capturas 32–49: legibles, con estados distinguidos por texto o icono además del color. No hubo defectos visuales que corregir en D5.

## 9. Regresión y calidad

| Verificación | Resultado |
|---|---|
| `npm test` | **186/186**, 0 omitidas, 0 canceladas ([salida](evidencias/ea3-d5-pruebas-y-compilacion.txt)) |
| `npx tsc --noEmit` | Sin errores |
| `npm run lint` | Sin errores ni avisos, incluidos los scripts de validación |
| `npm run build` | Correcto; build final normal, sin la URL de la instancia de prueba |
| Pruebas de componentes React | Evaluadas y descartadas: exigían Testing Library y jsdom. Las interacciones críticas se validan de forma reproducible con [`docs/validacion-navegador/`](validacion-navegador/README.md) |
| Funcionalidades anteriores | Resumen, inventario, filtros, alertas, `/demostracion` (sin consultas), detalle y centro funcionan igual |

## 10. Evidencias definitivas

`docs/evidencias/`; las anteriores se conservan.

| Tema | Archivos |
|---|---|
| Resumen general y los 10 dispositivos | `32`, `44` |
| Anomalías, desconexión, recuperación y resueltas | `33`, `34`, `35` |
| Detalle, gráficos, estadísticas y registros | `36`, `37`, `46`, `47`, `48`, `49` |
| Centro de alertas y filtros temporales | `38`, `45` |
| Completitud y salud operativa | `39`, `40`, `42` |
| Indisponibilidad y recuperación de la API | `41`, `42`, `43` |
| Claro y oscuro | `44`, `45`, `47` (oscuro); las demás, claro |
| Resultados funcionales y de rendimiento | `ea3-d5-validacion-real.json`, `ea3-d5-rendimiento.json`, `ea3-d5-referencias-rendimiento.md` |
| Pruebas y compilación final | `ea3-d5-pruebas-y-compilacion.txt` |

Ninguna captura ni registro contiene claves ni contraseñas: el Daemon registra la clave como `[clave oculta]` y las capturas solo muestran el dashboard.

## 11. Criterios de aceptación

| ID | Criterio | Resultado | Evidencia |
|---|---|---|---|
| CA-D5-01 | Integración real de los cuatro componentes | **Cumplido** | §3.3, §4, §5.1 |
| CA-D5-02 | Monitoreo de los 10 dispositivos | **Cumplido** | §5.1 #1–3; captura 32 |
| CA-D5-03 | Anomalías, desconexión y recuperación | **Cumplido** | §4; §5.1 #5–10; capturas 33–35 |
| CA-D5-04 | Correspondencia API–Dashboard | **Cumplido** | §5.1 #4: 0 diferencias |
| CA-D5-05 | Históricos, estadísticas y paginación | **Cumplido** | §5.1 #11–13; §7 |
| CA-D5-06 | Filtros avanzados y solapamiento | **Cumplido** | §5.1 #14–15; captura 38 |
| CA-D5-07 | Completitud y salud operativa | **Cumplido** | §5.1 #16–17; capturas 39, 40 |
| CA-D5-08 | Períodos extensos y datos parciales | **Cumplido con datos parciales** | §7 (cobertura real declarada) |
| CA-D5-09 | Indisponibilidad y recuperación de la API | **Cumplido** | §5.1 #18; capturas 41–43 |
| CA-D5-10 | Rendimiento medido y satisfactorio | **Cumplido** | §6: 13/13 |
| CA-D5-11 | Consultas y polling coordinados | **Cumplido** | §5.2 |
| CA-D5-12 | Tres resoluciones y ambos temas | **Cumplido** | §8: 6/6 |
| CA-D5-13 | Regresión completa sin fallos ni omitidas | **Cumplido** | §9: 186/186 |
| CA-D5-14 | TypeScript, lint y build | **Cumplido** | §9 |
| CA-D5-15 | Evidencias definitivas | **Cumplido** | §10 |
| CA-D5-16 | Documentación técnica actualizada | **Cumplido** | README, `arquitectura.md`, `pruebas-y-evidencias.md`, este documento y `ea3-cierre.md` |
| CA-D5-17 | Guía de demostración reproducible | **Cumplido** | [guia-demostracion.md](guia-demostracion.md) y [escenario-demostracion.json](escenario-demostracion.json), con los comandos usados en esta validación |
| CA-D5-18 | Inventario Git y propuesta | **Cumplido** | §12 |
| CA-D5-19 | Respaldo definitivo verificado | **Cumplido** | §13 |
| CA-D5-20 | Restricciones de seguridad y alcance | **Cumplido** | §14 |
| CA-D5-21 | Entorno restaurado | **Cumplido** | §15 |

## 12. Git: inventario y propuesta de integración (sin ejecutar)

**Estado** (solo lectura): rama `main`, HEAD `5085939` = `origin/main`, sin commits, ramas ni tags nuevos. Hay **23 modificados y 111 archivos sin seguimiento**: con `-uall`; `git status` agrupa por directorio y muestra 92 entradas. El único `stash` es del 2026-11-25, anterior a EA3. `AGENTS.md`, versionado, no tiene cambios.

| Categoría | Archivos | Versionar |
|---|---|---|
| Funcionales (`src/`) | 15 modificados y 36 nuevos: rutas `alertas`, `dispositivos/[daemonId]` y `salud`; componentes `completitud/`, `dispositivo/`, `salud/`, centro de alertas, navegación y paneles; hooks; servicios; tipos; utilidades | Sí |
| Pruebas (`tests/`) | 2 modificados (`nextCursor: null` en datos de prueba) y 8 nuevos | Sí |
| Configuración | `tsconfig.json` (`allowImportingTsExtensions`, para que `node:test` cargue los módulos) | Sí |
| Documentación | 5 modificados: README, `arquitectura.md`, `pruebas-y-evidencias.md`, `guia-ejecucion-y-demostracion.md` y `a3-cierre.md`. 9 nuevos en `docs/`: cierres EA3-D1–D5, `ea3-cierre.md`, matriz contractual, guía de demostración y escenario JSON. Además, 12 en `docs/validacion-navegador/` | Sí |
| Evidencias | 46 nuevos en `docs/evidencias/`: capturas 10–15 (D5 de noviembre) y 16–49, más JSON, TXT y MD de resultados. En total, la carpeta pesa unos 12,8 MB | Sí, o fuera del repositorio si se quiere evitar su tamaño |
| Regenerables (ignorados) | `.next/`, `node_modules/`, `next-env.d.ts` y `tsconfig.tsbuildinfo` | No |
| No versionar (ignorado) | `.env.local` | **Nunca** |

**Cambios anteriores a EA3.** Al iniciar EA3-D1 ya había 5 documentos modificados y las capturas 10–15 del cierre D5 de noviembre, sin confirmar. Están en el parche del respaldo `ea3-d1-inicial-20261130-160823`.

**Propuesta, coherente con el historial** (mensajes en español y merges «merge: aprobar e integrar …»):

1. Crear la rama `feature/ea3-dashboard` desde `main` (`5085939`).
2. `docs: cierre de la validación real D5 (2026-11-23)`. Se aplica al índice el parche del respaldo inicial de EA3-D1 (`git apply --cached`) y se agregan las capturas 10–15. Así queda separado lo anterior a EA3.
3. `feat: capa contractual EA3 del dashboard` (D1): tipos, validadores, servicios, `tsconfig.json` y sus pruebas.
4. `feat: detalle de dispositivos, centro de alertas, salud operativa y completitud` (D2–D4): `src/` restante y sus pruebas. Los archivos que tocaron varias etapas (`PanelGlobal`, `SelectorPeriodo`) hacen poco práctico separar por etapa.
5. `docs: documentación, guía de demostración y validación de EA3`.
6. `docs: evidencias de EA3-D2 a EA3-D5`.
7. Antes de cada commit: `npm test`, `npx tsc --noEmit`, `npm run lint`, `git diff --cached --check`, y confirmar que no entra ningún `.env*` salvo `.env.example`.
8. Publicar la rama, abrir un PR hacia `main`, revisar e integrar con `merge: aprobar e integrar EA3 del dashboard`. Un tag como `ea3-dashboard-cierre` es opcional.

La API y el Daemon tienen su propia integración pendiente (51 y 28 cambios locales), fuera de este repositorio.

## 13. Respaldo definitivo

Se genera **después** de este documento, que queda incluido en él. Por eso este archivo no puede contener el hash de su propio manifiesto.

**Contenido:**
- todos los archivos versionados y no ignorados (cambios D1–D5 y EA3-D1 a D5, más los anteriores sin confirmar);
- `estado-git.txt`;
- `cambios-locales-sobre-HEAD.patch`;
- `SHA256SUMS.txt`, con el SHA-256 de cada archivo, verificado contra el respaldo y contra el repositorio.

**Exclusiones:** `.env*` salvo `.env.example`, `node_modules/`, `.next/`, `next-env.d.ts` y `tsconfig.tsbuildinfo`.

**Dónde están los datos:** la ubicación, la cantidad de archivos y entradas y el hash del manifiesto están en el informe consolidado y en `C:\Users\amendctr\Respaldos\followup-dashboard\HASHES-MANIFIESTOS.txt`, fuera del repositorio.

**Recuperación:**
1. Verificar: en la carpeta del respaldo, recalcular el SHA-256 de `SHA256SUMS.txt` y compararlo con el hash informado. Luego verificar cada entrada (`Get-FileHash` contra la lista).
2. Restaurar el árbol: copiar `archivos\*` sobre un clon de `main` en `5085939` (`git clone` y `git checkout 5085939`). Alternativa: aplicar `cambios-locales-sobre-HEAD.patch` con `git apply`; los archivos nuevos están en `archivos\`.
3. Reinstalar y comprobar: `npm install`, crear `.env.local` desde `.env.example`, `npm test` y `npm run build`.

## 14. Restricciones respetadas

| Restricción | Cumplimiento |
|---|---|
| No modificar la API, el Daemon ni PostgreSQL | Estados Git de la API (51) y del Daemon (28) iguales al inicio y al final; esquema versión 2; sin cambios de roles, permisos ni configuración |
| No leer `.env` ni extraer credenciales | Solo se comprobó su existencia. En D4 la clave efímera se generó al azar y se borró |
| Base real solo con el funcionamiento normal | +364 reportes y +3 alertas por la demostración; ningún INSERT, UPDATE, DELETE, TRUNCATE ni DDL manual; sin purgas ni pruebas de carga |
| D4 solo en entornos aislados | Instancia en memoria con aislamiento verificado (0 conexiones al 5432) |
| Sin Git de escritura ni publicación | Ningún commit, rama, tag ni push |
| No debilitar pruebas | 174 → 186; ninguna eliminada ni modificada en D4–D5 |
| Sin funcionalidades fuera del alcance ni pruebas móviles | Solo lo de D4; D5 sin cambios de código; solo escritorio |
| No modificar el informe académico | No se tocó |

## 15. Restauración del entorno

| Elemento | Final |
|---|---|
| Procesos | Daemon, dashboard, API y Edge detenidos en el orden de la guía; ningún proceso Node |
| Puertos | 3000, 3001, 3100, 3101 y 9336 libres; 5432 en uso por PostgreSQL |
| PostgreSQL | Servicio en ejecución, como al inicio; 19.0, esquema versión 2 |
| Base | `servers=11` (sin cambios), `reports=3446`, `alerts=97`; ninguna alerta activa nueva de la demostración (todas resueltas) |
| Dashboard | Build de producción normal, sin la URL de prueba |
| Temporales | Scripts y capturas en la carpeta temporal de la sesión; clave efímera de D4 borrada |

## 16. Limitaciones

- **Sin 30 días continuos de historial real:** sección 7.
- **503 real de `/health`:** no se provocó, porque exige detener PostgreSQL. Se validó con una respuesta simulada en el navegador (D4) y con pruebas unitarias.
- **Pruebas de componentes React:** no hay. Se reemplazan con la validación reproducible en el navegador.
- **Alcance del rendimiento:** se midió en un solo equipo, con el volumen real actual y con resolución de 150 ms.
- **Navegadores:** solo Edge (Chromium); no se probaron otros.
