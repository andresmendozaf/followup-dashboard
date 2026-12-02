# EA3-D1: contratos de la API definitiva para el Dashboard

Matriz contractual de `followup-api` al cierre de B1–B5 y EA3-A1–A5 (2026-11-30), auditada en **solo lectura** para el Dashboard. Sirve de referencia para EA3-D2, D3 y D4 sin repetir la auditoría.

**Fuentes, por orden de prioridad:**
1. Código vigente del árbol de trabajo de `followup-api` (rama `dev`, HEAD `b0533f2`, con los cambios de EA3 sin confirmar).
2. OpenAPI generado en ejecución (`/api/docs-json`).
3. README y `docs/ea3-*.md`.

No se modificó la API.

## 1. Convenciones comunes

| Tema | Regla del contrato | Dónde se implementa en el Dashboard |
|---|---|---|
| Prefijo | Todas las rutas bajo `/api/v1` | Servicios en `src/servicios/` |
| Acceso de lectura | Público si la API **no** tiene `DASHBOARD_API_KEY`; con ella, `Authorization: Bearer` y `401`. `GET /health` es **siempre** público | Consulta desde el navegador, sin clave. `401` → mensaje explicativo (`consultaApi.ts`) |
| CORS | Solo `GET`, sin encabezados extra, orígenes de `CORS_ORIGINS` (por defecto `http://localhost:3000`) | Sin cambios |
| Fechas de entrada | ISO 8601 UTC estricto con `Z` y hasta 3 decimales | `esFechaIsoUtc` |
| Fechas de salida | ISO con `Z` y 3 decimales | Validadores |
| Rangos por dispositivo | Semiabiertos `[from, to)` sobre `resources.timestamp`. `from ≥ to` → `400`. Sin `to`: el reloj de la API; sin `from`: `to − 24 h` | `consultasHistorico.ts` omite los ausentes |
| Parámetros | Desconocido o repetido → `400` (`forbidNonWhitelisted`) | Solo se envían parámetros del contrato, una vez cada uno |
| Errores | `{ statusCode, error, message: string[] }` en 400/401/404/503; `{ statusCode, message }` en 500 | `consultarApi`: en `400`, `detalles` con hasta 5 motivos |
| Cursores | Opacos, base64url, exclusivos y deterministas, de hasta 512 caracteres. No firmados ni cifrados; no son credenciales ni instantáneas | Se propagan tal cual (`filtrosPaginaSiguiente*`). Nunca se decodifican |

## 2. Matriz por endpoint

### 2.1 `GET /api/v1/servers` (A1, sin cambios en EA3)

| Aspecto | Contrato |
|---|---|
| Parámetros | Ninguno |
| Respuesta | `{ generatedAt, offlineAfterMissedIntervals, servers[] }`. Cada servidor: `daemonId`, `status` (`online`/`offline`), `firstSeenAt`, `lastContactAt`, `intervalMs`, `offlineAt`, `latestReport { sentAt, receivedAt, clockSkewMs, resources { cpu/memory/diskUsagePercent, timestamp } }` |
| Nulos | Ninguno. Lista vacía si nadie reportó |
| Errores | 200, 401*, 503, 500 |
| Integración | **Integrado desde A3**: `obtenerServidores`, `validarRespuestaServidores` y polling cada 5 s. EA3 no lo cambió (verificado por código, OpenAPI y HTTP real) |
| D1 | Ningún cambio |
| Uso posterior | Inventario (existente) y selector de dispositivo de las vistas históricas |

### 2.2 `GET /api/v1/alerts` (B4, ampliado en EA3-A3 y EA3-A4)

