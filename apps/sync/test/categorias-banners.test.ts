import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildCatalog } from "../src/build";
import { descargarFotos, type Fetcher } from "../src/fotos";
import { loadLocalSheets } from "../src/sources";

const SHEET_DIR = resolve(__dirname, "../../../sheet");
const sheets = () => loadLocalSheets(SHEET_DIR);
const build = (s: ReturnType<typeof sheets>) => buildCatalog(s, new Date("2025-01-01T00:00:00Z"));
const fila = (s: ReturnType<typeof sheets>, id: string) => s.Productos.findIndex((p) => p.id === id) + 2;

describe("Productos.categoria con varias categorías", () => {
  it("la planilla de ejemplo tiene productos con más de una categoría (la primera es la principal)", () => {
    const c = build(sheets()).catalog!;
    const multi = c.productos.filter((p) => p.categorias.length > 1);
    expect(multi.length).toBeGreaterThanOrEqual(2);
    expect(multi.length).toBeLessThanOrEqual(3);
    expect(c.productos.find((p) => p.id === "l5")!.categorias).toEqual(["luminaria", "hogar"]);
    expect(c.productos.find((p) => p.id === "c2")!.categorias).toEqual(["nino", "madre"]);
    for (const p of c.productos) expect(p.categoria).toBe(p.categorias[0]);
    expect(c.productos.find((p) => p.id === "d2")!.categorias).toEqual(["jugueteria"]);
  });

  it("acepta una lista separada por comas, con espacios y sin repetidos", () => {
    const s = sheets();
    s.Productos[0].categoria = " jugueteria ,hogar, jugueteria ,  nino";
    const p = build(s).catalog!.productos.find((x) => x.id === s.Productos[0].id)!;
    expect(p.categoria).toBe("jugueteria");
    expect(p.categorias).toEqual(["jugueteria", "hogar", "nino"]);
  });

  it("valida cada categoría contra la hoja Categorias, con fila y columna", () => {
    const s = sheets();
    s.Productos[0].categoria = "jugueteria, fantasma";
    s.Productos[1].categoria = "";
    s.Productos[2].categoria = " , ";
    const r = build(s);
    expect(r.catalog).toBeNull();
    expect(r.errores).toEqual(expect.arrayContaining([
      'Productos fila 2, categoria: la categoría "fantasma" no está en la hoja Categorias',
      "Productos fila 3, categoria: tiene que tener al menos una categoría",
      "Productos fila 4, categoria: tiene que tener al menos una categoría",
    ]));
  });

  it("publica el producto si alguna categoría está activa; `categorias` solo lleva las activas y `categoria` la primera activa", () => {
    const s = sheets();
    s.Categorias.find((c) => c.id === "luminaria")!.activa = "NO";
    const c = build(s).catalog!;
    const l5 = c.productos.find((p) => p.id === "l5")!;
    expect(l5.categorias).toEqual(["hogar"]);
    expect(l5.categoria).toBe("hogar");
    expect(c.productos.find((p) => p.id === "l1")).toBeUndefined(); // solo luminaria
    expect(c.categorias.some((x) => x.id === "luminaria")).toBe(false);
  });

  it("un producto con todas sus categorías inactivas no se publica", () => {
    const s = sheets();
    s.Categorias.find((c) => c.id === "nino")!.activa = "NO";
    s.Categorias.find((c) => c.id === "madre")!.activa = "NO";
    expect(build(s).catalog!.productos.some((p) => p.id === "c2")).toBe(false);
  });

  it("informa la fila correcta aunque se agreguen categorías", () => {
    const s = sheets();
    s.Productos[fila(s, "c2") - 2].categoria = "nino,nada";
    expect(build(s).errores).toEqual([
      `Productos fila ${fila(s, "c2")}, categoria: la categoría "nada" no está en la hoja Categorias`,
    ]);
  });
});

