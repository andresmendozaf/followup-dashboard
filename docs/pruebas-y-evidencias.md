# Pruebas y evidencias

Reúne los resultados que respaldan el estado del dashboard: etapas D1–D5 (cerradas el 2026-11-23) y EA3-D1 a EA3-D5 (2026-11-30 y 2026-12-01).

| Tipo | Significado |
|---|---|
| **Automatizada** | Se repite con un comando y está en el repositorio |
| **Real** | Se ejecutó con el Daemon, la API y PostgreSQL reales, en un navegador, observado con scripts temporales que no forman parte del proyecto |
| **Demostrativa** | Se ejecutó en un navegador sobre `/demostracion` (datos ficticios) o con una API simulada temporal |
| **Sintética** | Se ejecutó en un navegador contra una instancia efímera de la API definitiva en memoria (`STORAGE=memory`), aislada de PostgreSQL, con datos sintéticos enviados por `POST /api/v1/reports` (EA3-D2 y EA3-D3) |
| **Histórica** | Resultado de A3, con un solo equipo y sin alertas |

Las horas de los eventos están en UTC; la pantalla muestra hora de Chile (UTC−3).

## 1. Pruebas automatizadas

Última ejecución: 2026-12-01, al cierre de EA3-D5. Salida completa en [`ea3-d5-pruebas-y-compilacion.txt`](evidencias/ea3-d5-pruebas-y-compilacion.txt).

Evolución: 112 en D5, 151 en EA3-D1, 165 en EA3-D2, 174 en EA3-D3 y 186 en EA3-D4. EA3-D5 no agregó pruebas automatizadas; validó en el navegador (sección 2.5).

| Comando | Resultado |
|---|---|
| `npm test` | **186/186**, 0 omitidas: 112 de D1–D5, 39 de EA3-D1, 14 de EA3-D2, 9 de EA3-D3 y 12 de EA3-D4 |
| `npx tsc --noEmit` | Sin errores |
| `npm run lint` | Sin errores ni avisos |
| `npm run build` | Correcto: `/` estática; `/alertas`, `/demostracion`, `/dispositivos/[daemonId]` y `/salud` dinámicas |

| Archivo ([`tests/`](../tests)) | Pruebas | Qué cubre |
|---|---|---|
| `validarRespuestaServidores.test.mjs` | 8 | Contrato de `/servers`, valores extremos, datos inválidos y duplicados |
| `validarRespuestaAlertas.test.mjs` | 17 | Contrato de `/alerts`: enumeraciones, severidad por tipo, nulos, `status`/`resolvedAt`, fechas, UUID, activas duplicadas, filtros y ruta |
| `consultaApi.test.mjs` | 12 | Consulta HTTP común: errores 400/401/404/500/503, red, tiempo agotado (también durante el cuerpo), JSON inválido y cancelación |
| `cicloConsultas.test.mjs` | 9 | Temporizador: programación, sin superposición, limpieza, recuperación y visibilidad |
| `coordinadorConsultas.test.mjs` | 8 | Polling coordinado: 5 s y 30 s, sin superposición, entrega independiente, fallos parciales y cancelación |
| `estadoFuente.test.mjs` | 7 | Estado por fuente: conservación de datos válidos, desactualización, clasificación de fallos y reconexión |
| `tipoDispositivo.test.mjs` | 9 | Clasificación por sufijo, casos límite, conteos con 10 y 11 registros e inventario vacío |
| `alertas.test.mjs` | 5 | Etiquetas de tipos, severidades y estados; conteos de alertas activas |
| `integracionAlertas.test.mjs` | 16 | Alertas por dispositivo, resaltado de CPU, RAM y disco, alertas sin dispositivo, disponibilidad, filtros, inmutabilidad y revisión estática de **ausencia de umbrales locales** |
| `escenarios.test.mjs` | 10 | Los 17 escenarios de `/demostracion` cumplen los contratos reales y cubren los casos previstos |
| `utilidades.test.mjs` | 7 | Formato, tiempos, desfase de reloj y resumen |
| `entorno.test.mjs` | 4 | Intervalo y URL de la API |
| `validarRespuestaHistorico.test.mjs` (EA3-D1) | 15 | Histórico, estadísticas, completitud y salud: válidos, vacíos, nulos frente a ceros, retención, relaciones y malformados |
| `consultasHistorico.test.mjs` (EA3-D1) | 8 | Parámetros, fechas, límites (2880, 1000 intervalos, 31 días), cursores opacos y `daemonId` |
| `apiHistorico.test.mjs` (EA3-D1) | 9 | Servicios: primera y siguiente página, última página, 404 de dispositivo, 400 con motivos, 503, red, tiempo agotado, cancelación |
| `alertasEa3.test.mjs` (EA3-D1) | 5 | `nextCursor` obligatorio, solapamiento, `before` y compatibilidad de las consultas existentes |
| `d2Navegacion.test.mjs` (EA3-D2) | 7 | Rutas del detalle y del centro de alertas, `daemonId` inválidos o peligrosos, períodos (regla de 1000 intervalos, hora local), paginación por cursor y consultas fuera de orden |
| `d2Grafico.test.mjs` (EA3-D2) | 7 | Geometría de los gráficos: cortes en nulos, 0 como valor, centros, escalas, rutas SVG, punto más cercano y marcas de tiempo |
| `d4SaludCompletitud.test.mjs` (EA3-D4) | 12 | Diagnóstico de salud (503 frente a inaccesible, recuperación, registro), completitud (null ≠ 0, indeterminada, períodos truncados y abiertos, limitaciones, 31 días), consultas con concurrencia limitada y cancelación |
| `d3CentroAlertas.test.mjs` (EA3-D3) | 9 | Filtros individuales y combinados, detección (`from`/`to`), solapamiento (`activeFrom`/`activeTo`), validaciones, reinicio de paginación, cursor y filtros desde un enlace |

