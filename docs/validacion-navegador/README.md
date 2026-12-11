# Validación en el navegador (EA3-D4 y EA3-D5)

Scripts con los que se validaron en un navegador real las interacciones que no cubren las pruebas automatizadas (`npm test`): gráficos, centro de alertas, salud operativa, completitud, polling, cancelación de consultas, caída de la API y diseño en tres resoluciones y dos temas.

- **No forman parte de `npm test`** ni del build. Solo hacen `GET` a la API.
- La única excepción es `ea3-d4/datos-sinteticos.mjs`: envía reportes con `POST /api/v1/reports`, pero **solo** a una instancia local distinta del puerto 3001 de la API real (se niega a enviarlos en otro caso).
- Los resultados que produjeron están en `docs/evidencias/` (`ea3-d4-validacion-funcional.json`, `ea3-d5-validacion-real.json` y `ea3-d5-rendimiento.json`) y se explican en [ea3-d4-cierre.md](../ea3-d4-cierre.md) y [ea3-d5-cierre.md](../ea3-d5-cierre.md).

## Requisitos

- Node.js 26: usan `fetch`, `WebSocket` y `Object.groupBy`, nativos.
- Microsoft Edge (o Chromium) sin interfaz, con el protocolo DevTools habilitado:

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --headless=new --remote-debugging-port=9336 --user-data-dir="$env:TEMP\perfil-edge-validacion" --no-first-run about:blank
```

## EA3-D4: instancia aislada en memoria (datos sintéticos)

1. Inicia la API **compilada** en memoria, en otro puerto, sin `.env` y con una clave aleatoria guardada en un archivo temporal que no se muestra:

   ```powershell
   $env:STORAGE="memory"; $env:PORT="3101"; $env:ALERT_SWEEP_INTERVAL_MS="1000"
   $env:CORS_ORIGINS="http://localhost:3100"; $env:DAEMON_API_KEY=<clave aleatoria>
   node dist/main          # en followup-api
   ```

2. Antes de enviar datos, verifica el aislamiento:
   - el registro dice «Almacenamiento en memoria»;
   - 0 conexiones al puerto 5432;
   - el puerto 3001 está libre;
   - `/servers` está vacío.
3. Envía los datos sintéticos y mantén los dispositivos en línea:

   ```powershell
   node ea3-d4/datos-sinteticos.mjs http://127.0.0.1:3101 <archivo-clave> <carpeta> --mantener
   ```

4. Compila el dashboard con `$env:NEXT_PUBLIC_URL_API="http://127.0.0.1:3101"`, sírvelo con `npx next start -p 3100` y ejecuta:

   ```powershell
   node ea3-d4/validar-d4.mjs <carpeta-salida> 9336
   ```

5. Al terminar:
   - detén todo y borra la clave;
   - recompila el dashboard **sin** `NEXT_PUBLIC_URL_API`.

## EA3-D5: componentes reales

Inicia el sistema con la [guía de demostración](../guia-demostracion.md): el Daemon, con `docs/escenario-demostracion.json`. Luego ejecuta, en orden:

| Script | Qué valida | Duración |
|---|---|---|
| `ea3-d5/fase1-monitoreo.mjs` | 10 dispositivos, clasificación, actualización, anomalía, desconexión, regla de 3 intervalos y recuperación. Hay que iniciarlo justo después del Daemon | ~9 min |
| `ea3-d5/fase2-consultas.mjs` y `fase2b-correcciones.mjs` | Históricos de 24 h, 7 y 30 días, estadísticas, paginación, completitud, centro de alertas, salud y rendimiento | ~5 min |
| `ea3-d5/fase3-caida.mjs` | API detenida y reiniciada. Escribe `LISTO_PARA_DETENER` (detener la API) y `REINICIAR_API` (iniciarla con `npm run start:prod`) | ~1 min |
| `ea3-d5/fase4-diseno.mjs` | Cuatro áreas en 1280×720, 1366×768 y 1920×1080, en claro y oscuro | ~3 min |

Cada script agrega sus resultados a `d5-resultados.json` y deja capturas en la carpeta de salida. La comparación entre la pantalla y la API usa el **cuerpo exacto** que recibió el navegador con el mismo `generatedAt`, o vuelve a pedir a la API la misma URL que pidió el navegador.

`fase2b-correcciones.mjs` y `fase3b-medidores.mjs` repiten, con la condición correcta, comprobaciones cuya primera versión tenía un supuesto erróneo del script; ver [ea3-d5-cierre.md](../ea3-d5-cierre.md#5-validación-integral-real).