| Aspecto | Contrato |
|---|---|
| Parámetros | `status` (`active`/`resolved`), `daemonId`, `kind` (`cpu_high`/`memory_high`/`disk_high`/`offline`), `severity` (`warning`/`critical`), `from`/`to` (inclusivos sobre `detectedAt`), **`activeFrom`/`activeTo`** (solapamiento semiabierto; cada uno opcional), `limit` (1–500, por defecto 100) y **`before`** (cursor) |
| Restricciones | `from > to` → 400. `activeFrom ≥ activeTo` → 400. El cursor exige **los mismos** filtros (status, daemonId, kind, severity, from, to, activeFrom, activeTo); solo `limit` puede cambiar. Si no, 400 «before corresponde a otra consulta…» |
| Respuesta | `{ generatedAt, alerts[], nextCursor }`. Orden `detectedAt` desc. e `id` desc. Alerta: `id` (UUID), `daemonId`, `kind`, `severity` (fija por tipo), `status`, `detectedAt`, `resolvedAt`, `observedValue`, `threshold` |
| Nulos | `nextCursor`: **siempre presente**; `null` si no hay más (también con lista vacía). `resolvedAt` null solo si está activa. `observedValue`/`threshold` null solo en `offline` |
| Semántica del solapamiento | Activa en algún momento de `[activeFrom, activeTo)`: `resolvedAt > activeFrom` (o aún activa) y `detectedAt < activeTo`. Una alerta de duración cero cuenta si `activeFrom ≤ detectedAt < activeTo`. **La calcula la API**: el Dashboard no filtra localmente por solapamiento |
| Errores | 200, 400, 401*, 503, 500 |
| Integración previa | Integrado en D1–D4 (activas cada 5 s y últimas 20 resueltas cada 30 s), sin `nextCursor`, `before` ni solapamiento |
| D1 | Tipos (`nextCursor`, `activeFrom`, `activeTo`, `before`). El validador **exige** `nextCursor`. Filtros validados (período no vacío y cursor de 1 a 512 caracteres). `filtrosPaginaSiguienteAlertas` y `hayMasAlertas` (criterio exacto). `posiblementeIncompleta` ahora sale de `nextCursor` |
| Uso posterior | Centro avanzado de alertas: paginación, filtros avanzados y solapamiento temporal |

### 2.3 `GET /api/v1/servers/{daemonId}/reports` (EA3-A2)

| Aspecto | Contrato |
|---|---|
| Parámetros | `daemonId` (ruta, `^[A-Za-z0-9._-]{1,64}$`), `from`, `to`, `limit` (1–2880, por defecto 100), `before` |
| Restricciones | Con cursor, el rango es el de la primera consulta; `from`/`to`, si se reenvían, deben coincidir. Si no, 400 |
| Respuesta | `{ daemonId, from, to, availability, reports[], nextCursor }`. `reports`: forma de `latestReport`, del más reciente al más antiguo, con `from ≤ timestamp < to` |
| Nulos | `nextCursor` null en la última página. `reports: []` si no hay muestras (200, no es error). `availability`: ver 2.7 |
| Errores | 200, 400, 401*, **404** (el dispositivo nunca reportó), 503, 500 |
| Integración previa | Ninguna |
| D1 | `RespuestaHistorialReportes`, `validarRespuestaHistorialReportes` (forma, rango, orden y cursor), `construirRutaHistorialReportes`, `filtrosPaginaSiguienteHistorial` y `obtenerHistorialReportes` (404 → `no-encontrado`) |
| Uso posterior | Vista individual del dispositivo e histórico de métricas |

### 2.4 `GET /api/v1/servers/{daemonId}/statistics` (EA3-A2)

| Aspecto | Contrato |
|---|---|
| Parámetros | `daemonId`, `from`, `to`, `bucket` (`1m`, `5m`, `15m`, `1h`, `6h`, `1d`; por defecto `15m`) |
| Restricciones | Intervalos alineados en UTC desde la época Unix. Como máximo **1000 intervalos**, contando los parciales: `ceil(to/b) − floor(from/b)`. Se comprueba antes del 404 |
| Respuesta | `{ daemonId, from, to, bucket, availability, buckets[] }`. Serie **densa y contigua**; cada intervalo: `from`, `to`, `partial`, `count`, `cpu`/`memory`/`disk { avg, min, max }` (2 decimales, promedio simple) |
| Nulos | `count: 0` ⇒ `avg`/`min`/`max` **null** (ausencia). Un `0` en una métrica es una medición válida |
| Errores | 200, 400 (incluido el exceso de intervalos, con la cantidad), 401*, 404, 503, 500 |
| Integración previa | Ninguna |
| D1 | Tipos, `validarRespuestaEstadisticas` (contigüidad, null ⇔ count 0, `min ≤ avg ≤ max`, enumerado), `construirRutaEstadisticas` (valida bucket y 1000 intervalos si hay ambos extremos), `contarIntervalos` (coincidencia comprobada contra la API) y `obtenerEstadisticas`. **No se recalcula** ninguna estadística |
| Uso posterior | Gráficos históricos |

