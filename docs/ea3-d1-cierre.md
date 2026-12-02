# EA3-D1: cierre de la auditoría e integración contractual del Dashboard

**Fecha:** 2026-11-30. **Destinatario:** IA_CEO. **Estado:** entregado para aprobación. EA3-D2 no se inició.

## 1. Resumen ejecutivo y recomendación

El Dashboard dispone ahora de la capa de integración completa con la API definitiva (B1–B5 y EA3-A1–A5):
- **Contratos nuevos:** tipos, validadores y servicios del histórico paginado, las estadísticas por intervalos, la completitud del monitoreo y la salud operativa.
- **`/alerts`:** paginación por cursor y solapamiento temporal.

| Verificación | Resultado |
|---|---|
| Línea base | 112/112, preservada |
| Regresión final | **151/151**, 0 omitidas |
| TypeScript, lint y build | Sin errores |
| Validación HTTP real | **23/23** comprobaciones de solo lectura contra la API definitiva |
| Pantallas, polling y modo claro/oscuro | Sin cambios |

No se modificó la API, el Daemon ni PostgreSQL, no se leyeron archivos `.env` y no se ejecutaron operaciones Git de escritura.

**Recomendación: aprobar el cierre de EA3-D1.** Los 14 criterios se cumplen con evidencia verificable (sección 7). La matriz [ea3-d1-contratos-api.md](ea3-d1-contratos-api.md) permite iniciar D2 sin repetir la auditoría.

## 2. Línea base inicial y final

| | Inicial | Final |
|---|---|---|
| Rama, HEAD | `main`, `5085939` (= `origin/main`) | Sin cambios |
| Diferencias locales | Documentación de D5 (5 archivos modificados y 6 capturas sin versionar); código idéntico a HEAD | Esas diferencias, preservadas, más las de EA3-D1 (sección 4) |
| `npm test` | 112/112 | 151/151 |
| `npx tsc --noEmit` | Sin errores | Sin errores |
| `npm run lint` | Sin errores | Sin errores |
| `npm run build` | Correcto | Correcto |

No existe el script `typecheck`; la validación de TypeScript es `npx tsc --noEmit`, según la configuración real (`noEmit: true`).

## 3. Funcionalidades implementadas

1. **Tipos** (`src/tipos/historico.ts`, `salud.ts` y ampliación de `alertas.ts`) para respuestas, filtros, disponibilidad y retención, estadísticas, completitud, períodos sin reportes, paginación y salud. Sin `any`; los nulos están documentados campo por campo.
2. **Validadores en tiempo de ejecución** (`validarRespuestaHistorico.ts`, `validacionComun.ts` y ampliación de `validarRespuestaAlertas.ts`). Comprueban forma, enumeraciones, nulos y las relaciones garantizadas:
   - histórico: rango `[from, to)` y orden;
   - estadísticas: serie densa y contigua, `count 0 ⇔ null`, `min ≤ avg ≤ max`;
   - completitud: nulos conjuntos, `expected = covered + missing`, porcentaje solo con esperadas, `gapsTruncated`;
   - disponibilidad: sin muestras ⇒ `not-retained`;
   - alertas: `nextCursor` obligatorio.
3. **Construcción de consultas** (`consultasHistorico.ts` y ampliación de `construirRutaAlertas`):
   - omite los filtros opcionales y valida fechas ISO UTC con `Z` y `from < to`;
   - aplica los límites del contrato: `limit` 1–2880 y 1–500, 1000 intervalos, 31 días, cursor de 1–512 caracteres, `activeFrom < activeTo`;
   - codifica el `daemonId` y el cursor, y rechaza `.` y `..`;
   - propaga el cursor sin interpretarlo (`filtrosPaginaSiguiente*`).
4. **Servicios HTTP** (`apiHistorico.ts`): `obtenerHistorialReportes`, `obtenerEstadisticas`, `obtenerCompletitud` y `obtenerSalud`. Reutilizan `consultarApi` (tiempo máximo, cancelación, clasificación y validación) y nunca lanzan excepciones.
5. **`consultarApi` ampliado, sin cambiar el comportamiento anterior:**
   - fallo `no-encontrado` para el 404 de un recurso declarado (dispositivo inexistente);
   - `detalles` en los 400, con hasta 5 motivos de la API de hasta 300 caracteres. Otros códigos no exponen el cuerpo.
6. **Alertas:** `posiblementeIncompleta` usa ahora el criterio exacto `nextCursor !== null`. Las consultas existentes generan exactamente las mismas URL.

## 4. Archivos

**Nuevos**

