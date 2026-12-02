# Guía de ejecución y demostración

Esta guía usa Windows PowerShell y las rutas del equipo de desarrollo; ajústalas si el proyecto está en otra carpeta. El flujo completo (Daemon → API → PostgreSQL → Dashboard) se ejecutó y validó con estos pasos el 2026-11-23 (ver [Pruebas y evidencias](pruebas-y-evidencias.md#2-validación-de-integración-real-d5)).

> **Para la demostración definitiva (EA3, cuatro áreas)**, usa la [guía de demostración](guia-demostracion.md), comprobada el 2026-12-01. Esta guía se conserva por sus explicaciones de los escenarios por variables de entorno.

# Parte I: ejecución

## 1. Preparación inicial (una sola vez)

| Componente | Qué debe estar listo | Dónde está explicado |
|---|---|---|
| PostgreSQL y API | Roles, bases, migraciones aplicadas (esquema versión 2) y `.env` completo | [README de la API](../../followup-api/README.md) |
| Daemon | `.env` con la **misma** `DAEMON_API_KEY` que la API | [README del Daemon](../../followup-daemon/README.md) |
| Dashboard | `npm install` y `.env.local` | [README del dashboard](../README.md#instalación) |

La API se ejecuta desde `dist/`. Si `dist/` no existe, o si cambió el código de la API, ejecuta `npm run build` en `followup-api` antes de iniciarla.

Para que el navegador pueda leer la API, **`DASHBOARD_API_KEY` no debe estar configurada en la API** (lectura pública de la demostración local). Ver [arquitectura](arquitectura.md#2-flujo-de-datos).

Nunca copies ni muestres el contenido de los archivos `.env` durante una demostración.

## 2. Orden de arranque

Usa **una terminal por servicio** y déjalas abiertas.

### Paso 1: PostgreSQL

En este equipo es un servicio de Windows de inicio automático. Solo hay que comprobarlo:

```powershell
Get-Service postgresql-x64-19
```

Debe indicar `Running`. Comprobación opcional, de solo lectura (versión 19.0, esquema versión 2, permisos y conteo de filas):

```powershell
cd C:\Users\AmendCTR\Proyectos\IPSS\followup-api
npm run db:check
```

### Paso 2: API (terminal 1)

```powershell
cd C:\Users\AmendCTR\Proyectos\IPSS\followup-api
npm run start:prod
```

Espera la línea `API escuchando en http://127.0.0.1:3001`.

Usa `start:prod`: lee el archivo `.env`. `npm start` y `npm run start:dev` **no lo leen**.

### Paso 3: comprobar la API

Desde otra terminal, **antes de iniciar el Daemon**:

```powershell
Invoke-RestMethod http://127.0.0.1:3001/api/v1/servers
Invoke-RestMethod "http://127.0.0.1:3001/api/v1/alerts?status=active&limit=500"
```

Deben responder `{ generatedAt, offlineAfterMissedIntervals, servers }` y `{ generatedAt, alerts }`. Si el Daemon arranca antes de que la API esté lista, pierde su primera muestra y los dispositivos tardan un intervalo más en reportar.

### Paso 4: Daemon (terminal 2)

```powershell
cd C:\Users\AmendCTR\Proyectos\IPSS\followup-daemon
npm run dev
```

El Daemon simula **10 dispositivos** (`-pc-01`, `-pc-02` y `-cam-01` a `-cam-08`) y envía un reporte por dispositivo cada 30 s; deben aparecer líneas `HTTP 201`. Aunque se vean dos procesos `node`, es una sola instancia: `tsx watch` supervisa y su proceso hijo envía los reportes.

### Paso 5: Dashboard (terminal 3)

```powershell
cd C:\Users\AmendCTR\Proyectos\IPSS\followup-dashboard
npm run build
npm start
```

Abre **`http://localhost:3000`**, no `127.0.0.1:3000`: la API solo autoriza ese origen.

## 3. Detener el sistema

Pulsa `Ctrl+C` en cada terminal, en orden inverso: Dashboard, Daemon y API. Deja PostgreSQL en ejecución.

Los datos se conservan en PostgreSQL. Al detener el Daemon, los dispositivos pasan a offline después de 3 intervalos y la API abre sus alertas «Sin conexión». Al volver a iniciarlo, se resuelven con el primer reporte de cada dispositivo.

## 4. Desarrollo o producción

| Comando | Qué hace | Cuándo usarlo |
|---|---|---|
| `npm run dev` | Servidor de desarrollo con recarga automática. Muestra el indicador «N» | Al modificar código |
| `npm run build` | Compila y fija las variables `NEXT_PUBLIC_*`. **No sirve la página** | Antes de `npm start` |
| `npm start` | Sirve el último build, sin recompilar | En la demostración |

> **No ejecutes `next dev` y `next build` a la vez en la misma carpeta.** Detén `npm run dev` antes de compilar.

## 5. Escenarios del Daemon

El Daemon activa escenarios mediante variables de entorno que se leen al iniciar ([README del Daemon](../../followup-daemon/README.md#variables-de-escenarios-opcionales)):
- `SCENARIO_HIGH_CPU_DEVICES` y `SCENARIO_HIGH_RAM_DEVICES`: CPU o RAM ≥ 85 % en cada medición.
- `SCENARIO_DISCONNECTED_DEVICES`: esos dispositivos dejan de reportar.

Se pueden fijar **solo para el proceso**, sin modificar el `.env`, porque las variables del proceso tienen prioridad sobre el archivo. En PowerShell, con el Daemon detenido:

```powershell
cd C:\Users\AmendCTR\Proyectos\IPSS\followup-daemon
$env:SCENARIO_HIGH_CPU_DEVICES = "followup-local-01-cam-03"
$env:SCENARIO_HIGH_RAM_DEVICES = "followup-local-01-pc-02"
npm run dev
```

Para quitarlos, cierra esa terminal o ejecuta `Remove-Item Env:SCENARIO_HIGH_CPU_DEVICES` (y las demás) antes de volver a iniciar.

**Demostración más rápida (opcional).** Con `$env:MONITOR_INTERVAL_MS = "5000"`, todo ocurre en segundos, y así se hizo la validación de D5:
- una anomalía se abre a los ~25 s (5 muestras) y se resuelve tras 3 muestras normales;
- un dispositivo pasa a offline a los 15 s.

Úsalo solo durante la demostración: al detener el Daemon, los dispositivos pasan a offline en 15 s.

# Parte II: demostración académica

**Duración:** 15 a 20 minutos, incluidas las esperas (menos con el intervalo de 5 s).

**Antes de empezar:**

- Completa la Parte I con el build de producción.
- Espera a que los 10 dispositivos aparezcan **Online**.
- Ten a la vista las terminales del Daemon y de la API, sin mostrar archivos `.env`.
- No recargues el navegador durante la parte en vivo: mostrar que se actualiza solo es parte de la demostración.

Ninguna acción borra datos. Las secciones B a D solo reinician procesos.

## A. Operación normal

| # | Qué hacer | Qué mostrar | Qué explicar |
|---|---|---|---|
| 1 | Mostrar las terminales | API escuchando y Daemon reportando `HTTP 201` | Flujo: Daemon → API → PostgreSQL → Dashboard |
| 2 | Resumen | 11 registros, 10 online; 2 computadores, 8 cámaras IP y 1 sin clasificar | Los contadores suman lo que entrega la API |
| 3 | Inventario | Tipo, estado, última comunicación, intervalo y métricas | El tipo se deduce del final del identificador; la API no lo informa |
| 4 | Fila `followup-local-01` | «Sin clasificar», offline, con alerta «Sin conexión» | Registro histórico de etapas anteriores; se conserva y no se oculta |
| 5 | Esperar un ciclo | CPU, RAM y disco cambian solos | Son **valores simulados**, no un diagnóstico. Un porcentaje alto, por sí solo, no es una anomalía |
| 6 | Indicador «Última consulta» y horas de cada sección | Avanzan cada ~5 s; las resueltas, cada 30 s | Polling coordinado: una ronda a la vez, cada fuente con su propia hora |
| 7 | Comparar con la API | `Invoke-RestMethod http://127.0.0.1:3001/api/v1/servers` | La pantalla muestra lo que responde la API |

## B. Anomalías

| # | Qué hacer | Qué mostrar | Qué explicar |
|---|---|---|---|
| 1 | Reiniciar el Daemon con `SCENARIO_HIGH_CPU_DEVICES` y `SCENARIO_HIGH_RAM_DEVICES` (sección 5) | Valores ≥ 85 % en esos dispositivos | Aún no hay alerta: la API exige una racha de muestras (5 por defecto) |
| 2 | Esperar la racha | Alertas «CPU alta» y «RAM alta» (Advertencia) con valor y umbral | La API las abre y las guarda en PostgreSQL |
| 3 | Inventario | «1 alerta activa» y «Anomalía» junto a la métrica afectada | Se resalta por la alerta, nunca por un umbral del dashboard |
| 4 | Filtro «Con alertas activas» | Solo los dispositivos con alertas | Los filtros no consultan la API ni cambian el resumen |

## C. Desconexión y recuperación

| # | Qué hacer | Qué mostrar | Qué explicar |
|---|---|---|---|
| 1 | Reiniciar el Daemon con `SCENARIO_DISCONNECTED_DEVICES=followup-local-01-cam-07` | cam-07 sigue Online; «Offline en X» disminuye | La API espera 3 intervalos sin reportes |
| 2 | Esperar | cam-07 pasa a **Offline** y aparece su alerta «Sin conexión» (Crítica) | Estado y alerta los decide la API. Pueden diferir unos segundos: el estado se calcula en cada consulta y la alerta en el barrido |
| 3 | Reiniciar el Daemon sin escenarios | cam-07 vuelve a Online; las alertas pasan a «Alertas resueltas · últimas 20» con su duración | Resolución automática de la API. El historial muestra solo las últimas 20 |

## D. Detener la API

| # | Qué hacer | Qué mostrar | Qué explicar |
|---|---|---|---|
| 1 | `Ctrl+C` en la terminal de la API | «Sin conexión con la API», «Inventario desactualizado», «Alertas desactualizadas» y cifras de alertas marcadas «Desactualizado» | Falló la consulta, no los dispositivos: se conservan los últimos datos válidos |
| 2 | Observar el inventario | Los dispositivos **no** pasan a Offline | El dashboard no inventa estados |
| 3 | `npm run start:prod` | Vuelve solo: «Conexión restablecida» | No hace falta pulsar «Reintentar» |

Si la API estuvo detenida más de 3 intervalos, al arrancar abre alertas «Sin conexión» transitorias que se resuelven con el siguiente reporte. Es el comportamiento B5-D2 de la API y queda en el historial.

## E. Sin riesgo: estados difíciles de provocar

En `/demostracion` se puede mostrar, sin tocar ningún servicio:

- **Fallo solo de `/alerts`** o **solo de `/servers`**: cada fuente es independiente.
- **Alertas desconocidas**: indicadores ausentes y filtro por alertas deshabilitado.
- **Divergencias**: alerta offline en un dispositivo online y alerta de un dispositivo que no figura en el inventario.
- **Error de la API (503)**, sin detener PostgreSQL. **Nunca lo detengas para la demostración.**
- **Sin equipos**, **Cargando** y **Varios equipos** (valores extremos y aviso de desfase de reloj).

No uses estos escenarios como prueba de que el sistema real se comportó así. Las pruebas reales están en [Pruebas y evidencias](pruebas-y-evidencias.md).

## Lista de verificación

**Antes de la demostración**

- [ ] `Get-Service postgresql-x64-19` indica `Running`
- [ ] La API muestra `API escuchando en http://127.0.0.1:3001`
- [ ] El Daemon muestra `HTTP 201`
- [ ] Hay un build reciente y `npm start` está activo, sin `next dev`
- [ ] El navegador está en `http://localhost:3000`, con los 10 dispositivos Online

**Al terminar**

- [ ] El Daemon se reinició sin escenarios y los dispositivos volvieron a Online
- [ ] Los servicios se detuvieron con `Ctrl+C` en orden inverso
