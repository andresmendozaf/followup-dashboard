# FollowUP Dashboard (`followup-dashboard`)

Panel web de FollowUP. Muestra en el navegador los equipos que reportan a la API central: su estado de comunicación, su última comunicación y su última muestra de CPU, RAM y disco. La información se actualiza sola, sin recargar la página.

Forma parte de un proyecto académico (Clínica Tecnológica, IPSS) de tres componentes independientes: [`followup-daemon`](../followup-daemon/README.md), [`followup-api`](../followup-api/README.md) y este dashboard.

## Estado y alcance

- **Uso académico y local.** No está preparado para producción empresarial.
- **Las métricas son simuladas:** `followup-daemon` genera valores aleatorios de CPU, RAM y disco. No son mediciones reales ni un diagnóstico de hardware.
- **Online/offline indica comunicación:** lo calcula la API y dice si el Daemon sigue reportando, no si el equipo está sano.
- **El dashboard no accede a PostgreSQL:** solo consulta `GET /api/v1/servers`.

El detalle de estado y limitaciones está en el [informe de cierre de A3](docs/a3-cierre.md).

## Tecnologías

Versiones verificadas el 2026-11-04 en Windows 11:

| Tecnología | Versión |
|---|---|
| Node.js / npm | 26.13.0 / 11.20.0 |
| Next.js (App Router, Turbopack) | 16.4.4 |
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
| `/` | **Reales**, desde `GET /api/v1/servers` | Sí, desde el navegador |
| `/demostracion` | **Ficticios**, con 8 escenarios elegidos con `?escenario=<id>` | No |

Identificadores de los escenarios: `varios`, `online`, `offline`, `vacio`, `cargando`, `error`, `error-api` y `desactualizado`.

## Estructura del proyecto

```text
src/
├── app/             Rutas de Next.js: / y /demostracion
├── componentes/
│   ├── estructura/  Encabezado
│   ├── panel/       PanelEnVivo (conecta los datos), PanelGlobal, resumen e indicador de conexión
│   └── servidores/  Tabla, tarjetas, estado y métricas de cada equipo
├── configuracion/   Lectura y validación de variables de entorno
├── demostracion/    Escenarios ficticios (solo para /demostracion)
├── hooks/           useServidores y el ciclo de polling
├── servicios/       Consulta HTTP y validación de la respuesta
├── tipos/           Contrato de la API y estado de conexión
└── utilidades/      Formato, resumen y desfase de reloj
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
| «Sin equipos registrados» | La API responde, pero ningún Daemon ha reportado | Inicia `followup-daemon` |
| El equipo aparece offline justo al arrancar | El Daemon todavía no reporta, o inició antes que la API y perdió su primera muestra | Espera el siguiente reporte (30 s con la configuración actual) |
| Un equipo tarda en pasar a offline | La API tolera 3 intervalos sin reportes | Con 30 s de intervalo son unos 90 s, más hasta un ciclo de consulta |
| El puerto 3000 está ocupado | Hay otra instancia en ejecución | Detenla. Usar otro puerto requiere autorizarlo también en `CORS_ORIGINS` de la API |
| `npm start` falla o muestra una versión antigua | Falta el build o está desactualizado | Ejecuta `npm run build` y luego `npm start` |

## Documentación

| Documento | Contenido |
|---|---|
| [Arquitectura y funcionamiento](docs/arquitectura.md) | Flujo del sistema, polling, validación, fallos y reglas de estado |
| [Guía de ejecución y demostración](docs/guia-ejecucion-y-demostracion.md) | Arranque paso a paso y secuencia para la demostración académica |
| [Pruebas y evidencias](docs/pruebas-y-evidencias.md) | Resultados automatizados, E2E, producción, responsive y capturas |
| [Informe de cierre de A3](docs/a3-cierre.md) | Estado final, limitaciones, seguridad y pendientes |

## Licencia

Proyecto académico privado.
