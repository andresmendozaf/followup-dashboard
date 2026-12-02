# EA3-D2: cierre del detalle individual, históricos y estadísticas

**Fecha:** 2026-11-30. **Destinatario:** IA_CEO (informe consolidado de D2 y D3). **Estado:** criterios cumplidos; D3 continuó según la autorización.

## 1. Resumen

Desde el inventario se abre el detalle de cualquier dispositivo (`/dispositivos/{daemonId}`). El detalle tiene dos partes:
- **Estado actual, en vivo:** identificación, tipo, conectividad, último contacto, métricas y alertas activas.
- **Histórico, bajo demanda:** selección de período, gráficos de CPU, RAM y disco con las estadísticas de la API, tabla de datos y registros paginados por cursor.

Se agregó una navegación principal de escritorio en cuatro áreas; «Salud operativa» queda deshabilitada hasta D4.

| Verificación | Resultado |
|---|---|
| Pruebas | **165/165** (+14) |
| TypeScript, lint y build | Sin errores |
| Validación funcional y visual con datos sintéticos | **30/30** |

## 2. Funcionalidades

| Funcionalidad | Implementación |
|---|---|
| Navegación principal | `NavegacionPrincipal`, presente en todas las páginas: Resumen general, Dispositivos, Alertas y Salud operativa («Próximamente», deshabilitada). El área activa se marca con `aria-current`, peso y subrayado |
| Del inventario al detalle | El `daemonId` de la tabla y de las tarjetas enlaza a `/dispositivos/{id}`, solo con datos reales (no en `/demostracion`). «← Volver al inventario» lleva a `/#inventario` |
| Estado actual | Reutiliza `usePanel` sin las resueltas (`incluirResueltas: false`), `TarjetaServidor` y `TablaAlertas` filtrada al dispositivo. Distintivo «En vivo · se actualiza cada 5 s» y enlace al centro de alertas con el dispositivo ya filtrado |
| Selección temporal | Últimas 1 h, 6 h, 24 h, 7 días y 30 días, o personalizado (`datetime-local` en hora local). Siempre con `from`/`to` explícitos e intervalo sugerido legible. Solo se ofrecen los intervalos que la API acepta (≤ 1000). Distintivo «Período fijo · no se actualiza solo» |
| Estadísticas | `obtenerEstadisticas`, tres gráficos SVG y tabla de datos plegable con cada intervalo tal como lo entrega la API. Aviso de disponibilidad (`rangeRetention`) sin inferir pérdidas |
| Registros | `obtenerHistorialReportes` con 25, 50 o 100 por página, «Más antiguos →» con el `nextCursor` opaco y «← Más recientes» con los cursores ya usados. Se reinicia al cambiar el período o el tamaño |
| Estados | Cargando (conserva la vista anterior atenuada al recargar), error con motivos y «Reintentar», 404 («No existe en la API»), identificador inválido en la URL, período sin muestras y dispositivo ausente del inventario |
| Consultas | `useConsultaBajoDemanda` y `consultaUnica`: gana la última consulta, las anteriores se cancelan y sus respuestas tardías se descartan. Sin polling histórico |

**Gráficos** (`GraficoMetrica`):
- Línea de 2 px para el promedio y banda mínimo–máximo, ambos tal como los entrega la API.
- Escala única de 0–100 % con unidades, marcas de tiempo en hora local y leyenda.
- **Un intervalo sin muestras corta la línea** (nunca se dibuja como 0 ni se une a través del hueco); un intervalo aislado se dibuja como un punto.
- Cruz de lectura con el puntero y con el teclado (flechas, Inicio, Fin y Escape).
- La serie usa `#0284c7` en claro y `#0ea5e9` en oscuro, validados con el validador de paletas (contraste, banda de luminosidad y croma). `#38bdf8` no pasaba en oscuro y se descartó.

## 3. Archivos

**Nuevos**

| Tipo | Archivos |
|---|---|
| Rutas | `src/app/dispositivos/[daemonId]/page.tsx` |
| Componentes | `src/componentes/dispositivo/` (`DetalleDispositivo`, `SeccionHistorica`, `SelectorPeriodo`, `GraficoMetrica`, `TablaEstadisticas`, `HistorialReportes`, `AvisoDisponibilidad`), `estructura/NavegacionPrincipal`, `servidores/IdentificadorDispositivo`, `panel/Paginador` y `panel/FalloConsultaVista` |
| Lógica pura | `src/utilidades/rutas.ts`, `periodos.ts`, `paginacionCursor.ts`, `serieGrafico.ts`; `src/hooks/consultaUnica.ts`, `useConsultaBajoDemanda.ts` |
| Pruebas | `tests/d2Navegacion.test.mjs` (7) y `tests/d2Grafico.test.mjs` (7) |
| Evidencias | `docs/evidencias/16` a `20-ea3d2-*.png` y `ea3-d2-validacion-funcional.json` |

