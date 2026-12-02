# Arquitectura y funcionamiento

Explica cómo llegan los datos desde el Daemon hasta la pantalla y por qué el dashboard se comporta como lo hace. Para instalarlo y ejecutarlo, ver el [README](../README.md) y la [guía de ejecución](guia-ejecucion-y-demostracion.md).

## 1. Componentes

| Componente | Tecnología | Responsabilidad |
|---|---|---|
| `followup-daemon` | Node.js + TypeScript | Simula **10 dispositivos** (2 computadores `-pc-NN` y 8 cámaras IP `-cam-NN`). Genera métricas **simuladas** y las envía a la API cada 30 s |
| `followup-api` | NestJS + TypeScript | Valida y guarda los reportes, **calcula el estado online/offline** y **abre y resuelve las alertas**: anomalías de CPU, RAM y disco por rachas de muestras, y pérdida de conectividad |
| PostgreSQL | PostgreSQL 19.0, esquema versión 2 | Conserva dispositivos (`servers`), reportes (`reports`) y alertas (`alerts`). Solo la API accede a la base |
| `followup-dashboard` | Next.js + React + TypeScript | Consulta la API y presenta inventario, alertas, detalle histórico por dispositivo y centro de alertas. No guarda nada |

Los tres proyectos son independientes y se comunican solo por HTTP. La base conserva además el registro histórico `followup-local-01`, de etapas anteriores. Ya no reporta y el dashboard lo muestra como «Sin clasificar».

## 2. Flujo de datos

```mermaid
flowchart LR
    D["followup-daemon<br/>10 dispositivos simulados"] -->|"POST /api/v1/reports<br/>Bearer, cada 30 s"| A["followup-api<br/>:3001"]
    A <-->|"Persistencia, consultas<br/>y barrido de alertas"| P[("PostgreSQL 19<br/>servers, reports y alerts")]
    N["Servidor Next.js<br/>:3000"] -->|"Entrega la página"| B["Navegador"]
    B -->|"GET /api/v1/servers y<br/>GET /api/v1/alerts (activas) cada 5 s;<br/>GET /api/v1/alerts (resueltas) cada 30 s"| A
    B -.->|"Solo al pedirlo (EA3-D2/D3):<br/>statistics, reports y<br/>alerts con filtros"| A
```

El punto que suele confundir: **el servidor de Next.js no consulta la API**. Solo entrega la página. La consulta la hace el navegador, por eso la URL de la API es pública y por eso importa desde qué origen se abre el dashboard: la API autoriza `http://localhost:3000`.

`GET /api/v1/servers` y `GET /api/v1/alerts` son públicos mientras la API **no** tenga configurada `DASHBOARD_API_KEY`, que es la configuración de la demostración local. `POST /api/v1/reports` exige la clave del Daemon, pero el dashboard nunca lo usa.

**Si se configura `DASHBOARD_API_KEY`**, ambos endpoints responden 401 sin `Authorization: Bearer`. El navegador no puede enviarla: el CORS de la API no autoriza ese encabezado, y la clave quedaría expuesta en una variable `NEXT_PUBLIC_*`. Haría falta una integración en el servidor de Next.js (por ejemplo, un Route Handler) que consulte la API con la clave. El dashboard muestra ese 401 con un mensaje que lo explica.

## 3. Contrato consumido

Los tipos están en [`src/tipos/`](../src/tipos/): los nombres de los tipos van en español y los campos conservan el nombre que les da la API.

### 3.1 `GET /api/v1/servers`

Tipos en [`servidores.ts`](../src/tipos/servidores.ts). Su forma no cambió con las etapas B1–B5 de la API (verificado en D0.1). No informa el tipo de equipo (computador o cámara IP): el dashboard lo deduce, solo para mostrarlo, del sufijo del `daemonId` (`-pc-NN`, `-cam-NN`; el resto, «Sin clasificar») en [`tipoDispositivo.ts`](../src/utilidades/tipoDispositivo.ts).

