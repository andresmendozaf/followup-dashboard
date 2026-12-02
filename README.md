# FollowUP Dashboard (`followup-dashboard`)

Panel web de FollowUP. Muestra en el navegador los dispositivos que reportan a la API central:
- su tipo (computador, cámara IP o sin clasificar);
- su estado de comunicación y su última comunicación;
- su última muestra de CPU, RAM y disco;
- las **alertas persistentes** que abre y resuelve la API: anomalías de rendimiento y pérdida de conectividad.

La información se actualiza sola, sin recargar la página, y se puede filtrar. Desde el inventario se abre el **detalle de cada dispositivo**, con gráficos históricos de CPU, RAM y disco y sus registros paginados. El **centro de alertas** permite investigar alertas actuales e históricas con filtros y períodos.

Forma parte de un proyecto académico (Clínica Tecnológica, IPSS) de tres componentes independientes: [`followup-daemon`](../followup-daemon/README.md), [`followup-api`](../followup-api/README.md) y este dashboard.

## Estado y alcance

- **Completo para el alcance técnico definitivo (D1–D5 y EA3-D1 a EA3-D5).** Se validó de punta a punta con el Daemon, la API y PostgreSQL 19.0 reales el 2026-11-23 y, con las cuatro áreas definitivas, el 2026-12-01. Ver [Pruebas y evidencias](docs/pruebas-y-evidencias.md).
- **Uso académico y local.** No está preparado para producción empresarial.
- **Diez dispositivos simulados y un registro histórico.** El Daemon simula 2 computadores y 8 cámaras IP. La base conserva además el registro `followup-local-01`, de etapas anteriores, que el dashboard muestra como «Sin clasificar».
- **Las métricas son simuladas.** `followup-daemon` genera valores aleatorios de CPU, RAM y disco. No son mediciones reales ni un diagnóstico de hardware.
- **Online/offline indica comunicación.** Lo calcula la API y dice si el dispositivo sigue reportando, no si está sano.
- **Alertas y anomalías.** Las abre y las resuelve la API con sus propios umbrales y rachas de muestras. El dashboard solo las muestra y las asocia a cada dispositivo; nunca compara las métricas con umbrales propios.
- **El dashboard no accede a PostgreSQL.** Solo consulta la API:
  - **Periódicamente:** `GET /api/v1/servers` (cada 5 s) y `GET /api/v1/alerts`: las activas cada 5 s y las últimas 20 resueltas cada 30 s.
  - **Solo cuando se piden:** `…/statistics`, `…/reports` y `…/completeness` en el detalle y en Salud operativa, y `GET /api/v1/alerts` con filtros en el centro de alertas. Los históricos nunca se actualizan solos.
  - **Solo en Salud operativa:** `GET /api/v1/health` al abrir la vista y cada 30 s.
- **Fuera del alcance:** autenticación de usuarios, imágenes o video de las cámaras y notificaciones.
- **EA3-D1 (capa de datos):** tipos, validadores y servicios de los contratos definitivos de la API: histórico paginado, estadísticas, completitud, salud y paginación y solapamiento de alertas. Ver la [matriz contractual](docs/ea3-d1-contratos-api.md).
- **EA3-D2 (detalle e históricos):** navegación principal, detalle por dispositivo, selección de período, gráficos con las estadísticas de la API y registros paginados por cursor. Ver el [cierre de EA3-D2](docs/ea3-d2-cierre.md).
- **EA3-D3 (centro de alertas):** filtros de la API, consulta por detección, solapamiento con `activeFrom`/`activeTo` y paginación por cursor. Ver el [cierre de EA3-D3](docs/ea3-d3-cierre.md).
- **EA3-D4 (salud operativa y completitud):** estado de la API según `GET /api/v1/health` y completitud del monitoreo por dispositivo y período. Ver el [cierre de EA3-D4](docs/ea3-d4-cierre.md).
- **EA3-D5 (validación integral):** demostración real con Daemon, API, PostgreSQL y dashboard, períodos de 7 y 30 días con datos reales y rendimiento medido. Ver el [cierre de EA3-D5](docs/ea3-d5-cierre.md), el [cierre global de EA3](docs/ea3-cierre.md) y la [guía de demostración](docs/guia-demostracion.md).
- **Diseño de escritorio.** Las pantallas EA3 se validaron a 1280×720, 1366×768 y 1920×1080, en modo claro y oscuro. No se validaron en móvil.

