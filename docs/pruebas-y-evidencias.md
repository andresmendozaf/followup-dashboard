# Pruebas y evidencias

Reúne los resultados obtenidos durante A3.

| Tipo | Significado |
|---|---|
| **Automatizada** | Se repite con un comando y está en el repositorio correspondiente |
| **Funcional** | Se ejecutó en un navegador con scripts temporales de observación, que no forman parte del proyecto |
| **Histórica** | Resultado de una fecha anterior, no repetido en la última verificación |

Las fechas corresponden a 2026. Las horas de los eventos están en UTC; la pantalla muestra hora de Chile (UTC−3).

## 1. Pruebas automatizadas

Última ejecución: 2026-11-04.

| Proyecto | Comando | Resultado | Usa PostgreSQL |
|---|---|---|---|
| Dashboard | `npm test` | 28/28 | No |
| Dashboard | `npx tsc --noEmit`, `npm run lint`, `npm run build` | Sin errores | No |
| API | `npm test` | 388/388 | No |
| API | `npm run test:e2e` | 76/76 | No |
| API | `npm run lint` | Sin errores | No |
| Daemon | `npm test` | 41/41 | No |
| Daemon | `npx tsc --noEmit` | Sin errores | No |

**Pruebas del dashboard** ([`tests/`](../tests)):

| Archivo | Pruebas | Qué cubre |
|---|---|---|
| `cicloConsultas.test.mjs` | 9 | Programación, sin superposición, limpieza, recuperación, visibilidad |
| `entorno.test.mjs` | 4 | Intervalo y URL de la API |
| `utilidades.test.mjs` | 7 | Formato, tiempos, desfase de reloj, resumen |
| `validarRespuestaServidores.test.mjs` | 8 | Contrato, valores extremos, datos inválidos, duplicados |

**No ejecutadas en A3:** `npm run test:pg` de la API usa la base de pruebas; se mantiene la evidencia de [A2](../../followup-api/docs/a2-cierre.md).

## 2. Validación E2E (A3.8, 2026-11-03)

Funcional, con `next dev`. La validación con el build de producción está en la sección 3.

| ID | Escenario | Resultado | Evidencia |
|---|---|---|---|
| E2E-01 | Inicio | Aprobado | `db:check`: PostgreSQL 18.6, UTF8. API con `STORAGE=postgres` |
| E2E-02 | Envío | Aprobado | 113 reportes HTTP 201, sin duplicados ni conflictos, cada 30,0 a 30,1 s |
| E2E-03 | Persistencia | Aprobado (A3.6) | Datos presentes tras reiniciar la API |
| E2E-04 | Inventario | Aprobado | 8/8 campos coinciden con la API, en tabla y tarjeta |
| E2E-05 | Online/offline | Aprobado (A3.6) | Offline a las 19:49:40 (`offlineAt` 19:49:36); Online a las 19:50:21 |
| E2E-06 | Caída de la API | Aprobado | Caída real en A3.6 y regresión simulada en A3.8 |
| E2E-07 | Demostración | Aprobado | 8 escenarios, 0 solicitudes a la API en 20 s |
| E2E-08 | Responsive y accesibilidad | Aprobado, con observaciones | Emulación; atributos revisados en el DOM |
| E2E-09 | Errores | Aprobado | Ver sección 5 |
| E2E-10 | Calidad | Aprobado | Ver sección 1 |

**Una sola instancia del Daemon:** los dos procesos `node` son `tsx watch` y su proceso hijo. Se confirmó por la jerarquía de procesos y por la cadencia de 30 s.

## 3. Producción con servicios reales (A3.9, 2026-11-04)

Funcional, con `npm run build` y `npm start` en :3000, API, Daemon y PostgreSQL reales.