| Campo | Uso en pantalla |
|---|---|
| `generatedAt` | Referencia de los tiempos relativos («hace 12 s») |
| `offlineAfterMissedIntervals` | Texto explicativo del umbral |
| `servers[].daemonId` | Identificador del equipo |
| `servers[].status` | Insignia y contadores |
| `servers[].firstSeenAt` | «Registrado» |
| `servers[].lastContactAt` | Última comunicación |
| `servers[].intervalMs` | Intervalo de reporte |
| `servers[].offlineAt` | «Offline en X si no reporta» |
| `servers[].latestReport.clockSkewMs` | Aviso informativo si supera 5 minutos |
| `servers[].latestReport.resources` | CPU, RAM y disco |

### 3.2 `GET /api/v1/alerts`

Tipos en [`alertas.ts`](../src/tipos/alertas.ts). Respuesta: `{ generatedAt, alerts[] }`, de la detección más reciente a la más antigua.

| Campo | Valores | Relación validada |
|---|---|---|
| `id` | UUID | Único en la respuesta |
| `daemonId` | `^[A-Za-z0-9._-]{1,64}$` | |
| `kind` | `cpu_high`, `memory_high`, `disk_high` (anomalías) y `offline` (conectividad) | Como máximo una activa por equipo y tipo |
| `severity` | `warning` o `critical` | `warning` en anomalías, `critical` en `offline` |
| `status` | `active` o `resolved` | |
| `detectedAt` | ISO UTC con `Z` | |
| `resolvedAt` | ISO UTC o `null` | `null` si está activa; fecha no anterior a `detectedAt` si está resuelta |
| `observedValue`, `threshold` | 0–100 o `null` | Números en anomalías; ambos `null` en `offline` |

**Filtros:** `status`, `daemonId`, `kind`, `severity`, `from` y `to` (inclusivos sobre `detectedAt`) y `limit` (de 1 a 500). Se validan antes de consultar. El dashboard siempre envía `limit`, y la consulta inicial es `?status=active&limit=500`. La API no tiene cursor: si la respuesta trae `limit` alertas, puede haber más antiguas, y el servicio lo indica con `posiblementeIncompleta`.

Las alertas las abre y resuelve la API. **El dashboard no calcula umbrales ni anomalías**; el umbral aplicado viaja en cada alerta.

**Desde EA3-A3/A4** (integrado en la capa de datos en EA3-D1):
- La respuesta incluye siempre `nextCursor`, obligatorio en el validador. El dashboard lo usa como criterio exacto de «hay más».
- Los filtros admiten `activeFrom`/`activeTo` (solapamiento, que calcula la API) y `before` (cursor opaco con los mismos filtros).

### 3.3 Contratos de EA3 (capa de datos de EA3-D1)

`GET /api/v1/servers/{daemonId}/reports`, `…/statistics` y `…/completeness`, y `GET /api/v1/health`. Tienen tipos ([`historico.ts`](../src/tipos/historico.ts), [`salud.ts`](../src/tipos/salud.ts)), validadores ([`validarRespuestaHistorico.ts`](../src/servicios/validarRespuestaHistorico.ts)), construcción de consultas ([`consultasHistorico.ts`](../src/servicios/consultasHistorico.ts)) y servicios ([`apiHistorico.ts`](../src/servicios/apiHistorico.ts)).

| Endpoint | Pantalla que lo usa |
|---|---|
| `…/statistics` y `…/reports` | Detalle del dispositivo (EA3-D2) |
| `/alerts` con filtros, solapamiento y cursor | Centro de alertas (EA3-D3) |
| `…/completeness` | Salud operativa (toda la flota o un dispositivo) y detalle del dispositivo (EA3-D4) |
| `/health` | Salud operativa (EA3-D4) |

- Un 404 de un dispositivo se informa como fallo `no-encontrado`.
- Los 400 conservan los motivos de la API en `detalles`.
- El significado de cada campo, los nulos (0 frente a null), la retención y la completitud están en la [matriz contractual](ea3-d1-contratos-api.md).
- El dashboard **no recalcula** estadísticas, completitud, retención ni solapamientos.