| Tipo | Archivos |
|---|---|
| Código | `src/tipos/historico.ts`, `src/tipos/salud.ts`, `src/servicios/validacionComun.ts`, `validarRespuestaHistorico.ts`, `consultasHistorico.ts`, `apiHistorico.ts` |
| Pruebas | `tests/validarRespuestaHistorico.test.mjs`, `consultasHistorico.test.mjs`, `apiHistorico.test.mjs`, `alertasEa3.test.mjs` |
| Documentación | `docs/ea3-d1-contratos-api.md`, `docs/ea3-d1-cierre.md` |

**Modificados**

| Archivo | Cambio |
|---|---|
| `tsconfig.json` | `allowImportingTsExtensions` |
| `src/tipos/alertas.ts` | `nextCursor`, `activeFrom`, `activeTo`, `before` |
| `src/servicios/validarRespuestaAlertas.ts` | `nextCursor`, filtros nuevos y funciones de paginación |
| `src/servicios/apiAlertas.ts` | `posiblementeIncompleta` desde `nextCursor` |
| `src/servicios/consultaApi.ts` | `no-encontrado` y `detalles` |
| `src/demostracion/escenarios.ts` | `nextCursor` en los datos ficticios |
| `tests/consultaApi.test.mjs` | +2 pruebas y `nextCursor: null` en el dato simulado |
| `tests/validarRespuestaAlertas.test.mjs` | `nextCursor: null` en el generador de datos |
| `README.md`, `docs/arquitectura.md`, `docs/pruebas-y-evidencias.md` | Documentación |

## 5. Pruebas

| Momento | Pruebas | Resultado |
|---|---|---|
| Inicial | 112 | 112 aprobadas |
| Final | **151** (+39) | **151 aprobadas**, 0 fallidas, 0 omitidas, 0 canceladas, 0 pendientes |

Las 39 nuevas se reparten así:

| Archivo | Pruebas |
|---|---|
| `validarRespuestaHistorico` | 15 |
| `consultasHistorico` | 8 |
| `apiHistorico` | 9 |
| `alertasEa3` | 5 |
| `consultaApi` | 2 |

Cubren: respuestas válidas, vacías y malformadas; nulos frente a ceros; filtros individuales y combinados; rangos y límites; codificación y propagación de cursores; primera página, siguientes y última; 400, 404, 500 y 503; red; tiempo agotado; cancelación; retención y completitud; y compatibilidad con las consultas existentes.

**Adaptación de pruebas existentes (justificada).** Al exigir `nextCursor`, 12 pruebas de D1 fallaron porque sus datos simulados eran anteriores a EA3-A3. Se agregó `nextCursor: null` al generador de `validarRespuestaAlertas.test.mjs` y a la constante `ALERTAS` de `consultaApi.test.mjs`. **No se eliminó, deshabilitó ni relajó ninguna aserción**, y la regla nueva tiene su propia prueba.

## 6. Evidencias de validación

### 6.1 Validación contractual automatizada

- Pruebas `node:test` con datos tomados de los ejemplos del README de la API y de sus DTO, sin estructuras inventadas.
- **Comparación con el OpenAPI generado en ejecución** (`/api/docs-json`): `ReportHistoryDto`, `HistoryAvailabilityDto`, `StatisticsDto`, `StatisticsBucketDto`, `MetricStatisticsDto`, `CompletenessDto`, `EvaluatedRangeDto`, `CompletenessGapDto`, `AlertListDto` y `HealthDto`. Coinciden con los tipos en campos requeridos, nulables y enumeraciones, y en los parámetros y códigos de cada ruta.

### 6.2 Validación HTTP real (solo lectura)

**Instancia:** el `dist/` definitivo de la API (compilado después del último cambio de `src/`), ejecutado de forma efímera con `STORAGE=memory` en `127.0.0.1:3101`:
- **sin** `--env-file`, así que no leyó ningún `.env`;
- **sin** PostgreSQL;
- con una clave aleatoria de un solo uso, no registrada.

Solo se enviaron `GET`. Al terminar se detuvo; los puertos quedaron libres y el árbol de la API, sin cambios (59 entradas de `git status`, las mismas que informa su cierre EA3).

**No se arrancó la API sobre la base real `followup`:** su barrido de arranque abre alertas `offline` (B5-D2) y eso habría escrito datos.