En EA3-D1, además, `consultaApi.test.mjs` sumó 2 pruebas (motivos del 400 y 404 por recurso). Los datos simulados de `validarRespuestaAlertas.test.mjs` y `consultaApi.test.mjs` incorporaron `nextCursor: null`, que el contrato definitivo exige, sin cambiar ninguna aserción. La validación HTTP real de EA3-D1 está en [ea3-d1-cierre.md](ea3-d1-cierre.md).

**Sin prueba automatizada:** `obtenerServidores`, `obtenerAlertas`, `usePanel`, `useConsultaBajoDemanda`, `useSalud` y los componentes React (incluidos los gráficos, el centro de alertas y la salud operativa). En EA3-D5 se evaluó agregar pruebas de componentes y se descartó: exigían Testing Library y jsdom (dependencias e infraestructura nuevas) para cubrir lo que ya se valida de forma reproducible en el navegador real, con los scripts de [`validacion-navegador/`](validacion-navegador/README.md). Usan el alias `@/` o necesitan un navegador. Su lógica está cubierta mediante `consultarApi`, el coordinador, `estadoFuente`, `consultaUnica` y las utilidades, y su comportamiento se validó en el navegador: con datos reales en D5 (sección 2) y con datos sintéticos en EA3-D2/D3 (sección 2.4).

## 2. Validación de integración real (D5)

**Fecha:** 2026-11-23, de 15:32 a 15:37 UTC.

**Entorno:**
- PostgreSQL 19.0, servicio `postgresql-x64-19`, esquema versión 2.
- API desde `dist/`, con el mismo comando que `start:prod`, sin `DASHBOARD_API_KEY` y con CORS para `http://localhost:3000`.
- Daemon real desde su código fuente con `tsx`.
- Dashboard con `npm run build` y `npm start` en `http://localhost:3000`.
- Microsoft Edge 158.0.4370.33 sin interfaz.

Ningún archivo `.env` se leyó ni se modificó. El Daemon usó `MONITOR_INTERVAL_MS=5000` y sus escenarios como **variables del proceso**, el mismo criterio de la decisión B5-D3 de la API.

**Cómo se comparó.** Un script temporal registró, mediante el protocolo DevTools, cada solicitud del dashboard y el **cuerpo exacto** que recibió el navegador. Otro script leyó el DOM y lo comparó campo por campo con el cuerpo del mismo `generatedAt`:
- identificadores y orden, tipo, estado y los tres valores de cada `role="meter"`;
- anomalías, cantidad de alertas e indicador de conectividad;
- cada fila de alertas activas y resueltas: tipo, dispositivo, severidad, detección, resolución, valor y umbral.