**Convención de importación.** Los módulos de EA3-D1 que dependen de otros en tiempo de ejecución los importan con la extensión `.ts` (`allowImportingTsExtensions`). Así las pruebas con `node:test` pueden cargarlos sin el alias `@/`. Los módulos anteriores no cambiaron.

## 4. Organización del frontend

```text
app/page.tsx (servidor)
  └─ PanelEnVivo ("use client")
       ├─ usePanel ─ cicloConsultas ─ consulta coordinada ─┬─ obtenerServidores ─ validarRespuestaServidores
       │            (estado por fuente: estadoFuente)       ├─ obtenerAlertas (activas)  ─ validarRespuestaAlertas
       │                                                    └─ obtenerAlertas (resueltas) ─ validarRespuestaAlertas
       └─ PanelGlobal (recibe props) ─ resumen, alertas (SeccionAlertas), inventario e indicador

app/dispositivos/[daemonId]/page.tsx (servidor: valida el id y calcula el período inicial)
  └─ DetalleDispositivo ("use client")
       ├─ usePanel({ incluirResueltas: false }) ─ estado actual en vivo (TarjetaServidor, TablaAlertas)
       └─ SeccionHistorica ─ SelectorPeriodo
            ├─ useConsultaBajoDemanda ─ obtenerEstadisticas ─ GraficoMetrica ×3, TablaEstadisticas
            └─ HistorialReportes ─ useConsultaBajoDemanda ─ obtenerHistorialReportes (cursor)

app/alertas/page.tsx (servidor: lee los filtros del enlace)
  └─ CentroAlertas ("use client") ─ useConsultaBajoDemanda ─ obtenerAlertas (filtros + cursor)

app/salud/page.tsx (servidor, por solicitud con connection(): período inicial)
  ├─ EstadoSaludApi ("use client") ─ useSalud ─ cicloConsultas (30 s) ─ obtenerSalud
  └─ CompletitudFlota ("use client") ─ useConsultaBajoDemanda
       ├─ obtenerServidores (una vez: lista y conectividad actual)
       └─ consultarConLimite (4 a la vez) ─ obtenerCompletitud × dispositivo
          o CompletitudDispositivo (uno) ─ DetalleCompletitud

app/demostracion/page.tsx (servidor)
  └─ escenarios ficticios ─ PanelGlobal (el mismo componente, sin consultas)
```

`app/layout.tsx` agrega `NavegacionPrincipal` a todas las páginas.