### 2.5 `GET /api/v1/servers/{daemonId}/completeness` (EA3-A4)

| Aspecto | Contrato |
|---|---|
| Parámetros | `daemonId`, `from`, `to` (por defecto, las últimas 24 h) |
| Restricciones | Como máximo **31 días** (`to − from ≤ 31 d`) y 100 000 muestras (depende de los datos: solo la API puede comprobarlo) |
| Respuesta | `daemonId`, `from`, `to`, `evaluated { from, to } \| null`, `evaluation` (`full`/`partial`/`indeterminate`), `availableSamples` (**medición**), `expectedSamples`, `coveredSamples`, `additionalSamples`, `missingSamples` (**inferencias**), `completenessPct`, `declaredIntervalsMs[]` (asc.), `estimated`, `limitations[]`, `gaps[]` (≤ 100, más reciente primero), `gapCount`, `gapsTruncated`, `availability` |
| Nulos | Evaluación imposible: `evaluated: null`, `indeterminate` y los cuatro conteos inferidos y `completenessPct` en **null** (nunca 0 %). Sin muestras esperadas (`no-expected-samples`): `expectedSamples: 0` y `completenessPct: null` |
| Limitaciones (enumeración) | `history-starts-within-range`, `no-history-for-range`, `range-extends-into-future`, `interval-changed`, `no-expected-samples`, `history-since-process-start` |
| Semántica | Lo descartado por la retención **nunca** cuenta como faltante. Un período sin reportes (`gap`) **no** es una desconexión confirmada. `estimated`/`intervalChanged`: faltantes estimados |
| Errores | 200 (también `partial`/`indeterminate`), 400, 401*, 404, 503, 500 |
| Integración previa | Ninguna |
| D1 | Tipos, `validarRespuestaCompletitud` y `construirRutaCompletitud` (31 días). El validador comprueba la coherencia de nulos, `expected = covered + missing`, el porcentaje solo con esperadas, enumeraciones, orden y `gapsTruncated ⇔ gapCount > gaps.length`. `obtenerCompletitud`. **No se recalcula** la completitud |
| Uso posterior | Indicadores de completitud y períodos sin reportes |

### 2.6 `GET /api/v1/health` (EA3-A5)

| Aspecto | Contrato |
|---|---|
| Parámetros | Ninguno (los enviados se ignoran) |
| Respuesta | 200 `{ "status": "ok" }`; 503 con el cuerpo de error habitual |
| Acceso | Siempre público, también con `DASHBOARD_API_KEY` |
| Integración previa | Ninguna |
| D1 | `RespuestaSalud`, `validarRespuestaSalud` y `obtenerSalud` (503 → `almacenamiento-no-disponible`) |
| Uso posterior | Panel de salud operativa |

### 2.7 `availability` (común a 2.3, 2.4 y 2.5)

| Campo | Significado |
|---|---|
| `firstSeenAt` | Primer reporte aceptado (no se purga) |
| `oldestAvailableAt` / `newestAvailableAt` | Muestras extremas conservadas; **ambas** null si no hay ninguna |
| `rangeRetention` | `retained` (from ≥ oldest: nada descartado), `partially-retained` (from < oldest < to: antes pudo haber purga **o** falta de monitoreo, indistinguible) o `not-retained` (to ≤ oldest, o sin muestras) |