## Tecnologías

Versiones verificadas el 2026-11-23 en Windows 11:

| Tecnología | Versión |
|---|---|
| Node.js / npm | 26.13.1 / 11.20.0 |
| Next.js (App Router, Turbopack) | 16.4.6 |
| React | 19.3.0 |
| TypeScript | 5.9.3 |
| Tailwind CSS | 4.3.4 |
| ESLint | 9.39.5 |

No hay un mínimo declarado en `package.json`. Se recomienda Node.js 26, igual que en la API y el Daemon. Las pruebas automatizadas necesitan un Node.js capaz de ejecutar TypeScript directamente.

## Requisitos previos

Para ver datos reales se necesitan PostgreSQL, `followup-api` y `followup-daemon` configurados según sus propios README.

`/demostracion` funciona solo con el dashboard, sin los demás componentes.

## Instalación

```powershell
cd C:\Users\AmendCTR\Proyectos\IPSS\followup-dashboard
npm install
Copy-Item .env.example .env.local
```

Ajusta la ruta si el proyecto está en otra carpeta.

## Variables de entorno

Se definen en `.env.local`, que no se versiona. La plantilla documentada es [`.env.example`](.env.example).

| Variable | Valor | Si falta o es inválida |
|---|---|---|
| `NEXT_PUBLIC_URL_API` | Origen de la API, sin ruta. Local: `http://127.0.0.1:3001` | La pantalla muestra un error que explica qué corregir |
| `NEXT_PUBLIC_INTERVALO_ACTUALIZACION_MS` | Entero de 2000 a 60000. Recomendado: `5000` | Se usa 5000. Si es inválida, además aparece una advertencia al pie de la página |

- Las variables `NEXT_PUBLIC_*` son **visibles en el navegador**. Nunca coloques claves ni contraseñas en ellas. El dashboard no necesita `DAEMON_API_KEY`.
- **Lectura sin clave.** El navegador consulta la API sin `Authorization`, lo que exige que la API **no** tenga configurada `DASHBOARD_API_KEY` (demostración local). Si se configura, la API responde 401 y hará falta una integración en el servidor de Next.js que envíe la clave sin exponerla; nunca debe ponerse en una variable `NEXT_PUBLIC_*`.
- Se fijan al iniciar `npm run dev` o al ejecutar `npm run build`. Si las cambias, reinicia `npm run dev` o, en producción, vuelve a ejecutar `npm run build` y luego `npm start`.

## Ejecución

| Modo | Comandos | Cuándo usarlo |
|---|---|---|
| Desarrollo | `npm run dev` | Mientras se modifica el código. Se recarga solo y muestra el indicador «N» de Next.js. |
| Producción | `npm run build` y luego `npm start` | Para la demostración. No muestra el indicador «N». |

Ambos atienden en `http://localhost:3000`.