| Pieza | Responsabilidad |
|---|---|
| [`PanelEnVivo`](../src/componentes/panel/PanelEnVivo.tsx) | Único componente cliente del panel: conecta el hook con la interfaz |
| [`PanelGlobal`](../src/componentes/panel/PanelGlobal.tsx) | Decide qué mostrar según sus props. No hace consultas ni usa temporizadores |
| [`usePanel`](../src/hooks/usePanel.ts) | Crea el ciclo y la consulta coordinada al montar, guarda el estado de cada fuente y lo entrega a la interfaz |
| [`cicloConsultas`](../src/hooks/cicloConsultas.ts) | Único temporizador. No depende de React, por eso se puede probar con temporizadores simulados |
| [`coordinadorConsultas`](../src/hooks/coordinadorConsultas.ts) | En cada ciclo decide qué fuentes corresponden según su periodicidad, las consulta en paralelo y entrega cada resultado al llegar |
| [`estadoFuente`](../src/hooks/estadoFuente.ts) | Estado de una fuente: última respuesta válida, fallo actual, reconexión y estado de conexión |
| [`componentes/alertas/`](../src/componentes/alertas/) | Resumen de alertas activas y sección «Alertas» (activas y últimas 20 resueltas) |
| [`consultarApi`](../src/servicios/consultaApi.ts) | Consulta HTTP común: tiempo máximo, cancelación, clasificación de fallos y validación. Nunca lanza excepciones: devuelve datos o el motivo del fallo |
| [`obtenerServidores`](../src/servicios/apiServidores.ts) | `GET /api/v1/servers` mediante `consultarApi` |
| [`obtenerAlertas`](../src/servicios/apiAlertas.ts) | `GET /api/v1/alerts` mediante `consultarApi`, con filtros validados |
| [`apiHistorico`](../src/servicios/apiHistorico.ts) | Histórico, estadísticas, completitud y salud (EA3-D1), mediante `consultarApi` |
| [`consultaUnica`](../src/hooks/consultaUnica.ts) y [`useConsultaBajoDemanda`](../src/hooks/useConsultaBajoDemanda.ts) | Consultas que se hacen solo al pedirlas: gana la última, las anteriores se cancelan y sus respuestas tardías se descartan. Sin temporizador |
| [`componentes/dispositivo/`](../src/componentes/dispositivo/) | Detalle: período, gráficos SVG, tabla de estadísticas, aviso de disponibilidad y registros paginados |
| [`CentroAlertas`](../src/componentes/alertas/CentroAlertas.tsx) | Formulario de filtros, resultados y paginación del centro de alertas |
| [`useSalud`](../src/hooks/useSalud.ts) y [`salud`](../src/utilidades/salud.ts) | Comprobación periódica de `/health` (solo en Salud operativa) y diagnóstico: operativa, problema informado (503), respuesta inesperada o inaccesible |
| [`componentes/completitud/`](../src/componentes/completitud/) y [`completitud`](../src/utilidades/completitud.ts) | Completitud de la flota y de un dispositivo, textos de evaluación y limitaciones, y consultas con concurrencia limitada |
| [`AccesosAreas`](../src/componentes/panel/AccesosAreas.tsx) | Accesos del resumen a las demás áreas; solo enlaces, sin consultas |
| [`rutas`](../src/utilidades/rutas.ts), [`periodos`](../src/utilidades/periodos.ts), [`paginacionCursor`](../src/utilidades/paginacionCursor.ts), [`serieGrafico`](../src/utilidades/serieGrafico.ts), [`filtrosCentroAlertas`](../src/utilidades/filtrosCentroAlertas.ts) | Lógica pura de EA3-D2/D3, cubierta por pruebas |
| [`validarRespuestaServidores`](../src/servicios/validarRespuestaServidores.ts) | Comprueba en ejecución que la respuesta cumple el contrato |
| [`validarRespuestaAlertas`](../src/servicios/validarRespuestaAlertas.ts) | Igual para las alertas, incluidas las relaciones entre campos; además valida los filtros y construye la ruta |
| [`entorno`](../src/configuracion/entorno.ts) | Valida las variables de entorno |

## 5. Funcionamiento interno

### 5.1 Consulta y validación

`obtenerServidores` y `obtenerAlertas` usan la misma consulta común (`consultarApi`): `fetch` nativo, sin caché y con un tiempo máximo de 10 s. Después validan la respuesta, porque TypeScript solo revisa los tipos al compilar y lo que llega por la red podría ser cualquier cosa.

**Validación de `/servers`.** Rechaza la respuesta completa si encuentra:
- un campo obligatorio ausente o una fecha inválida;
- un `status` distinto de `online` u `offline`;
- una métrica que no sea un número entre 0 y 100;
- un `daemonId` repetido.

**Validación de `/alerts`.** Además de los campos y las enumeraciones, comprueba las relaciones del contrato:
- la severidad corresponde al tipo;
- `observedValue` y `threshold` son `null` en las alertas `offline` y porcentajes en las anomalías;
- `resolvedAt` es coherente con `status` y nunca es anterior a `detectedAt`;
- los `id` son únicos;
- no hay más de una alerta activa por equipo y tipo.

**Un dato inválido nunca se convierte en 0 %.** Los campos adicionales se toleran.

### 5.2 Polling coordinado sin consultas simultáneas

Hay **un solo temporizador** (`cicloConsultas`). En cada ronda, la consulta coordinada decide qué fuentes corresponden y las consulta en paralelo:

