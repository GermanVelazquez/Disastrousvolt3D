import { ProductoSchema } from "@dv/schema";
import { describe, expect, it } from "vitest";

const base = {
  id: "p", categoria: "c", categorias: ["c"], titulo: "T", descripcionCorta: "", descripcion: "", precio: 1, precioAnterior: null,
  material: "PLA", colores: [{ id: "rojo", nombre: "Rojo", hex: "#FF0000" }], personalizable: false,
  retiroInmediato: false, destacado: false, dimensiones: "", orden: 1,
};
const valida = (fotos: string[]) => ProductoSchema.safeParse({ ...base, fotos }).success;

describe("rutas de fotos en el esquema", () => {
  it("acepta rutas con subcarpetas, rutas planas y links http(s)", () => {
    expect(valida(["/fotos/productos/d1/123e4567-e89b-12d3-a456-426614174000.webp"])).toBe(true);
    expect(valida(["/fotos/a.webp", "https://x.test/a.jpg"])).toBe(true);
  });
  it("rechaza '..' y rutas fuera de /fotos/", () => {
    expect(valida(["/fotos/../secreto"])).toBe(false);
    expect(valida(["/otra/a.webp"])).toBe(false);
    expect(valida(["/fotos/"])).toBe(false);
  });
});