**Estado de la base** (`npm run db:check`, de solo lectura):

| | Antes | Después |
|---|---|---|
| `servers` | 11 | 11 (no se eliminó ni modificó ningún registro) |
| `reports` | 425 | 900 |
| `alerts` | 24 (11 activas `offline`) | 35 |
| Esquema | versión 2 | versión 2 |

### 2.1 Comprobaciones

| # | Comprobación | Resultado |
|---|---|---|
| 1 | La API recibe reportes de los 10 dispositivos | Aprobado: los 10 pasaron a online; el registro del Daemon revisado tras el arranque tenía 50 `HTTP 201` y ningún `WARN` ni `ERROR` |
| 2 | PostgreSQL conserva reportes y alertas | Aprobado: +475 reportes y +11 alertas, con el esquema intacto |
| 3 | `/servers` entrega los registros esperados | Aprobado: 11 registros, es decir, los 10 dispositivos y `followup-local-01` |
| 4 | `/alerts` entrega las alertas persistentes | Aprobado: activas y resueltas coherentes con cada escenario |
| 5 | El dashboard presenta los dispositivos | Aprobado: 2 computadores, 8 cámaras IP y 1 sin clasificar |
| 6 | Online/offline coincide con la API | Aprobado: 0 discrepancias en 6 comparaciones |
| 7 | CPU, RAM y disco coinciden con lo recibido | Aprobado: valores idénticos en las 33 métricas de cada comparación |
| 8 | Alertas activas en el panel y en el dispositivo | Aprobado: filas, «N alertas activas», «Anomalía» e indicador de conectividad coinciden |
| 9 | Alertas resueltas en el historial reciente | Aprobado: las 3 resoluciones del escenario D aparecen con su duración, valor y umbral |
| 10 | Filtros sin consultas adicionales | Aprobado: ver sección 2.3 |

**Resultado: 0 discrepancias** entre el DOM y los cuerpos recibidos en las 6 comparaciones (inicial, A–B, C, D, API detenida y API recuperada).

### 2.2 Escenarios

| Escenario | Qué se hizo | Resultado |
|---|---|---|
| **A. Operación normal** | Daemon real con los 10 dispositivos | 10 online, 2 computadores y 8 cámaras IP. Métricas y última comunicación actualizadas cada ~5 s. Las 10 alertas `offline` heredadas se resolvieron con el primer contacto y pasaron al historial |
| **B. Anomalías** | `SCENARIO_HIGH_CPU_DEVICES=…-cam-03` y `SCENARIO_HIGH_RAM_DEVICES=…-pc-02` | La API abrió `cpu_high` en cam-03 (85,7 %, umbral 85) y `memory_high` en pc-02 (90,5 %, umbral 85), ambas «Advertencia», detectadas a las 15:33:15. Se ven en el panel y como «Anomalía» en la métrica correspondiente. Otros valores altos sin alerta (por ejemplo, cam-05 con CPU 88,7 % y RAM 96,7 %) **no** se resaltaron: el dashboard no usa umbrales propios |
| **C. Desconexión** | Reinicio del Daemon con `SCENARIO_DISCONNECTED_DEVICES=…-cam-07` | La API marcó cam-07 offline y abrió su alerta `offline` («Crítica», detectada 15:35:01). El dashboard mostró 9 online, 2 offline y 4 alertas activas. **Divergencia real observada:** a las 15:35:06 `/servers` ya decía offline y la alerta aún no existía; apareció en la ronda de las 15:35:11. El dashboard mostró ambas fuentes tal como llegaron, sin recalcularlas |
| **D. Recuperación** | Reinicio del Daemon sin escenarios | cam-07 volvió a online. La alerta `offline` se resolvió a las 15:35:31 (duró 30 s) y `cpu_high` y `memory_high` a las 15:35:41 (3 muestras normales). Las tres aparecen en «Alertas resueltas · últimas 20» |
| **E. Fallos parciales** | API detenida entre 15:36:27 y 15:36:52 con el dashboard abierto | «Sin conexión con la API», «Inventario desactualizado» y «Alertas desactualizadas», con la hora de los últimos datos. Cifras de alertas marcadas «Desactualizado» e indicadores por dispositivo «(desactualizado)». Ningún dispositivo pasó a offline. Al reiniciar la API: «Conexión restablecida» sin pulsar «Reintentar» y 0 discrepancias |
| **E′. Fallo exclusivo de un endpoint** | No se puede provocar sin modificar la API | Cubierto por `/demostracion` (`fallo-alertas`, `fallo-servidores`, `alertas-desconocidas`), validado visualmente en D3 y D4, y por las pruebas automatizadas de `coordinadorConsultas`, `estadoFuente` e `integracionAlertas` |
| **F. Registro histórico** | Observación durante toda la sesión | `followup-local-01` siguió visible como «Sin clasificar», offline, con su alerta `offline` activa del 20-11-2026. No se modificó |