| Comprobación | Resultado |
|---|---|
| `/health` → `{status:"ok"}` validado | Aprobado |
| `/servers` sigue siendo compatible con el validador de D1 | Aprobado |
| `/alerts` (activas, resueltas y solapamiento) válidas con `nextCursor` presente | Aprobado (3) |
| Cursor inválido → 400 con motivo en `detalles` | Aprobado |
| `activeFrom = activeTo` → 400 (el Dashboard también lo rechaza) | Aprobado |
| Dispositivo inexistente en reports, statistics y completeness → `no-encontrado` | Aprobado (3) |
| Límites: `limit` 2880/2881, bucket `2m`, 31 días exactos/+1 ms, `from = to` y parámetro desconocido | Aprobado (7). El Dashboard y la API coinciden en qué es válido |
| Conteo de intervalos alineados: la API informa 1001, 1001, 2976 y 1007; el Dashboard calcula lo mismo | Aprobado (4) |
| 1000 intervalos exactos aceptados por ambos | Aprobado |
| `daemonId ".."` rechazado por el Dashboard | Aprobado |
| **Total** | **23/23** |

**Límite de esta validación:** la instancia no tenía datos. Con datos reales no se probaron las páginas con contenido ni los valores de estadísticas o completitud. Esas formas están cubiertas por la validación contractual (6.1) con los ejemplos de la API.

## 7. Criterios de aceptación

| ID | Resultado | Evidencia |
|---|---|---|
| CA-D1-01 | **Cumplido** | Sección 2: rama, HEAD, log, estado y diferencias con `git` de solo lectura |
| CA-D1-02 | **Cumplido** | Sección 11: respaldo inicial verificado con SHA-256 (0 errores, sin `.env`) |
| CA-D1-03 | **Cumplido** | Sección 2: 112/112, `tsc`, lint y build iniciales |
| CA-D1-04 | **Cumplido** | [ea3-d1-contratos-api.md](ea3-d1-contratos-api.md): matriz de 6 endpoints de lectura, comparada con el código, el OpenAPI en ejecución y HTTP real |
| CA-D1-05 | **Cumplido** | Sección 3.1 y `src/tipos/` |
| CA-D1-06 | **Cumplido** | `apiHistorico.ts`, ampliación de `/alerts` y pruebas `apiHistorico` |
| CA-D1-07 | **Cumplido** | `validarRespuestaHistorico.ts` (15 pruebas) y `nextCursor` (`alertasEa3`) |
| CA-D1-08 | **Cumplido** | `consultasHistorico` (8), `alertasEa3` (5) y HTTP real (límites, conteo de intervalos, cursor y 404) |
| CA-D1-09 | **Cumplido** | Validadores: `count 0 ⇔ null`, porcentaje `null` (no 0 %), conteos inferidos conjuntos y `not-retained` sin muestras. Sin recálculo ni inferencia de pérdidas por retención |
| CA-D1-10 | **Cumplido** | Las 112 pruebas previas aprueban; URL existentes idénticas; pantallas y polling sin cambios |
| CA-D1-11 | **Cumplido** | 151/151, 0 omitidas, canceladas o pendientes |
| CA-D1-12 | **Cumplido** | `tsc`, lint y build finales sin errores |
| CA-D1-13 | **Cumplido** | Sin cambios en la API, el Daemon ni PostgreSQL; sin `.env`; sin Git de escritura; sin dependencias nuevas; D2 no iniciado |
| CA-D1-14 | **Cumplido** | Matriz contractual (§4: «API del Dashboard disponible para D2–D4») y `arquitectura.md` §3.3 |

## 8. Decisiones técnicas

| Decisión | Motivo |
|---|---|
| `allowImportingTsExtensions` e importaciones `./x.ts` **solo en los módulos nuevos** | `node:test` no resuelve importaciones relativas sin extensión ni el alias `@/`. Así los servicios nuevos se prueban completos, sin cambiar los módulos anteriores. TypeScript y el build lo aceptan |
| `nextCursor` obligatorio en el validador de `/alerts` | El contrato lo declara «siempre presente»; aceptarlo ausente sería tolerar una respuesta inválida |
| Validar en el cliente solo lo que depende de los parámetros | Formato, `from < to`, `limit`, bucket, 1000 intervalos con ambos extremos, 31 días y cursor. Lo que depende de los datos (404, 100 000 muestras) lo decide la API. La regla de conteo coincide con la API (verificado) |
| Cursores opacos | Solo se comprueba que sean un texto no vacío de hasta 512 caracteres; nunca se decodifican ni se construyen |
| 404 por dispositivo → `no-encontrado` | El mensaje anterior («revisa NEXT_PUBLIC_URL_API») sería engañoso para un dispositivo inexistente |
| `detalles` solo en 400 | Son mensajes de validación de la API, sin datos internos. Se acotan; otros códigos no exponen el cuerpo |
| Validación HTTP real con una instancia efímera en memoria | Única forma de consultar la API definitiva sin escribir en `followup` ni leer `.env` |
| No se ampliaron `/servers`, las pantallas ni el polling | Fuera del alcance de D1 |