| Fuente | Consulta | Periodicidad |
|---|---|---|
| Inventario | `GET /api/v1/servers` | Cada ciclo: `NEXT_PUBLIC_INTERVALO_ACTUALIZACION_MS`, 5000 ms por defecto |
| Alertas activas | `GET /api/v1/alerts?status=active&limit=500` | Cada ciclo |
| Alertas resueltas | `GET /api/v1/alerts?status=resolved&limit=20` | Primer ciclo que cumple 30 s desde su consulta anterior (con 5 s, entre 30 y 35 s) |

Se usa `setTimeout` encadenado, no `setInterval`: la ronda siguiente se programa **cuando terminan todas las consultas de la anterior**. Así nunca hay dos consultas de la misma fuente a la vez. Una fuente lenta alarga la ronda, pero no retrasa a las demás: **cada resultado se aplica en cuanto llega**. **Mediciones en el navegador:**
- **Con la API real** (D5, 286 s y 125 solicitudes): inventario y alertas activas cada 5,009 a 5,143 s (mediana 5,018), resueltas cada 30,106 a 30,147 s. Ninguna solicitud superpuesta y ninguna ronda iniciada antes de terminar la anterior.
- **Con una API simulada** que demoraba 1,5 s las alertas activas (D3): rondas cada ~6,5 s. Así se comprobó que la ronda espera a la fuente más lenta.