**Modificados:** `src/app/layout.tsx` (navegación), `globals.css` (variables del gráfico), `TablaServidores`, `TarjetaServidor`, `InventarioFiltrable`, `PanelGlobal` (enlaces y ancla `#inventario`), `PanelEnVivo` y `usePanel` (opción `incluirResueltas`, por defecto `true`, sin cambios para el panel).

## 4. Pruebas

| Momento | Pruebas | Resultado |
|---|---|---|
| Inicio de D2 | 151 | 151 aprobadas |
| Cierre de D2 | **165** (+14) | **165 aprobadas**, 0 omitidas |

Las nuevas cubren:
- **Navegación:** ida y vuelta del `daemonId`, segmentos inválidos o peligrosos (`..`, `%2E%2E`, espacios) y enlaces y parámetros del centro de alertas.
- **Selección temporal:** predefinidos con `from`/`to` explícitos, regla de 1000 intervalos, intervalo sugerido, personalizado en hora local y validaciones.
- **Paginación por cursor:** primera, siguientes, retroceso, fin, camino nuevo y reinicio.
- **Respuestas fuera de orden y cancelación**, sin temporizadores.
- **Geometría:** cortes en nulos, 0 como valor, centros, escalas, rutas SVG, punto más cercano y marcas alineadas a la hora local.

TypeScript (`npx tsc --noEmit`), lint y build normal: sin errores.

## 5. Validación HTTP con datos sintéticos y visual

**Instancia aislada.** El `dist/` definitivo de la API corrió en `127.0.0.1:3101` con `STORAGE=memory`, `ALERT_SWEEP_INTERVAL_MS=1000` y `CORS_ORIGINS=http://localhost:3100`:
- sin `.env`, con una clave aleatoria guardada en un archivo temporal que no se mostró;
- **aislamiento verificado** antes de generar datos: el registro de la API dice «Almacenamiento en memoria», el proceso tenía 0 conexiones al puerto 5432 de PostgreSQL, la API real (3001) no estaba en ejecución y la instancia partió con 0 servidores.

**Datos sintéticos reproducibles** (semilla fija), enviados solo con el mecanismo existente `POST /api/v1/reports`. Fueron 7140 reportes: 10 dispositivos × 6 h cada 30 s, con un hueco de 30 min en cam-05. Producen 8 alertas: 3 activas (RAM de pc-02, disco de cam-04 y desconexión de cam-07) y 5 resueltas (3 de CPU de cam-01, 1 de CPU de cam-03 y 1 desconexión de cam-08).

**Dashboard compilado temporalmente** contra esa instancia (`NEXT_PUBLIC_URL_API` del proceso) y servido en `localhost:3100`. Después se recompiló con la configuración normal. Edge 158 sin interfaz, controlado por DevTools.

| # | Comprobación | Resultado |
|---|---|---|
| 1 | El inventario enlaza los 10 dispositivos; un clic abre `/dispositivos/{id}` | Aprobado (2) |
| 2 | Título, tipo, estado y métricas actuales coinciden con `/servers` | Aprobado (2) |
| 3 | Estadísticas de 24 h: 97 intervalos de la API = 97 filas, 0 diferencias; 73 intervalos vacíos muestran «—», no 0 | Aprobado (2) |
| 4 | El gráfico de CPU corta la línea en el hueco: 2 tramos esperados = 2 dibujados | Aprobado |
| 5 | Tres gráficos con escala, unidades y leyenda; cruz de lectura con teclado en un intervalo vacío («Sin muestras») y en el último (promedio, mínimo y máximo idénticos a la API) | Aprobado (3) |
| 6 | Registros: página 1 y página 2 idénticas a la API, vuelta a la página 1 y cursor enviado tal cual | Aprobado (4) |
| 7 | **Sin polling histórico:** 0 consultas de histórico en 12 s, mientras el estado actual sí se actualizó; el detalle no consulta las resueltas | Aprobado (2) |
| 8 | «Última hora»: 1 h exacta, intervalo `1m` y 61 filas iguales a la API. Solo se ofrecen intervalos válidos; con 7 días, `1m` y `5m` deshabilitados | Aprobado (3) |
| 9 | 7 días con 6 h de datos: «Período conservado en parte», sin inferir pérdidas | Aprobado |
| 10 | Período personalizado invertido: se rechaza sin consultar | Aprobado |
| 11 | Dispositivo inexistente (404): «No existe en la API», sin registros; identificador inválido en la URL: mensaje | Aprobado (2) |
| 12 | Sin desbordamiento horizontal a 1280×720, 1366×768 y 1920×1080, en claro y en oscuro; inventario con enlaces y navegación activa | Aprobado (7) |
| | **Total** | **30/30** |