| Prueba | Resultado |
|---|---|
| Pantalla contra API | 8/8 campos en tabla (1280 px) y tarjeta (393 px) |
| Indicador «N» de desarrollo | Ausente |
| Persistencia | Antes del primer reporte nuevo, la pantalla mostraba los datos guardados el día anterior |
| Online → offline | `offlineAt` 18:21:02; pantalla Offline a las 18:21:06, con la última muestra visible |
| Offline → online | Reporte a las 18:22:04; pantalla Online a las 18:22:07 |
| Caída real de la API | «Sin conexión», datos conservados, el equipo no pasó a offline |
| Recuperación automática | A las 18:22:48, sin pulsar nada |
| Polling | Cada 5 s; como máximo 1 solicitud a la vez |
| «Reintentar» con el fallo activo | Consulta a los 3 ms; sigue «Sin conexión» |
| «Reintentar» con la API respondiendo | Consulta a los 2 ms; «Conexión restablecida» |
| Tres clics seguidos | Sin consultas superpuestas |
| Región anunciada del indicador | 0 cambios en 16 s, mientras la hora visible avanzaba |

En las pruebas de «Reintentar», el fallo se simuló solo en el navegador, sin tocar la API.

## 4. Responsive

Funcional, en emulación con Edge. Revisado en A3.9.

| Ancho | Vista | Resultado |
|---|---|---|
| 1280 y 1024 px | Tabla | Sin cortes ni desbordamiento |
| 1023 y 768 px | Tarjetas | Sin desbordamiento |
| 420 px | Tarjetas | Sin desbordamiento; los títulos del resumen se ajustan en varias líneas |
| 393 px | Tarjetas | Sin desbordamiento |
| 320 px | Tarjetas | Sin desbordamiento |
| Modo oscuro (1280 y 393 px) | Tabla y tarjetas | Legible |

Las capturas a 320 y 420 px y las de modo oscuro son anteriores a los ajustes C2 y C3 de A3.9. Esos ajustes no afectan a esos anchos, salvo el aviso de desfase, que quedó corregido.

**Revisión manual del responsable (A3.2 y A3.3):** escritorio y formato móvil de 393 px.

## 5. Manejo de errores y recuperación

| Caso | Automatizada | Funcional en navegador |
|---|---|---|
| API inaccesible | — | Real (A3.6 y A3.9) |
| HTTP 503, 500 | — | Intercepción con el polling activo (A3.8) |
| Estructura inválida, `daemonId` duplicado | Sí | Intercepción (A3.8) |
| Cuerpo no JSON | — | Intercepción (A3.8) |
| Tiempo agotado sin respuesta | — | Intercepción (A3.8) |
| Tiempo agotado durante el cuerpo | — | Servidor simulado, antes y después de la corrección (A3.9) |
| Intervalo o URL inválidos | Sí | — |
| Recuperación después de fallos | Sí (ciclo) | Real (A3.6 y A3.9) |

En todos los fallos con datos previos, el equipo conservó su estado anterior y la pantalla indicó «Datos desactualizados».

## 6. Defectos encontrados y corregidos

| ID | Defecto | Corrección | Comprobación |
|---|---|---|---|
| C1 | La región anunciada del indicador cambiaba cada 5 s | Solo el estado queda en la región anunciada | 0 cambios en 16 s (DOM) |
| C2 | A 768 px la columna Disco quedaba cortada | Tabla desde 1024 px | Medición a 768, 1023, 1024 y 1280 px |
| C3 | El aviso de desfase se veía partido | Ajuste de estilo | Capturas |
| C4 | Un timeout durante el cuerpo se informaba como «JSON inválido» | Se clasifica como tiempo agotado | Reproducido antes y verificado después |
| L1 | El ciclo no se puede reiniciar después de detenerlo. **No es alcanzable:** el hook crea una instancia nueva | Solo se documentó en el código | Prueba exploratoria |

## 7. Capturas

Son capturas reales. Las de A3.6 se tomaron con `next dev` (se ve el indicador «N») y son anteriores a los ajustes de textos de A3.7 y a C1–C3. **Las de `/demostracion` muestran datos ficticios.**

