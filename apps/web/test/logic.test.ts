import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CatalogSchema, type Producto } from "@dv/schema";
import { descuento, formatPrecio } from "@/lib/format";
import { aplicar, buscar, escribirFiltros, leerFiltros, FILTROS_VACIOS } from "@/lib/listing";
import { carritoReducer, contar, resolverLineas, type LineaCarrito } from "@/lib/cart-core";
import { linkWhatsApp, mensajePedido, mensajeProducto, validarDatos } from "@/lib/whatsapp";

// Catálogo de ejemplo: el que publica `pnpm sync` a partir de sheet/.
const catalog = CatalogSchema.parse(JSON.parse(readFileSync(resolve(__dirname, "../../../data/catalog.json"), "utf8")));
const prod = (id: string) => catalog.productos.find((p) => p.id === id)!;
const entrega = (id: string) => catalog.entregas.find((e) => e.id === id)!;

describe("formato", () => {
  it("precios en pesos con separador de miles", () => {
    expect(formatPrecio(18000)).toBe("$ 18.000");
    expect(formatPrecio(4500)).toBe("$ 4.500");
    expect(formatPrecio(950)).toBe("$ 950");
  });
  it("porcentaje de descuento a partir de precio_anterior", () => {
    expect(descuento(prod("d1"))).toBe(15); // 18000 vs 21200
    expect(descuento(prod("d2"))).toBeNull();
  });
});

describe("listado (filtros y orden en la URL)", () => {
  const jug = catalog.productos.filter((p) => p.categoria === "jugueteria");

  it("lee y escribe los filtros de la URL sin perder nada", () => {
    const f = leerFiltros(new URLSearchParams("retiro=1&pers=1&mat=PLA,TPU&min=1000&max=20000&color=rojo&orden=asc"));
    expect(f).toEqual({ retiro: true, pers: true, materiales: ["PLA", "TPU"], min: 1000, max: 20000, color: "rojo", orden: "asc" });
    expect(leerFiltros(new URLSearchParams(escribirFiltros(f)))).toEqual(f);
  });
  it("sin parámetros no hay filtros y la URL queda limpia", () => {
    expect(leerFiltros(new URLSearchParams(""))).toEqual(FILTROS_VACIOS);
    expect(escribirFiltros(FILTROS_VACIOS)).toBe("");
  });
  it("ignora valores inválidos", () => {
    expect(leerFiltros(new URLSearchParams("mat=MADERA&min=abc&orden=x"))).toEqual(FILTROS_VACIOS);
  });
  it("filtra por retiro inmediato, material, precio y color", () => {
    expect(aplicar(jug, { ...FILTROS_VACIOS, retiro: true }).every((p) => p.retiroInmediato)).toBe(true);
    expect(aplicar(jug, { ...FILTROS_VACIOS, materiales: ["TPU"] }).map((p) => p.id)).toEqual(["d3"]);
    expect(aplicar(jug, { ...FILTROS_VACIOS, min: 10000, max: 19000 }).map((p) => p.id)).toEqual(["d1", "d3"]);
    expect(aplicar(jug, { ...FILTROS_VACIOS, color: "violeta" }).map((p) => p.id)).toEqual(["d1", "d4"]);
  });
  it("ordena por precio y por descuento", () => {
    const asc = aplicar(jug, { ...FILTROS_VACIOS, orden: "asc" }).map((p) => p.precio);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    const desc = aplicar(jug, { ...FILTROS_VACIOS, orden: "desc" }).map((p) => p.precio);
    expect(desc).toEqual([...desc].sort((a, b) => b - a));
    expect(aplicar(catalog.productos, { ...FILTROS_VACIOS, orden: "off" })[0].id).toMatch(/^(l1|h2)$/); // 20 % OFF
  });
  it("busca sin importar mayúsculas ni tildes, también por categoría", () => {
    expect(buscar(catalog.productos, catalog.categorias, "LAMPARA").map((p) => p.id)).toEqual(expect.arrayContaining(["l1", "l4"]));
    expect(buscar(catalog.productos, catalog.categorias, "jardineria").length).toBe(5);
    expect(buscar(catalog.productos, catalog.categorias, "  ")).toEqual([]);
  });
});

