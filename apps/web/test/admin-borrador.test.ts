import { describe, expect, it } from "vitest";
import { fechaBorrador, PASOS_INSTALACION, RUTA_BORRADOR, URL_ZIP_EXTENSION } from "@/lib/admin-borrador";

describe("admin-borrador", () => {
  it("el zip y la API tienen las rutas del contrato", () => {
    expect(URL_ZIP_EXTENSION).toBe("/extension/disastrousvolt-borrador.zip");
    expect(RUTA_BORRADOR).toBe("/api/admin/borrador");
  });

  it("los pasos de instalación son los 5 acordados", () => {
    expect(PASOS_INSTALACION).toHaveLength(5);
    expect(PASOS_INSTALACION[0]).toMatch(/descomprim/i);
    expect(PASOS_INSTALACION[1]).toContain("chrome://extensions");
    expect(PASOS_INSTALACION[2]).toContain("Modo desarrollador");
    expect(PASOS_INSTALACION[3]).toContain("Cargar descomprimida");
    expect(PASOS_INSTALACION[4]).toMatch(/fij/i);
    expect(PASOS_INSTALACION[4]).toMatch(/usuario del panel/);
  });

  it("fechaBorrador muestra dd/mm/aaaa (UTC) y devuelve vacío si la fecha no sirve", () => {
    expect(fechaBorrador("2025-03-07T23:30:00Z")).toBe("07/03/2025");
    expect(fechaBorrador("2025-12-31T00:00:00Z")).toBe("31/12/2025");
    expect(fechaBorrador("no es fecha")).toBe("");
    expect(fechaBorrador("")).toBe("");
  });
});
