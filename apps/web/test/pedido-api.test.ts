import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CatalogSchema, CrearPedidoSchema } from "@dv/schema";
import { resolverLineas } from "@/lib/cart-core";
import { armarCrearPedido, registrarPedido } from "@/lib/pedido-api";
import { mensajePedido } from "@/lib/whatsapp";

const catalog = CatalogSchema.parse(JSON.parse(readFileSync(resolve(__dirname, "../../../data/catalog.json"), "utf8")));
const correo = catalog.entregas.find((e) => e.pideDireccion)!;
const retiro = catalog.entregas.find((e) => !e.pideDireccion)!;
const d1 = catalog.productos.find((p) => p.id === "d1")!;
const items = resolverLineas([{ productoId: "d1", colorId: d1.colores[0].id, texto: " Ana ", cantidad: 2 }], catalog.productos);

describe("mensajePedido con número", () => {
  const datos = { nombre: "Ana", entrega: correo, localidad: "Córdoba", cp: "5000", consultas: ["pago" as const], consulta: "hola" };
  it("sin número queda igual que antes", () => {
    expect(mensajePedido(items, datos).startsWith("¡Hola! Quiero hacer este pedido:")).toBe(true);
    expect(mensajePedido(items, { ...datos, numero: undefined })).toBe(mensajePedido(items, datos));
  });
  it("con número agrega la primera línea Pedido #N", () => {
    const base = mensajePedido(items, datos);
    expect(mensajePedido(items, { ...datos, numero: 1023 })).toBe("Pedido #1023\n" + base);
  });
});

describe("armarCrearPedido", () => {
  it("manda ids, texto y cantidad, sin precios, y pasa el esquema", () => {
    const body = armarCrearPedido(items, { nombre: " Ana ", entrega: correo, localidad: "Córdoba", cp: "5000", consultas: ["pago", "envio"], consulta: " hola " });
    expect(body).toEqual({
      nombre: "Ana",
      entregaId: correo.id,
      localidad: "Córdoba",
      cp: "5000",
      consultas: ["¿Cuánto sale el envío?", "¿Cómo puedo pagar?"],
      consulta: "hola",
      items: [{ productoId: "d1", colorId: d1.colores[0].id, texto: "Ana", cantidad: 2 }],
      envio: null,
      sitio: "",
    });
    expect(CrearPedidoSchema.safeParse(body).success).toBe(true);
    expect(JSON.stringify(body)).not.toContain("precio");
  });
  it("sin dirección no manda localidad ni cp; la pregunta de envío sale si hay envío cotizado o es gratis", () => {
    const body = armarCrearPedido(items, { nombre: "Ana", entrega: retiro, localidad: "x", cp: "y", consultas: ["envio", "plazo"] });
    expect(body.localidad).toBe("");
    expect(body.cp).toBe("");
    expect(body.consultas).toEqual(retiro.gratis ? ["¿En cuánto tiempo estaría listo?"] : ["¿Cuánto sale el envío?", "¿En cuánto tiempo estaría listo?"]);
  });
  it("incluye el envío cotizado", () => {
    const envio = { tipo: "domicilio" as const, precio: 5000, plazo: null, sucursal: null };
    const body = armarCrearPedido(items, { nombre: "Ana", entrega: correo, localidad: "a", cp: "5000", envio });
    expect(body.envio).toEqual(envio);
    expect(body.consultas).toEqual([]);
  });
});

describe("registrarPedido", () => {
  const body = armarCrearPedido(items, { nombre: "Ana", entrega: retiro });
  const resp = (status: number, json: unknown) => new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });

  it("devuelve el número y hace POST JSON a /api/pedidos", async () => {
    const llamadas: { url: string; init: RequestInit }[] = [];
    const n = await registrarPedido(body, {
      fetchFn: async (url, init) => {
        llamadas.push({ url: String(url), init: init ?? {} });
        return resp(201, { numero: 1023, total: 36000 });
      },
    });
    expect(n).toBe(1023);
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0].url).toBe("/api/pedidos");
    expect(llamadas[0].init.method).toBe("POST");
    expect(JSON.parse(String(llamadas[0].init.body))).toEqual(body);
  });
  it("null si el servidor responde error o algo raro", async () => {
    expect(await registrarPedido(body, { fetchFn: async () => resp(400, { error: "x" }) })).toBeNull();
    expect(await registrarPedido(body, { fetchFn: async () => resp(200, { numero: "x" }) })).toBeNull();
    expect(await registrarPedido(body, { fetchFn: async () => new Response("no json", { status: 200 }) })).toBeNull();
  });
  it("null si falla la red", async () => {
    expect(await registrarPedido(body, { fetchFn: async () => { throw new TypeError("network"); } })).toBeNull();
  });
  it("null si pasa del tiempo límite y cancela el pedido en vuelo", async () => {
    let abortado = false;
    const n = await registrarPedido(body, {
      timeoutMs: 20,
      fetchFn: (_u, init) =>
        new Promise((_res, rej) => {
          init?.signal?.addEventListener("abort", () => {
            abortado = true;
            rej(new DOMException("abort", "AbortError"));
          });
        }),
    });
    expect(n).toBeNull();
    expect(abortado).toBe(true);
  });
});
