import { describe, expect, it } from "vitest";
import { BOTONES_BENEFICIO_DEFECTO, CatalogSchema, TEXTOS_PRODUCTO_DEFECTO, botonBeneficio, type Entrega } from "@dv/schema";
import { bloquesEntrega, hayEnvioPais } from "@/lib/tienda";
import { MENSAJE_SEGUIMIENTO, linkSeguimiento, linkWhatsApp } from "@/lib/whatsapp";
import { CATALOGO_VACIO } from "./fixtures";

const ent = (o: Partial<Entrega>): Entrega => ({ id: "x", nombre: "X", descripcion: "", costoTexto: "Gratis", gratis: false, pideDireccion: false, cotizador: null, orden: 1, ...o });

describe("S16: chip \"Envíos a todo el país\" (hayEnvioPais)", () => {
  it("true si alguna entrega pide dirección, sea gratis o no", () => {
    expect(hayEnvioPais([ent({ pideDireccion: false }), ent({ id: "y", pideDireccion: true, gratis: false })])).toBe(true);
    expect(hayEnvioPais([ent({ pideDireccion: true, gratis: true })])).toBe(true);
  });
  it("false sin entregas o solo con retiro", () => {
    expect(hayEnvioPais([])).toBe(false);
    expect(hayEnvioPais([ent({ pideDireccion: false })])).toBe(false);
  });
});

describe("S15: botones de las tarjetas del inicio", () => {
  it("defaults de los tres botones", () => {
    expect([...BOTONES_BENEFICIO_DEFECTO]).toEqual(["Ver productos", "Consultá 24 h", "Seguir mis envíos"]);
  });
  it("botonBeneficio usa el valor editado o el default si está vacío", () => {
    expect(botonBeneficio(0, "")).toBe("Ver productos");
    expect(botonBeneficio(1, "   ")).toBe("Consultá 24 h");
    expect(botonBeneficio(2, "Rastrear")).toBe("Rastrear");
  });
  it("el mensaje de seguimiento es el fijado y el link abre WhatsApp con él", () => {
    expect(MENSAJE_SEGUIMIENTO).toBe("¡Hola! Quiero saber el estado de mi envío. Mi número de pedido es: ");
    expect(linkSeguimiento("5491122334455")).toBe(linkWhatsApp("5491122334455", MENSAJE_SEGUIMIENTO));
  });
  it("un catálogo viejo (beneficios sin boton) sigue validando", () => {
    const viejo = JSON.parse(JSON.stringify(CATALOGO_VACIO));
    for (const b of viejo.config.beneficios) delete b.boton;
    for (const k of ["productoEnvioTitulo", "productoEnvioTexto", "productoRetiroTitulo", "productoRetiroTexto"]) delete viejo.config[k];
    const r = CatalogSchema.safeParse(viejo);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.config.productoEnvioTitulo).toBe("Envíos a todo el país");
      expect(r.data.config.beneficios[0]!.boton).toBe("");
    }
  });
});

describe("S15/S16: bloques de entrega del producto", () => {
  const cfg = CATALOGO_VACIO.config;
  it("textos por defecto fijados", () => {
    expect(TEXTOS_PRODUCTO_DEFECTO).toEqual({
      envioTitulo: "Envíos a todo el país",
      envioTexto: "Con reparto propio en nuestras zonas. Correo a todo el país según tu código postal.",
      retiroTitulo: "Listo para retirar en 2 días hábiles",
      retiroTexto: "Retiro gratis en el taller",
    });
  });
  it("sin entregas no hay bloques", () => {
    expect(bloquesEntrega(cfg, [])).toEqual([]);
  });
  it("con entregas muestra los dos bloques con los defaults cuando la config está vacía", () => {
    expect(bloquesEntrega({ ...cfg, productoEnvioTitulo: "", productoEnvioTexto: " ", productoRetiroTitulo: "", productoRetiroTexto: "" }, [ent({})])).toEqual([
      { clave: "envio", titulo: "Envíos a todo el país", texto: TEXTOS_PRODUCTO_DEFECTO.envioTexto },
      { clave: "retiro", titulo: "Listo para retirar en 2 días hábiles", texto: "Retiro gratis en el taller" },
    ]);
  });
  it("usa los textos editados", () => {
    const b = bloquesEntrega({ ...cfg, productoEnvioTitulo: "A", productoEnvioTexto: "B", productoRetiroTitulo: "C", productoRetiroTexto: "D" }, [ent({})]);
    expect(b.map((x) => [x.titulo, x.texto])).toEqual([["A", "B"], ["C", "D"]]);
  });
});
