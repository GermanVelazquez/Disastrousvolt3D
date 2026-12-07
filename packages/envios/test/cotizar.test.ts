import { describe, expect, it } from "vitest";
import { cotizar } from "../src/cotizar";
import { ANDREANI, type FetchLike } from "../src/andreani";
import { catalogo, ENV, producto } from "./fixtures";

const cat = catalogo([producto("a", { precio: 1000 }), producto("sin", { pesoKg: null })]);
const pedido = { cpDestino: "5730", items: [{ productoId: "a", cantidad: 2 }] };

function andreaniOk(): { f: FetchLike; urls: string[] } {
  const urls: string[] = [];
  const f: FetchLike = async (url) => {
    urls.push(url);
    const ok = (body: unknown, headers: Record<string, string> = {}) => ({ ok: true, status: 200, headers: { get: (n: string) => headers[n.toLowerCase()] ?? null }, json: async () => body });
    if (url.includes(ANDREANI.rutaLogin)) return ok({}, { [ANDREANI.headerToken]: "T" });
    if (url.includes(ANDREANI.rutaTarifas)) return ok({ tarifaConIva: { total: "7850" } });
    return ok([]);
  };
  return { f, urls };
}
const sinRed: FetchLike = async () => { throw new Error("no debería llamarse"); };

describe("cotizar", () => {
  it("camino feliz: devuelve la cotización de Andreani", async () => {
    const { f } = andreaniOk();
    const r = await cotizar(pedido, ENV, cat, f);
    expect(r).toMatchObject({ estado: "ok", opciones: [{ tipo: "domicilio", precio: 7850 }, { tipo: "sucursal" }].slice(0, 1) });
  });

  it("pedido-invalido si el cuerpo no cumple el contrato, sin llamar al transportista", async () => {
    for (const malo of [null, "x", {}, { cpDestino: "50", items: [{ productoId: "a", cantidad: 1 }] }, { cpDestino: "5730", items: [] }, { cpDestino: "5730", items: [{ productoId: "a", cantidad: 0 }] }]) {
      expect(await cotizar(malo, ENV, cat, sinRed)).toEqual({ estado: "no-disponible", motivo: "pedido-invalido" });
    }
  });

  it("sin-credenciales si falta alguna de las obligatorias (la de sucursal es opcional)", async () => {
    for (const k of ["ANDREANI_USUARIO", "ANDREANI_CLAVE", "ANDREANI_CLIENTE", "ANDREANI_CONTRATO_DOMICILIO"] as const) {
      const env = { ...ENV, [k]: "" };
      expect(await cotizar(pedido, env, cat, sinRed)).toEqual({ estado: "no-disponible", motivo: "sin-credenciales" });
    }
    expect(await cotizar(pedido, {}, cat, sinRed)).toEqual({ estado: "no-disponible", motivo: "sin-credenciales" });
    expect(await cotizar(pedido, undefined, cat, sinRed)).toEqual({ estado: "no-disponible", motivo: "sin-credenciales" });
    const { ANDREANI_CONTRATO_SUCURSAL: _omitida, ...sinSucursal } = ENV;
    const { f } = andreaniOk();
    expect((await cotizar(pedido, sinSucursal, cat, f)).estado).toBe("ok");
  });

  it("sin-credenciales si el catálogo no tiene cp_origen", async () => {
    expect(await cotizar(pedido, ENV, catalogo(cat.productos, null), sinRed)).toEqual({ estado: "no-disponible", motivo: "sin-credenciales" });
  });

  it("productos-sin-medidas y pedido-invalido (producto inexistente) vienen de la preparación", async () => {
    expect(await cotizar({ cpDestino: "5730", items: [{ productoId: "sin", cantidad: 1 }] }, ENV, cat, sinRed)).toEqual({ estado: "no-disponible", motivo: "productos-sin-medidas" });
    expect(await cotizar({ cpDestino: "5730", items: [{ productoId: "nada", cantidad: 1 }] }, ENV, cat, sinRed)).toEqual({ estado: "no-disponible", motivo: "pedido-invalido" });
  });

  it("nunca tira ni filtra credenciales o errores del transportista", async () => {
    const roto: FetchLike = async () => { throw new Error(`boom ${ENV.ANDREANI_CLAVE} ${ENV.ANDREANI_USUARIO}`); };
    const r = await cotizar(pedido, ENV, cat, roto);
    expect(r).toEqual({ estado: "no-disponible", motivo: "error-transportista" });
    const texto = JSON.stringify(r);
    for (const v of Object.values(ENV)) expect(texto).not.toContain(v);
    // catálogo corrupto tampoco tira
    expect(await cotizar(pedido, ENV, null as never, sinRed)).toEqual({ estado: "no-disponible", motivo: "error-transportista" });
  });
});
