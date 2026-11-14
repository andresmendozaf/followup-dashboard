# Arquitectura y funcionamiento

Explica cómo llegan los datos desde el Daemon hasta la pantalla y por qué el dashboard se comporta como lo hace. Para instalarlo y ejecutarlo, ver el [README](../README.md) y la [guía de ejecución](guia-ejecucion-y-demostracion.md).

## 1. Componentes

| Componente | Tecnología | Responsabilidad |
|---|---|---|
| `followup-daemon` | Node.js + TypeScript | Genera métricas **simuladas** y las envía a la API cada 30 s |
| `followup-api` | NestJS + TypeScript | Valida y guarda los reportes, y **calcula el estado online/offline** |
| PostgreSQL | PostgreSQL 18.6 | Conserva equipos y reportes. Solo la API accede a la base |
| `followup-dashboard` | Next.js + React + TypeScript | Consulta la API y presenta los datos. No guarda nada |

Los tres proyectos son independientes y se comunican solo por HTTP.

## 2. Flujo de datos

```mermaid
flowchart LR
    D["followup-daemon<br/>métricas simuladas"] -->|"POST /api/v1/reports<br/>Bearer, cada 30 s"| A["followup-api<br/>:3001"]
    A <-->|"Persistencia y consultas"| P[("PostgreSQL<br/>servers y reports")]
    N["Servidor Next.js<br/>:3000"] -->|"Entrega la página"| B["Navegador"]
    B -->|"GET /api/v1/servers<br/>cada 5 s, con CORS"| A
```

El punto que suele confundir: **el servidor de Next.js no consulta la API**. Solo entrega la página. La consulta la hace el navegador, por eso la URL de la API es pública y por eso importa desde qué origen se abre el dashboard: la API autoriza `http://localhost:3000`.

`GET /api/v1/servers` no requiere clave. `POST /api/v1/reports` sí, pero el dashboard nunca lo usa.

## 3. Contrato consumido

El dashboard usa solo `GET /api/v1/servers`. Los tipos están en [`src/tipos/servidores.ts`](../src/tipos/servidores.ts): los nombres de los tipos van en español y los campos conservan el nombre que les da la API.

| Campo | Uso en pantalla |
|---|---|
| `generatedAt` | Referencia de los tiempos relativos («hace 12 s») |
| `offlineAfterMissedIntervals` | Texto explicativo del umbral |
| `servers[].daemonId` | Identificador del equipo |
| `servers[].status` | Insignia y contadores |
| `servers[].firstSeenAt` | «Registrado» |
| `servers[].lastContactAt` | Última comunicación |
| `servers[].intervalMs` | Intervalo de reporte |
| `servers[].offlineAt` | «Offline en X si no reporta» |
| `servers[].latestReport.clockSkewMs` | Aviso informativo si supera 5 minutos |
| `servers[].latestReport.resources` | CPU, RAM y disco |

## 4. Organización del frontend

```text
app/page.tsx (servidor)
  └─ PanelEnVivo ("use client")
       ├─ useServidores ─ cicloConsultas ─ obtenerServidores ─ validarRespuestaServidores
       └─ PanelGlobal (recibe props) ─ tabla, tarjetas, resumen e indicador

app/demostracion/page.tsx (servidor)
  └─ escenarios ficticios ─ PanelGlobal (el mismo componente, sin consultas)
```

| Pieza | Responsabilidad |
|---|---|
| [`PanelEnVivo`](../src/componentes/panel/PanelEnVivo.tsx) | Único componente cliente del panel: conecta el hook con la interfaz |
| [`PanelGlobal`](../src/componentes/panel/PanelGlobal.tsx) | Decide qué mostrar según sus props. No hace consultas ni usa temporizadores |
| [`useServidores`](../src/hooks/useServidores.ts) | Guarda la última respuesta válida y traduce los resultados a estados de conexión |
| [`cicloConsultas`](../src/hooks/cicloConsultas.ts) | Programa las consultas. No depende de React, por eso se puede probar con temporizadores simulados |
| [`obtenerServidores`](../src/servicios/apiServidores.ts) | Hace la consulta HTTP. Nunca lanza excepciones: devuelve datos o el motivo del fallo |
| [`validarRespuestaServidores`](../src/servicios/validarRespuestaServidores.ts) | Comprueba en ejecución que la respuesta cumple el contrato |
| [`entorno`](../src/configuracion/entorno.ts) | Valida las variables de entorno |

## 5. Funcionamiento interno

### 5.1 Consulta y validación

`obtenerServidores` usa `fetch` nativo, sin caché y con un tiempo máximo de 10 s. Después valida la respuesta, porque TypeScript solo revisa los tipos al compilar: lo que llega por la red podría ser cualquier cosa.

La validación rechaza la respuesta completa si encuentra:

- un campo obligatorio ausente o una fecha inválida;
- un `status` distinto de `online` u `offline`;
- una métrica que no sea un número entre 0 y 100;
- un `daemonId` repetido.

**Un dato inválido nunca se convierte en 0 %.** Los campos adicionales se toleran.

### 5.2 Polling sin consultas simultáneas

El intervalo se configura con `NEXT_PUBLIC_INTERVALO_ACTUALIZACION_MS` (5000 ms por defecto). Se usa `setTimeout` encadenado, no `setInterval`: la siguiente consulta se programa **cuando termina la anterior**.

