# Guía de ejecución y demostración

Esta guía usa Windows PowerShell y las rutas del equipo de desarrollo; ajústalas si el proyecto está en otra carpeta. Los comandos se comprobaron en el orden indicado el 2026-11-04 (ver [Pruebas y evidencias](pruebas-y-evidencias.md#8-verificación-de-esta-guía)).

# Parte I: ejecución

## 1. Preparación inicial (una sola vez)

| Componente | Qué debe estar listo | Dónde está explicado |
|---|---|---|
| PostgreSQL y API | Roles, bases, migraciones aplicadas y `.env` completo | [README de la API](../../followup-api/README.md) |
| Daemon | `.env` con la **misma** `DAEMON_API_KEY` que la API | [README del Daemon](../../followup-daemon/README.md) |
| Dashboard | `npm install` y `.env.local` | [README del dashboard](../README.md#instalación) |

La API se ejecuta desde `dist/`. Si `dist/` no existe, o si cambió el código de la API, ejecuta `npm run build` en `followup-api` antes de iniciarla.

Nunca copies ni muestres el contenido de los archivos `.env` durante una demostración.

## 2. Orden de arranque

Usa **una terminal por servicio** y déjalas abiertas.

### Paso 1: PostgreSQL

En este equipo es un servicio de Windows de inicio automático. Solo hay que comprobarlo:

```powershell
Get-Service postgresql-x64-18
```

Debe indicar `Running`. Comprobación opcional, de solo lectura:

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
```

Debe responder con `generatedAt`, `offlineAfterMissedIntervals` y `servers`. Si el Daemon arranca antes de que la API esté lista, pierde su primera muestra y el equipo tarda 30 s más en reportar.

### Paso 4: Daemon (terminal 2)

```powershell
cd C:\Users\AmendCTR\Proyectos\IPSS\followup-daemon
npm run dev
```

Debe aparecer `Reporte enviado: HTTP 201 created` cada 30 s. Aunque se vean dos procesos `node`, es una sola instancia: `tsx watch` supervisa y su proceso hijo envía los reportes.

### Paso 5: Dashboard (terminal 3)

```powershell
cd C:\Users\AmendCTR\Proyectos\IPSS\followup-dashboard
npm run build
npm start
```

Abre **`http://localhost:3000`**, no `127.0.0.1:3000`: la API solo autoriza ese origen.

## 3. Detener el sistema

Pulsa `Ctrl+C` en cada terminal, en orden inverso: Dashboard, Daemon y API. Deja PostgreSQL en ejecución.

Los datos se conservan en PostgreSQL. Si el Daemon estuvo detenido más de 90 s, al volver a iniciar el equipo aparece primero como offline, con su última muestra, hasta que llegue un reporte nuevo.

## 4. Desarrollo o producción

| Comando | Qué hace | Cuándo usarlo |
|---|---|---|
| `npm run dev` | Servidor de desarrollo con recarga automática. Muestra el indicador «N» | Al modificar código |
| `npm run build` | Compila y fija las variables `NEXT_PUBLIC_*`. **No sirve la página** | Antes de `npm start` |
| `npm start` | Sirve el último build, sin recompilar | En la demostración |

> **No ejecutes `next dev` y `next build` a la vez en la misma carpeta.** Detén `npm run dev` antes de compilar. Durante las pruebas, un `next dev` se detuvo sin dejar registro en un momento cercano a un `next build`. La causa no se pudo confirmar, y otros builds anteriores no lo habían afectado, pero evitarlo no tiene costo.

# Parte II: demostración académica

**Duración:** 10 a 15 minutos, incluidas las esperas.

**Antes de empezar:**

- Completa la Parte I con el build de producción.
- Espera a que `followup-local-01` aparezca **Online**.
- Ten a la vista las terminales del Daemon y de la API, sin mostrar archivos `.env`.
- No recargues el navegador durante la parte en vivo: mostrar que se actualiza solo es parte de la demostración.

Ninguna acción borra datos. Las de la sección B y C solo detienen un proceso, que se vuelve a iniciar.

## A. Sin alterar el entorno

| # | Qué hacer | Qué mostrar | Qué explicar |
|---|---|---|---|
| 1 | Mostrar las terminales | API escuchando y Daemon reportando | Flujo: Daemon → API → PostgreSQL → Dashboard |
| 2 | Terminal del Daemon | `Reporte enviado: HTTP 201 created` | Cada reporte se guarda en PostgreSQL |
| 3 | Dashboard, tarjetas de resumen | Registrados, Online y Offline | Los contadores suman el estado que entrega la API |
| 4 | Dashboard, inventario | `daemonId`, registro, última comunicación e intervalo | Son datos reales de comunicación |
| 5 | Esperar hasta 30 s | CPU, RAM y disco cambian solos | Son **valores simulados**, no un diagnóstico. Un porcentaje alto no indica una falla |
| 6 | Observar «Última consulta» | Avanza cada 5 s | Polling: una consulta a la vez, sin recargar |
| 7 | Comparar con la API | `Invoke-RestMethod http://127.0.0.1:3001/api/v1/servers` | La pantalla muestra lo que responde la API |
| 8 | Abrir `/demostracion` | Los 8 escenarios y la insignia «Datos demostrativos» | Datos ficticios, separados de los reales. No consulta la API ni escribe en PostgreSQL |
| 9 | Volver a `/` con «Ver datos reales» | Datos reales | Vuelve a consultar la API |

## B. Detener el Daemon

Muestra online → offline → online y la conservación de la última muestra.

| # | Qué hacer | Qué mostrar | Qué explicar |
|---|---|---|---|
| 1 | `Ctrl+C` en la terminal del Daemon | El equipo sigue Online; «Offline en X» disminuye | La API espera 3 intervalos sin reportes |
| 2 | Esperar hasta unos 95 s | Cambia solo a **Offline** (1/0/1) | 90 s de umbral más hasta un ciclo de consulta. El estado lo calcula la API |
| 3 | Observar las métricas | Atenuadas, sin cambiar | Es la última muestra recibida, no una medición actual |
| 4 | Observar el indicador | Sigue «API conectada» | La API funciona: el que no reporta es el equipo |
| 5 | `npm run dev` en esa terminal | Vuelve a **Online** en segundos, con métricas nuevas | Recuperación sin recargar la página |

## C. Detener la API

Muestra la pérdida de conexión y la recuperación automática.

| # | Qué hacer | Qué mostrar | Qué explicar |
|---|---|---|---|
| 1 | `Ctrl+C` en la terminal de la API | «Sin conexión con la API» y «Datos desactualizados» | Falló la consulta, no el equipo |
| 2 | Observar el inventario | El equipo **no** pasa a Offline | El dashboard no inventa estados: no sabe qué ocurre |
| 3 | Terminal del Daemon | `API no disponible` en sus intentos | El Daemon sigue funcionando y no reenvía esas muestras |
| 4 | `npm run start:prod` en la terminal de la API | Vuelve solo: «Conexión restablecida» | No hace falta pulsar «Reintentar» |
| 5 | Esperar el siguiente reporte | Métricas nuevas | El sistema queda como al inicio |

## D. Sin riesgo: estados difíciles de provocar

En `/demostracion` se puede mostrar, sin tocar ningún servicio:

- **Error de la API (503)**, sin detener PostgreSQL. **Nunca lo detengas para la demostración.**
- **Sin equipos** y **Cargando**.
- **Varios equipos**, con valores extremos de 0 % y 100 % y el aviso de desfase de reloj.

No uses estos escenarios como prueba de que el sistema real se comportó así. Las pruebas reales están en [Pruebas y evidencias](pruebas-y-evidencias.md).

## Lista de verificación

**Antes de la demostración**

- [ ] `Get-Service postgresql-x64-18` indica `Running`
- [ ] La API muestra `API escuchando en http://127.0.0.1:3001`
- [ ] El Daemon muestra `HTTP 201 created`
- [ ] Hay un build reciente y `npm start` está activo, sin `next dev`
- [ ] El navegador está en `http://localhost:3000`, con el equipo Online

**Al terminar**

- [ ] El equipo volvió a Online después de las secciones B y C
- [ ] Los servicios se detuvieron con `Ctrl+C` en orden inverso