describe("carrito", () => {
  const linea = (o: Partial<LineaCarrito> = {}): LineaCarrito => ({ productoId: "d1", colorId: "verde", texto: "", cantidad: 1, ...o });

  it("agregar el mismo producto, color y texto suma cantidades", () => {
    let c = carritoReducer([], { tipo: "agregar", linea: linea({ cantidad: 2 }) });
    c = carritoReducer(c, { tipo: "agregar", linea: linea({ cantidad: 3 }) });
    c = carritoReducer(c, { tipo: "agregar", linea: linea({ colorId: "rojo" }) });
    expect(c).toEqual([linea({ cantidad: 5 }), linea({ colorId: "rojo" })]);
    expect(contar(c)).toBe(6);
  });
  it("cambiar cantidad (mínimo 1), quitar y vaciar", () => {
    let c = [linea(), linea({ productoId: "d2", colorId: "azul" })];
    c = carritoReducer(c, { tipo: "cantidad", indice: 0, cantidad: 0 });
    expect(c[0].cantidad).toBe(1);
    c = carritoReducer(c, { tipo: "cantidad", indice: 0, cantidad: 4 });
    expect(c[0].cantidad).toBe(4);
    c = carritoReducer(c, { tipo: "quitar", indice: 0 });
    expect(c.map((l) => l.productoId)).toEqual(["d2"]);
    expect(carritoReducer(c, { tipo: "vaciar" })).toEqual([]);
  });
  it("resuelve contra el catálogo y descarta productos que ya no existen", () => {
    const r = resolverLineas([linea({ cantidad: 2 }), linea({ productoId: "borrado" })], catalog.productos);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ subtotal: 36000, color: { nombre: "Verde" } });
  });
});

describe("WhatsApp", () => {
  const items = resolverLineas(
    [
      { productoId: "d1", colorId: "verde", texto: "", cantidad: 2 },
      { productoId: "c2", colorId: "azul", texto: "Sofía", cantidad: 1 },
    ],
    catalog.productos,
  );

  it("arma el mensaje del pedido con entrega a domicilio", () => {
    const msg = mensajePedido(items, { nombre: "Juan Pérez", entrega: entrega("correo"), localidad: "Córdoba", cp: "5000", consulta: "Es para regalo" });
    expect(msg).toBe(
      [
        "¡Hola! Quiero hacer este pedido:",
        "",
        "• 2 × Dragón articulado (Verde) — $ 36.000",
        "• 1 × Llavero con nombre (Azul, texto: \"Sofía\") — $ 4.500",
        "",
        "Total de productos: $ 40.500",
        "Entrega: Correo / transporte (A confirmar por WhatsApp)",
        "Nombre: Juan Pérez",
        "Localidad: Córdoba (CP 5000)",
        "",
        "Quiero consultar:",
        "• Es para regalo",
        "",
        "¡Gracias!",
      ].join("\n"),
    );
  });
  it("con retiro no pide localidad y omite las consultas vacías", () => {
    const msg = mensajePedido(items, { nombre: "Ana", entrega: entrega("retiro") });
    expect(msg).toContain("Entrega: Retiro en el taller (Gratis)");
    expect(msg).not.toContain("Localidad");
    expect(msg).not.toContain("Quiero consultar");
  });
  it("valida los datos según la forma de entrega", () => {
    expect(validarDatos({ nombre: " ", entrega: entrega("retiro") })).toEqual(["Ingresá tu nombre."]);
    expect(validarDatos({ nombre: "Ana", entrega: entrega("correo"), localidad: "", cp: "50" })).toEqual([
      "Ingresá tu localidad.",
      "Ingresá un código postal válido (por ejemplo 5000 o X5000ABC).",
    ]);
    expect(validarDatos({ nombre: "Ana", entrega: entrega("correo"), localidad: "Córdoba", cp: "x5000abc" })).toEqual([]);
  });
  it("mensaje de un solo producto desde su página", () => {
    expect(mensajeProducto(prod("c2"), prod("c2").colores[1], "Sofía", 3)).toBe(
      "¡Hola! Quiero pedir:\n\n• 3 × Llavero con nombre (Rosa, texto: \"Sofía\") — $ 13.500\n\n¿Me pasan el costo de envío y la forma de pago?",
    );
  });
  it("link wa.me con el texto codificado", () => {
    expect(linkWhatsApp("5491122334455", "Hola & chau")).toBe("https://wa.me/5491122334455?text=Hola%20%26%20chau");
  });
});

// Evita que TS marque el tipo como no usado si se reordena el archivo.
export type _P = Producto;