**Comportamiento de la API observado (no es un defecto del dashboard):** la caída de ~25 s superó 3 intervalos de 5 s. Al arrancar, el barrido de la API abrió 8 alertas `offline` transitorias, que se resolvieron 10,3 s después con el siguiente reporte. Es el comportamiento documentado B5-D2.

### 2.3 Filtros durante las actualizaciones reales

| Acción | Resultado |
|---|---|
| Tipo «Cámara IP» | 8 de 11 |
| + «Con alertas activas» | 1 de 11 (cam-03) |
| 12 s de polling con esos filtros | Se conservan; el inventario se actualizó con otros `generatedAt` |
| Computador + Online + Con alertas | 1 de 11 (pc-02) |
| Alertas: Resueltas + Rendimiento | «Mostrando 0 de 20 resueltas disponibles», correcto en ese momento |
| Restablecer | 11 de 11 |

En los 18,3 s de la prueba hubo 4 consultas de `/servers`, separadas por 5,009, 5,011 y 5,024 s: los clics no generaron consultas.

### 2.4 Validación sintética de EA3-D2 y EA3-D3 (2026-11-30)

No se usó la base real `followup` ni la API real. La API definitiva corrió desde su `dist/` en `127.0.0.1:3101` con `STORAGE=memory`, sin `.env` y con una clave aleatoria temporal. Antes de generar datos se verificó su aislamiento: registro «Almacenamiento en memoria», 0 conexiones al puerto 5432, API real detenida y 0 servidores iniciales. Los datos (7140 reportes de 6 h, más rachas de CPU para paginar alertas) se enviaron solo con `POST /api/v1/reports`. El dashboard se compiló temporalmente contra esa instancia y luego se recompiló con la configuración normal.

| Etapa | Comprobaciones | Resultado | Detalle |
|---|---|---|---|
| EA3-D2 | Detalle, estado actual, estadísticas (0 diferencias con la API), cortes en nulos, cruz de lectura, registros paginados, sin polling histórico, períodos, 404, desbordamiento en 3 resoluciones y 2 temas | **30/30** | [ea3-d2-cierre.md](ea3-d2-cierre.md) y [`ea3-d2-validacion-funcional.json`](evidencias/ea3-d2-validacion-funcional.json) |
| EA3-D3 | Filtros individuales y combinados, detección frente a solapamiento, cursor, reinicio de paginación, vacíos y errores, enlaces, panel anterior conservado, sin polling, desbordamiento en 3 resoluciones y 2 temas | **26/26** | [ea3-d3-cierre.md](ea3-d3-cierre.md) y [`ea3-d3-validacion-funcional.json`](evidencias/ea3-d3-validacion-funcional.json) |
| EA3-D4 | Salud operativa (ok, 503 simulado en el navegador, caída real), completitud de la flota y de un dispositivo idéntica a la API, nulos como «—», 31 días, máximo 4 consultas simultáneas, sin polling, resumen sin consultas nuevas, 3 resoluciones × 2 temas | **32/32** | [ea3-d4-cierre.md](ea3-d4-cierre.md) y [`ea3-d4-validacion-funcional.json`](evidencias/ea3-d4-validacion-funcional.json) |

### 2.5 Validación integral real de EA3-D5 (2026-12-01)

