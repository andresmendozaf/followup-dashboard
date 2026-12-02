# Guía de demostración de FollowUP

Recorrido completo del sistema integrado (Daemon → API → PostgreSQL → Dashboard) por las cuatro áreas del dashboard. Se comprobó paso a paso el 2026-12-01 en la validación real de EA3-D5 ([ea3-d5-cierre.md](ea3-d5-cierre.md)).

- **Duración:** unos 20 minutos, con el intervalo nominal de 30 s del Daemon.
- **Sistema:** Windows PowerShell, con las rutas del equipo de desarrollo; ajústalas si el proyecto está en otra carpeta.
- **Datos:** la demostración solo escribe en la base lo que el sistema escribe al funcionar (reportes, dispositivos y alertas). **Nunca** muestres ni abras los archivos `.env` o `.env.local`.

La guía anterior de D1–D5, con más detalle de los escenarios por variables de entorno, sigue en [guia-ejecucion-y-demostracion.md](guia-ejecucion-y-demostracion.md).

## 1. Requisitos previos (una sola vez)

| Componente | Qué debe estar listo | Dónde está explicado |
|---|---|---|
| PostgreSQL 19 | Servicio `postgresql-x64-19`, base `followup` con el esquema versión 2 | [README de la API](../../followup-api/README.md) |
| API | `npm install`, `npm run build` y `.env` completo, **sin** `DASHBOARD_API_KEY` | Idem |
| Daemon | `npm install`, `npm run build` y `.env` con la misma `DAEMON_API_KEY` que la API | [README del Daemon](../../followup-daemon/README.md) |
| Dashboard | `npm install`, `.env.local` (desde `.env.example`) y `npm run build` | [README del dashboard](../README.md#instalación) |

Si cambió el código de un componente, vuelve a compilarlo (`npm run build`) antes de la demostración.

## 2. Orden de inicio

Usa una terminal por componente y déjalas abiertas.

**1. PostgreSQL.** Es un servicio de inicio automático; solo se comprueba. La segunda orden es de solo lectura (versión, esquema, permisos y conteo de filas):

```powershell
Get-Service postgresql-x64-19            # debe decir Running
cd C:\Users\AmendCTR\Proyectos\IPSS\followup-api
npm run db:check
```

**2. API (terminal 1).** Lee su `.env`. Espera la línea `API escuchando en http://127.0.0.1:3001`:

```powershell
cd C:\Users\AmendCTR\Proyectos\IPSS\followup-api
npm run start:prod
```

**3. Dashboard (terminal 2).** Build de producción. Abre **`http://localhost:3000`**, no `127.0.0.1:3000`, porque la API solo autoriza ese origen:

```powershell
cd C:\Users\AmendCTR\Proyectos\IPSS\followup-dashboard
npm start
```

**4. Daemon (terminal 3)** con el escenario de la demostración, [escenario-demostracion.json](escenario-demostracion.json). El escenario va como variable **del proceso**: no se modifica ningún archivo del Daemon.

```powershell
cd C:\Users\AmendCTR\Proyectos\IPSS\followup-daemon
$env:SCENARIO_FILE = "C:\Users\AmendCTR\Proyectos\IPSS\followup-dashboard\docs\escenario-demostracion.json"
npm start
```

**Qué hace el escenario**, con ticks de 30 s contados desde el inicio del Daemon. No genera anomalías automáticas, para que la demostración sea predecible.

| Ticks | Minutos (aprox.) | Qué ocurre |
|---|---|---|
| 3–12 | 1–6 | CPU de `cam-03` y RAM de `pc-02` en torno al 92–93 % |
| 13–15 | 6–7,5 | Ambas vuelven a valores normales |
| 10–15 | 4,5–7,5 | `cam-07` no reporta |
| 16 | 7,5 | `cam-07` vuelve a reportar sola, sin reiniciar el Daemon |

## 3. Verificaciones iniciales

- [ ] La API muestra `API escuchando en http://127.0.0.1:3001` y la terminal no muestra `WARN` ni `ERROR`.
- [ ] El Daemon registra la configuración con la clave oculta (`DAEMON_API_KEY=[clave oculta]`), el escenario y `Monitoreo simulado de 10 dispositivos cada 30000 ms`.
- [ ] `Invoke-RestMethod http://127.0.0.1:3001/api/v1/health` responde `status: ok`.
- [ ] En el dashboard hay **11 registros, 10 online**: 2 computadores, 8 cámaras IP y el registro histórico `followup-local-01` («Sin clasificar», offline).

**Al iniciar la API**, después de un tiempo con el Daemon detenido, aparecen alertas «Sin conexión» de todos los dispositivos. Se resuelven solas con el primer reporte de cada uno (comportamiento B5-D2). Además, al iniciar y luego cada hora, la API borra las muestras de más de 30 días (retención), pero nunca las alertas.

## 4. Recorrido por las cuatro áreas

### A. Resumen general (minutos 0–1)

| Qué hacer | Qué mostrar | Qué explicar |
|---|---|---|
| Abrir `/` | Cifras, tipos, alertas, inventario y accesos a las demás áreas | Todo viene de `GET /servers` y `GET /alerts`; el dashboard no guarda nada |
| Esperar 5 s | Métricas y «Última comunicación» cambian solas | Polling coordinado: inventario y activas cada 5 s, resueltas cada 30 s. Valores **simulados** |
| Señalar `followup-local-01` | «Sin clasificar», offline | Registro histórico de etapas anteriores; no se elimina |

### B. Anomalías (minutos 1–4)

| Qué hacer | Qué mostrar | Qué explicar |
|---|---|---|
| Mirar cam-03 y pc-02 | CPU y RAM ≥ 85 %, todavía sin alerta | La API exige una racha (5 muestras por defecto) |
| Esperar (~3 min desde el inicio) | «CPU alta» y «RAM alta» (Advertencia) con valor y umbral; «Anomalía» junto a esa métrica | Las abre la API; el dashboard no compara con umbrales propios |

### C. Desconexión y recuperación (minutos 4–8)

| Qué hacer | Qué mostrar | Qué explicar |
|---|---|---|
| Mirar cam-07 desde el minuto 4,5 | «Offline en X» disminuye | Offline tras **más de 3 intervalos** sin contacto (90 s) |
| Esperar | cam-07 **Offline** con su última muestra y alerta «Sin conexión» (Crítica) | Estado y alerta los decide la API; pueden diferir unos segundos |
| Esperar al minuto 7,5–8 | cam-07 vuelve Online; las tres alertas pasan a «Alertas resueltas · últimas 20» con su duración | Resolución automática; las resueltas se refrescan cada 30 s |

### D. Dispositivos: detalle, históricos y estadísticas

| Qué hacer | Qué mostrar | Qué explicar |
|---|---|---|
| Clic en `followup-local-01-cam-03` | Estado actual «En vivo» y alertas activas del dispositivo | Lo actual se actualiza solo |
| Histórico, últimas 24 h | Tres gráficos (promedio y banda mínimo–máximo), tabla de intervalos y registros paginados | Estadísticas calculadas por la API; un hueco **corta la línea**, nunca se dibuja como 0 |
| «Últimos 7 días» y «30 días» | «Período conservado en parte», intervalos vacíos como «—» | Solo hay datos desde que el dispositivo existe; la API no distingue purga de falta de monitoreo |
| «Más antiguos →» en los registros | Página siguiente con el cursor de la API | El histórico no se actualiza solo: período fijo |
| Completitud del monitoreo | Porcentaje, recibidas (medidas), esperadas y faltantes (inferidas), períodos sin reportes y limitaciones | Completitud ≠ conectividad actual |

### E. Alertas: centro de alertas

| Qué hacer | Qué mostrar | Qué explicar |
|---|---|---|
| «Alertas» en la navegación | Historial completo, de la más reciente a la más antigua | Paginación con el cursor opaco de la API |
| Estado «Solo resueltas», dispositivo cam-03, tipo «CPU alta», «Aplicar» | La alerta de la demostración y las anteriores | Filtros aplicados por la API en una sola consulta |
| «Limpiar filtros», tipo «Sin conexión», **Activas durante** una ventana de 1 minuto dentro de la desconexión de cam-07 | Aparece la alerta de cam-07, detectada antes de la ventana | **Solapamiento**: activas en algún momento del período |
| Misma ventana en **Detectadas entre** | No aparece | La detección filtra por el momento en que se abrió |

### F. Salud operativa

| Qué hacer | Qué mostrar | Qué explicar |
|---|---|---|
| «Salud operativa» | «API operativa» y la última comprobación | `GET /health` solo dice si la API y su almacenamiento responden; se comprueba cada 30 s |
| Completitud de la flota, 24 h / 30 días | Una fila por dispositivo, con evaluación parcial e indeterminada donde corresponde | La calcula la API; «—» es «sin evaluar», nunca 0 |

### G. Indisponibilidad de la API (opcional, menos de 60 s)

| Qué hacer | Qué mostrar | Qué explicar |
|---|---|---|
| Con `/` abierto, `Ctrl+C` en la terminal de la API | «Sin conexión con la API» e «Inventario desactualizado»; ningún dispositivo pasa a offline | Falló la consulta, no los dispositivos |
| Abrir «Salud operativa» | «API inaccesible», almacenamiento «Desconocido» | Distinto de una API que responde e informa un problema (503) |
| `npm run start:prod` | Vuelve solo: «Conexión restablecida» | No hace falta recargar |

Si la API queda detenida **más de 90 s**, al arrancar abre alertas «Sin conexión» transitorias de todos los dispositivos (B5-D2). Además, el Daemon pierde los reportes de ese lapso, que luego aparecen como un período sin reportes en la completitud.

## 5. Orden de detención

1. **Daemon:** `Ctrl+C` en su terminal. Luego `Remove-Item Env:SCENARIO_FILE` o cierra la terminal.
2. **Dashboard:** `Ctrl+C`.
3. **API:** `Ctrl+C`.
4. **PostgreSQL:** déjalo en ejecución (servicio automático).

Al detener el Daemon, los dispositivos pasan a offline tras 90 s solo si la API sigue en ejecución. Si se detiene todo, la próxima vez que inicie la API abrirá esas alertas y se resolverán con el primer reporte.

## 6. Problemas frecuentes

| Qué ves | Causa probable | Solución |
|---|---|---|
| «Sin conexión con la API» desde el inicio | API detenida, o el dashboard abierto desde `127.0.0.1:3000` (CORS) | Inicia la API y usa `http://localhost:3000` |
| «La API exige una clave de lectura (HTTP 401)» | `DASHBOARD_API_KEY` configurada en la API | Déjala sin configurar en la demostración local |
| El Daemon termina con `SCENARIO_FILE: …` | Ruta incorrecta del escenario | Usa la ruta absoluta de `docs/escenario-demostracion.json` |
| Los dispositivos no aparecen online | El Daemon inició antes que la API o con otra clave | Reinicia el Daemon después de la API; revisa que no haya `HTTP 401` en su terminal |
| No aparece la anomalía | Aún no se completa la racha | Espera ~3 min desde el inicio del Daemon |
| Muchas alertas «Sin conexión» al iniciar | Barrido de arranque de la API después de una pausa | Se resuelven solas con el primer reporte |
| Un período de 31 días o más no muestra completitud | Límite de la API (31 días) | Elige un período más corto |
| `npm start` del dashboard muestra una versión antigua | Falta recompilar | `npm run build` y luego `npm start` |
| El puerto 3000 o 3001 está ocupado | Otra instancia en ejecución | Detenla; otro puerto exige cambiar `CORS_ORIGINS` de la API |
