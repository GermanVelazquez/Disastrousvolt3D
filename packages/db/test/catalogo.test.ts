import { CatalogSchema } from "@dv/schema";
import { afterEach, describe, expect, it } from "vitest";
import { leerCatalogo } from "../src/index";
import { dbMigrada, FIXTURE_SQL } from "./helpers";

let db: ReturnType<typeof dbMigrada>;
const preparar = () => {
  db = dbMigrada();
  db.exec(FIXTURE_SQL);
  return db;
};
afterEach(() => db?.close());

describe("leerCatalogo", () => {
  it("excluye productos pausados", async () => {
    const c = await leerCatalogo(preparar());
    expect(c.productos.map((p) => p.id)).not.toContain("p2");
  });

  it("excluye productos de categorías inactivas y las categorías inactivas", async () => {
    const c = await leerCatalogo(preparar());
    expect(c.productos.map((p) => p.id)).not.toContain("p3");
    expect(c.categorias.map((x) => x.id)).toEqual(["hogar", "jugueteria"]);
  });

  it("ordena productos por orden y colores/fotos por su orden", async () => {
    const c = await leerCatalogo(preparar());
    expect(c.productos.map((p) => p.id)).toEqual(["p4", "p1"]);
    const p1 = c.productos.find((p) => p.id === "p1")!;
    expect(p1.colores.map((x) => x.id)).toEqual(["rojo", "azul", "verde"]);
    expect(p1.fotos).toEqual(["/fotos/productos/p1/a.webp", "/fotos/productos/p1/b.webp"]);
  });

  it("mapea peso, paquete, booleanos y nulos", async () => {
    const c = await leerCatalogo(preparar());
    const p1 = c.productos.find((p) => p.id === "p1")!;
    expect(p1.pesoKg).toBe(0.35);
    expect(p1.paqueteCm).toEqual({ alto: 10, ancho: 15, largo: 20 });
    expect(p1.precioAnterior).toBeNull();
    expect(p1.personalizable).toBe(false);
    const p4 = c.productos.find((p) => p.id === "p4")!;
    expect(p4.pesoKg).toBeNull();
    expect(p4.paqueteCm).toBeNull();
  });

  it("mapea la config, entregas activas y banners activos", async () => {
    const c = await leerCatalogo(preparar());
    expect(c.config).toEqual({
      nombreTienda: "Tienda",
      whatsappNumero: "5491122334455",
      horarioAtencion: "L a V",
      instagramUrl: "https://instagram.com/x",
      textoEnvios: "Envíos",
      beneficios: [
        { titulo: "A", texto: "a", boton: "Ver productos" },
        { titulo: "B", texto: "b", boton: "Consultá 24 h" },
        { titulo: "C", texto: "c", boton: "Seguir mis envíos" },
      ],
      pedidosUrl: null,
      cpOrigen: "5700",
      productoEnvioTitulo: "Envíos a todo el país",
      productoEnvioTexto: "Con reparto propio en nuestras zonas. Correo a todo el país según tu código postal.",
      productoRetiroTitulo: "Listo para retirar en 2 días hábiles",
      productoRetiroTexto: "Retiro gratis en el taller",
    });
    expect(c.entregas.map((e) => [e.id, e.cotizador, e.gratis])).toEqual([
      ["retiro", null, true],
      ["correo", "andreani", false],
    ]);
    expect(c.banners.map((b) => b.titulo)).toEqual(["B1"]);
    expect(c.banners.map((b) => b.focoMovil)).toEqual([50]);
  });

  it("banners: focoMovil sale de foco_movil (S17)", async () => {
    const d = preparar();
    d.exec("UPDATE banners SET foco_movil = 17 WHERE titulo = 'B1'");
    expect((await leerCatalogo(d)).banners[0]!.focoMovil).toBe(17);
  });

  it("deja pasar links http(s) de fotos tal cual", async () => {
    const d = preparar();
    d.exec("INSERT INTO producto_fotos (producto_id, clave, orden) VALUES ('p4', 'https://x.test/a.jpg', 0)");
    const c = await leerCatalogo(d);
    expect(c.productos.find((p) => p.id === "p4")!.fotos).toEqual(["https://x.test/a.jpg"]);
  });

  it("publica `categorias` (activas, principal primero) y `categoria` = categorias[0]", async () => {
    const d = preparar();
    d.exec("INSERT INTO producto_categorias (producto_id, categoria_id, orden) VALUES ('p1', 'hogar', 1), ('p1', 'oculta', 2)");
    const c = await leerCatalogo(d);
    const p1 = c.productos.find((p) => p.id === "p1")!;
    expect(p1.categorias).toEqual(["jugueteria", "hogar"]); // 'oculta' está inactiva
    expect(p1.categoria).toBe("jugueteria");
    expect(c.productos.find((p) => p.id === "p4")!.categorias).toEqual(["hogar"]);
  });

  it("respeta el orden de producto_categorias, no el alfabético", async () => {
    const d = preparar();
    d.exec("UPDATE producto_categorias SET orden = 5 WHERE producto_id = 'p1'; INSERT INTO producto_categorias (producto_id, categoria_id, orden) VALUES ('p1', 'hogar', 0)");
    const p1 = (await leerCatalogo(d)).productos.find((p) => p.id === "p1")!;
    expect(p1.categorias).toEqual(["hogar", "jugueteria"]);
    expect(p1.categoria).toBe("hogar");
  });

  it("publica un producto si alguna de sus categorías está activa, aunque la principal esté oculta", async () => {
    const d = preparar();
    d.exec("INSERT INTO producto_categorias (producto_id, categoria_id, orden) VALUES ('p3', 'hogar', 1)");
    const p3 = (await leerCatalogo(d)).productos.find((p) => p.id === "p3")!;
    expect(p3.categorias).toEqual(["hogar"]);
    expect(p3.categoria).toBe("hogar");
  });

  it("un producto pausado sigue sin publicarse aunque tenga categorías activas", async () => {
    const d = preparar();
    d.exec("INSERT INTO producto_categorias (producto_id, categoria_id, orden) VALUES ('p2', 'hogar', 1)");
    expect((await leerCatalogo(d)).productos.map((p) => p.id)).not.toContain("p2");
  });

  it("banners: imagen como /fotos/<clave>, categoría nula permitida, se omite el de categoría inactiva", async () => {
    const d = preparar();
    d.exec(`INSERT INTO banners (etiqueta, titulo, texto, boton, categoria_id, color_fondo, color_texto, orden, activo, imagen) VALUES
      ('', '', '', '', NULL, '#111111', '#FFFFFF', 3, 1, 'banners/a.webp'),
      ('', 'Oculto', '', 'Ver', 'oculta', '#111111', '#FFFFFF', 4, 1, 'banners/b.webp'),
      ('', 'Con foto y link', '', '', 'hogar', '#111111', '#FFFFFF', 5, 1, 'banners/c.png')`);
    const c = await leerCatalogo(d);
    expect(c.banners.map((b) => [b.titulo, b.categoria, b.imagen])).toEqual([
      ["B1", "jugueteria", null],
      ["", null, "/fotos/banners/a.webp"],
      ["Con foto y link", "hogar", "/fotos/banners/c.png"],
    ]);
  });

  it("la salida valida con CatalogSchema", async () => {
    const c = await leerCatalogo(preparar(), new Date("2025-01-01T00:00:00Z"));
    expect(c.generado).toBe("2025-01-01T00:00:00.000Z");
    expect(CatalogSchema.safeParse(c).success).toBe(true);
  });
});
