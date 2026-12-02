# EA3-D3: cierre del centro de alertas

**Fecha:** 2026-11-30. **Destinatario:** IA_CEO (informe consolidado de D2 y D3). **Estado:** criterios cumplidos; queda a la espera de aprobación. EA3-D4 no se inició.

## 1. Resumen

El centro de alertas (`/alertas`) permite investigar alertas actuales e históricas:
- filtros de la API por estado, dispositivo, tipo y severidad;
- dos períodos distintos: **por detección** (`from`/`to`) y **por actividad** (solapamiento, `activeFrom`/`activeTo`);
- paginación con el cursor opaco de la API.

El panel «Alertas» del resumen general se conserva tal como estaba (activas y últimas 20 resueltas) y suma un enlace al centro.

| Verificación | Resultado |
|---|---|
| Pruebas | **174/174** (+9) |
| TypeScript, lint y build normal | Sin errores |
| Validación funcional y visual con datos sintéticos | **26/26** (y D2 repetida: 30/30) |

## 2. Funcionalidades

| Funcionalidad | Implementación |
|---|---|
| Acceso | Área «Alertas» de la navegación principal; enlace «Abrir el centro de alertas →» en el panel del resumen; enlace «Ver su historial en el centro de alertas» en el detalle, con el dispositivo ya filtrado |
| Filtros de la API | Estado (activas y resueltas, activas, resueltas), dispositivo (lista obtenida una vez de `/servers`), tipo y severidad. Se combinan en **una sola consulta** |
| Detectadas entre | `from` y `to`, ambos incluidos, sobre `detectedAt`. Hora local; un extremo vacío no limita |
| Activas durante (solapamiento) | `activeFrom` (incluido) y `activeTo` (excluido). Muestra las alertas activas en algún momento del período, aunque se hayan detectado antes. **El solapamiento lo calcula la API** |
| Validación previa | Fechas inválidas, `from` posterior a `to`, período de solapamiento vacío o tamaño no admitido: se informan todos los motivos y **no se consulta** |
| Paginación | 20, 50 o 100 por página. «Más antiguas →» envía el `nextCursor` tal cual; «← Más recientes» vuelve con los cursores ya usados. Al cambiar filtros o tamaño, vuelve a la página 1 sin `before` |
| Presentación | Descripción en texto de los filtros aplicados, hora de los datos (`generatedAt`), tabla con estado, severidad, detección, resolución y duración tal como llegan, y enlace de cada alerta al detalle de su dispositivo |
| Estados | Cargando (conserva la vista anterior), error con motivos y «Reintentar», vacío («Ninguna alerta cumple los filtros») y fin («no hay más páginas») |
| Sin polling | Solo consulta al aplicar, limpiar, cambiar de página o pulsar «Volver a consultar» |
| Enlaces | `/alertas?daemonId=…&status=…&kind=…&severity=…` precarga el formulario; los valores inválidos, repetidos o desconocidos se ignoran |

## 3. Archivos

**Nuevos**

| Tipo | Archivos |
|---|---|
| Ruta | `src/app/alertas/page.tsx` (lee `searchParams` en el servidor) |
| Componente | `src/componentes/alertas/CentroAlertas.tsx` |
| Lógica pura | `src/utilidades/filtrosCentroAlertas.ts` |
| Pruebas | `tests/d3CentroAlertas.test.mjs` (9) |
| Evidencias | `docs/evidencias/21` a `24-ea3d3-*.png` y `ea3-d3-validacion-funcional.json` |

**Modificados**
- `TablaAlertas`: opciones `mixta` (columna Estado y «Sigue activa») y `enlaceDispositivo`. Sin ellas se comporta igual que antes.
- `SeccionAlertas`: enlace opcional al centro.
- `PanelGlobal`: muestra ese enlace solo con datos reales.
- `SelectorPeriodo` (D2): campos legibles en oscuro.

Reutiliza sin cambios `obtenerAlertas`, `construirRutaAlertas` y `filtrosPaginaSiguienteAlertas` (EA3-D1), y `paginacionCursor`, `useConsultaBajoDemanda`, `Paginador` y `FalloConsultaVista` (EA3-D2).

## 4. Pruebas