Daemon, API, PostgreSQL 19.0 y dashboard reales, con el escenario [escenario-demostracion.json](escenario-demostracion.json):
- anomalías por tendencia en cam-03 (CPU) y pc-02 (RAM);
- desconexión programada de cam-07 con reconexión automática;
- dos caídas reales de la API.

La base pasó de `servers=11, reports=3082, alerts=94` a `11 / 3446 / 97`: solo escrituras del funcionamiento normal. El esquema siguió en versión 2.

**Resultado: 58 comprobaciones vigentes, todas aprobadas.** El registro completo, [`ea3-d5-validacion-real.json`](evidencias/ea3-d5-validacion-real.json), contiene 86 entradas. 11 quedaron invalidadas por errores del script de prueba, nunca por un defecto del dashboard; cada una conserva su causa y la comprobación que la reemplazó. El detalle está en [ea3-d5-cierre.md](ea3-d5-cierre.md).

**Rendimiento:** las 13 referencias se fijaron antes de medir y todas se cumplen (ver [`ea3-d5-rendimiento.json`](evidencias/ea3-d5-rendimiento.json)):
- carga inicial: 178–187 ms;
- `/statistics` de 30 días: 9 ms;
- completitud de la flota de 30 días: 117–119 ms.

## 3. Polling en el navegador real

Registrado por DevTools durante toda la sesión real: 286 s y 125 solicitudes.

| Fuente | Solicitudes | Separación entre inicios | Duración máxima | Superpuestas |
|---|---|---|---|---|
| `GET /api/v1/servers` | 58 (53 correctas y 5 fallidas durante la caída) | 5,009 a 5,143 s (mediana 5,018) | 10 ms | 0 |
| `GET /api/v1/alerts?status=active&limit=500` | 58 (53 y 5) | 5,009 a 5,142 s | 134 ms | 0 |
| `GET /api/v1/alerts?status=resolved&limit=20` | 9 (9 correctas) | 30,106 a 30,147 s | 15 ms | 0 |

- 58 de 58 rondas con inventario y alertas activas juntas.
- **Ninguna ronda se inició antes de terminar la anterior.**
- Las resueltas no llegaron a fallar porque la caída (25 s) fue más corta que su ciclo de 30 s.
- **Con una API simulada** que demoraba 1,5 s las alertas activas (D3), las rondas pasaron a ~6,5 s. Así se confirmó que la ronda espera a la fuente más lenta.

## 4. Diseño adaptable y accesibilidad

### Real (D5)

| Verificación | Resultado |
|---|---|
| Desbordamiento horizontal a 320, 768, 1024 y 1280 px, medido con `scrollWidth` en un viewport de ancho exacto | Ninguno |
| Modo oscuro (1280 y 320 px) | Legible: indicadores, «Anomalía», severidades y filtros se distinguen |
| Teclado | Cada grupo de filtros es una parada de Tab (5 grupos) y las flechas cambian la opción. Foco visible en todos los controles |
| Árbol de accesibilidad (Chromium) | 15 radios y 5 grupos con nombre (la leyenda del filtro); 33 medidores con nombre, los anómalos como «CPU, anomalía según alerta activa de la API»; 3 tablas con descripción; 0 controles sin nombre |
| Estados sin depender del color | Online/offline, tipo, severidad, «Anomalía», «Desactualizado» y «Sin clasificar» tienen texto, y algunos además icono o borde punteado |

### Demostrativo (D2–D4)

- **D2:** inventario de 11 registros sin desbordamiento a 320, 768, 1024 y 1280 px.
- **D3:** tablas y tarjetas de alertas en los cuatro anchos, y fallos parciales a 320 y 1280 px.
- **D4:** filtros probados con clic y teclado. «Con alertas activas» se deshabilita cuando las alertas se desconocen. Indicadores desactualizados a 768 px y divergencias a 1280 y 320 px.

## 5. Defectos encontrados y corregidos

