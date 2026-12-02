"use client";

import { useCallback, useId, useState } from "react";
import { FalloConsultaVista } from "@/componentes/panel/FalloConsultaVista";
import { MensajeEstado } from "@/componentes/panel/MensajeEstado";
import { Paginador } from "@/componentes/panel/Paginador";
import { useConsultaBajoDemanda } from "@/hooks/useConsultaBajoDemanda";
import { type ConsultaAlertas, obtenerAlertas } from "@/servicios/apiAlertas";
import { obtenerServidores } from "@/servicios/apiServidores";
import type { ResultadoConsulta } from "@/servicios/consultaApi";
import type { EstadoAlerta, FiltrosAlertas, SeveridadAlerta, TipoAlerta } from "@/tipos/alertas";
import { ETIQUETA_SEVERIDAD, ETIQUETA_TIPO_ALERTA } from "@/utilidades/alertas";
import {
  claveFiltrosAlertas,
  describirFiltros,
  FORMULARIO_INICIAL,
  type FormularioAlertas,
  filtrosDesdeFormulario,
  hayFiltrosAplicados,
  LIMITES_PAGINA_ALERTAS,
} from "@/utilidades/filtrosCentroAlertas";
import { formatearFechaHora } from "@/utilidades/formato";
import { avanzar, cursorActual, hayAnterior, numeroPagina, PAGINACION_INICIAL, retroceder } from "@/utilidades/paginacionCursor";
import { TablaAlertas } from "./TablaAlertas";

const CAMPO =
  "rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:[color-scheme:dark]";
const ETIQUETA = "flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400";
const BOTON_PRIMARIO =
  "rounded-md bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300";
const BOTON_SECUNDARIO =
  "rounded-md border border-slate-300 px-4 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800";

const TIPOS = Object.keys(ETIQUETA_TIPO_ALERTA) as TipoAlerta[];
const SEVERIDADES = Object.keys(ETIQUETA_SEVERIDAD) as SeveridadAlerta[];

function comoResultado(resultado: Awaited<ReturnType<typeof obtenerAlertas>>): ResultadoConsulta<ConsultaAlertas> {
  return resultado.exito ? { exito: true, respuesta: resultado.consulta } : resultado;
}

/**
 * Centro avanzado de alertas (EA3-D3): investigación de alertas actuales e históricas con los
 * filtros de GET /api/v1/alerts, consultas por período (detección) y por solapamiento (activas
 * durante), y paginación con el cursor opaco de la API. Los filtros se aplican con «Aplicar»:
 * cada aplicación reinicia la paginación. Sin polling: las consultas son bajo demanda.
 */
