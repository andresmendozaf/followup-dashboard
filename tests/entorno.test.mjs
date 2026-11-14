// Validación de las variables públicas de entorno del dashboard.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validarIntervaloActualizacion, validarUrlApi } from "../src/configuracion/entorno.ts";

test("validación de NEXT_PUBLIC_INTERVALO_ACTUALIZACION_MS", () => {
  const casos = [
    [undefined, 5000, false],
    ["", 5000, false],
    ["5000", 5000, false],
    ["2000", 2000, false],
    ["60000", 60000, false],
    ["1999", 5000, true],
    ["60001", 5000, true],
    ["abc", 5000, true],
    ["5000.5", 5000, true],
    ["-5000", 5000, true],
    [" 10000 ", 10000, false],
  ];
  for (const [valor, esperado, conAdvertencia] of casos) {
    const resultado = validarIntervaloActualizacion(valor);
    assert.equal(resultado.intervaloMs, esperado, `valor ${JSON.stringify(valor)}`);
    assert.equal(resultado.advertencia !== null, conAdvertencia, `advertencia para ${JSON.stringify(valor)}`);
  }
});

test("NEXT_PUBLIC_URL_API acepta solo el origen http(s) y lo normaliza", () => {
  assert.deepEqual(validarUrlApi("http://127.0.0.1:3001"), { valida: true, urlApi: "http://127.0.0.1:3001" });
  assert.deepEqual(validarUrlApi("http://127.0.0.1:3001/"), { valida: true, urlApi: "http://127.0.0.1:3001" });
});

test("NEXT_PUBLIC_URL_API rechaza valores incorrectos con un mensaje que nombra la variable", () => {
  const invalidos = [
    undefined,
    "",
    "hola",
    "ftp://127.0.0.1:3001",
    "http://usuario:clave@127.0.0.1:3001",
    "http://127.0.0.1:3001/api/v1",
    "http://127.0.0.1:3001/?x=1",
    "http://127.0.0.1:3001/#inicio",
  ];
  for (const valor of invalidos) {
    const resultado = validarUrlApi(valor);
    assert.equal(resultado.valida, false, `valor ${JSON.stringify(valor)}`);
    assert.match(resultado.mensaje, /NEXT_PUBLIC_URL_API/);
  }
});

test("el mensaje de error no repite una URL con credenciales", () => {
  const resultado = validarUrlApi("http://usuario:clave-secreta@127.0.0.1:3001");
  assert.equal(resultado.mensaje.includes("clave-secreta"), false);
});
