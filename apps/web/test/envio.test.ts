import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CatalogSchema, type CotizarRespuesta, type OpcionEnvio } from "@dv/schema";
import { cotizarEnvio, cpParaCotizar, opcionPorTipo, textoCotizacion, totalConEnvio } from "@/lib/envio";
import { resolverLineas } from "@/lib/cart-core";
import { mensajePedido, payloadPedido } from "@/lib/whatsapp";

const catalog = CatalogSchema.parse(JSON.parse(readFileSync(resolve(__dirname, "../../../data/catalog.json"), "utf8")));
// Fixture propia: no depende de que la planilla ya tenga `cotizador`.
const correo = { ...catalog.entregas.find((e) => e.pideDireccion && !e.gratis)!, cotizador: "andreani" as const };
const retiro = catalog.entregas.find((e) => !e.pideDireccion)!;
const items = resolverLineas([{ productoId: "d1", colorId: catalog.productos.find((p) => p.id === "d1")!.colores[0].id, texto: "", cantidad: 2 }], catalog.productos);

const dom: OpcionEnvio = { tipo: "domicilio", precio: 7850, plazo: "3 a 5 días hábiles", sucursal: null };
const suc: OpcionEnvio = { tipo: "sucursal", precio: 5900, plazo: null, sucursal: { nombre: "Sucursal Centro", direccion: "Av. Mitre 1234" } };
const pedido = { cpDestino: "5730", items: [{ productoId: "d1", cantidad: 2 }] };

const respuesta = (body: unknown, status = 200) => async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
const noDisp = { estado: "no-disponible", motivo: "error-transportista" };

describe("cpParaCotizar", () => {
  it("toma 4 dígitos de un CP o un CPA", () => {
    expect(cpParaCotizar("5000")).toBe("5000");
    expect(cpParaCotizar(" X5000ABC ")).toBe("5000");
    expect(cpParaCotizar("x5730abc")).toBe("5730");
    expect(cpParaCotizar("C1425")).toBe("1425");
  });
  it("devuelve null si no es válido", () => {
    for (const cp of ["", "500", "50000", "X5000AB", "abcd", "5000ABC1"]) expect(cpParaCotizar(cp)).toBeNull();
  });
});

describe("cotizarEnvio", () => {
  it("hace POST a /api/cotizar con el pedido y devuelve la respuesta válida", async () => {
    const ok = { estado: "ok", localidad: "Villa Mercedes", opciones: [dom] };
    let visto: { url: string; init?: RequestInit } | null = null;
    const r = await cotizarEnvio(pedido, async (url, init) => {
      visto = { url: String(url), init };
      return new Response(JSON.stringify(ok), { status: 200 });
    });
    expect(r).toEqual(ok);
    expect(visto!.url).toBe("/api/cotizar");
    expect(visto!.init?.method).toBe("POST");
    expect(JSON.parse(String(visto!.init?.body))).toEqual(pedido);
  });
  it("pasa sin-cobertura y no-disponible tal cual", async () => {
    expect(await cotizarEnvio(pedido, respuesta({ estado: "sin-cobertura" }))).toEqual({ estado: "sin-cobertura" });
    const sc = { estado: "no-disponible", motivo: "sin-credenciales" };
    expect(await cotizarEnvio(pedido, respuesta(sc))).toEqual(sc);
  });
  it("cualquier falla se vuelve no-disponible/error-transportista sin lanzar", async () => {
    expect(await cotizarEnvio(pedido, async () => { throw new TypeError("network"); })).toEqual(noDisp);
    expect(await cotizarEnvio(pedido, respuesta("not found", 404))).toEqual(noDisp);
    expect(await cotizarEnvio(pedido, respuesta("<html>", 200))).toEqual(noDisp);
    expect(await cotizarEnvio(pedido, respuesta({ estado: "ok", opciones: [] }))).toEqual(noDisp);
    expect(await cotizarEnvio(pedido, respuesta({ hola: 1 }))).toEqual(noDisp);
  });
  it("respeta la cancelación (señal abortada) sin lanzar", async () => {
    const c = new AbortController();
    c.abort();
    const r = await cotizarEnvio(pedido, async (_u, init) => {
      if (init?.signal?.aborted) throw new DOMException("abort", "AbortError");
      return new Response("{}");
    }, c.signal);
    expect(r).toEqual(noDisp);
  });
});

