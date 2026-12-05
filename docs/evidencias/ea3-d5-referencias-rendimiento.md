# Referencias de rendimiento EA3-D5 (fijadas antes de medir: 2026-12-01 00:30 UTC)

Entorno: un solo equipo Windows 11, API + PostgreSQL 19 + Daemon + dashboard de producción
(`npm start`) y Edge 158 sin interfaz, todo local. Volumen real: ~3 000 reportes y ~100 alertas
iniciales, más lo que genere la demostración. Uso académico: una persona a la vez.

Criterio general: 1 s mantiene el flujo de una interacción (Nielsen); 2 s es aceptable para una
carga completa local. Cada medición se repite 3 veces y se exige que **las 3** cumplan.

| ID | Medición | Referencia |
|---|---|---|
| R1 | Carga inicial de `/` hasta ver el inventario con datos | ≤ 2,0 s |
| R2 | Navegación al detalle hasta ver el estado actual / los tres gráficos de 24 h | ≤ 2,0 s / ≤ 2,5 s |
| R3 | Respuesta de `/statistics` (API): 24 h / 30 días | ≤ 0,5 s / ≤ 1,0 s |
| R4 | Cambio de página de registros (clic → tabla nueva) | ≤ 1,0 s |
| R5 | Aplicar un filtro de alertas / pasar de página (clic → resultados) | ≤ 1,0 s |
| R6 | Completitud de 10 dispositivos: 24 h / 30 días; un dispositivo 30 días | ≤ 3,0 s / ≤ 5,0 s; ≤ 1,5 s |
| R7 | Respuesta de `/health` | ≤ 0,2 s |
| R8 | Polling del resumen: inventario y activas cada 5 s (±0,5 s), resueltas cada 30 s (±1 s), 0 superpuestas; históricos sin consultas en espera | Exacto |
| R9 | 5 cambios rápidos de filtro: el resultado final es el del último y no se aplica ninguna respuesta obsoleta | Exacto |

El tiempo de la API se toma del protocolo DevTools (desde el envío hasta el fin de la respuesta).
El tiempo de representación es el total (acción → condición visible en el DOM) menos el de la API.