export function CentroAlertas({ formularioInicial }: { formularioInicial: FormularioAlertas }) {
  const [formulario, setFormulario] = useState<FormularioAlertas>(formularioInicial);
  const [problemas, setProblemas] = useState<readonly string[]>([]);
  const [aplicados, setAplicados] = useState<FiltrosAlertas>(() => {
    const inicial = filtrosDesdeFormulario(formularioInicial);
    return inicial.valido ? inicial.filtros : { limit: FORMULARIO_INICIAL.limite };
  });
  const [paginacion, setPaginacion] = useState(PAGINACION_INICIAL);
  const ids = { estado: useId(), dispositivo: useId(), tipo: useId(), severidad: useId(), limite: useId() };
  const cursor = cursorActual(paginacion);

  // Dispositivos para el selector: una consulta al abrir la página (no hay polling aquí).
  const consultarInventario = useCallback((senal: AbortSignal) => obtenerServidores(senal), []);
  const { estado: inventario } = useConsultaBajoDemanda("inventario", consultarInventario);
  const dispositivos = inventario.tipo === "exito" ? inventario.datos.servers.map((s) => s.daemonId) : [];
  const opcionesDispositivo =
    formulario.daemonId !== "" && !dispositivos.includes(formulario.daemonId) ? [formulario.daemonId, ...dispositivos] : dispositivos;

  const consultar = useCallback(
    (senal: AbortSignal) => obtenerAlertas(senal, cursor === undefined ? aplicados : { ...aplicados, before: cursor }).then(comoResultado),
    [aplicados, cursor],
  );
  const { estado, reintentar } = useConsultaBajoDemanda(`${claveFiltrosAlertas(aplicados)}|${cursor ?? "primera"}`, consultar);
  const datos = estado.tipo === "exito" ? estado.datos : estado.tipo === "inactiva" ? null : estado.anterior;
  const cargando = estado.tipo === "cargando";

  const cambiar = <Clave extends keyof FormularioAlertas>(clave: Clave, valor: FormularioAlertas[Clave]) =>
    setFormulario((anterior) => ({ ...anterior, [clave]: valor }));

  function aplicar() {
    const resultado = filtrosDesdeFormulario(formulario);
    if (!resultado.valido) {
      setProblemas(resultado.problemas);
      return;
    }
    setProblemas([]);
    setAplicados(resultado.filtros);
    setPaginacion(PAGINACION_INICIAL);
  }

  function limpiar() {
    setFormulario(FORMULARIO_INICIAL);
    setProblemas([]);
    setAplicados({ limit: FORMULARIO_INICIAL.limite });
    setPaginacion(PAGINACION_INICIAL);
  }

  function volverAConsultar() {
    setPaginacion(PAGINACION_INICIAL);
    reintentar();
  }

  const descripcion = describirFiltros(aplicados, formatearFechaHora);
  const pendiente = (() => {
    const resultado = filtrosDesdeFormulario(formulario);
    return !resultado.valido || claveFiltrosAlertas(resultado.filtros) !== claveFiltrosAlertas(aplicados);
  })();

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Centro de alertas</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-400">
          Investiga las alertas actuales e históricas que abre y resuelve followup-api. Los filtros se aplican en la API;
          los resultados llegan de la detección más reciente a la más antigua, por páginas. No se actualiza solo.
        </p>
      </header>

      <form
        aria-labelledby="titulo-filtros-alertas"
        onSubmit={(evento) => {
          evento.preventDefault();
          aplicar();
        }}
        className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 id="titulo-filtros-alertas" className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Filtros
        </h2>
        <div className="grid grid-cols-5 gap-3">
          <label htmlFor={ids.estado} className={ETIQUETA}>
            Estado
            <select id={ids.estado} value={formulario.status} onChange={(e) => cambiar("status", e.target.value as "todas" | EstadoAlerta)} className={CAMPO}>
              <option value="todas">Activas y resueltas</option>
              <option value="active">Solo activas</option>
              <option value="resolved">Solo resueltas</option>
            </select>
          </label>
          <label htmlFor={ids.dispositivo} className={`${ETIQUETA} col-span-2`}>
            Dispositivo
            <select id={ids.dispositivo} value={formulario.daemonId} onChange={(e) => cambiar("daemonId", e.target.value)} className={CAMPO}>
              <option value="">Todos los dispositivos</option>
              {opcionesDispositivo.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor={ids.tipo} className={ETIQUETA}>
            Tipo
            <select id={ids.tipo} value={formulario.kind} onChange={(e) => cambiar("kind", e.target.value as "todos" | TipoAlerta)} className={CAMPO}>
              <option value="todos">Todos</option>
              {TIPOS.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {ETIQUETA_TIPO_ALERTA[tipo]}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor={ids.severidad} className={ETIQUETA}>
            Severidad
            <select id={ids.severidad} value={formulario.severity} onChange={(e) => cambiar("severity", e.target.value as "todas" | SeveridadAlerta)} className={CAMPO}>
              <option value="todas">Todas</option>
              {SEVERIDADES.map((severidad) => (
                <option key={severidad} value={severidad}>
                  {ETIQUETA_SEVERIDAD[severidad]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <PeriodoFormulario
            titulo="Detectadas entre"
            explicacion="Filtra por el momento de detección (detectedAt). Ambos extremos se incluyen."
            etiquetaDesde="Desde (incluido)"
            etiquetaHasta="Hasta (incluido)"
            desde={formulario.detectadaDesde}
            hasta={formulario.detectadaHasta}
            alCambiarDesde={(v) => cambiar("detectadaDesde", v)}
            alCambiarHasta={(v) => cambiar("detectadaHasta", v)}
          />
          <PeriodoFormulario
            titulo="Activas durante (solapamiento)"
            explicacion="Alertas activas en algún momento del período, aunque se hayan detectado antes. El término no se incluye."
            etiquetaDesde="Desde (incluido)"
            etiquetaHasta="Hasta (excluido)"
            desde={formulario.activaDesde}
            hasta={formulario.activaHasta}
            alCambiarDesde={(v) => cambiar("activaDesde", v)}
            alCambiarHasta={(v) => cambiar("activaHasta", v)}
          />
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <label htmlFor={ids.limite} className={ETIQUETA}>
            Alertas por página
            <select id={ids.limite} value={formulario.limite} onChange={(e) => cambiar("limite", Number(e.target.value))} className={CAMPO}>
              {LIMITES_PAGINA_ALERTAS.map((limite) => (
                <option key={limite} value={limite}>
                  {limite}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-2">
            {pendiente && <span className="text-xs text-amber-800 dark:text-amber-300">Hay cambios sin aplicar.</span>}
            <button type="button" onClick={limpiar} className={BOTON_SECUNDARIO}>
              Limpiar filtros
            </button>
            <button type="submit" className={BOTON_PRIMARIO}>
              Aplicar
            </button>
          </div>
        </div>
        {problemas.length > 0 && (
          <ul role="alert" className="list-inside list-disc rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            {problemas.map((problema) => (
              <li key={problema}>{problema}</li>
            ))}
          </ul>
        )}
      </form>

      <section aria-labelledby="titulo-resultados-alertas" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="titulo-resultados-alertas" className="text-lg font-semibold text-slate-900 dark:text-slate-50">
              Resultados
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {hayFiltrosAplicados(aplicados) ? `Filtros aplicados: ${descripcion.join(" · ")}.` : "Sin filtros: todas las alertas."}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {datos !== null && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Datos de la API de las{" "}
                <time dateTime={datos.respuesta.generatedAt}>{formatearFechaHora(datos.respuesta.generatedAt)}</time>
              </span>
            )}
            <button type="button" onClick={volverAConsultar} className={BOTON_SECUNDARIO}>
              Volver a consultar
            </button>
          </div>
        </div>

        {estado.tipo === "error" && <FalloConsultaVista fallo={estado.fallo} alReintentar={reintentar} nombre="alertas" />}

        {datos === null && cargando && (
          <MensajeEstado tipo="cargando" titulo="Consultando alertas…" compacto>
            Pidiendo la página a la API.
          </MensajeEstado>
        )}

        {datos !== null && estado.tipo !== "error" && datos.respuesta.alerts.length === 0 && (
          <MensajeEstado tipo="vacio" titulo={numeroPagina(paginacion) === 1 ? "Ninguna alerta cumple los filtros" : "No hay más alertas"} compacto>
            {hayFiltrosAplicados(aplicados) ? "Prueba con otros filtros o límpialos." : "La API no informa alertas."}
          </MensajeEstado>
        )}

        {datos !== null && estado.tipo !== "error" && datos.respuesta.alerts.length > 0 && (
          <div aria-busy={cargando} className={`flex flex-col gap-3 transition-opacity ${cargando ? "opacity-60" : ""}`}>
            <TablaAlertas
              alertas={datos.respuesta.alerts}
              referenciaIso={datos.respuesta.generatedAt}
              mixta
              enlaceDispositivo
              daemonIdsInventario={inventario.tipo === "exito" ? dispositivos : null}
              descripcion={`Alertas que cumplen los filtros, página ${numeroPagina(paginacion)}: ${datos.respuesta.alerts.length}, de la detección más reciente a la más antigua.`}
            />
            <Paginador
              numero={numeroPagina(paginacion)}
              hayAnterior={hayAnterior(paginacion)}
              haySiguiente={datos.respuesta.nextCursor !== null}
              alAnterior={() => setPaginacion(retroceder)}
              alSiguiente={() => setPaginacion((actual) => avanzar(actual, datos.respuesta.nextCursor))}
              resumen={`${datos.respuesta.alerts.length} ${datos.respuesta.alerts.length === 1 ? "alerta" : "alertas"} en esta página`}
              ocupado={cargando}
              etiquetaAnterior="← Más recientes"
              etiquetaSiguiente="Más antiguas →"
            />
          </div>
        )}
      </section>
    </div>
  );
}

function PeriodoFormulario({
  titulo,
  explicacion,
  etiquetaDesde,
  etiquetaHasta,
  desde,
  hasta,
  alCambiarDesde,
  alCambiarHasta,
}: {
  titulo: string;
  explicacion: string;
  etiquetaDesde: string;
  etiquetaHasta: string;
  desde: string;
  hasta: string;
  alCambiarDesde: (valor: string) => void;
  alCambiarHasta: (valor: string) => void;
}) {
  const idDesde = useId();
  const idHasta = useId();
  return (
    <fieldset className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
      <legend className="px-1 text-sm font-semibold text-slate-800 dark:text-slate-200">{titulo}</legend>
      <p className="text-xs text-slate-500 dark:text-slate-400">{explicacion} Hora local; deja vacío un extremo para no limitarlo.</p>
      <div className="mt-2 flex flex-wrap gap-3">
        <label htmlFor={idDesde} className={ETIQUETA}>
          {etiquetaDesde}
          <input id={idDesde} type="datetime-local" value={desde} onChange={(e) => alCambiarDesde(e.target.value)} className={CAMPO} />
        </label>
        <label htmlFor={idHasta} className={ETIQUETA}>
          {etiquetaHasta}
          <input id={idHasta} type="datetime-local" value={hasta} onChange={(e) => alCambiarHasta(e.target.value)} className={CAMPO} />
        </label>
      </div>
    </fieldset>
  );
}
