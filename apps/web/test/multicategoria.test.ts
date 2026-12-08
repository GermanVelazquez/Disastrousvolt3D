import { describe, expect, it } from "vitest";
import type { Banner, Categoria, Producto } from "@dv/schema";
import { categoriaPrincipal, conteoPorCategoria, productosDeCategoria } from "@/lib/categorias";
import { armarSlides } from "@/lib/banners";
import { buscar } from "@/lib/listing";

const cat = (id: string, nombre: string, extra: Partial<Categoria> = {}): Categoria => ({
  id, nombre, descripcion: "", colorFondo: "#F6EBCB", colorAcento: "#D4A72C", orden: 1, ...extra,
});
const cats = [cat("jugueteria", "Juguetería"), cat("luminaria", "Luminaria", { colorAcento: "#112233" }), cat("hogar", "Hogar")];
const prod = (id: string, categorias: string[], extra: Partial<Producto> = {}): Producto => ({
  id, categoria: categorias[0], categorias, titulo: id, descripcionCorta: "", descripcion: "", precio: 1000, precioAnterior: null,
  material: "PLA", colores: [{ id: "rojo", nombre: "Rojo", hex: "#FF0000" }], personalizable: false, retiroInmediato: false,
  destacado: false, dimensiones: "", pesoKg: null, paqueteCm: null, fotos: [], orden: 1, ...extra,
});
const prods = [prod("dragon", ["jugueteria"]), prod("luna", ["luminaria", "jugueteria"]), prod("vaso", ["hogar", "luminaria"])];

describe("multi-categoría en la tienda (S8)", () => {
  it("la categoría lista todo producto que la incluya, principal o no", () => {
    expect(productosDeCategoria(prods, "jugueteria").map((p) => p.id)).toEqual(["dragon", "luna"]);
    expect(productosDeCategoria(prods, "luminaria").map((p) => p.id)).toEqual(["luna", "vaso"]);
    expect(productosDeCategoria(prods, "inexistente")).toEqual([]);
  });
  it("los conteos cuentan por categorias, no solo por la principal", () => {
    expect(conteoPorCategoria(prods)).toEqual({ jugueteria: 2, luminaria: 2, hogar: 1 });
    expect(conteoPorCategoria([])).toEqual({});
  });
  it("la categoría principal es la de `categoria`", () => {
    expect(categoriaPrincipal(prods[1], cats)?.id).toBe("luminaria");
    expect(categoriaPrincipal(prod("x", ["nada"]), cats)).toBeUndefined();
  });
  it("la búsqueda coincide con el nombre de cualquiera de sus categorías", () => {
    expect(buscar(prods, cats, "jugueteria").map((p) => p.id)).toEqual(["dragon", "luna"]);
    expect(buscar(prods, cats, "hogar").map((p) => p.id)).toEqual(["vaso"]);
  });
});

describe("banners como fotos (S7)", () => {
  const banner = (extra: Partial<Banner>): Banner => ({
    imagen: null, etiqueta: "", titulo: "Hola", texto: "", boton: "", categoria: null, colorFondo: "#F6EBCB", colorTexto: "#2A2419", orden: 1, focoMovil: 50, ...extra,
  });
  it("focoMovil del banner pasa al slide (S17)", () => {
    const s = armarSlides([banner({ focoMovil: 30 }), banner({ focoMovil: 50 })], cats, prods);
    expect(s.map((x) => x.focoMovil)).toEqual([30, 50]);
  });
  it("con foto: usa la imagen, alt del título o 'Promoción N'", () => {
    const s = armarSlides([banner({ imagen: "/fotos/banners/a.webp", titulo: "Nuevo" }), banner({ imagen: "/fotos/banners/b.webp", titulo: "" })], cats, prods);
    expect(s[0]).toMatchObject({ imagen: "/fotos/banners/a.webp", alt: "Nuevo" });
    expect(s[1]).toMatchObject({ imagen: "/fotos/banners/b.webp", alt: "Promoción 2" });
  });
  it("categoría y sin botón: toda la foto lleva a la categoría; con botón, solo el botón", () => {
    const [a, b] = armarSlides([banner({ imagen: "/fotos/banners/a.webp", categoria: "hogar" }), banner({ imagen: "/fotos/banners/a.webp", categoria: "hogar", boton: "Ver" })], cats, prods);
    expect(a).toMatchObject({ href: "/categoria/hogar", boton: "", enlazaTodo: true });
    expect(b).toMatchObject({ href: "/categoria/hogar", boton: "Ver", enlazaTodo: false });
  });
  it("sin categoría no hay link", () => {
    const [a] = armarSlides([banner({ imagen: "/fotos/banners/a.webp" })], cats, prods);
    expect(a.href).toBeNull();
    expect(a.enlazaTodo).toBe(false);
  });
  it("sin foto conserva el diseño de color con la foto del primer producto de la categoría", () => {
    const [a] = armarSlides([banner({ categoria: "jugueteria", boton: "Ver", colorFondo: "#112233" })], cats, [prod("d", ["jugueteria"], { fotos: ["/fotos/productos/d/1.webp"] })]);
    expect(a).toMatchObject({ imagen: null, foto: "/fotos/productos/d/1.webp", colorFondo: "#112233", href: "/categoria/jugueteria" });
  });
  it("sin foto ni producto muestra el cubo con el acento de la categoría", () => {
    const [a] = armarSlides([banner({ categoria: "luminaria" })], cats, []);
    expect(a).toMatchObject({ foto: null, colorCubo: "#112233" });
  });
  it("el overlay solo aparece si hay textos", () => {
    const [vacio, conTexto] = armarSlides([banner({ imagen: "/fotos/banners/a.webp", titulo: "" }), banner({ imagen: "/fotos/banners/a.webp", texto: "algo" })], cats, prods);
    expect(vacio.hayTexto).toBe(false);
    expect(conTexto.hayTexto).toBe(true);
  });
});
