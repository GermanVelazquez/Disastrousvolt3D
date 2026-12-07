import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CatalogSchema } from "@dv/schema";
import { buscar } from "@/lib/listing";
import { resolverLineas } from "@/lib/cart-core";
import { CONSULTAS, mensajePedido, payloadPedido } from "@/lib/whatsapp";

const catalog = CatalogSchema.parse(JSON.parse(readFileSync(resolve(__dirname, "../../../data/catalog.json"), "utf8")));
const ids = (q: string) => buscar(catalog.productos, catalog.categorias, q).map((p) => p.id);
const entrega = (id: string) => catalog.entregas.find((e) => e.id === id)!;

describe("buscador", () => {
  it("encuentra plurales y singulares", () => {
    expect(ids("lamparas")).toEqual(expect.arrayContaining(["l1", "l4"]));
    expect(ids("macetas")).toEqual(expect.arrayContaining(["j1", "j5", "m1"]));
    expect(ids("dinosaurio")).toEqual(["c1"]);
  });
  it("busca también en la descripción completa y el material", () => {
    expect(ids("usb")).toEqual(expect.arrayContaining(["l1", "l4"]));
    expect(ids("petg maceta")).toEqual(expect.arrayContaining(["j1", "j5"]));
  });
  it("ordena primero lo que coincide en el título", () => {
    const r = ids("led");
    const enTitulo = r.filter((id) => /\bled\b/i.test(catalog.productos.find((p) => p.id === id)!.titulo));
    expect(enTitulo).toEqual(["l4"]); // "Lámpara hongo LED"
    expect(r.slice(0, enTitulo.length)).toEqual(enTitulo);
    expect(r.length).toBeGreaterThan(enTitulo.length); // "LED" en la descripción (Lámpara Luna, Estrella, etc.)
  });
  it("sin coincidencias o vacío devuelve lista vacía", () => {
    expect(ids("zzzz")).toEqual([]);
    expect(ids("   ")).toEqual([]);
  });
});

describe("mensaje del carrito con consultas", () => {
  const items = resolverLineas([{ productoId: "d1", colorId: "verde", texto: "", cantidad: 2 }], catalog.productos);

  it("lista las consultas elegidas y la consulta libre", () => {
    const msg = mensajePedido(items, {
      nombre: "Juan", entrega: entrega("correo"), localidad: "Córdoba", cp: "5000",
      consultas: ["envio", "pago"], consulta: "Es para regalo, ¿lo pueden envolver?",
    });
    expect(msg).toBe(
      [
        "¡Hola! Quiero hacer este pedido:",
        "",
        "• 2 × Dragón articulado (Verde) — $ 36.000",
        "",
        "Total de productos: $ 36.000",
        "Entrega: Correo / transporte (A confirmar por WhatsApp)",
        "Nombre: Juan",
        "Localidad: Córdoba (CP 5000)",
        "",
        "Quiero consultar:",
        "• ¿Cuánto sale el envío?",
        "• ¿Cómo puedo pagar?",
        "• Es para regalo, ¿lo pueden envolver?",
        "",
        "¡Gracias!",
      ].join("\n"),
    );
  });
  it("con entrega gratis no pregunta por el envío aunque esté marcado", () => {
    const msg = mensajePedido(items, { nombre: "Ana", entrega: entrega("retiro"), consultas: ["envio", "plazo"] });
    expect(msg).not.toContain("envío?");
    expect(msg).toContain("• ¿En cuánto tiempo estaría listo?");
  });
  it("sin consultas no agrega la sección", () => {
    const msg = mensajePedido(items, { nombre: "Ana", entrega: entrega("retiro") });
    expect(msg).not.toContain("Quiero consultar");
    expect(msg.endsWith("Nombre: Ana\n\n¡Gracias!")).toBe(true);
  });
  it("las consultas disponibles tienen id, etiqueta y pregunta", () => {
    expect(CONSULTAS.map((c) => c.id)).toEqual(["envio", "plazo", "pago", "variantes", "factura"]);
  });
  it("el pedido en JSON lleva las consultas", () => {
    const p = payloadPedido(items, { nombre: "Ana", entrega: entrega("retiro"), consultas: ["pago"], consulta: "hola" });
    expect(p).toMatchObject({ consultas: ["¿Cómo puedo pagar?", "hola"] });
  });
});
