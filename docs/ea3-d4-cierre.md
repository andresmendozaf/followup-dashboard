# EA3-D4: cierre de salud operativa, completitud y resumen general

**Fecha:** 2026-11-30. **Destinatario:** IA_CEO (informe consolidado de D4 y D5). **Estado:** 12/12 criterios cumplidos; D5 continúa según la orden.

## 1. Resumen

- **Salud operativa (`/salud`):** cuarta área de la navegación, ya habilitada. Muestra el estado de la API según `GET /api/v1/health` y la completitud del monitoreo de todos los dispositivos.
- **Completitud:** por dispositivo y período, en `/salud` (todos o uno) y en el detalle de cada dispositivo, con el mismo período que el histórico.
- **Resumen general:** conserva todo lo anterior y suma accesos a las otras áreas, sin consultas nuevas.

| Verificación | Resultado |
|---|---|
| Pruebas | **186/186** (+12) |
| TypeScript, lint y build normal | Sin errores |
| Validación funcional y visual con datos sintéticos | **32/32** |

## 2. Funcionalidades

### 2.1 Salud operativa de la API

| Aspecto | Implementación |
|---|---|
| Fuente | Solo `GET /api/v1/health` (200 `{status:"ok"}` o 503). No se muestran versiones, PostgreSQL por dentro, Daemon ni dispositivos: el endpoint no los informa |
| Estados | Comprobando · **API operativa** · **La API informa un problema** (503: accesible, almacenamiento no disponible) · **Respuesta inesperada** (otro código o cuerpo fuera del contrato) · **API inaccesible** (red, CORS o tiempo agotado: no se sabe nada) · configuración inválida |
| Datos | API accesible (sí, no o desconocido), almacenamiento (contestó, no disponible según la API o desconocido), última comprobación y última satisfactoria, y registro de las 10 comprobaciones de la sesión |
| Frecuencia | Al abrir la vista y luego **cada 30 s**, con el ciclo existente: nunca hay dos comprobaciones a la vez, se pausa con la pestaña oculta y se cancela al salir. Botón «Comprobar ahora». **Solo esta vista consulta `/health`**: las demás ya saben si la API responde por su propio polling |

**Por qué 30 s.** Es el intervalo de reporte del Daemon: comprobar más seguido no aporta información operativa nueva, y una caída se detecta en menos de un intervalo.

### 2.2 Completitud del monitoreo

| Aspecto | Implementación |
|---|---|
| Selección | Todos los dispositivos (tabla resumen) o uno (detalle). Períodos 1 h, 6 h, 24 h, 7 d, 30 d o personalizado. **Hasta 31 días** (límite de la API): uno mayor se explica y no se consulta |
| Consultas | Una por dispositivo, **como máximo 4 a la vez**, solo al abrir o al cambiar el período o la selección. Sin polling. Gana la última consulta |
| Tabla | Evaluación, porcentaje, recibidas, esperadas, faltantes (y si son estimadas), períodos sin reportes (y si la lista está truncada), limitaciones y, aparte, la **conectividad actual** con la hora de la API |
| Detalle | Porcentaje, ventana evaluada, las cinco cifras (recibidas **medidas**; esperadas, cubiertas, faltantes y adicionales **inferidas**), intervalos declarados, limitaciones explicadas, retención (`AvisoDisponibilidad`) y tabla de **períodos sin reportes tal como los entrega la API** (abiertos o con faltantes estimados) |
| Distinciones | Completitud ≠ conectividad actual (columna y texto separados). Sin información: «Indeterminada» y «—». Indeterminado: motivo de la API. Retención: «Período conservado en parte», sin inferir pérdidas. Un período sin reportes no es una desconexión confirmada |
| Nulos | `completenessPct` y los conteos `null` se muestran como «—» con texto para lectores de pantalla («sin evaluar», «sin porcentaje»). **Nunca 0**. Un 0 real (por ejemplo, 0 recibidas) sí se muestra |
| Sin recalcular | El dashboard no calcula porcentajes, faltantes ni períodos; solo da formato |

### 2.3 Resumen general y navegación

- Navegación definitiva con cuatro áreas habilitadas: Resumen general, Dispositivos, Alertas y Salud operativa. Se retiró «Próximamente».
- El resumen mantiene el orden anterior: cifras, alertas e inventario. Suma tres accesos: dispositivos, centro de alertas, y salud operativa con enlace directo a la completitud.
- **No se agregaron indicadores de completitud al resumen.** Habrían exigido 10 consultas más en cada visita o un agregado propio sin contrato que lo respalde; los accesos llevan a esa información.
- `/demostracion` no muestra accesos (solo datos reales).