| Momento | Pruebas | Resultado |
|---|---|---|
| Inicio de EA3-D2 | 151 | 151 aprobadas |
| Cierre de EA3-D2 | 165 (+14) | 165 aprobadas |
| Cierre de EA3-D3 | **174** (+9) | **174 aprobadas**, 0 omitidas, 0 eliminadas ni debilitadas |

Las nuevas cubren:
- filtros individuales y combinados, en el orden del contrato;
- detección con extremos incluidos y un solo extremo;
- solapamiento semiabierto, distinto de la detección, y combinación de ambos;
- fechas y tamaños inválidos, con todos los motivos;
- la clave de filtros (reinicia la paginación y no incluye el cursor);
- la página siguiente, que repite los filtros y agrega el cursor;
- los filtros desde un enlace y su descripción legible.

`npx tsc --noEmit`, `npm run lint` y `npm run build` (normal, sin la URL de la instancia de prueba): sin errores. Se verificó que el build final no contiene la URL de la instancia efímera.

## 5. Validación HTTP con datos sintéticos y visual

**Misma instancia aislada que en D2:**
- API definitiva desde `dist/`, en `127.0.0.1:3101`, con `STORAGE=memory`.
- Sin `.env`, con clave aleatoria temporal (ya eliminada).
- Aislamiento verificado antes de generar datos: registro «Almacenamiento en memoria», 0 conexiones al 5432 y API real detenida.

Además de los 7140 reportes de D2, se enviaron por `POST /api/v1/reports` 8 rachas de CPU alta en cam-02 y en cam-06. En total hubo **24 alertas (3 activas)**, suficientes para dos páginas de 20.

El dashboard se compiló temporalmente contra esa instancia (`localhost:3100`) y se controló con Edge 158 sin interfaz.

| # | Comprobación | Resultado |
|---|---|---|
| 1 | Panel anterior conservado (activas, últimas 20 resueltas y enlace al centro); «Alertas» activa en la navegación | Aprobado (2) |
| 2 | Sin filtros: página 1 idéntica a la API (20 de 24) | Aprobado |
| 3 | Página 2 con el cursor opaco, idéntica a la API; «Más antiguas» deshabilitado al final | Aprobado (2) |
| 4 | Aplicar un filtro desde la página 2 vuelve a la página 1 **sin `before`** | Aprobado |
| 5 | Tipo «Sin conexión» y severidad crítica, iguales a la API | Aprobado (2) |
| 6 | Combinados (resueltas + cam-01 + CPU alta): 3 alertas en **una** consulta, con su descripción en texto | Aprobado (2) |
| 7 | «Limpiar filtros» restablece el formulario y consulta sin filtros | Aprobado |
| 8 | **Detección frente a solapamiento:** «Detectadas desde» el minuto siguiente da 0 alertas, con mensaje de vacío; «Activas durante» la misma ventana da las 3 activas detectadas antes, idénticas a la API | Aprobado (2) |
| 9 | Solapamiento en un período pasado incluye la desconexión **resuelta** de cam-08 | Aprobado |
| 10 | Período de solapamiento vacío: mensaje y ninguna consulta | Aprobado |
| 11 | Desde el detalle: `?daemonId=…-cam-07` preselecciona y filtra en la API; parámetros inválidos en la URL se ignoran | Aprobado (2) |
| 12 | Cada alerta enlaza con el detalle de su dispositivo | Aprobado |
| 13 | **Sin polling:** 0 consultas de alertas en 10 s sin interacción | Aprobado |
| 14 | Sin desbordamiento a 1280×720, 1366×768 y 1920×1080, en claro y en oscuro | Aprobado (6) |
| 15 | `/demostracion` sin enlaces a datos reales | Aprobado |
| | **Total** | **26/26** |

**Defectos encontrados y corregidos:**
- En oscuro, el icono nativo de los campos de fecha no se veía: se aplicó `color-scheme: dark` en el centro y en el selector de período de D2.
- El selector de dispositivo usaba fuente monoespaciada sin necesidad.

Tras corregirlos se repitieron ambas validaciones: **D3 26/26 y D2 30/30**.

**Evidencias visuales:**

