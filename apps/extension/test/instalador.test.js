import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { construirInstalador } from "../../../scripts/instalador-extension.mjs";

const raiz = resolve(import.meta.dirname, "../../..");
const tmp = mkdtempSync(join(tmpdir(), "dv-inst-"));
const exe = join(tmp, "Instalar.exe");
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const copiar = (dir) => spawnSync(exe, ["--solo-copiar", dir], { encoding: "utf8" });

// El instalador se compila con el csc.exe de .NET Framework: solo existe en Windows.
describe.skipIf(process.platform !== "win32")("instalador-extension (.exe)", () => {
  beforeAll(async () => {
    await construirInstalador({ destino: exe });
  }, 60_000);

  it("copia la extensión en <base>/disastrousvolt-borrador sin tests ni package.json", () => {
    const base = join(tmp, "base1");
    const r = copiar(base);
    const carpeta = join(base, "disastrousvolt-borrador");
    expect(r.status).toBe(0);
    expect(r.stderr).toBe("");
    expect(r.stdout.trim()).toBe(carpeta);
    expect(readFileSync(join(carpeta, "manifest.json"), "utf8")).toBe(
      readFileSync(join(raiz, "apps/extension/manifest.json"), "utf8"),
    );
    expect(existsSync(join(carpeta, "popup/popup.html"))).toBe(true);
    expect(existsSync(join(carpeta, "icons/icono-128.png"))).toBe(true);
    expect(existsSync(join(carpeta, "test"))).toBe(false);
    expect(existsSync(join(carpeta, "package.json"))).toBe(false);
  });

  it("al reinstalar reemplaza la carpeta de la extensión y no toca nada más", () => {
    const base = join(tmp, "base2");
    expect(copiar(base).status).toBe(0);
    const carpeta = join(base, "disastrousvolt-borrador");
    writeFileSync(join(carpeta, "viejo.js"), "x");
    mkdirSync(join(base, "otra"), { recursive: true });
    writeFileSync(join(base, "otra", "dato.txt"), "queda");

    const r = copiar(base);
    expect(r.status).toBe(0);
    expect(existsSync(join(carpeta, "viejo.js"))).toBe(false);
    expect(existsSync(join(carpeta, "manifest.json"))).toBe(true);
    expect(readFileSync(join(base, "otra", "dato.txt"), "utf8")).toBe("queda");
  });

  it("si no puede copiar sale con código 1, explica por stderr y no toca lo que había", () => {
    const archivo = join(tmp, "archivo");
    writeFileSync(archivo, "x");
    const r = copiar(archivo);
    expect(r.status).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr.trim()).not.toBe("");
    expect(readFileSync(archivo, "utf8")).toBe("x");
  });
});