describe("Banners: imagen opcional y categoría opcional", () => {
  const banner = (o: Record<string, string> = {}) => ({
    etiqueta: "", titulo: "Hola", texto: "", boton: "", categoria: "", color_fondo: "#112233", color_texto: "#FFFFFF", orden: "9", activo: "SI", ...o,
  });

  it("la planilla de ejemplo trae la columna imagen (vacía) y sigue siendo válida", () => {
    const s = sheets();
    expect(s.Banners.every((b) => "imagen" in b)).toBe(true);
    const r = build(s);
    expect(r.errores).toEqual([]);
    expect(r.catalog!.banners.every((b) => b.imagen === null)).toBe(true);
    expect(r.fuentesBanners).toEqual(r.catalog!.banners.map(() => null));
  });

  it("una planilla vieja sin la columna imagen sigue andando", () => {
    const s = sheets();
    for (const b of s.Banners) delete b.imagen;
    expect(build(s).errores).toEqual([]);
  });

  it("categoría vacía = banner sin link; con foto no necesita título ni botón", () => {
    const s = sheets();
    s.Banners.push(banner({ titulo: "", imagen: "https://x.test/promo.jpg" }), banner({ titulo: "Solo texto" }));
    const r = build(s);
    expect(r.errores).toEqual([]);
    const bs = r.catalog!.banners;
    expect(bs.slice(-2).map((b) => [b.titulo, b.categoria, b.boton])).toEqual([["", null, ""], ["Solo texto", null, ""]]);
    // El link se entrega aparte para que `descargarFotos` lo baje a /fotos/banners/...; el catálogo no lleva links.
    expect(bs.every((b) => b.imagen === null)).toBe(true);
    expect(r.fuentesBanners).toEqual([null, null, null, "https://x.test/promo.jpg", null]);
  });

  it("foco_movil: columna opcional, por defecto 50, entero de 0 a 100 (S17)", () => {
    const s = sheets();
    expect(build(s).catalog!.banners.map((b) => b.focoMovil)).toEqual([50, 50, 50]);
    s.Banners.push(banner({ titulo: "A", orden: "10", foco_movil: "20" }), banner({ titulo: "B", orden: "11", foco_movil: "" }), banner({ titulo: "C", orden: "12", foco_movil: "0" }), banner({ titulo: "D", orden: "13", foco_movil: "100" }));
    const r = build(s);
    expect(r.errores).toEqual([]);
    expect(r.catalog!.banners.slice(-4).map((b) => [b.titulo, b.focoMovil])).toEqual([["A", 20], ["B", 50], ["C", 0], ["D", 100]]);
  });

  it("foco_movil inválido: error con la fila y la columna", () => {
    const s = sheets();
    s.Banners.push(banner({ foco_movil: "101" }), banner({ foco_movil: "abc" }), banner({ foco_movil: "-5" }), banner({ foco_movil: "12.5" }));
    const r = build(s);
    expect(r.catalog).toBeNull();
    expect(r.errores).toEqual([
      'Banners fila 5, foco_movil: tiene que ser un número entero de 0 a 100 (vino "101")',
      'Banners fila 6, foco_movil: tiene que ser un número entero de 0 a 100 (vino "abc")',
      'Banners fila 7, foco_movil: tiene que ser un número entero de 0 a 100 (vino "-5")',
      'Banners fila 8, foco_movil: tiene que ser un número entero de 0 a 100 (vino "12.5")',
    ]);
  });

  it("las fuentes de imagen siguen el orden final de los banners", () => {
    const s = sheets();
    s.Banners.push(banner({ titulo: "Primero", orden: "0", imagen: "http://x.test/a.png" }));
    const r = build(s);
    expect(r.catalog!.banners[0]!.titulo).toBe("Primero");
    expect(r.fuentesBanners![0]).toBe("http://x.test/a.png");
  });

  it("valida: imagen http(s), foto o título, botón con categoría, categoría existente", () => {
    const s = sheets();
    s.Banners.push(
      banner({ imagen: "ftp://x.test/a.jpg" }), // fila 5
      banner({ titulo: "" }), // fila 6
      banner({ boton: "Ver" }), // fila 7
      banner({ categoria: "fantasma" }), // fila 8
    );
    const r = build(s);
    expect(r.catalog).toBeNull();
    expect(r.errores).toEqual(expect.arrayContaining([
      'Banners fila 5, imagen: tiene que ser un link http(s) o quedar vacía (vino "ftp://x.test/a.jpg")',
      "Banners fila 6, imagen: subí una foto (link en imagen) o escribí un título",
      "Banners fila 7, boton: un botón necesita una categoría a la que llevar",
      'Banners fila 8, categoria: la categoría "fantasma" no está en la hoja Categorias',
    ]));
  });

  it("se omite el banner cuya categoría está inactiva (no es un error)", () => {
    const s = sheets();
    s.Categorias.find((c) => c.id === "navidad")!.activa = "NO";
    const r = build(s);
    expect(r.errores).toEqual([]);
    expect(r.catalog!.banners.map((b) => b.categoria)).not.toContain("navidad");
    expect(r.catalog!.banners).toHaveLength(2);
    expect(r.fuentesBanners).toHaveLength(2);
  });
});