## 3. Archivos

**Nuevos**

| Tipo | Archivos |
|---|---|
| Ruta | `src/app/salud/page.tsx` (por solicitud, con `connection()`) |
| Componentes | `src/componentes/salud/EstadoSaludApi.tsx`, `src/componentes/completitud/` (`CompletitudFlota`, `CompletitudDispositivo`, `DetalleCompletitud`) y `src/componentes/panel/AccesosAreas.tsx` |
| Lógica | `src/utilidades/salud.ts`, `src/utilidades/completitud.ts` y `src/hooks/useSalud.ts` |
| Pruebas | `tests/d4SaludCompletitud.test.mjs` (12) |
| Evidencias | `docs/evidencias/25` a `30-ea3d4-*.png` y `ea3-d4-validacion-funcional.json` |

**Modificados**
- `NavegacionPrincipal`: Salud operativa habilitada.
- `rutas.ts`: `RUTA_SALUD` y `RUTA_COMPLETITUD`.
- `PanelGlobal`: accesos.
- `SeccionHistorica`: completitud del período.
- `SelectorPeriodo`: opciones `conIntervalo` y `nombre`; sin cambios por defecto.

Sin dependencias nuevas. Sin cambios en la API, el Daemon ni PostgreSQL.

## 4. Pruebas

| Momento | Pruebas | Resultado |
|---|---|---|
| Cierre de EA3-D3 | 174 | 174 aprobadas |
| Cierre de EA3-D4 | **186** (+12) | **186 aprobadas**, 0 omitidas, ninguna eliminada ni debilitada |

Las nuevas cubren:
- **Diagnóstico de salud:** cada tipo de fallo; 503 frente a red; recuperación; registro acotado.
- **Completitud:** porcentaje tal como llega; null ≠ 0; indeterminada; sin esperadas; períodos truncados y abiertos; textos de todas las limitaciones; límite de 31 días.
- **Consultas:** concurrencia limitada con orden y cancelación.
- **Rutas** de la nueva área.

## 5. Validación HTTP con datos sintéticos y visual

**Instancia aislada:**
- `dist/` de la API en `127.0.0.1:3101` con `STORAGE=memory`, sin `.env` y con una clave aleatoria temporal, ya eliminada.
- Aislamiento verificado antes de enviar datos: registro «Almacenamiento en memoria», 0 conexiones al 5432, API real detenida, 0 servidores y sin avisos de variables PG.

**Datos:** los mismos 7140 reportes reproducibles de D2, enviados por `POST /api/v1/reports`, incluido el hueco de 30 min de cam-05. Además, cam-07 queda desconectada y cam-08 se desconecta y se recupera.

**Entorno de prueba:** dashboard compilado contra la instancia en `localhost:3100` y Edge 158 sin interfaz. Después se recompiló con la configuración normal; el build final no contiene la URL de prueba.

| # | Comprobación | Resultado |
|---|---|---|
| 1 | Cuatro áreas habilitadas; Salud operativa activa en su ruta | Aprobado (2) |
| 2 | Resumen: accesos; cifras iguales a `/servers` (10/9/1); **0 consultas** de salud o completitud | Aprobado (3) |
| 3 | Salud «API operativa» con `/health = ok`; una comprobación al abrir; **1 en 31,5 s** (cada 30 s); «Comprobar ahora» hace una | Aprobado (4) |
| 4 | **503** (respuesta simulada en el navegador por DevTools; la memoria siempre está disponible): «La API informa un problema», accesible, almacenamiento no disponible, conserva la última satisfactoria; recuperación y registro | Aprobado (2) |
| 5 | **API detenida de verdad:** «API inaccesible», almacenamiento «Desconocido»; reiniciada: «API operativa» | Aprobado (2) |
| 6 | Flota 24 h: 10 consultas, **máximo 4 simultáneas**; evaluación, porcentaje, recibidas, esperadas, faltantes y períodos **idénticos a la API** en los 10 | Aprobado (2) |
| 7 | **Sin polling** de completitud: 0 consultas en 31,5 s | Aprobado |
| 8 | cam-05: porcentaje, inicios y orden de los períodos sin reportes, limitaciones y retención iguales a la API; una consulta | Aprobado (2) |
| 9 | cam-07: período abierto (`endedByReport: false`) indicado | Aprobado |
| 10 | Período sin datos: las 10 «Indeterminada», «—» con texto accesible, **ningún «0 %»**; igual a la API | Aprobado (2) |
| 11 | Período de 40 días: mensaje de límite y 0 consultas | Aprobado |
| 12 | Detalle del dispositivo: completitud del período del histórico igual a la API; al cambiar el período, 1 consulta nueva | Aprobado (2) |
| 13 | `/demostracion`: sin accesos ni consultas | Aprobado |
| 14 | Las cuatro áreas y el detalle a 1280×720, 1366×768 y 1920×1080, en claro y oscuro: sin desbordamiento de página **ni de tablas** | Aprobado (6) |
| 15 | Consola del navegador sin errores | Aprobado |
| | **Total** | **32/32** |

