import { describe, expect, it } from "vitest";
import { CatalogSchema, type Entrega } from "@dv/schema";
import { MENSAJE_BLOQUEO_PEDIDO, PARAM_VACIO, beneficiosVisibles, bloqueoPedido, hayWhatsApp, paramsEstaticos, tiendaVacia } from "@/lib/tienda";
import { CATALOGO_VACIO } from "./fixtures";

const entrega: Entrega = { id: "retiro", nombre: "Retiro", descripcion: "", costoTexto: "Gratis", gratis: true, pideDireccion: false, cotizador: null, orden: 1 };

describe("fixture del catálogo vacío", () => {
  it("valida con el contrato", () => {
    expect(CatalogSchema.safeParse(CATALOGO_VACIO).success).toBe(true);
  });
});

describe("paramsEstaticos (generateStaticParams con 0 elementos)", () => {
  it("sin ids devuelve un único parámetro de relleno", () => {
    expect(paramsEstaticos([])).toEqual([{ id: PARAM_VACIO }]);
  });
  it("con ids devuelve solo esos, sin relleno", () => {
    expect(paramsEstaticos(["a", "b"])).toEqual([{ id: "a" }, { id: "b" }]);
  });
  it("el relleno respeta el formato de id del contrato", () => {
    expect(PARAM_VACIO).toMatch(/^[a-z0-9-]+$/);
  });
});

describe("tiendaVacia", () => {
  it("true sin productos, false con productos", () => {
    expect(tiendaVacia(CATALOGO_VACIO)).toBe(true);
    expect(tiendaVacia({ ...CATALOGO_VACIO, productos: [{} as never] })).toBe(false);
  });
});

describe("hayWhatsApp", () => {
  it("vacío = no configurado", () => {
    expect(hayWhatsApp("")).toBe(false);
    expect(hayWhatsApp("5491122334455")).toBe(true);
  });
});

describe("beneficiosVisibles", () => {
  it("oculta los de título vacío y conserva el índice original", () => {
    expect(beneficiosVisibles([{ titulo: "A", texto: "a", boton: "" }, { titulo: "", texto: "x", boton: "" }, { titulo: "C", texto: "c", boton: "" }])).toEqual([
      { titulo: "A", texto: "a", boton: "", indice: 0 },
      { titulo: "C", texto: "c", boton: "", indice: 2 },
    ]);
  });
  it("con la config vacía no queda ninguno", () => {
    expect(beneficiosVisibles(CATALOGO_VACIO.config.beneficios)).toEqual([]);
  });
});

describe("bloqueoPedido", () => {
  it("null si hay número y entregas", () => {
    expect(bloqueoPedido("5491122334455", [entrega])).toBeNull();
  });
  it("sin entregas explica que no se puede enviar", () => {
    expect(bloqueoPedido("5491122334455", [])).toBe(MENSAJE_BLOQUEO_PEDIDO.sinEntregas);
  });
  it("sin número explica que no se puede enviar", () => {
    expect(bloqueoPedido("", [entrega])).toBe(MENSAJE_BLOQUEO_PEDIDO.sinWhatsapp);
  });
  it("sin ambos prioriza las entregas", () => {
    expect(bloqueoPedido("", [])).toBe(MENSAJE_BLOQUEO_PEDIDO.sinEntregas);
  });
});
