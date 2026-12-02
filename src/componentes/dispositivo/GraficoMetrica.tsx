"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { IntervaloEstadistico } from "@/tipos/historico";
import { formatearFechaHora, formatearPorcentaje } from "@/utilidades/formato";
import {
  centroIntervalo,
  escalaLineal,
  indiceMasCercano,
  MARCAS_PORCENTAJE,
  marcasTiempo,
  type MetricaGrafico,
  rutaBanda,
  rutaLinea,
  tramosDeSerie,
} from "@/utilidades/serieGrafico";

interface PropiedadesGraficoMetrica {
  titulo: string;
  metrica: MetricaGrafico;
  intervalos: readonly IntervaloEstadistico[];
  /** Rango efectivo [from, to) de la respuesta de estadísticas. */
  desde: string;
  hasta: string;
  /** Texto del intervalo de agrupación, por ejemplo "15 min". */
  nombreIntervalo: string;
}

const ALTO = 190;
const MARGEN = { arriba: 10, derecha: 14, abajo: 26, izquierda: 46 } as const;

const horaMinuto = new Intl.DateTimeFormat("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const diaMes = new Intl.DateTimeFormat("es-CL", { day: "2-digit", month: "2-digit" });

function etiquetaMarca(instante: number, pasoMs: number): string {
  const fecha = new Date(instante);
  if (pasoMs >= 86_400_000) return diaMes.format(fecha);
  if (pasoMs >= 3_600_000 && fecha.getHours() === 0 && fecha.getMinutes() === 0) return diaMes.format(fecha);
  return horaMinuto.format(fecha);
}

/**
 * Gráfico de una métrica (CPU, RAM o disco) por intervalos: línea del promedio y banda del
 * mínimo al máximo, tal como los calcula la API. Escala fija 0–100 %. Un intervalo sin muestras
 * corta la línea (nunca se dibuja como 0). Cruz de lectura con el puntero y el teclado
 * (flechas, Inicio, Fin); los mismos valores están en la tabla de datos.
 */
export function GraficoMetrica({ titulo, metrica, intervalos, desde, hasta, nombreIntervalo }: PropiedadesGraficoMetrica) {
  const contenedor = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState<number | null>(null);
  const [activo, setActivo] = useState<number | null>(null);
  const idDescripcion = useId();

  useEffect(() => {
    const elemento = contenedor.current;
    if (elemento === null) return;
    const observador = new ResizeObserver(([entrada]) => setAncho(Math.floor(entrada.contentRect.width)));
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);

  const tramos = useMemo(() => tramosDeSerie(intervalos, metrica), [intervalos, metrica]);
  const centros = useMemo(() => intervalos.map(centroIntervalo), [intervalos]);
  const desdeMs = Date.parse(desde);
  const hastaMs = Date.parse(hasta);
  const conDatos = tramos.length > 0;

  const descripcion = `${titulo}: promedio por intervalo de ${nombreIntervalo} con banda del mínimo al máximo, entre ${formatearFechaHora(
    desde,
  )} y ${formatearFechaHora(hasta)}. ${
    conDatos ? "Los cortes de la línea son intervalos sin muestras." : "No hay muestras en el período."
  } Use las flechas para recorrer los intervalos; los valores también están en la tabla de datos.`;

  function moverConTeclado(evento: KeyboardEvent<HTMLDivElement>) {
    if (intervalos.length === 0) return;
    const ultimo = intervalos.length - 1;
    const actual = activo ?? 0;
    const siguiente =
      evento.key === "ArrowRight" ? Math.min(actual + 1, ultimo)
      : evento.key === "ArrowLeft" ? Math.max(actual - 1, 0)
      : evento.key === "Home" ? 0
      : evento.key === "End" ? ultimo
      : evento.key === "Escape" ? null
      : undefined;
    if (siguiente === undefined) return;
    evento.preventDefault();
    setActivo(siguiente);
  }

  let grafico = null;
  if (ancho !== null && ancho > MARGEN.izquierda + MARGEN.derecha) {
    const x = escalaLineal([desdeMs, hastaMs], [MARGEN.izquierda, ancho - MARGEN.derecha]);
    const y = escalaLineal([0, 100], [ALTO - MARGEN.abajo, MARGEN.arriba]);
    const desfaseZonaMs = -new Date(desdeMs).getTimezoneOffset() * 60_000;
    const { pasoMs, marcas } = marcasTiempo(desdeMs, hastaMs, Math.max(2, Math.floor(ancho / 110)), desfaseZonaMs);

    const alMover = (evento: PointerEvent<SVGRectElement>) => {
      const caja = evento.currentTarget.getBoundingClientRect();
      const instante = desdeMs + ((evento.clientX - caja.left) / caja.width) * (hastaMs - desdeMs);
      setActivo(indiceMasCercano(centros, instante));
    };

    const intervaloActivo = activo === null ? null : intervalos[activo];
    const valorActivo = intervaloActivo === null ? null : intervaloActivo[metrica];
    const xActivo = activo === null ? null : x(centros[activo]);

    grafico = (
      <>
        <svg width={ancho} height={ALTO} className="block select-none" aria-hidden="true">
          {MARCAS_PORCENTAJE.map((valor) => (
            <g key={valor}>
              <line x1={MARGEN.izquierda} x2={ancho - MARGEN.derecha} y1={y(valor)} y2={y(valor)} stroke="var(--grafico-rejilla)" strokeWidth={1} />
              <text x={MARGEN.izquierda - 8} y={y(valor)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--grafico-texto)">
                {valor} %
              </text>
            </g>
          ))}
          {marcas.map((instante) => (
            <text key={instante} x={x(instante)} y={ALTO - 8} textAnchor="middle" fontSize={11} fill="var(--grafico-texto)">
              {etiquetaMarca(instante, pasoMs)}
            </text>
          ))}
          {tramos.map((tramo) => {
            const superior = tramo.map((p) => [x(p.xMs), y(p.max)] as const);
            const inferior = tramo.map((p) => [x(p.xMs), y(p.min)] as const);
            const promedio = tramo.map((p) => [x(p.xMs), y(p.avg)] as const);
            return (
              <g key={tramo[0].indice}>
                {tramo.length > 1 ? (
                  <>
                    <path d={rutaBanda(superior, inferior)} fill="var(--grafico-serie)" fillOpacity={0.16} />
                    <path d={rutaLinea(promedio)} fill="none" stroke="var(--grafico-serie)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  </>
                ) : (
                  // Un intervalo aislado entre intervalos sin muestras: punto, sin unirlo a nada.
                  <>
                    <line x1={superior[0][0]} x2={inferior[0][0]} y1={superior[0][1]} y2={inferior[0][1]} stroke="var(--grafico-serie)" strokeOpacity={0.35} strokeWidth={4} />
                    <circle cx={promedio[0][0]} cy={promedio[0][1]} r={4} fill="var(--grafico-serie)" />
                  </>
                )}
              </g>
            );
          })}
          {xActivo !== null && (
            <g>
              <line x1={xActivo} x2={xActivo} y1={MARGEN.arriba} y2={ALTO - MARGEN.abajo} stroke="var(--grafico-texto)" strokeWidth={1} />
              {valorActivo !== null && valorActivo.avg !== null && (
                <circle cx={xActivo} cy={y(valorActivo.avg)} r={4} fill="var(--grafico-serie)" stroke="var(--background)" strokeWidth={2} />
              )}
            </g>
          )}
        </svg>
        <svg width={ancho} height={ALTO} className="absolute inset-0" aria-hidden="true">
          <rect
            x={MARGEN.izquierda}
            y={0}
            width={Math.max(ancho - MARGEN.izquierda - MARGEN.derecha, 0)}
            height={ALTO}
            fill="transparent"
            onPointerMove={alMover}
            onPointerLeave={() => setActivo(null)}
          />
        </svg>
        {intervaloActivo !== null && xActivo !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-2 z-10 w-56 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md dark:border-slate-700 dark:bg-slate-900"
            style={xActivo > ancho / 2 ? { right: ancho - xActivo + 12 } : { left: xActivo + 12 }}
          >
            <p className="tabular-nums text-slate-500 dark:text-slate-400">
              {formatearFechaHora(intervaloActivo.from)} – {horaMinuto.format(new Date(intervaloActivo.to))}
              {intervaloActivo.partial ? " (parcial)" : ""}
            </p>
            {valorActivo !== null && valorActivo.avg !== null && valorActivo.min !== null && valorActivo.max !== null ? (
              <>
                <p className="mt-1 flex items-center gap-2">
                  <span aria-hidden="true" className="inline-block h-0.5 w-3 rounded bg-[var(--grafico-serie)]" />
                  <strong className="text-sm tabular-nums text-slate-900 dark:text-slate-50">{formatearPorcentaje(valorActivo.avg)}</strong>
                  <span className="text-slate-500 dark:text-slate-400">promedio</span>
                </p>
                <p className="mt-0.5 tabular-nums text-slate-700 dark:text-slate-300">
                  mín. {formatearPorcentaje(valorActivo.min)} · máx. {formatearPorcentaje(valorActivo.max)}
                </p>
                <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                  {intervaloActivo.count} {intervaloActivo.count === 1 ? "muestra" : "muestras"}
                </p>
              </>
            ) : (
              <p className="mt-1 font-medium text-slate-700 dark:text-slate-300">Sin muestras en este intervalo</p>
            )}
          </div>
        )}
      </>
    );
  }

  return (
    <figure className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{titulo}</span>
        <span className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-0.5 w-4 rounded bg-[var(--grafico-serie)]" />
            Promedio
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-2.5 w-4 rounded-sm bg-[var(--grafico-serie)] opacity-25" />
            Mínimo–máximo
          </span>
          <span>Intervalos de {nombreIntervalo}</span>
        </span>
      </figcaption>
      <p id={idDescripcion} className="sr-only">
        {descripcion}
      </p>
      <div
        ref={contenedor}
        tabIndex={0}
        role="group"
        aria-label={`Gráfico de ${titulo}`}
        aria-describedby={idDescripcion}
        onKeyDown={moverConTeclado}
        onFocus={() => setActivo((actual) => actual ?? (intervalos.length > 0 ? 0 : null))}
        onBlur={() => setActivo(null)}
        className="relative mt-2 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
        style={{ height: ALTO }}
      >
        {grafico}
        {!conDatos && ancho !== null && (
          <p className="absolute inset-0 grid place-items-center text-sm text-slate-500 dark:text-slate-400">
            Sin muestras en el período
          </p>
        )}
      </div>
    </figure>
  );
}
