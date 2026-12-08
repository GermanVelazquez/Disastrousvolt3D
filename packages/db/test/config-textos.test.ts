import { afterEach, describe, expect, it } from "vitest";
import { leerCatalogo, leerConfig, guardarConfig } from "../src/index";
import { dbMigrada } from "./helpers";

let db: ReturnType<typeof dbMigrada> | undefined;
afterEach(() => {
  db?.close();
  db = undefined;
});

describe("config: botones de las tarjetas y textos de envío del producto", () => {
  it("base vacía: defaults", async () => {
    db = dbMigrada();
    const { config } = await leerCatalogo(db);
    expect(config.beneficios.map((b) => b.boton)).toEqual(["Ver productos", "Consultá 24 h", "Seguir mis envíos"]);
    expect(config.productoEnvioTitulo).toBe("Envíos a todo el país");
    expect(config.productoEnvioTexto).toBe("Con reparto propio en nuestras zonas. Correo a todo el país según tu código postal.");
    expect(config.productoRetiroTitulo).toBe("Listo para retirar en 2 días hábiles");
    expect(config.productoRetiroTexto).toBe("Retiro gratis en el taller");
  });

  it("claves vacías o en blanco toman el default; las cargadas se respetan", async () => {
    db = dbMigrada();
    db.exec(`INSERT INTO config (clave, valor) VALUES ('beneficio_1_boton', ''), ('beneficio_2_boton', 'Escribinos'), ('beneficio_3_boton', '  '),
      ('producto_envio_titulo', 'Envío'), ('producto_envio_texto', ' '), ('producto_retiro_titulo', ''), ('producto_retiro_texto', 'Gratis')`);
    const { config } = await leerCatalogo(db);
    expect(config.beneficios.map((b) => b.boton)).toEqual(["Ver productos", "Escribinos", "Seguir mis envíos"]);
    expect([config.productoEnvioTitulo, config.productoEnvioTexto, config.productoRetiroTitulo, config.productoRetiroTexto]).toEqual([
      "Envío",
      "Con reparto propio en nuestras zonas. Correo a todo el país según tu código postal.",
      "Listo para retirar en 2 días hábiles",
      "Gratis",
    ]);
  });

  it("el panel lee y guarda las 7 claves nuevas (vacías por defecto)", async () => {
    db = dbMigrada();
    const antes = await leerConfig(db);
    expect(antes.beneficio_1_boton).toBe("");
    expect(antes.producto_retiro_texto).toBe("");
    await guardarConfig(db, { ...antes, nombre_tienda: "T", whatsapp_numero: "5491122334455", beneficio_3_boton: "Rastrear", producto_envio_titulo: "E" });
    const d = await leerConfig(db);
    expect(d.beneficio_3_boton).toBe("Rastrear");
    expect(d.producto_envio_titulo).toBe("E");
  });
});