| Archivo | Muestra | Etapa y modo |
|---|---|---|
| [`01-online-1024px-produccion.png`](evidencias/01-online-1024px-produccion.png) | Equipo real online a 1024 px | A3.9, producción |
| [`02-offline-escritorio.png`](evidencias/02-offline-escritorio.png) | Equipo real offline, con su última muestra | A3.6, desarrollo |
| [`03-caida-api.png`](evidencias/03-caida-api.png) | API detenida y datos desactualizados | A3.6, desarrollo |
| [`04-recuperacion-api.png`](evidencias/04-recuperacion-api.png) | Conexión normal después de reiniciar la API | A3.6, desarrollo |
| [`05-movil-393px.png`](evidencias/05-movil-393px.png) | Tarjeta real a 393 px | A3.6, desarrollo |
| [`06-demostracion-768px.png`](evidencias/06-demostracion-768px.png) | Tarjetas a 768 px, **ficticio** | A3.9, producción |
| [`07-demostracion-1024px.png`](evidencias/07-demostracion-1024px.png) | Tabla a 1024 px con valores extremos, **ficticio** | A3.9, producción |
| [`08-oscuro-escritorio.png`](evidencias/08-oscuro-escritorio.png) | Modo oscuro, **ficticio** | A3.9, producción |
| [`09-oscuro-movil.png`](evidencias/09-oscuro-movil.png) | Modo oscuro a 393 px, **ficticio** | A3.9, producción |

Los registros de ejecución y los scripts de observación estaban en una carpeta temporal y **no se conservaron en el proyecto**. Sus resultados están resumidos aquí.

## 8. Verificación de esta guía

Ejecutada en A3.10, el 2026-11-04, siguiendo la [guía](guia-ejecucion-y-demostracion.md) en su orden, con el build de producción y los servicios reales. La observación se hizo en Edge sin interfaz gráfica, sin recargar la página.

| Paso de la guía | Resultado |
|---|---|
| `Get-Service postgresql-x64-18` | `Running` |
| `npm run db:check` | PostgreSQL 18.6; requisitos cumplidos |
| API con `npm run start:prod` | `API escuchando en http://127.0.0.1:3001` |
| `Invoke-RestMethod` antes del Daemon | Respondió, con `followup-local-01` offline desde los datos guardados |
| Daemon con `npm run dev` | Primer reporte `HTTP 201 created`, sin perder la primera muestra |
| Dashboard con `npm run build` y `npm start` | HTTP 200 |
| Sección A: datos en vivo | Equipo Online; métricas actualizadas solas y coincidentes con la API; 7 consultas cada 5 s, como máximo 1 a la vez |
| Sección A: `/demostracion` | 8 escenarios, insignia presente, enlace a `/` y 0 solicitudes a la API en 7 s |
| Sección B: detener el Daemon | `offlineAt` 18:45:06; pantalla Offline a las 18:45:08, con la última muestra |
| Sección B: reiniciar el Daemon | Reporte a las 18:45:38; pantalla Online a las 18:45:43 |
| Sección C: detener la API | «Sin conexión» y datos desactualizados; el equipo no pasó a Offline; 7 reintentos cada 5 s; el Daemon registró `API no disponible` |
| Sección C: reiniciar la API | API lista a las 18:46:31; pantalla «Conexión restablecida» a las 18:46:33, sin pulsar «Reintentar» |
| README: `npm run dev` | `/` y `/demostracion` responden HTTP 200 |
| Pruebas de la sección 1 | Repetidas ese día, con los mismos resultados |
| Diagramas de [arquitectura](arquitectura.md) | Renderizados sin errores |
| Enlaces, scripts, variables y datos citados | Contrastados por script contra el proyecto |
| Secretos | Ninguno en los documentos, en el bundle ni en los registros de la verificación |

**Diferencias con la ejecución manual de la guía:**

- Los servicios se detuvieron terminando el proceso, no con `Ctrl+C`, porque se ejecutaron en segundo plano. La guía indica `Ctrl+C`, que no se comprobó en esta verificación.
- No se repitieron `npm install` ni `npm run build` de la API: `dist/` ya existía y no hubo cambios en su código.
- La observación fue automatizada. Falta una ejecución humana de la demostración completa.

## 9. Lo que no se verificó

- Lector de pantalla real (NVDA, Narrador). Se revisaron los atributos en el DOM.
- Dispositivo móvil físico. Se usó emulación, además de la revisión manual del responsable en formato móvil.
- Instalación limpia con `npm install` o `npm ci` en esta etapa, porque instalar no estaba autorizado.
- Otros navegadores distintos de Edge. La consulta usa `AbortSignal.any`, que requiere un navegador moderno.
- `test:pg` de la API en A3.

**Sin prueba automatizada:** `obtenerServidores`, `useServidores` y el botón «Reintentar». Usan el alias `@/` o necesitan un navegador; se validaron con pruebas funcionales. Las pruebas `.mjs` tampoco pasan por TypeScript.
