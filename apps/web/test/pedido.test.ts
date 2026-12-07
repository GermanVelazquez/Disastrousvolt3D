import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CatalogSchema } from "@dv/schema";
import { resolverLineas } from "@/lib/cart-core";
import { linkArrepentimiento, linkWhatsApp, MENSAJE_ARREPENTIMIENTO, payloadPedido } from "@/lib/whatsapp";

const catalog = CatalogSchema.parse(JSON.parse(readFileSync(resolve(__dirname, "../../../data/catalog.json"), "utf8")));
const correo = catalog.entregas.find((e) => e.pideDireccion)!;

describe("botón de arrepentimiento", () => {
  it("abre WhatsApp directo con la solicitud ya escrita, sin formulario", () => {
    expect(MENSAJE_ARREPENTIMIENTO).toBe(
      "¡Hola! Quiero arrepentirme de mi compra (botón de arrepentimiento).\n\nMi nombre: \nNúmero de pedido: ",
    );
    expect(linkArrepentimiento("5492657706208")).toBe(linkWhatsApp("5492657706208", MENSAJE_ARREPENTIMIENTO));
    expect(linkArrepentimiento("5492657706208")).toMatch(/^https:\/\/wa\.me\/5492657706208\?text=%C2%A1Hola!%20Quiero%20arrepentirme/);
  });
});

describe("payload del pedido (hoja Pedidos)", () => {
  it("serializa líneas, datos y total", () => {
    const items = resolverLineas([{ productoId: "d1", colorId: catalog.productos.find((p) => p.id === "d1")!.colores[0].id, texto: "", cantidad: 2 }], catalog.productos);
    const p = payloadPedido(items, { nombre: "Ana", entrega: correo, localidad: "Córdoba", cp: "5000", consulta: "hola" });
    expect(p.total).toBe(36000);
    expect(p.nombre).toBe("Ana");
    expect(p.entrega).toBe(correo.nombre);
    expect(p.items).toEqual([{ id: "d1", titulo: items[0].producto.titulo, color: items[0].color.nombre, texto: "", cantidad: 2, subtotal: 36000 }]);
    expect(p.localidad).toBe("Córdoba");
  });
});