## 9. Riesgos, limitaciones y discrepancias

1. **El código de EA3 de la API no está confirmado en Git** (`docs/ea3-cierre.md` §6). Si la integración que se haga cambiara algún contrato, habría que repetir la comparación con el OpenAPI (procedimiento en 6.1).
2. **Compatibilidad con una API anterior a EA3-A3:** el Dashboard exige `nextCursor`. Una API sin él dejaría las alertas en «La API no entregó datos válidos». La base real se usa con la API definitiva.
3. **Validación HTTP real sin datos** (6.2). Cuando D2–D4 integren pantallas, conviene validar con la API real contra `followup` en una ventana autorizada.
4. **Discrepancias documentales de la API** (detalle en la matriz, §3): README con EA3-A5 «en revisión», ejemplo de `/statistics` sin `availability` y OpenAPI sin `401` cuando no hay clave. Ninguna afecta al comportamiento efectivo.
5. **`daemonId` `.` y `..`:** el patrón del contrato los admite, pero el Dashboard los rechaza para no alterar la ruta. Ningún dispositivo real usa esos identificadores.
6. **Advertencia de Node `MODULE_TYPELESS_PACKAGE_JSON`** al cargar `.ts` fuera de `npm test` (el script la silencia). No afecta el resultado.

## 10. Estado Git final (solo lectura)

- Rama `main`, HEAD `5085939` (= `origin/main`). No se hicieron commits, ramas, tags ni publicaciones.
- `git status`: 13 archivos versionados modificados (`git diff --stat`: 569 inserciones y 250 eliminaciones) y 18 sin versionar (6 capturas de D5, 6 de código, 4 de pruebas y 2 documentos).
  - Incluye la documentación y las 6 capturas de D5, que ya estaban sin confirmar al inicio.
  - Integrar estos cambios en Git corresponde al responsable.

## 11. Respaldo

| Respaldo | Ubicación | Contenido | Verificación |
|---|---|---|---|
| **Inicial** (antes de modificar) | `C:\Users\amendctr\Respaldos\followup-dashboard\ea3-d1-inicial-20261130-160823\` | 92 archivos (versionados y no versionados no ignorados), `estado-git.txt` y `cambios-locales-sobre-HEAD.patch` | `SHA256SUMS.txt` con 94 entradas (hash del manifiesto `4327d8fe96ef498407da099e4dd15c8783368f60a3d506800c6260c8bdcd02ee`). 0 errores contra el manifiesto y contra el repositorio; 0 archivos `.env` reales |
| **Final** (después de este documento) | `C:\Users\amendctr\Respaldos\followup-dashboard\ea3-d1-final-<fecha>\` | Mismo procedimiento y exclusiones | Su ubicación exacta y el hash de su manifiesto se informan en el mensaje de entrega, porque un archivo no puede contener el hash del manifiesto que lo incluye |

Ambos excluyen `.env*` (salvo `.env.example`), `node_modules`, `.next` y `.git`.

## 12. Capacidades disponibles para EA3-D2, D3 y D4

| Necesidad prevista | Capa disponible |
|---|---|
| Vista individual e histórico del dispositivo | `obtenerHistorialReportes` con paginación (`filtrosPaginaSiguienteHistorial`), `availability` y `rangeRetention` |
| Gráficos históricos | `obtenerEstadisticas`: serie densa, null en intervalos vacíos, `partial` en los extremos y validación previa de 1000 intervalos |
| Centro avanzado de alertas | `obtenerAlertas` con `activeFrom`/`activeTo`, `before` y `nextCursor` (`filtrosPaginaSiguienteAlertas`, `hayMasAlertas`) |
| Indicadores de completitud | `obtenerCompletitud`: medición frente a inferencia, `evaluation`, `limitations`, `gaps` y `gapsTruncated` |
| Panel de salud | `obtenerSalud` (503 → `almacenamiento-no-disponible`) |

Para todos:
- **Errores homogéneos:** `no-encontrado`, `consulta-invalida`, `http` con `detalles`, `red`, `tiempo-agotado`, `almacenamiento-no-disponible` y `respuesta-invalida`.
- **Cancelación** con `AbortSignal`.
- **Integración visual:** reutilizar `estadoFuente` (datos válidos y desactualización) y crear las consultas desde la vista que las necesite, **sin** sumarlas al polling coordinado salvo decisión expresa.