describe("descargarFotos con imágenes de banners", () => {
  const PNG = Buffer.from("89504e470d0a1a0a", "hex");
  const tmp = (p: string) => mkdtempSync(join(tmpdir(), p));
  const fetcher = (pedidas: string[], tipo = "image/png"): Fetcher => async (url) => {
    pedidas.push(url);
    return {
      ok: true, status: 200,
      headers: { get: (n: string) => (n.toLowerCase() === "content-type" ? tipo : null) },
      arrayBuffer: async () => PNG.buffer.slice(PNG.byteOffset, PNG.byteOffset + PNG.byteLength),
    };
  };
  const conBanner = () => {
    const s = sheets();
    s.Banners.push({ etiqueta: "", titulo: "", texto: "", boton: "", categoria: "", color_fondo: "#112233", color_texto: "#FFFFFF", orden: "9", activo: "SI", imagen: "https://x.test/promo" });
    return build(s);
  };

  it("baja la imagen a <fotos>/banners/ y la publica como /fotos/banners/...; la segunda vez no vuelve a bajarla", async () => {
    const dir = tmp("dv-fb-");
    const man = join(tmp("dv-fm-"), "m.json");
    const { catalog, fuentesBanners } = conBanner();
    const pedidas: string[] = [];
    const r = await descargarFotos(catalog!, dir, fetcher(pedidas), man, fuentesBanners);
    expect(r.errores).toEqual([]);
    const ultimo = r.catalog!.banners.at(-1)!;
    expect(ultimo.imagen).toMatch(/^\/fotos\/banners\/banner-\d+\.png$/);
    expect(existsSync(join(dir, ultimo.imagen!.replace("/fotos/", "")))).toBe(true);
    expect(r.catalog!.banners.slice(0, -1).every((b) => b.imagen === null)).toBe(true);
    expect(pedidas).toEqual(["https://x.test/promo"]);

    const otra: string[] = [];
    const r2 = await descargarFotos(catalog!, dir, fetcher(otra), man, fuentesBanners);
    expect(otra).toEqual([]);
    expect(r2.catalog!.banners.at(-1)!.imagen).toBe(ultimo.imagen);
  });

  it("si el link ya no está, borra el archivo que había bajado (y solo ese)", async () => {
    const dir = tmp("dv-fb-");
    const man = join(tmp("dv-fm-"), "m.json");
    const { catalog, fuentesBanners } = conBanner();
    const r = await descargarFotos(catalog!, dir, fetcher([]), man, fuentesBanners);
    const archivo = join(dir, r.catalog!.banners.at(-1)!.imagen!.replace("/fotos/", ""));
    expect(existsSync(archivo)).toBe(true);
    await descargarFotos(catalog!, dir, fetcher([]), man, catalog!.banners.map(() => null));
    expect(existsSync(archivo)).toBe(false);
    expect(JSON.parse(readFileSync(man, "utf8"))).toEqual({});
    expect(readdirSync(join(dir, "banners"))).toEqual([]);
  });

  it("si el link no es una imagen, informa el banner y no publica", async () => {
    const dir = tmp("dv-fb-");
    const { catalog, fuentesBanners } = conBanner();
    const r = await descargarFotos(catalog!, dir, fetcher([], "text/html"), join(tmp("dv-fm-"), "m.json"), fuentesBanners);
    expect(r.catalog).toBeNull();
    expect(r.errores).toHaveLength(1);
    expect(r.errores[0]).toContain("Banners #");
    expect(r.errores[0]).toContain("imagen");
  });

  it("sin fuentes de banners se comporta como antes (no toca los banners)", async () => {
    const dir = tmp("dv-fb-");
    const { catalog } = build(sheets());
    const r = await descargarFotos(catalog!, dir, fetcher([]), join(tmp("dv-fm-"), "m.json"));
    expect(r.catalog!.banners).toEqual(catalog!.banners);
    expect(existsSync(join(dir, "banners"))).toBe(false);
  });
});