| Archivo | Muestra |
|---|---|
| `21-ea3d3-centro-claro-1366x768.png` | Centro en modo claro, sin filtros |
| `22-ea3d3-centro-oscuro-1920x1080.png` | Centro en modo oscuro |
| `23-ea3d3-solapamiento-1366x768.png` | «Activas durante» con tipo «Sin conexión»: cam-08 resuelta y cam-07 activa |
| `24-ea3d3-pagina2-cursor-1366x768.png` | Página 2 con el cursor; última página |

**Cierre del entorno temporal.** Se detuvieron la instancia efímera, el servidor de prueba y el navegador: puertos 3000, 3001, 3100, 3101 y 9336 libres, ningún proceso Node ni Edge temporal, y la clave temporal eliminada. El estado Git de la API no cambió.

## 6. Criterios de aceptación

| # | Criterio | Resultado | Evidencia |
|---|---|---|---|
| 1 | Centro de alertas funcional | **Cumplido** | §5 completo |
| 2 | Filtros individuales y combinados | **Cumplido** | §5 #5–7; pruebas de filtros |
| 3 | Consultas temporales | **Cumplido** | §5 #8 (detección); pruebas con extremos incluidos |
| 4 | Solapamiento de alertas activas | **Cumplido** | §5 #8–10, captura 23 |
| 5 | Paginación por cursor | **Cumplido** | §5 #2–3, captura 24 |
| 6 | Reinicio de paginación al cambiar filtros | **Cumplido** | §5 #4; prueba de la clave de filtros |
| 7 | Errores, vacíos y fin de resultados | **Cumplido** | §5 #3, #8, #10, #11; `FalloConsultaVista` y pruebas de `consultaApi` |
| 8 | Panel anterior de alertas preservado | **Cumplido** | §5 #1; `TablaAlertas` sin cambios de comportamiento por defecto |
| 9 | Diseño de escritorio en ambos modos | **Cumplido** | §5 #14, capturas 21–24 |
| 10 | Pruebas, TypeScript, lint y build | **Cumplido** | 174/174, sin errores |

## 7. Decisiones

| Decisión | Motivo |
|---|---|
| Dos bloques de período separados y explicados | Detección y solapamiento responden preguntas distintas; mezclarlos llevaría a conclusiones erróneas |
| El formulario se aplica con «Aplicar», no en cada cambio | Evita consultas intermedias y deja claro qué filtros produjeron los resultados («Hay cambios sin aplicar») |
| Validación previa con todos los motivos | Un 400 de la API se evita antes de consultar; si llega uno, se muestran sus motivos |
| La lista de dispositivos se consulta una vez | El centro no se actualiza solo; los filtros desde un enlace funcionan aunque el dispositivo ya no figure |
| Filtros del enlace leídos en el servidor | Igual que en D2: sin `useSearchParams` ni `Suspense` |
| Página de 20 por defecto | Coincide con «últimas 20» del panel y permite paginar en pantalla de escritorio |

## 8. Limitaciones

- Los filtros aplicados no se reflejan en la URL al cambiarlos; solo se leen al abrir el enlace.
- La paginación retrocede con los cursores guardados en memoria; al recargar se vuelve a la página 1.
- Sin pruebas de componente React (no hay biblioteca; no se agregaron dependencias). El comportamiento se validó en el navegador (§5).
- Validación con datos sintéticos, no con el Daemon y PostgreSQL reales, por restricción expresa de la orden.

## 9. Respaldos

| Respaldo | Ubicación | Archivos | SHA-256 del manifiesto | Verificación |
|---|---|---|---|---|
| D1 + D2 | `C:\Users\amendctr\Respaldos\followup-dashboard\ea3-d1-d2-20261130-164552` | 131 | `61f23389ad13add428d6583ee032ead185e9469a3fa9b179587e1fb8b87e1a32` | 0 errores; ningún `.env` real copiado |
| D1 + D2 + D3 | En el informe consolidado | — | — | Se genera después de este documento, que queda incluido en él |

Cada respaldo contiene los archivos versionados y no ignorados (sin `.env` reales), el estado Git, el parche de cambios locales sobre `HEAD` y su `SHA256SUMS.txt`, verificado contra el manifiesto y contra el repositorio.
