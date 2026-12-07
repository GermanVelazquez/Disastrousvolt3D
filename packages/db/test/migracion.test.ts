import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { crearDbEnMemoria } from "../src/node-sqlite";
import { RAIZ_REPO } from "./helpers";

const sql = (f: string) => readFileSync(resolve(RAIZ_REPO, "migrations", f), "utf8");

describe("migración 0002 sobre datos existentes de 0001", () => {
  it("rellena producto_categorias con la categoría actual y conserva los banners (ids y datos)", async () => {
    const db = crearDbEnMemoria();
    try {
      db.exec(sql("0001_inicial.sql"));
      db.exec(`
        INSERT INTO categorias (id, nombre, color_fondo, color_acento) VALUES ('a','A','#000000','#000000'), ('b','B','#000000','#000000');
        INSERT INTO colores (id, nombre, hex) VALUES ('rojo','Rojo','#FF0000');
        INSERT INTO productos (id, categoria_id, titulo, precio, material) VALUES ('p1','a','Uno',10,'PLA'), ('p2','b','Dos',20,'PLA');
        INSERT INTO banners (id, etiqueta, titulo, texto, boton, categoria_id, color_fondo, color_texto, orden, activo)
          VALUES (7, 'e', 'T7', 'x', 'Ver', 'a', '#111111', '#FFFFFF', 3, 1), (9, '', 'T9', '', 'Ir', 'b', '#222222', '#EEEEEE', 1, 0);
      `);
      db.exec(sql("0002_categorias_y_banners.sql"));

      const pc = await db.prepare("SELECT producto_id, categoria_id, orden FROM producto_categorias ORDER BY producto_id").all();
      expect(pc.results).toEqual([
        { producto_id: "p1", categoria_id: "a", orden: 0 },
        { producto_id: "p2", categoria_id: "b", orden: 0 },
      ]);
      const bn = await db.prepare("SELECT id, etiqueta, titulo, texto, boton, categoria_id, color_fondo, color_texto, orden, activo, imagen FROM banners ORDER BY id").all();
      expect(bn.results).toEqual([
        { id: 7, etiqueta: "e", titulo: "T7", texto: "x", boton: "Ver", categoria_id: "a", color_fondo: "#111111", color_texto: "#FFFFFF", orden: 3, activo: 1, imagen: null },
        { id: 9, etiqueta: "", titulo: "T9", texto: "", boton: "Ir", categoria_id: "b", color_fondo: "#222222", color_texto: "#EEEEEE", orden: 1, activo: 0, imagen: null },
      ]);
      // Los ids siguen siendo autoincrementales a partir del mayor, y categoria_id ya admite NULL.
      await db.prepare("INSERT INTO banners (titulo, boton, categoria_id, color_fondo, color_texto, imagen) VALUES ('N', '', NULL, '#000000', '#FFFFFF', 'banners/x.webp')").run();
      const ultimo = await db.prepare("SELECT id, categoria_id, imagen FROM banners ORDER BY id DESC LIMIT 1").first();
      expect(ultimo).toEqual({ id: 10, categoria_id: null, imagen: "banners/x.webp" });
    } finally {
      db.close();
    }
  });

  it("producto_categorias: PK compuesta, cascada al borrar el producto y FK a categorías", async () => {
    const db = crearDbEnMemoria();
    try {
      db.exec(sql("0001_inicial.sql"));
      db.exec(sql("0002_categorias_y_banners.sql"));
      db.exec(`
        INSERT INTO categorias (id, nombre, color_fondo, color_acento) VALUES ('a','A','#000000','#000000');
        INSERT INTO productos (id, categoria_id, titulo, precio, material) VALUES ('p1','a','Uno',10,'PLA');
        INSERT INTO producto_categorias (producto_id, categoria_id, orden) VALUES ('p1','a',0);
      `);
      expect(() => db.exec("INSERT INTO producto_categorias (producto_id, categoria_id, orden) VALUES ('p1','a',1)")).toThrow();
      expect(() => db.exec("INSERT INTO producto_categorias (producto_id, categoria_id, orden) VALUES ('p1','nada',1)")).toThrow();
      db.exec("DELETE FROM productos WHERE id = 'p1'");
      expect((await db.prepare("SELECT COUNT(*) AS n FROM producto_categorias").first())).toEqual({ n: 0 });
    } finally {
      db.close();
    }
  });
});
