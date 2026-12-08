import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generarSeed, leerCatalogo } from "@dv/db";
import { crearDbEnMemoria } from "@dv/db/node-sqlite";
import { describe, expect, it } from "vitest";
import { buildCatalog } from "../src/build";
import { loadLocalSheets } from "../src/sources";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

describe("seed desde sheet/", () => {
  it("migración + seed + leerCatalogo == buildCatalog (salvo generado)", async () => {
    const sheets = loadLocalSheets(resolve(RAIZ, "sheet"));
    const { catalog } = buildCatalog(sheets, new Date("2025-01-01T00:00:00Z"));
    expect(catalog).not.toBeNull();

    const db = crearDbEnMemoria();
    try {
      for (const m of ["0001_inicial.sql", "0002_categorias_y_banners.sql", "0005_banner_foco.sql"]) db.exec(readFileSync(resolve(RAIZ, "migrations", m), "utf8"));
      const sql = generarSeed(catalog!, sheets.Colores.map((r) => ({ id: r.id, nombre: r.nombre, hex: r.hex })));
      db.exec(sql);
      db.exec(sql); // idempotente
      const leido = await leerCatalogo(db);
      expect({ ...leido, generado: "" }).toEqual({ ...catalog!, generado: "" });
      expect(leido.productos).toHaveLength(40);
      expect(leido.categorias).toHaveLength(8);
      // Varias categorías: l5 y c2 están en dos, y el seed las escribe en producto_categorias.
      expect(leido.productos.find((p) => p.id === "l5")!.categorias).toEqual(["luminaria", "hogar"]);
      expect(leido.productos.find((p) => p.id === "c2")!.categorias).toEqual(["nino", "madre"]);
      const n = await db.prepare("SELECT COUNT(*) AS n FROM producto_categorias").first<{ n: number }>();
      expect(n!.n).toBe(catalog!.productos.reduce((s, p) => s + p.categorias.length, 0));
    } finally {
      db.close();
    }
  });

  it("el seed escribe la imagen de los banners (clave de R2) y admite banners sin categoría", async () => {
    const sheets = loadLocalSheets(resolve(RAIZ, "sheet"));
    const { catalog } = buildCatalog(sheets, new Date());
    const conFoto = {
      ...catalog!,
      banners: [
        { ...catalog!.banners[0]!, imagen: "/fotos/banners/aaa.webp" as const, categoria: null, boton: "", focoMovil: 30 },
        ...catalog!.banners.slice(1),
      ],
    };
    const db = crearDbEnMemoria();
    try {
      for (const m of ["0001_inicial.sql", "0002_categorias_y_banners.sql", "0005_banner_foco.sql"]) db.exec(readFileSync(resolve(RAIZ, "migrations", m), "utf8"));
      db.exec(generarSeed(conFoto));
      const fila = await db.prepare("SELECT imagen, categoria_id FROM banners ORDER BY orden, id LIMIT 1").first();
      expect(fila).toEqual({ imagen: "banners/aaa.webp", categoria_id: null });
      expect((await leerCatalogo(db)).banners[0]).toMatchObject({ imagen: "/fotos/banners/aaa.webp", categoria: null, focoMovil: 30 });
    } finally {
      db.close();
    }
  });

  it("escapa comillas simples", () => {
    const sheets = loadLocalSheets(resolve(RAIZ, "sheet"));
    const { catalog } = buildCatalog(sheets, new Date());
    const sql = generarSeed({ ...catalog!, config: { ...catalog!.config, nombreTienda: "Don's 3D" } });
    expect(sql).toContain("'Don''s 3D'");
  });
});
