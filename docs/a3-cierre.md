# FollowUP `followup-dashboard`: cierre de la etapa A3

> **Documento histórico (2026-11-04).** Refleja el estado del dashboard al cerrar A3: un solo equipo y sin alertas. Lo superaron las etapas D1–D5 (2026-11-23), que incorporaron:
> - los 10 dispositivos simulados (computadores y cámaras IP);
> - las alertas persistentes y las anomalías de `GET /api/v1/alerts`;
> - el polling coordinado y los filtros.
>
> Por eso ya **no son vigentes** las filas de este documento que declaran fuera de alcance las «Alertas y umbrales de hardware», las «Cámaras» o la «Simulación de varios equipos». El estado actual está en el [README](../README.md), la [arquitectura](arquitectura.md) y [Pruebas y evidencias](pruebas-y-evidencias.md).

**Estado de este documento en su fecha: propuesta de cierre.** A3.10 y la etapa A3 se considerarán cerradas solo con la aprobación explícita del responsable del proyecto.

## 1. Resumen

A3 entregó un dashboard web conectado a datos reales. El flujo Daemon → API → PostgreSQL → Dashboard funciona y fue validado con un equipo, incluido el build de producción. Las métricas son simuladas y el sistema es académico y local.

La evidencia está en [Pruebas y evidencias](pruebas-y-evidencias.md).

## 2. Resultado por paso

| Paso | Resultado |
|---|---|
| A3.1 Auditoría y arquitectura | Completado |
| A3.2 Diseño visual | Completado |
| A3.3 Integración con la API | Completado |
| A3.4 Inventario y estados | Completado |
| A3.5 Estados online/offline | Absorbido por A3.4 |
| A3.6 Actualización automática | Completado y validado con el Daemon real |
| A3.7 Métricas actuales | Completado |
| A3.8 Validación integral | Completado: 10 escenarios E2E |
| A3.9 Refinamiento | Completado: pruebas permanentes, 4 correcciones y validación de producción |
| A3.10 Documentación y cierre | Este documento; pendiente de aprobación |

## 3. Decisiones aprobadas

- Next.js 16 con App Router, TypeScript estricto y Tailwind CSS.
- Consulta directa desde el navegador con un hook propio, sin SWR ni TanStack Query.
- Polling HTTP de 5 s, configurable, sin WebSockets ni SSE.
- El estado online/offline lo decide la API y no se recalcula en el frontend.
- Sin umbrales ni alertas de hardware; métricas identificadas como simuladas.
- Un solo equipo en A3; la simulación de varios se reserva para B1.
- `/demostracion` conserva los escenarios ficticios, separados de los datos reales.
- Se incorporaron pruebas automatizadas con `node:test`, sin dependencias nuevas.

## 4. Afirmaciones superadas durante la etapa

Los informes anteriores reflejaban el estado de su fecha. Lo siguiente **ya no es vigente**:

| Afirmación anterior | Estado actual |
|---|---|
| A3.1: el Daemon no envía reportes y bloquea A3.8 | Envía reportes desde su integración con la API |
| A3.1: la URL del Daemon apunta al puerto 3000 | Apunta a `http://127.0.0.1:3001` |
| A3.1: el README del Daemon menciona Firestore | Actualizado |
| A3.1: no incorporar pruebas automatizadas en A3 | Reemplazado en A3.9 por decisión del responsable |
| Instalación: 16 vulnerabilidades moderadas | `npm audit` informa 8 moderadas, 0 en producción |
| A3.2: tabla desde 768 px | Desde 1024 px (A3.9) |
| A3.2: 7 escenarios | 8: se agregó «Error de la API (503)» en A3.3 |
| A3.8, mensaje intermedio: 9 escenarios | Error de conteo; son 8 |

## 5. Matriz de estado final

| Elemento | Estado | Observación |
|---|---|---|
| Consulta de `GET /api/v1/servers` y validación | Implementado y validado | |
| Inventario, resumen, estados y última comunicación | Implementado y validado | |
| CPU, RAM y disco de la última muestra | Implementado y validado | Valores simulados |
| Polling, sin superposición, pausa por visibilidad | Implementado y validado | La pausa real se simuló en el navegador |
| Recuperación automática y datos desactualizados | Implementado y validado | |
| Clasificación de fallos y «Reintentar» | Implementado y validado | |
| `/demostracion` con 8 escenarios | Implementado y validado | |
| Build de producción con servicios reales | Implementado y validado | |
| Pruebas automatizadas del dashboard (28) | Implementado y validado | |
| Accesibilidad | Implementado con observaciones | Atributos revisados en el DOM, sin lector de pantalla real |
| Responsive | Implementado con observaciones | Emulación, más revisión manual en formato móvil. No hay prueba en dispositivo físico |
| Tabla a 1024 px | Implementado con observaciones | El `daemonId` puede partirse en dos líneas en anchos cercanos a 1024 px, sin perder información |
| Hook y servicio HTTP | Implementado con observaciones | Sin prueba automatizada; validados funcionalmente |
| Aviso de desfase de reloj | Implementado con observaciones | Verificado con datos ficticios y umbral copiado de la API |
| Endpoint de historial | Diseñado, no implementado | `listReports` existe en el almacenamiento de la API, sin ruta HTTP ([A1](../../followup-api/docs/a1-cierre.md)) |
| Gráficos e historial de métricas | Fuera del alcance de A3 | |
| WebSockets y SSE | Fuera del alcance de A3 | |
| Login, roles y usuarios | Fuera del alcance de A3 | |
| Alertas y umbrales de hardware | Fuera del alcance de A3 | |
| Cámaras, tiendas y monitoreo real del sistema operativo | Fuera del alcance de A3 | |
| Simulación de 3 a 5 equipos | Pendiente para etapas futuras | Reservada para B1 |
| Autenticación, TLS y claves por Daemon | Pendiente para etapas futuras | Antes de cualquier exposición |
| Actualizar el README de la API | Pendiente para etapas futuras | Ver sección 8 |
| Favicon y SVG de la plantilla | Pendiente para etapas futuras | Solo estético |