```mermaid
flowchart TD
    M["Montar el panel"] --> Q["Consultar la API"]
    Q --> R["Actualizar el estado<br/>con el resultado"]
    R --> O{"¿Pestaña oculta?"}
    O -->|"No"| E["Esperar el intervalo"]
    E --> Q
    O -->|"Sí"| P["Pausa: sin temporizador"]
    P -->|"La pestaña vuelve a ser visible"| Q
```

| Situación | Comportamiento |
|---|---|
| Hay una consulta en curso | No se inicia otra, aunque se pulse «Reintentar» |
| «Reintentar» durante la espera | Consulta de inmediato y cancela el temporizador pendiente |
| Se oculta la pestaña | Se cancela la espera. Una consulta en curso termina, pero no programa otra |
| Vuelve a ser visible | Consulta de inmediato y retoma el ciclo |
| Se desmonta el panel | Cancela el temporizador y la consulta, y descarta resultados tardíos |

Cada instancia del ciclo es de un solo uso: `useServidores` crea una nueva cada vez que se monta.

### 5.3 Fallos y recuperación

| Fallo | Estado en pantalla | Mensaje |
|---|---|---|
| API detenida, red caída o CORS rechazado | Sin conexión | No se pudo contactar con followup-api |
| Sin respuesta en 10 s, también si el cuerpo queda incompleto | Sin conexión | La API no respondió en 10 s |
| HTTP 503 | La API respondió con error | Almacenamiento no disponible |
| HTTP 500 u otro código | La API respondió con error | Error interno o estado inesperado |
| JSON inválido o estructura incorrecta | La API respondió con error | Indica el problema encontrado |
| `NEXT_PUBLIC_URL_API` inválida | La API respondió con error | Explica cómo corregir la variable |

Por seguridad, el navegador no distingue una API detenida de un rechazo de CORS: ambos aparecen como «Sin conexión».

El ciclo sigue consultando después de un fallo. Cuando la API vuelve, la pantalla se normaliza sola e indica «Conexión restablecida» durante 30 s. «Reintentar» solo evita esperar al siguiente ciclo.

## 6. Reglas de negocio

**El estado lo decide la API.** Un equipo está `online` si `ahora − lastContactAt ≤ intervalMs × 3`, usando el reloj de la API. El dashboard muestra `status` tal como llega; los contadores solo suman ese campo. Nunca se recalcula en el navegador ni se deduce de los porcentajes.

**Equipo offline no es lo mismo que API sin conexión:**

| Situación | Qué significa | Qué muestra el dashboard |
|---|---|---|
| Equipo offline | La API responde y dice que el Daemon dejó de reportar | Insignia Offline, con el indicador «API conectada» |
| API sin conexión | El dashboard no sabe nada nuevo | Conserva los últimos datos con el aviso «Datos desactualizados». **No marca los equipos como offline** |

**Conservación de la última muestra.** Un equipo offline conserva sus métricas atenuadas, identificadas como la última muestra recibida. Si la consulta falla, se mantiene la última respuesta válida. Es la única copia de los datos en el navegador y se pierde al recargar.

**Tiempos relativos.** «hace 12 s» y «Offline en X» se calculan contra `generatedAt`, para comparar dos horas del mismo reloj. Avanzan con cada respuesta, a saltos de unos 5 s.

**Barras sin umbrales.** Usan un color neutro: el proyecto no define alertas de hardware y los valores son simulados.

**Aviso de desfase de reloj.** Es informativo y aparece si `|clockSkewMs|` supera 5 minutos, el mismo criterio con que la API registra su aviso. Ese umbral no viaja en el contrato HTTP, así que está copiado en [`desfaseReloj.ts`](../src/utilidades/desfaseReloj.ts); si cambia en la API, hay que actualizarlo aquí.

## 7. Datos reales y escenarios ficticios

| | `/` | `/demostracion` |
|---|---|---|
| Fuente | API real | [`escenarios.ts`](../src/demostracion/escenarios.ts) |
| Consulta la API | Sí | No: 0 solicitudes verificadas |
| Escribe en PostgreSQL | No | No |
| Identificación | Indicador de conexión real | Barra «Modo demostración», insignia «Datos demostrativos» e indicador «(simulado)» |

Ambas rutas usan el mismo `PanelGlobal`, así que `/demostracion` permite revisar todos los estados visuales sin provocar fallos reales. Sus equipos existen solo en ese archivo.

## 8. Decisiones de diseño

| Decisión | Motivo |
|---|---|
| El navegador consulta la API directamente | CORS ya estaba configurado. Evita una capa intermedia y es fácil de explicar |
| Hook propio, sin SWR ni TanStack Query | Una sola consulta en una sola pantalla; no hacen falta dependencias nuevas |
| Polling HTTP, sin WebSockets ni SSE | Basta para una demostración con reportes cada 30 s y no requiere cambiar la API |
| Ciclo separado del hook | Permite probar la temporización sin React |
| Tabla desde 1024 px y tarjetas por debajo | A 768 px la tabla no cabía y cortaba la columna Disco |
| Intervalo inválido: se usa 5000 ms y se avisa | Un intervalo mal escrito no debe dejar el dashboard sin datos |