| Etapa | Defecto | Corrección | Comprobación |
|---|---|---|---|
| D2 | El `daemonId` se truncaba en las tarjetas y a 320 px ocultaba justo el sufijo `-cam-NN` | Salto de línea en vez de truncado | Captura a 320 px |
| D3 | Texto «Se muestran las 1 alertas resueltas» | Singular específico | Captura con 1 resuelta |
| D3 | Los datos demostrativos de resueltas nunca incluían `disk_high` | Rotación de tipos corregida | Prueba en `escenarios.test.mjs` |
| D4 | El borde punteado de «(desactualizado)» no se veía (`ring` es una sombra) | `border-dashed` | Captura a 768 px |
| D5 | **Ninguno.** La validación real no encontró discrepancias atribuibles al dashboard | — | Sección 2 |
| EA3-D2 | La primera columna (`th` de fila) de las tablas de registros y estadísticas quedaba centrada | `text-left` | Validación repetida, 30/30 |
| EA3-D4 | En la tabla de completitud, los identificadores se partían y los códigos de limitación recargaban cada fila | Identificadores sin corte y etiquetas breves en español (código en `title`) | Validación repetida, 32/32 |
| EA3-D5 | **Ninguno en el dashboard.** Los 11 fallos registrados fueron del script de prueba | — | Sección 2.5 |
| EA3-D3 | En modo oscuro, el icono nativo de los campos de fecha no se veía | `color-scheme: dark` en los campos (también en el selector de período de D2) | Captura 22 y validación repetida, 26/26 |

Hallazgos de etapas anteriores: [cierre de A3](a3-cierre.md) (C1–C4).

## 6. Capturas

**Reales (D5, 2026-11-23, build de producción, datos de la API):**

| Archivo | Muestra |
|---|---|
| [`10-d5-real-anomalias-1280px.png`](evidencias/10-d5-real-anomalias-1280px.png) | Escenarios A y B: resumen (11/10/1; 2/8/1; 3 alertas), alertas `cpu_high` y `memory_high` con valor y umbral, y el historial |
| [`11-d5-real-inventario-oscuro-1280px.png`](evidencias/11-d5-real-inventario-oscuro-1280px.png) | Inventario en modo oscuro con «Anomalía» en cam-03 (CPU) y pc-02 (RAM), y el histórico «Sin clasificar» |
| [`12-d5-real-desconexion-cam07-1280px.png`](evidencias/12-d5-real-desconexion-cam07-1280px.png) | Escenario C: 9 online, 2 offline y la alerta «Sin conexión» de cam-07 |
| [`13-d5-real-recuperacion-historial-1280px.png`](evidencias/13-d5-real-recuperacion-historial-1280px.png) | Escenario D: las tres alertas resueltas, con su duración |
| [`14-d5-real-api-detenida-1280px.png`](evidencias/14-d5-real-api-detenida-1280px.png) | Escenario E: API detenida, datos conservados y avisos de desactualización |
| [`15-d5-real-movil-320px.png`](evidencias/15-d5-real-movil-320px.png) | Vista móvil a 320 px con datos reales |

**Sintéticas (EA3-D2 y EA3-D3, 2026-11-30, instancia en memoria, escritorio):**

| Archivo | Muestra |
|---|---|
| [`16-ea3d2-detalle-claro-1366x768.png`](evidencias/16-ea3d2-detalle-claro-1366x768.png) | Detalle de un dispositivo en modo claro |
| [`17-ea3d2-graficos-oscuro-1920x1080.png`](evidencias/17-ea3d2-graficos-oscuro-1920x1080.png) | Gráficos en modo oscuro, con el hueco de cam-05 cortando la línea |
| [`18-ea3d2-cruz-de-lectura-1366x768.png`](evidencias/18-ea3d2-cruz-de-lectura-1366x768.png) | Cruz de lectura activada con el teclado |
| [`19-ea3d2-registros-paginados-1280x720.png`](evidencias/19-ea3d2-registros-paginados-1280x720.png) | Registros paginados por cursor |
| [`20-ea3d2-inventario-enlaces-1366x768.png`](evidencias/20-ea3d2-inventario-enlaces-1366x768.png) | Inventario con enlaces al detalle y navegación principal |
| [`21-ea3d3-centro-claro-1366x768.png`](evidencias/21-ea3d3-centro-claro-1366x768.png) | Centro de alertas en modo claro |
| [`22-ea3d3-centro-oscuro-1920x1080.png`](evidencias/22-ea3d3-centro-oscuro-1920x1080.png) | Centro de alertas en modo oscuro |
| [`23-ea3d3-solapamiento-1366x768.png`](evidencias/23-ea3d3-solapamiento-1366x768.png) | Filtro «Activas durante» (solapamiento) con tipo «Sin conexión» |
| [`24-ea3d3-pagina2-cursor-1366x768.png`](evidencias/24-ea3d3-pagina2-cursor-1366x768.png) | Página 2 obtenida con el cursor de la API; última página |