Ver [Pruebas y evidencias](pruebas-y-evidencias.md#3-polling-en-el-navegador-real).

Cada fuente guarda su propio estado (`estadoFuente`): última respuesta válida, hora de la última consulta exitosa y fallo actual. Las respuestas **no forman una fotografía atómica**: cada sección indica el `generatedAt` de sus propios datos.

```mermaid
flowchart TD
    M["Montar el panel"] --> Q["Consultar la API"]
    Q --> R["Actualizar el estado<br/>con el resultado"]
    R --> O{"¿Pestaña oculta?"}
    O -->|"No"| E["Esperar el intervalo"]
    E --> Q
    O -->|"Sí"| P["Pausa: sin temporizador"]
    P -->|"La pestaña vuelve a ser visible"| Q
```

| Situación | Comportamiento |
|---|---|
| Hay una consulta en curso | No se inicia otra, aunque se pulse «Reintentar» |
| «Reintentar» durante la espera | Consulta de inmediato y cancela el temporizador pendiente |
| Se oculta la pestaña | Se cancela la espera. Una consulta en curso termina, pero no programa otra |
| Vuelve a ser visible | Consulta de inmediato y retoma el ciclo |
| Se desmonta el panel | Cancela el temporizador y la consulta, y descarta resultados tardíos |

Cada instancia del ciclo y de la consulta coordinada es de un solo uso: `usePanel` crea otras nuevas cada vez que se monta.

### 5.2.1 Integración de alertas con el inventario y filtros

[`agruparAlertasActivas`](../src/utilidades/alertas.ts) relaciona las alertas **activas** con los equipos por `daemonId`. De cada equipo calcula la cantidad de alertas y si tiene alerta `offline`, `cpu_high`, `memory_high` o `disk_high`. Con eso, el inventario muestra «N alertas activas», «Alerta de conectividad: sin conexión» y la marca «Anomalía» junto a la métrica afectada (`IndicadorPorcentaje` con `anomala`).

- **Sin umbrales locales.** El resaltado depende solo de las alertas, nunca del porcentaje. Una prueba revisa además que el código no compare métricas con umbrales.
- **Las dos fuentes se muestran tal como llegan.** No se modifican los valores ni el `status` de `/servers`. Una alerta `offline` puede convivir con un equipo online durante unos segundos, porque la API los actualiza en momentos distintos.
- **Alertas sin equipo.** Una alerta cuyo `daemonId` no figura en el inventario se muestra en el panel con la nota «No figura en el inventario», sin inventar un equipo.
- **Disponibilidad de las alertas:**
  - *desconocida*: nunca se obtuvieron. No hay indicadores, se muestra un aviso y no se puede filtrar por alertas.
  - *desactualizada*: hay alertas de una consulta anterior. Los indicadores dicen «(desactualizado)» y se informa la hora de esos datos.
  - *disponible*: la última consulta respondió bien.

**Filtros locales** ([`filtrosInventario.ts`](../src/utilidades/filtrosInventario.ts) y [`alertas.ts`](../src/utilidades/alertas.ts)). Usan radios nativos, que se recorren con Tab y se cambian con las flechas.

| Dónde | Filtros | Notas |
|---|---|---|
| Inventario | Estado (todos, online, offline), tipo (todos, computador, cámara IP, sin clasificar) y alertas (todos, con alertas activas) | Se combinan. Muestran «Mostrando N de M» y un mensaje si nada coincide |
| Alertas | Mostrar (todas las disponibles, activas, resueltas) y categoría (todas, conectividad, rendimiento) | «Todas las disponibles» son las activas y las últimas 20 resueltas, no el historial completo |

Los filtros **no generan consultas** y **no cambian los conteos del resumen**.

**Fallos parciales.** Si falla `/alerts`, el inventario sigue actualizándose, y viceversa. Una fuente que falla conserva sus últimos datos válidos con el aviso «desactualizado» y la hora de esos datos. Si nunca recibió datos, muestra un error que aclara que su contenido es desconocido. Los conteos de alertas activas muestran «—» con la etiqueta «Desconocido», nunca un 0 que afirmaría que no hay alertas.

### 5.3 Fallos y recuperación

| Fallo | Estado en pantalla | Mensaje |
|---|---|---|
| API detenida, red caída o CORS rechazado | Sin conexión | No se pudo contactar con followup-api |
| Sin respuesta en 10 s, también si el cuerpo queda incompleto | Sin conexión | La API no respondió en 10 s |
| HTTP 503 | La API respondió con error | Almacenamiento no disponible |
| HTTP 401 | La API respondió con error | Exige clave de lectura (`DASHBOARD_API_KEY`); requiere integración en el servidor |
| HTTP 400 (solo alertas) | La API respondió con error | Rechazó los parámetros de la consulta |
| HTTP 500 u otro código | La API respondió con error | Error interno o estado inesperado |
| JSON inválido o estructura incorrecta | La API respondió con error | Indica el problema encontrado |
| `NEXT_PUBLIC_URL_API` inválida | La API respondió con error | Explica cómo corregir la variable |

Por seguridad, el navegador no distingue una API detenida de un rechazo de CORS: ambos aparecen como «Sin conexión».

El ciclo sigue consultando después de un fallo. Cuando la API vuelve, la pantalla se normaliza sola e indica «Conexión restablecida» durante 30 s. «Reintentar» solo evita esperar al siguiente ciclo.

### 5.4 Detalle, históricos y centro de alertas (EA3-D2 y EA3-D3)

**Actual frente a histórico.** En el detalle, el estado actual usa el polling coordinado (sin las resueltas) y lleva el distintivo «En vivo». El histórico usa un período fijo, con `from` y `to` explícitos, y lleva el distintivo «Período fijo · no se actualiza solo»: solo se consulta al cambiar el período, el intervalo, la página o al pulsar «Reintentar».

**Estadísticas tal como llegan.** Cada intervalo de `…/statistics` se dibuja con su promedio (línea) y su mínimo–máximo (banda). Un intervalo sin muestras (`null`) **corta la línea**: nunca se dibuja como 0 ni se une a través del hueco. La tabla plegable muestra los mismos intervalos, con «—» en los vacíos. Solo se ofrecen los intervalos que la API acepta para el período (como máximo 1000). El aviso de disponibilidad se basa en `rangeRetention`, sin inferir pérdidas.

**Paginación por cursor.** Registros y alertas guardan la pila de cursores ya usados ([`paginacionCursor`](../src/utilidades/paginacionCursor.ts)). «Más antiguos/as →» envía el `nextCursor` tal como llegó y «← Más recientes» vuelve con los anteriores. El cursor nunca se interpreta. Cambiar un filtro, el período o el tamaño de página reinicia en la página 1 sin `before`.

**Dos períodos distintos en el centro de alertas:**

| Período | Parámetros | Significado |
|---|---|---|
| Detectadas entre | `from`, `to` (ambos incluidos) | Momento de detección (`detectedAt`) |
| Activas durante | `activeFrom`, `activeTo` (término excluido) | Alertas activas en algún momento del período, aunque se hayan detectado antes. El solapamiento lo calcula la API |

Los filtros se validan antes de consultar. Un período inválido muestra el motivo y no genera consulta. El centro no se actualiza solo y no recalcula estado, duración ni solapamiento. El panel «Alertas» del resumen general se conserva y enlaza al centro.

### 5.5 Salud operativa y completitud (EA3-D4)

**Salud de la API.** `GET /api/v1/health` solo informa si la API responde y si su almacenamiento contesta. El dashboard distingue:

| Diagnóstico | Cuándo | API accesible | Almacenamiento |
|---|---|---|---|
| API operativa | 200 `{status:"ok"}` | Sí | Contestó |
| La API informa un problema | 503 | Sí | No disponible, según la API |
| Respuesta inesperada | Otro código o cuerpo fuera del contrato | Sí | Desconocido |
| API inaccesible | Red, CORS o tiempo agotado | No | Desconocido |

Se comprueba al abrir la vista y cada 30 s (el intervalo del Daemon), con el mismo ciclo del panel: sin superposición, con pausa si la pestaña está oculta y con «Comprobar ahora». Solo la vista de Salud operativa consulta `/health`. No se muestran indicadores que el endpoint no entrega.

**Completitud.** La calcula la API por dispositivo y período (hasta 31 días). El dashboard:
- muestra la evaluación (`full`, `partial`, `indeterminate`), el porcentaje tal como llega y los conteos, separando lo **medido** (recibidas) de lo **inferido** (esperadas, cubiertas, faltantes y adicionales);
- muestra `null` como «—» («sin evaluar»), **nunca como 0**;
- lista solo los períodos sin reportes que entrega la API (como máximo 100, los más recientes, con aviso si hay más), las limitaciones y la retención;
- muestra la conectividad actual en una columna aparte, con la hora de la API, porque no es lo mismo que la completitud del período.

Toda la flota se consulta con una solicitud por dispositivo, **como máximo 4 a la vez**, solo al abrir o cambiar el período o la selección. El detalle de cada dispositivo consulta la completitud del mismo período que su histórico.

## 6. Reglas de negocio

**El estado lo decide la API.** Un equipo está `online` si `ahora − lastContactAt ≤ intervalMs × 3`, usando el reloj de la API. El dashboard muestra `status` tal como llega; los contadores solo suman ese campo. Nunca se recalcula en el navegador ni se deduce de los porcentajes.

**Equipo offline no es lo mismo que API sin conexión:**

| Situación | Qué significa | Qué muestra el dashboard |
|---|---|---|
| Equipo offline | La API responde y dice que el Daemon dejó de reportar | Insignia Offline, con el indicador «API conectada» |
| API sin conexión | El dashboard no sabe nada nuevo | Conserva los últimos datos con los avisos «Inventario desactualizado» y «Alertas desactualizadas». **No marca los equipos como offline** |

**Conservación de la última muestra.** Un equipo offline conserva sus métricas atenuadas, identificadas como la última muestra recibida. Si la consulta falla, se mantiene la última respuesta válida. Es la única copia de los datos en el navegador y se pierde al recargar.

**Tiempos relativos.** «hace 12 s» y «Offline en X» se calculan contra `generatedAt`, para comparar dos horas del mismo reloj. Avanzan con cada respuesta, a saltos de unos 5 s.

**Barras sin umbrales propios.** Usan un color neutro. Solo se resaltan, con el texto «Anomalía», cuando la API informa una alerta activa de esa métrica; el dashboard nunca compara los valores con un umbral.

**Aviso de desfase de reloj.** Es informativo y aparece si `|clockSkewMs|` supera 5 minutos, el mismo criterio con que la API registra su aviso. Ese umbral no viaja en el contrato HTTP, así que está copiado en [`desfaseReloj.ts`](../src/utilidades/desfaseReloj.ts); si cambia en la API, hay que actualizarlo aquí.

## 7. Datos reales y escenarios ficticios

| | `/` | `/demostracion` |
|---|---|---|
| Fuente | API real | [`escenarios.ts`](../src/demostracion/escenarios.ts) |
| Consulta la API | Sí | No: 0 solicitudes verificadas |
| Escribe en PostgreSQL | No | No |
| Identificación | Indicador de conexión real | Barra «Modo demostración», insignia «Datos demostrativos» e indicador «(simulado)» |

Ambas rutas usan el mismo `PanelGlobal`, así que `/demostracion` permite revisar todos los estados visuales sin provocar fallos reales. Sus 17 escenarios (listados en el [README](../README.md#rutas)) cubren, entre otros, el inventario de 11 registros, las alertas de cada tipo, el historial limitado, las alertas desconocidas, las divergencias y el fallo exclusivo de cada endpoint, que con la API real no se puede provocar sin modificarla. Una prueba automatizada verifica que todos sus datos cumplan los contratos reales. Sus equipos y alertas existen solo en ese archivo.

## 8. Decisiones de diseño

| Decisión | Motivo |
|---|---|
| El navegador consulta la API directamente, sin Route Handler | CORS ya estaba configurado y la lectura es pública en la demostración local. Exige que la API no tenga `DASHBOARD_API_KEY` (sección 2) |
| Hook propio, sin SWR ni TanStack Query | Tres consultas en una sola pantalla con un coordinador simple; no hacen falta dependencias nuevas |
| Polling HTTP, sin WebSockets ni SSE | Basta para una demostración con reportes cada 30 s y no requiere cambiar la API |
| Un solo temporizador con consulta coordinada (D3) | Evita consultas superpuestas y temporizadores independientes; cada fuente conserva su resultado y su error |
| Resueltas en el resumen: últimas 20, cada 30 s | Cambian poco. El panel no presenta ese historial como completo; el historial completo, paginado por cursor, está en el centro de alertas (EA3-D3) |
| Ciclo y coordinador separados del hook | Permiten probar la temporización sin React |
| Tipo de dispositivo deducido del sufijo del `daemonId` (D2) | La API no informa el tipo. Se usa solo para mostrarlo y filtrar; lo que no cumple el sufijo queda «Sin clasificar» |
| Anomalías solo desde las alertas de la API (D4) | Las decide la API con umbrales y rachas configurables; repetirlas en el frontend produciría discrepancias |
| Filtros locales con radios nativos (D4) | No generan consultas, funcionan con teclado y no alteran los conteos globales |
| Tabla desde 1024 px y tarjetas por debajo | A 768 px la tabla no cabía y cortaba la columna Disco |
| Intervalo inválido: se usa 5000 ms y se avisa | Un intervalo mal escrito no debe dejar el dashboard sin datos |
| Gráficos en SVG propio, sin biblioteca (EA3-D2) | Control exacto de los cortes en nulos, teclado y tabla de datos, temas con variables CSS y ninguna dependencia nueva |
| Históricos y centro de alertas sin polling (EA3-D2/D3) | Son consultas de investigación sobre un período fijo; repetirlas cargaría la API sin aportar datos nuevos |
| `params` y `searchParams` leídos en el servidor (EA3-D2/D3) | Evita `useSearchParams` y sus requisitos de `Suspense`; el período inicial se calcula por solicitud y la hidratación coincide |
| Navegación definitiva de cuatro áreas (EA3-D4) | Resumen general, Dispositivos, Alertas y Salud operativa, todas habilitadas |
| Salud cada 30 s y solo en su vista (EA3-D4) | Intervalo del Daemon; las demás vistas ya detectan la falta de conexión con su propio polling |
| Completitud de la flota con 4 consultas simultáneas como máximo (EA3-D4) | Evita una ráfaga de 11 solicitudes; con datos reales de 30 días tarda menos de 1 s (ver EA3-D5) |
| Sin indicadores de completitud en el resumen (EA3-D4) | Exigirían 10 consultas más en cada visita o un agregado propio que el contrato no respalda; el resumen enlaza a esa información |
| Diseño de escritorio para las pantallas EA3 | Alcance de la orden; validado a 1280, 1366 y 1920 px |
