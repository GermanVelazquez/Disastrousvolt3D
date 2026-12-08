import { CatalogSchema, catalogoVacio } from "@dv/schema";
import { afterEach, describe, expect, it } from "vitest";
import { leerCatalogo } from "../src/index";
import { dbMigrada } from "./helpers";

let db: ReturnType<typeof dbMigrada> | undefined;
afterEach(() => {
  db?.close();
  db = undefined;
});
const AHORA = new Date("2025-01-02T03:04:05.000Z");

describe("catálogo vacío (base de producción con solo migraciones)", () => {
  it("leerCatalogo con tablas vacías devuelve el catálogo por defecto válido", async () => {
    db = dbMigrada();
    const c = await leerCatalogo(db, AHORA);
    expect(c).toEqual({
      generado: AHORA.toISOString(),
      config: {
        nombreTienda: "disastrousvolt.3D",
        whatsappNumero: "",
        horarioAtencion: "",
        instagramUrl: null,
        textoEnvios: "",
        beneficios: [
          { titulo: "", texto: "", boton: "Ver productos" },
          { titulo: "", texto: "", boton: "Consultá 24 h" },
          { titulo: "", texto: "", boton: "Seguir mis envíos" },
        ],
        pedidosUrl: null,
        cpOrigen: null,
        productoEnvioTitulo: "Envíos a todo el país",
        productoEnvioTexto: "Con reparto propio en nuestras zonas. Correo a todo el país según tu código postal.",
        productoRetiroTitulo: "Listo para retirar en 2 días hábiles",
        productoRetiroTexto: "Retiro gratis en el taller",
      },
      categorias: [],
      productos: [],
      banners: [],
      entregas: [],
    });
    expect(CatalogSchema.safeParse(c).success).toBe(true);
  });

  it("catalogoVacio() es lo mismo que lee leerCatalogo y valida con el contrato", async () => {
    db = dbMigrada();
    expect(await leerCatalogo(db, AHORA)).toEqual(catalogoVacio(AHORA));
    expect(CatalogSchema.safeParse(catalogoVacio(AHORA)).success).toBe(true);
  });

  it("catalogoVacio() devuelve copias independientes", () => {
    const a = catalogoVacio(AHORA);
    a.config.beneficios[0]!.titulo = "x";
    a.categorias.push({ id: "x", nombre: "x", descripcion: "", colorFondo: "#000000", colorAcento: "#000000", orden: 1 });
    const b = catalogoVacio(AHORA);
    expect(b.config.beneficios[0]!.titulo).toBe("");
    expect(b.categorias).toEqual([]);
  });

  it("config parcial: solo las claves que faltan toman el valor por defecto", async () => {
    db = dbMigrada();
    db.exec("INSERT INTO config (clave, valor) VALUES ('whatsapp_numero', '+54 9 11 2233-4455'), ('beneficio_2_titulo', 'Hola')");
    const { config } = await leerCatalogo(db, AHORA);
    expect(config.whatsappNumero).toBe("5491122334455");
    expect(config.nombreTienda).toBe("disastrousvolt.3D");
    expect(config.beneficios).toEqual([
      { titulo: "", texto: "", boton: "Ver productos" },
      { titulo: "Hola", texto: "", boton: "Consultá 24 h" },
      { titulo: "", texto: "", boton: "Seguir mis envíos" },
    ]);
    expect(config.horarioAtencion).toBe("");
    expect(config.instagramUrl).toBeNull();
  });

  it("el contrato sigue rechazando un número de WhatsApp mal formado y acepta \"\" o dígitos", () => {
    const v = catalogoVacio(AHORA);
    const con = (n: string) => CatalogSchema.safeParse({ ...v, config: { ...v.config, whatsappNumero: n } }).success;
    expect(con("")).toBe(true);
    expect(con("5491122334455")).toBe(true);
    expect(con("123")).toBe(false);
    expect(con("+5491122334455")).toBe(false);
  });

  it("el contrato sigue exigiendo nombre de tienda no vacío", () => {
    const v = catalogoVacio(AHORA);
    expect(CatalogSchema.safeParse({ ...v, config: { ...v.config, nombreTienda: "" } }).success).toBe(false);
  });
});
