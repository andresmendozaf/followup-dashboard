// Cliente mínimo del protocolo DevTools para validaciones temporales (fuera del proyecto).
export async function conectar(puerto, filtroUrl) {
  const objetivos = await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json();
  const pagina = objetivos.find((o) => o.type === "page" && o.url.includes(filtroUrl)) ?? objetivos.find((o) => o.type === "page");
  const ws = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((r, f) => {
    ws.addEventListener("open", r, { once: true });
    ws.addEventListener("error", f, { once: true });
  });
  let id = 0;
  const pendientes = new Map();
  const oyentes = new Map();
  ws.addEventListener("message", (evento) => {
    const m = JSON.parse(evento.data);
    if (m.id !== undefined && pendientes.has(m.id)) {
      pendientes.get(m.id)(m);
      pendientes.delete(m.id);
    } else if (m.method) {
      for (const f of oyentes.get(m.method) ?? []) f(m.params);
    }
  });
  const enviar = (method, params = {}) => {
    const n = ++id;
    ws.send(JSON.stringify({ id: n, method, params }));
    return new Promise((r) => pendientes.set(n, r));
  };
  return {
    enviar,
    al(metodo, f) {
      oyentes.set(metodo, [...(oyentes.get(metodo) ?? []), f]);
    },
    async evaluar(expresion) {
      const r = await enviar("Runtime.evaluate", { expression: expresion, returnByValue: true, awaitPromise: true });
      if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500));
      return r.result.result.value;
    },
    cerrar: () => ws.close(),
  };
}

export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
