/** Marca visible para los valores generados artificialmente por followup-daemon. */
export function EtiquetaSimulado() {
  return (
    <span
      title="Valores aleatorios generados por followup-daemon (SIMULATION_MODE=true). No son mediciones reales ni un diagnóstico de hardware; un porcentaje alto no indica una falla."
      className="inline-flex items-center rounded-md bg-violet-50 px-1.5 py-0.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-violet-700 ring-1 ring-inset ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/30"
    >
      Simulado
    </span>
  );
}