El validador comprueba la forma, el enumerado y que sin muestras conservadas el valor sea `not-retained`. **No recalcula** `rangeRetention`. Y no hay que inferir pérdidas de monitoreo de un rango `partially-retained` o `not-retained`.

### 2.8 Fuera del alcance del Dashboard

`POST /api/v1/reports` (exclusivo del Daemon, con `DAEMON_API_KEY`), `/api/docs` y `/api/docs-json`.

\* `401` solo si la API tiene `DASHBOARD_API_KEY` configurada. El OpenAPI lo declara de forma dinámica: sin clave no aparece.

## 3. Discrepancias y observaciones

| # | Observación | Comportamiento efectivo adoptado |
|---|---|---|
| 1 | Los cambios de B5 y EA3 están **sin confirmar** en el árbol de trabajo de `followup-api` (HEAD `b0533f2`). `docs/ea3-cierre.md` §6 propone su integración | Se auditó el árbol de trabajo, que es lo que ejecuta `dist/` (compilado después del último cambio de `src/`) |
| 2 | El README de la API aún dice «EA3-A5 (en revisión)»; `ea3-cierre.md` la da por entregada | Sin efecto en el contrato |
| 3 | El ejemplo del README de `/statistics` omite `availability` (lo declara); el DTO y el OpenAPI lo exigen | Se exige `availability` |
| 4 | El OpenAPI sin `DASHBOARD_API_KEY` no lista `401` ni `security` | Coherente con su diseño dinámico (B4) |
| 5 | `/health` ignora los parámetros; los demás endpoints responden 400 ante uno desconocido | El Dashboard no envía parámetros a `/health` |
| 6 | El patrón de `daemonId` admite `.` y `..`, que el navegador resolvería como segmentos de ruta | El Dashboard los rechaza antes de consultar |
| 7 | `nextCursor` de `/alerts` es aditivo (DEC-13), pero el contrato lo declara siempre presente | El validador lo exige; un servidor anterior a EA3-A3 sería incompatible |

No se encontraron discrepancias entre el código, el OpenAPI en ejecución y el comportamiento HTTP real en tipos, nulos, enumeraciones, límites ni códigos (ver `ea3-d1-cierre.md` §6).

## 4. API del Dashboard disponible para D2–D4

| Módulo | Exporta |
|---|---|
| `src/tipos/historico.ts` | `RespuestaHistorialReportes`, `RespuestaEstadisticas`, `RespuestaCompletitud`, `DisponibilidadHistorial`, `IntervaloEstadistico`, `EstadisticaMetrica`, `PeriodoSinReportes`, enumeraciones y `Filtros*` |
| `src/tipos/salud.ts` | `RespuestaSalud` |
| `src/tipos/alertas.ts` | `RespuestaAlertas.nextCursor` y `FiltrosAlertas.activeFrom/activeTo/before` |
| `src/servicios/apiHistorico.ts` | `obtenerHistorialReportes`, `obtenerEstadisticas`, `obtenerCompletitud` y `obtenerSalud` (resultado tipado; nunca lanzan; cancelables con `AbortSignal`) |
| `src/servicios/consultasHistorico.ts` | `construirRuta*`, `contarIntervalos`, `filtrosPaginaSiguienteHistorial` y límites del contrato |
| `src/servicios/validarRespuestaHistorico.ts` | `validarRespuesta{HistorialReportes,Estadisticas,Completitud,Salud}` y enumeraciones |
| `src/servicios/validarRespuestaAlertas.ts` | `filtrosPaginaSiguienteAlertas`, `hayMasAlertas`, `esCursorRespuesta`, `esCursorEnviable` y `LONGITUD_MAXIMA_CURSOR` |
| `src/servicios/consultaApi.ts` | Fallo `no-encontrado` (opción `recursoNoEncontrado`) y `detalles` en los 400 |

**Ninguna pantalla ejecuta estos servicios todavía:** no hay polling histórico. El polling coordinado existente (inventario, activas y resueltas) no cambió.
