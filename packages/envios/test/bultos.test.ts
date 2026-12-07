import { describe, expect, it } from "vitest";
import { prepararCotizacion } from "../src/bultos";
import { catalogo, producto } from "./fixtures";

describe("prepararCotizacion", () => {
  it("suma kilos, volumen y valor declarado (precio × cantidad) en un bulto", () => {
    const cat = catalogo([
      producto("a", { precio: 1000, pesoKg: 0.35, paqueteCm: { alto: 10, ancho: 15, largo: 20 } }),
      producto("b", { precio: 250, pesoKg: 1, paqueteCm: { alto: 5, ancho: 5, largo: 5 } }),
    ]);
    const r = prepararCotizacion(cat, { cpDestino: "5000", items: [{ productoId: "a", cantidad: 2 }, { productoId: "b", cantidad: 3 }] });
    expect(r).toEqual({ ok: true, bultos: [{ kilos: 0.7 + 3, volumenCm3: 3000 * 2 + 125 * 3, valorDeclarado: 2000 + 750 }] });
  });

  it("productos-sin-medidas si algún producto no tiene peso o medidas", () => {
    const cat = catalogo([producto("a"), producto("b", { pesoKg: null }), producto("c", { paqueteCm: null })]);
    for (const faltante of ["b", "c"]) {
      const r = prepararCotizacion(cat, { cpDestino: "5000", items: [{ productoId: "a", cantidad: 1 }, { productoId: faltante, cantidad: 1 }] });
      expect(r).toEqual({ ok: false, motivo: "productos-sin-medidas" });
    }
  });

  it("pedido-invalido si hay un producto que no existe", () => {
    const r = prepararCotizacion(catalogo([producto("a")]), { cpDestino: "5000", items: [{ productoId: "zzz", cantidad: 1 }] });
    expect(r).toEqual({ ok: false, motivo: "pedido-invalido" });
  });

  it("junta los renglones repetidos del mismo producto", () => {
    const cat = catalogo([producto("a", { precio: 100, pesoKg: 1, paqueteCm: { alto: 1, ancho: 1, largo: 10 } })]);
    const r = prepararCotizacion(cat, { cpDestino: "5000", items: [{ productoId: "a", cantidad: 1 }, { productoId: "a", cantidad: 2 }] });
    expect(r).toEqual({ ok: true, bultos: [{ kilos: 3, volumenCm3: 30, valorDeclarado: 300 }] });
  });
});