describe("textoCotizacion", () => {
  it("ok: llega a la localidad con precio y plazo", () => {
    const r: CotizarRespuesta = { estado: "ok", localidad: "Villa Mercedes", opciones: [dom, suc] };
    expect(textoCotizacion(r, "5730", dom)).toBe("✓ Andreani llega a Villa Mercedes (CP 5730): $ 7.850, 3 a 5 días hábiles");
  });
  it("ok: omite con gracia lo que falta", () => {
    expect(textoCotizacion({ estado: "ok", localidad: null, opciones: [dom] }, "5730", dom)).toBe("✓ Andreani llega a tu código postal (CP 5730): $ 7.850, 3 a 5 días hábiles");
    expect(textoCotizacion({ estado: "ok", localidad: "Villa Mercedes", opciones: [{ ...dom, plazo: null }] }, "5730", { ...dom, plazo: null })).toBe(
      "✓ Andreani llega a Villa Mercedes (CP 5730): $ 7.850",
    );
  });
  it("ok sin elegir: usa la primera opción", () => {
    expect(textoCotizacion({ estado: "ok", localidad: "Villa Mercedes", opciones: [dom, suc] }, "5730")).toContain("$ 7.850");
  });
  it("solo sucursal: avisa que no hay a domicilio", () => {
    expect(textoCotizacion({ estado: "ok", localidad: "X", opciones: [suc] }, "5730", suc)).toBe(
      "Andreani no entrega a domicilio en tu zona. Podés retirar en la sucursal más cercana: Sucursal Centro, Av. Mitre 1234 ($ 5.900)",
    );
  });
  it("sin cobertura y no disponible", () => {
    expect(textoCotizacion({ estado: "sin-cobertura" }, "5730")).toBe("Andreani no llega a tu código postal. Elegí otra forma de entrega o consultanos por WhatsApp");
    expect(textoCotizacion(noDisp as CotizarRespuesta, "5730")).toBe("Costo de envío a confirmar por WhatsApp");
  });
});

describe("opciones y total", () => {
  it("opcionPorTipo encuentra la opción o null", () => {
    const r: CotizarRespuesta = { estado: "ok", localidad: null, opciones: [dom, suc] };
    expect(opcionPorTipo(r, "sucursal")).toBe(suc);
    expect(opcionPorTipo({ estado: "ok", localidad: null, opciones: [dom] }, "sucursal")).toBeNull();
    expect(opcionPorTipo({ estado: "sin-cobertura" }, "domicilio")).toBeNull();
  });
  it("totalConEnvio suma solo si hay opción", () => {
    expect(totalConEnvio(36000, dom)).toBe(43850);
    expect(totalConEnvio(36000, null)).toBeNull();
  });
});

describe("mensaje de WhatsApp con envío cotizado", () => {
  const base = { nombre: "Ana", entrega: correo, localidad: "Villa Mercedes", cp: "5730", consultas: ["envio", "pago"] as ("envio" | "pago")[] };
  it("a domicilio: entrega detallada, total con envío y sin la pregunta del envío", () => {
    const m = mensajePedido(items, { ...base, envio: dom });
    expect(m).toContain(`Entrega: ${correo.nombre} — Andreani a domicilio: $ 7.850 (3 a 5 días hábiles)`);
    expect(m).toContain("Total de productos: $ 36.000\nTotal con envío: $ 43.850\nEntrega:");
    expect(m).not.toContain("¿Cuánto sale el envío?");
    expect(m).toContain("• ¿Cómo puedo pagar?");
  });
  it("a sucursal: incluye la dirección y no inventa plazo", () => {
    const m = mensajePedido(items, { ...base, envio: suc });
    expect(m).toContain(`Entrega: ${correo.nombre} — Andreani a sucursal (Av. Mitre 1234): $ 5.900\n`);
    expect(m).toContain("Total con envío: $ 41.900");
  });
  it("sin envío el mensaje no cambia", () => {
    const m = mensajePedido(items, base);
    expect(m).not.toContain("Total con envío");
    expect(m).toContain(`Entrega: ${correo.nombre} (${correo.costoTexto})`);
    expect(m).toContain("¿Cuánto sale el envío?");
    expect(mensajePedido(items, { nombre: "Ana", entrega: retiro })).not.toContain("Andreani");
  });
  it("el payload lleva el envío (o null)", () => {
    expect(payloadPedido(items, { ...base, envio: dom }).envio).toEqual(dom);
    expect(payloadPedido(items, base).envio).toBeNull();
  });
});