**Defecto encontrado y corregido.** En la tabla de completitud:
- los identificadores se partían a mitad;
- los códigos de limitación, en monoespaciada, recargaban cada fila.

Ahora los identificadores no se cortan, y se usan etiquetas breves en español; el código y su explicación quedan en el `title` y en el detalle. Se agregó a la validación la comprobación de tablas con desplazamiento interno y se repitió completa (30/30 más 2 de caída).

**Evidencias:**

| Archivo | Muestra |
|---|---|
| `25-ea3d4-resumen-accesos-1366x768.png` | Resumen general con accesos |
| `26-ea3d4-salud-completitud-claro-1366x768.png` | Salud operativa y completitud de la flota |
| `27-ea3d4-salud-503-simulada-1280x720.png` | 503 simulado: «La API informa un problema» |
| `28-ea3d4-completitud-detalle-cam05-1366x768.png` | Detalle de cam-05: limitaciones, retención y dos períodos sin reportes |
| `29-ea3d4-detalle-completitud-oscuro-1280x720.png` | Detalle del dispositivo con su completitud, en oscuro |
| `30-ea3d4-salud-oscuro-1920x1080.png` | Salud operativa en oscuro, con la tabla corregida |

La captura de la API inaccesible salió con un ancho incorrecto (la emulación de la resolución se pierde entre sesiones de DevTools) y se descartó. La comprobación funcional sí está en el JSON, y la captura real se toma en D5.

## 6. Criterios de aceptación

| ID | Criterio | Resultado | Evidencia |
|---|---|---|---|
| CA-D4-01 | Salud operativa habilitada y funcional | **Cumplido** | §5 #1, #3; capturas 26 y 30 |
| CA-D4-02 | Consumo correcto del endpoint de salud | **Cumplido** | §5 #3; sin parámetros, `validarRespuestaSalud` |
| CA-D4-03 | Conexión frente a estado informado | **Cumplido** | §5 #4–5; pruebas de diagnóstico |
| CA-D4-04 | Completitud por dispositivo y período | **Cumplido** | §5 #6, #8, #11, #12 |
| CA-D4-05 | Representación fiel de la API | **Cumplido** | §5 #6, #8, #10, #12 (0 diferencias) |
| CA-D4-06 | Nulos, ausencia de información y retención | **Cumplido** | §5 #8, #10; pruebas de nulos |
| CA-D4-07 | Períodos sin reportes según el contrato | **Cumplido** | §5 #8–9; truncamiento probado |
| CA-D4-08 | Resumen general y navegación definitiva | **Cumplido** | §5 #1–2; captura 25 |
| CA-D4-09 | Sin consultas redundantes ni polling histórico | **Cumplido** | §5 #2, #3, #6, #7, #11 |
| CA-D4-10 | Escritorio y ambos temas | **Cumplido** | §5 #14; capturas 25–30 |
| CA-D4-11 | Pruebas anteriores y nuevas | **Cumplido** | 186/186 |
| CA-D4-12 | TypeScript, lint y build | **Cumplido** | Sin errores |

## 7. Limitaciones

- El 503 de `/health` se validó con una respuesta simulada en el navegador y con pruebas unitarias. Producirlo de verdad exige que PostgreSQL deje de responder, y la orden no autoriza intervenirlo.
- La completitud con `STORAGE=memory` incluye siempre la limitación `history-since-process-start`; con PostgreSQL no aparece (ver D5).
- El registro de comprobaciones de salud vive solo en el navegador y se pierde al recargar.
- Los períodos de 7 y 30 días se validan con datos reales en D5.

## 8. Respaldo D1–D4

Se genera después de este documento, que queda incluido en él. Su ubicación y el hash del manifiesto están en el informe consolidado y en `ea3-d5-cierre.md`.
