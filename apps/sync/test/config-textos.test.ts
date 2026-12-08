import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildCatalog } from "../src/build";
import { loadLocalSheets } from "../src/sources";

const SHEET_DIR = resolve(__dirname, "../../../sheet");
const AHORA = new Date("2025-01-01T00:00:00Z");
const DEFECTO_TEXTO = "Con reparto propio en nuestras zonas. Correo a todo el país según tu código postal.";

function conConfig(cambios: Record<string, string | null>) {
  const s = loadLocalSheets(SHEET_DIR);
  s.Config = s.Config.filter((r) => !(r.clave in cambios));
  for (const [clave, valor] of Object.entries(cambios)) if (valor !== null) s.Config.push({ clave, valor });
  return buildCatalog(s, AHORA);
}

describe("Config: botones de las tarjetas y textos de envío del producto", () => {
  it("la planilla de ejemplo trae los textos por defecto", () => {
    const r = buildCatalog(loadLocalSheets(SHEET_DIR), AHORA);
    expect(r.errores).toEqual([]);
    const c = r.catalog!.config;
    expect(c.beneficios.map((b) => b.boton)).toEqual(["Ver productos", "Consultá 24 h", "Seguir mis envíos"]);
    expect(c.productoEnvioTitulo).toBe("Envíos a todo el país");
    expect(c.productoEnvioTexto).toBe(DEFECTO_TEXTO);
    expect(c.productoRetiroTitulo).toBe("Listo para retirar en 2 días hábiles");
    expect(c.productoRetiroTexto).toBe("Retiro gratis en el taller");
  });

  it("las claves son opcionales: ausentes o vacías toman el default", () => {
    const quitar = Object.fromEntries(
      ["beneficio_1_boton", "beneficio_2_boton", "beneficio_3_boton", "producto_envio_titulo", "producto_envio_texto", "producto_retiro_titulo", "producto_retiro_texto"].map((k) => [k, null]),
    );
    const r = conConfig({ ...quitar, beneficio_2_boton: "  ", producto_envio_titulo: "" });
    expect(r.errores).toEqual([]);
    const c = r.catalog!.config;
    expect(c.beneficios.map((b) => b.boton)).toEqual(["Ver productos", "Consultá 24 h", "Seguir mis envíos"]);
    expect(c.productoEnvioTitulo).toBe("Envíos a todo el país");
    expect(c.productoRetiroTexto).toBe("Retiro gratis en el taller");
  });

  it("los valores cargados se respetan", () => {
    const r = conConfig({ beneficio_3_boton: "Rastrear", producto_retiro_titulo: "Retiralo mañana" });
    expect(r.catalog!.config.beneficios[2]!.boton).toBe("Rastrear");
    expect(r.catalog!.config.productoRetiroTitulo).toBe("Retiralo mañana");
  });
});