**Defecto encontrado y corregido:** en las tablas de registros y de estadísticas, la primera columna (`th` de fila) quedaba centrada. Se alineó a la izquierda y se repitió la validación completa (30/30).

**Evidencias visuales:**

| Archivo | Muestra |
|---|---|
| `16-ea3d2-detalle-claro-1366x768.png` | Detalle completo en claro |
| `17-ea3d2-graficos-oscuro-1920x1080.png` | Gráficos en oscuro, con el hueco de cam-05 |
| `18-ea3d2-cruz-de-lectura-1366x768.png` | Cruz de lectura con teclado |
| `19-ea3d2-registros-paginados-1280x720.png` | Registros paginados |
| `20-ea3d2-inventario-enlaces-1366x768.png` | Inventario con enlaces |

## 6. Criterios de aceptación

| # | Criterio | Resultado | Evidencia |
|---|---|---|---|
| 1 | Navegación del inventario al detalle | **Cumplido** | §5 #1, pruebas de rutas y «Volver al inventario» |
| 2 | Identificación y estado actual correctos | **Cumplido** | §5 #2 |
| 3 | Gráficos de CPU, RAM y disco | **Cumplido** | §5 #4–5, capturas 16–18 |
| 4 | Selección temporal conforme al contrato | **Cumplido** | §5 #8–10; pruebas de períodos (regla de 1000, `from < to`) |
| 5 | Estadísticas iguales a la API | **Cumplido** | §5 #3 y #5 (0 diferencias) |
| 6 | Paginación histórica funcional | **Cumplido** | §5 #6; pruebas de `paginacionCursor` |
| 7 | Errores, nulos y ausencia de información | **Cumplido** | §5 #3, #5, #9, #11; nulos como «—» y cortes en el gráfico |
| 8 | Legible en escritorio y en ambos modos de color | **Cumplido** | §5 #12, capturas en tres resoluciones y dos temas |
| 9 | Pruebas anteriores y nuevas aprobadas | **Cumplido** | 165/165 |
| 10 | TypeScript, lint y build | **Cumplido** | Sin errores |

## 7. Decisiones

| Decisión | Motivo |
|---|---|
| **Gráficos en SVG propio, sin dependencia nueva** | Control exacto de los cortes en nulos (requisito explícito), accesibilidad (teclado y tabla) y temas mediante variables CSS. No requiere instalar paquetes ni crece el bundle. Unas 200 líneas, cubiertas por pruebas de geometría |
| Múltiplos pequeños apilados a todo el ancho, escala única 0–100 % | Las tres métricas comparten unidad. En tres columnas, a 1280 px cada gráfico quedaría en ~370 px |
| `from`/`to` siempre explícitos | Estadísticas y registros describen exactamente el mismo rango; el cursor conserva ese rango entre páginas |
| Período inicial calculado en el servidor (por solicitud) | El HTML del servidor y la hidratación coinciden. Los campos en hora local solo se muestran al elegir «Personalizado» |
| `params` y `searchParams` leídos en el servidor (documentación de Next 16) | Evita `useSearchParams` y sus requisitos de `Suspense` en el build |
| El estado actual reutiliza el polling coordinado sin las resueltas | Mismo comportamiento probado; no suma consultas innecesarias |
| Navegación de cuatro áreas con «Salud operativa» deshabilitada | Arquitectura definitiva de D1–D5 sin implementar D4 |

## 8. Limitaciones

- Los datos sintéticos abarcan 6 h, porque la API no acepta muestras de más de 24 h. Los períodos de 7 y 30 días se verificaron con «conservado en parte», no con 30 días de datos reales.
- La cruz de lectura y los gráficos no tienen pruebas de componente (no hay biblioteca de pruebas de React; no se agregaron dependencias). Su comportamiento se verificó en el navegador (§5).
- «Volver al inventario» lleva a `/#inventario`, sin conservar los filtros del inventario.

## 9. Respaldo D1 + D2

Se generó al cerrar D2. Su ubicación y el hash de su manifiesto están en el informe consolidado y en [ea3-d3-cierre.md](ea3-d3-cierre.md), porque un archivo no puede contener el hash del manifiesto que lo incluye.
