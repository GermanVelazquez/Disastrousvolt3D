import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { inflateRawSync } from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";
import { empaquetar, listarEntradasZip } from "../../../scripts/empaquetar-extension.mjs";

const raiz = resolve(import.meta.dirname, "../../..");
const tmp = mkdtempSync(join(tmpdir(), "dv-ext-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe("empaquetar-extension", () => {
  it("el zip trae manifest.json bajo disastrousvolt-borrador/ y excluye tests y package.json", async () => {
    const destino = join(tmp, "x.zip");
    await empaquetar({ origen: join(raiz, "apps/extension"), destino });
    const zip = readFileSync(destino);
    const entradas = listarEntradasZip(zip);
    const nombres = entradas.map((e) => e.nombre);
    expect(nombres).toContain("disastrousvolt-borrador/manifest.json");
    expect(nombres).toContain("disastrousvolt-borrador/popup/popup.html");
    expect(nombres.some((n) => n.includes("/test/"))).toBe(false);
    expect(nombres.some((n) => n.endsWith("package.json"))).toBe(false);
    expect(nombres.some((n) => n.includes("node_modules"))).toBe(false);
    expect(nombres.every((n) => n.startsWith("disastrousvolt-borrador/"))).toBe(true);
    const m = entradas.find((e) => e.nombre.endsWith("/manifest.json"));
    const contenido = inflateRawSync(zip.subarray(m.datosDesde, m.datosDesde + m.comprimido)).toString("utf8");
    expect(JSON.parse(contenido).name).toBe("Disastrousvolt Borrador");
  });
});