**Sintéticas (EA3-D4):** `25` a `30-ea3d4-*.png`. Muestran el resumen con accesos, la salud operativa, el 503 simulado, la completitud de la flota y de cam-05, y el detalle en oscuro. Ver [ea3-d4-cierre.md](ea3-d4-cierre.md#5-validación-http-con-datos-sintéticos-y-visual).

**Reales (EA3-D5, 2026-12-01, build de producción, componentes reales):**

| Archivos | Muestran |
|---|---|
| `32` a `35-d5-real-*` | Resumen con los 10 dispositivos, anomalías, desconexión de cam-07 y recuperación con las resueltas |
| `36`, `37`, `46`–`49-d5-real-*` | Detalle de cam-03: 24 h, 30 días, 7 días con puntos aislados, registros paginados (página 3), claro 1920 y oscuro 1366 |
| `38`, `45-d5-real-*` | Centro de alertas: solapamiento real y modo oscuro a 1280 |
| `39`, `40-d5-real-*` | Salud operativa y completitud de la flota y de un dispositivo (30 días) |
| `41`–`43-d5-real-*` | API detenida de verdad, «API inaccesible» y recuperación automática |
| `44-d5-real-*` | Resumen general en oscuro a 1920×1080 |

**Históricas (A3, un solo equipo, sin alertas):** `01` a `09` en [`evidencias/`](evidencias). Las de `/demostracion` (`06` a `09`) muestran datos ficticios. Su detalle está en el [cierre de A3](a3-cierre.md).

## 7. Lo que no se verificó

- **Lector de pantalla real.** NVDA y JAWS no están instalados. El Narrador de Windows existe, pero es interactivo y no pudo usarse con el navegador sin interfaz. Se revisó el árbol de accesibilidad (sección 4).
- **Dispositivo móvil físico.** Se usó emulación de ancho exacto.
- **Navegadores distintos de Edge.** La consulta usa `AbortSignal.any`, que requiere un navegador moderno.
- **Operación prolongada con el intervalo predeterminado de 30 s.** La validación real usó 5 s (B5-D3); las reglas son las mismas, escaladas.
- **Fallo exclusivo de un endpoint con la API real.** Provocarlo exigiría modificar la API (ver escenario E′).
- **`DASHBOARD_API_KEY` configurada.** El dashboard mostraría el 401 con su explicación, que está probado en `consultaApi.test.mjs`, pero no puede consultar con clave desde el navegador. Requeriría una integración en el servidor de Next.js, fuera del alcance.
- **Instalación limpia** (`npm ci`) en otro equipo.
- **Pantallas EA3 en móvil.** Fuera del alcance: solo escritorio.
- **Períodos de 7 y 30 días con historial completo.** En EA3-D5 se validaron con datos reales **parciales**:
  - los dispositivos existen desde el 23-11 y reportaron en sesiones discontinuas;
  - 30 días de cam-03 tienen 4 intervalos de 6 h con muestras de 121, y 7 días, 2 de 169;
  - no se generaron reportes antiguos, porque la API los rechaza con más de 24 h.

  Se comprobó la representación de los datos parciales, los intervalos vacíos, la retención y la completitud, no un historial continuo de 30 días.
- **503 real de `/health`.** Exigiría detener PostgreSQL, que no se autorizó. Se validó con una respuesta simulada en el navegador y con pruebas unitarias.

## 8. Historial: A3

En A3 (2026-11-03 y 2026-11-04) se validó el flujo extremo a extremo con un equipo, en desarrollo y en producción, con 10 escenarios E2E y 28 pruebas automatizadas. El detalle está en el [cierre de A3](a3-cierre.md), un documento histórico cuyas exclusiones de alcance (alertas, cámaras, varios equipos) ya no están vigentes.