> **No ejecutes `npm run build` con `next dev` activo en la misma carpeta.** Detén primero `next dev`. Ver [la guía](docs/guia-ejecucion-y-demostracion.md#4-desarrollo-o-producción).

El orden de arranque de todo el sistema está en la [guía de ejecución y demostración](docs/guia-ejecucion-y-demostracion.md).

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Inicia el servidor de desarrollo |
| `npm run build` | Compila para producción |
| `npm start` | Sirve el último build (requiere `npm run build` previo) |
| `npm run lint` | Ejecuta ESLint |
| `npm test` | Ejecuta las pruebas automatizadas de `tests/` con el runner nativo de Node.js |
| `npx tsc --noEmit` | Verifica los tipos de TypeScript sin generar archivos |

## Rutas

| Ruta | Datos | Consulta la API |
|---|---|---|
| `/` | **Reales**, desde `GET /api/v1/servers` y `GET /api/v1/alerts`. Resumen general, inventario (ancla `#inventario`) y alertas | Sí, desde el navegador |
| `/dispositivos/{daemonId}` | **Reales**. Estado actual en vivo, más estadísticas y registros históricos del período elegido | Sí: el estado actual periódicamente; el histórico solo al pedirlo |
| `/alertas` | **Reales**. Centro de alertas con filtros. Acepta en la URL `daemonId`, `status`, `kind` y `severity` (los inválidos se ignoran) | Sí, solo al aplicar filtros o cambiar de página |
| `/salud` | **Reales**. Estado de la API (`/health`) y completitud del monitoreo de todos los dispositivos o de uno | Sí: `/health` cada 30 s; la completitud solo al pedirla |
| `/demostracion` | **Ficticios**, con 17 escenarios elegidos con `?escenario=<id>`. Sin enlaces al detalle | No |

La navegación principal muestra cuatro áreas, todas habilitadas: Resumen general, Dispositivos, Alertas y Salud operativa.

Identificadores de los escenarios:
- Inventario: `varios`, `online`, `offline`, `vacio`, `cargando`, `error`, `error-api`, `desactualizado` e `inventario` (2 computadores, 8 cámaras IP y el registro histórico sin clasificar, con alertas activas y resueltas).
- Alertas: `sin-alertas`, `alertas-conectividad`, `alertas-rendimiento`, `alertas-resueltas` (últimas 20 de 24), `fallo-alertas` (solo falla `/alerts`; indicadores desactualizados), `alertas-desconocidas` (alertas nunca obtenidas), `divergencias` (alerta offline en un equipo online y alerta de un equipo que no figura en el inventario) y `fallo-servidores` (solo falla `/servers`).

En `/` y en `/demostracion`, el inventario y el panel de alertas tienen **filtros locales** (estado, tipo y alertas; estado y categoría de alerta) que no generan consultas ni cambian los conteos del resumen.

## Tipo de dispositivo

La API no informa el tipo de equipo. El dashboard lo deduce del final del `daemonId` en una sola función ([`tipoDispositivo.ts`](src/utilidades/tipoDispositivo.ts)): `-pc-NN` es Computador, `-cam-NN` es Cámara IP (NN, exactamente dos dígitos) y cualquier otro identificador queda como **Sin clasificar**, por ejemplo el registro histórico `followup-local-01`. Es solo presentación: el estado y las métricas siempre son los que entrega la API.

## Estructura del proyecto

```text
src/
├── app/             Rutas de Next.js: /, /dispositivos/[daemonId], /alertas, /salud y /demostracion
├── componentes/
│   ├── estructura/  Encabezado y navegación principal
│   ├── alertas/     Sección «Alertas» del resumen, centro de alertas y tabla de alertas
│   ├── completitud/ Completitud de la flota y de un dispositivo
│   ├── dispositivo/ Detalle: selector de período, gráficos SVG, tabla de estadísticas y registros paginados
│   ├── salud/       Estado de la API
│   ├── panel/       PanelEnVivo (conecta los datos), PanelGlobal, resumen, filtros e indicador de conexión
│   └── servidores/  Inventario filtrable: tabla, tarjetas, tipo, estado, métricas y alertas de cada equipo
├── configuracion/   Lectura y validación de variables de entorno
├── demostracion/    Escenarios ficticios (solo para /demostracion)
├── hooks/           usePanel, ciclo de polling, consulta coordinada, estado por fuente y consultas bajo demanda
├── servicios/       Consulta HTTP común; servicios y validadores de servidores, alertas, histórico, estadísticas, completitud y salud
├── tipos/           Contrato de la API y estado de conexión
└── utilidades/      Formato, resumen, tipo de dispositivo, alertas por equipo, filtros, desfase de reloj,
                     rutas, períodos, paginación por cursor y geometría de gráficos
tests/               Pruebas automatizadas (node:test)
docs/                Documentación y capturas de evidencia
```

## Problemas frecuentes

| Qué ves | Causa probable | Solución |
|---|---|---|
| «Sin conexión con la API» | La API está detenida, o abriste el dashboard desde un origen no autorizado por CORS | Inicia la API. Abre `http://localhost:3000`, **no** `http://127.0.0.1:3000` |
| «Falta la variable NEXT_PUBLIC_URL_API» | No existe `.env.local` | Ejecuta `Copy-Item .env.example .env.local` y reinicia (en producción, compila de nuevo) |
| Cambié una variable y no hubo efecto | El valor quedó fijado al iniciar o compilar | Reinicia `npm run dev`, o ejecuta `npm run build` y `npm start` |
| «La API respondió con error… (HTTP 503)» | La API funciona, pero PostgreSQL no está disponible | Revisa el servicio de PostgreSQL. El dashboard se recupera solo |
| «La API exige una clave de lectura (HTTP 401)» | La API tiene configurada `DASHBOARD_API_KEY` | En la demostración local, déjala sin configurar en la API. El dashboard no puede enviarla desde el navegador |
| «Sin equipos registrados» | La API responde, pero ningún Daemon ha reportado | Inicia `followup-daemon` |
| Los dispositivos aparecen offline justo al arrancar | El Daemon todavía no reporta, o inició antes que la API y perdió su primera muestra | Espera el siguiente reporte (30 s con la configuración actual) |
| Un dispositivo tarda en pasar a offline | La API tolera 3 intervalos sin reportes | Con 30 s de intervalo son unos 90 s, más hasta un ciclo de consulta |
| `followup-local-01` siempre aparece offline y «Sin clasificar», con una alerta de conectividad | Es el registro histórico de etapas anteriores: ya no reporta y la base lo conserva | Es lo esperado. No se elimina |
| Un dispositivo está online pero tiene una alerta «Sin conexión», o al revés | La API actualiza el estado en cada consulta y las alertas en su barrido periódico (cada 15 s) | Se corrige sola en segundos. El dashboard muestra ambas fuentes tal como llegan |
| Tras reiniciar la API aparecen muchas alertas «Sin conexión» que se resuelven solas | Comportamiento B5-D2 de la API: si estuvo detenida más de 3 intervalos, su barrido de arranque las abre y las resuelve con el siguiente reporte | Es lo esperado; quedan en el historial de resueltas |
| Hay valores altos sin «Anomalía» | La API abre la alerta solo tras varias muestras seguidas sobre el umbral (5 por defecto) | Es lo esperado: el dashboard no calcula anomalías |
| «Alertas por equipo: estado desconocido» | `/alerts` todavía no respondió correctamente | El inventario sigue funcionando. Revisa la API; el dashboard reintenta solo |
| El puerto 3000 está ocupado | Hay otra instancia en ejecución | Detenla. Usar otro puerto requiere autorizarlo también en `CORS_ORIGINS` de la API |
| `npm start` falla o muestra una versión antigua | Falta el build o está desactualizado | Ejecuta `npm run build` y luego `npm start` |

## Documentación

| Documento | Contenido |
|---|---|
| [Arquitectura y funcionamiento](docs/arquitectura.md) | Flujo del sistema, contratos, polling coordinado, alertas, filtros, fallos y reglas |
| [Guía de ejecución y demostración](docs/guia-ejecucion-y-demostracion.md) | Arranque paso a paso y secuencia para la demostración académica |
| [Pruebas y evidencias](docs/pruebas-y-evidencias.md) | Pruebas automatizadas, validación real de D5, polling, diseño adaptable, accesibilidad, capturas y limitaciones |
| [EA3-D1: contratos de la API](docs/ea3-d1-contratos-api.md) | Matriz contractual de la API definitiva (EA3-A1–A5) e integración disponible para D2–D4 |
| [EA3-D1: cierre](docs/ea3-d1-cierre.md) | Auditoría, respaldo, implementación, pruebas y criterios de aceptación de EA3-D1 |
| [EA3-D2: cierre](docs/ea3-d2-cierre.md) | Detalle por dispositivo, históricos, estadísticas, validación con datos sintéticos y criterios de EA3-D2 |
| [EA3-D3: cierre](docs/ea3-d3-cierre.md) | Centro de alertas, filtros, solapamiento, paginación, validación y respaldos de EA3-D2 y EA3-D3 |
| [EA3-D4: cierre](docs/ea3-d4-cierre.md) | Salud operativa, completitud, resumen definitivo y su validación |
| [EA3-D5: cierre](docs/ea3-d5-cierre.md) | Validación integral real, períodos extensos, rendimiento, diseño, Git y respaldo definitivo |
| [Cierre de EA3](docs/ea3-cierre.md) | Resumen de EA3-D1 a D5 y estado final del dashboard |
| [Guía de demostración](docs/guia-demostracion.md) | Recorrido comprobado por las cuatro áreas con los componentes reales |
| [Informe de cierre de A3](docs/a3-cierre.md) | **Histórico.** Cierre de la etapa A3 (un equipo, sin alertas), superado por D1–D5 |

## Licencia

Proyecto académico privado.