## 6. Limitaciones

- **Métricas simuladas:** valores aleatorios sin continuidad entre muestras. No sirven para evaluar un equipo.
- **Alcance académico y local:** la API escucha en `127.0.0.1` y se validó con un solo equipo real.
- **Accesibilidad:** sin prueba con lector de pantalla real.
- **Móvil:** sin prueba en dispositivo físico.
- **Pruebas no automatizadas:** ver [Pruebas y evidencias](pruebas-y-evidencias.md#9-lo-que-no-se-verificó).
- **Sin instalación limpia comprobada** en esta etapa.
- **Sin historial en el navegador:** se conserva solo la última respuesta, y se pierde al recargar.
- **Desfase duplicado:** el umbral de 5 minutos está copiado de la API.
- **Tiempos relativos:** avanzan a saltos, con cada respuesta.
- **Un fallo de validación rechaza la respuesta completa,** aunque afecte a un solo equipo.

## 7. Seguridad

### Dependencias del dashboard (`npm audit`, 2026-11-04)

| Dependencia | Severidad | Uso | Explotación en este contexto |
|---|---|---|---|
| `minimatch` 10.2.6 ([GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)) | Moderada | Solo desarrollo | Muy baja: la usa ESLint con patrones del propio proyecto |
| 7 paquetes de la cadena de `eslint-config-next` | Moderada, heredada | Solo desarrollo | Igual |

- **Con `npm audit --omit=dev`: 0 vulnerabilidades.**
- **Riesgo aceptado:** no se corrige por ahora. La solución que propone npm baja `eslint-config-next` a 15.5.29, que no corresponde a Next 16. Conviene revisarlo cuando se actualice ese paquete.
- La clasificación se basa en el título del aviso y en el árbol de dependencias, no en un análisis técnico detallado.
- Solo se auditó el dashboard. La API y el Daemon no se auditaron en A3.

### Comprobaciones realizadas

- El frontend solo lee variables `NEXT_PUBLIC_*`; no contienen secretos.
- El bundle del navegador no contiene `DAEMON_API_KEY`, `PGPASSWORD` ni `Bearer`.
- Los registros revisados no muestran la clave, y el Daemon la registra como `[clave oculta]`.
- Los mensajes de error no incluyen trazas ni datos internos.

### Antes de exponer el sistema fuera del entorno local

Hoy **no debe exponerse**. Como mínimo haría falta:

1. TLS en la API y en el dashboard.
2. Autenticación en `GET /api/v1/servers` y en el dashboard. El endpoint actual es público, y el navegador no debe recibir secretos en variables públicas, así que probablemente haría falta una capa intermedia en el servidor.
3. Claves por Daemon, con revocación individual, en lugar de una clave compartida.
4. Límite de solicitudes en la API.
5. CORS restringido al origen real, y a `GET` si el dashboard es el único cliente de navegador.
6. Desactivar o proteger Swagger (`/api/docs`).
7. Encabezados de seguridad, gestión de secretos y revisión de dependencias de la API y el Daemon.

## 8. Diferencia conocida con el README de la API

El [README de `followup-api`](../../followup-api/README.md) quedó desactualizado respecto de esta etapa: lista como fuera de alcance el envío del Daemon y el dashboard, y dice que el Daemon real todavía no envía reportes. **Esas partes ya no son vigentes.**

No se modificó porque A3.10 excluye cambios en la API. Corregirlo requiere una autorización aparte.

## 9. Pendientes

| Pendiente | Prioridad | Requiere |
|---|---|---|
| Respaldar el trabajo con Git | Alta, antes de continuar | Acción del responsable |
| Actualizar el README de la API | Media | Autorización |
| Revisión con lector de pantalla y dispositivo físico | Media | Acción manual |
| Instalación limpia en otro equipo o carpeta | Media | Autorización |
| Ensayo humano de la demostración completa | Media | Acción manual |
| Simulación de varios equipos | Según plan | B1 |
| Revisar `eslint-config-next` cuando haya versión corregida | Baja | Autorización |
| Favicon propio y retiro de SVG sin uso | Baja | Autorización |
| Auditoría de dependencias de la API y el Daemon | Baja | Autorización |

## 10. Propuesta de cierre

Se propone cerrar A3.10 y la etapa A3, porque:

- el flujo extremo a extremo está validado con un equipo, en desarrollo y en producción;
- la documentación fue contrastada con el código y sus comandos se comprobaron;
- las limitaciones y los riesgos están declarados;
- no hay defectos bloqueantes conocidos.

**La decisión corresponde al responsable del proyecto.**
