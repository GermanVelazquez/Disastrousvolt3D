import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CatalogSchema } from "@dv/schema";
import { parseCsv } from "../src/csv";
import { buildCatalog } from "../src/build";
import { loadLocalSheets } from "../src/sources";

const SHEET_DIR = resolve(__dirname, "../../../sheet");
const CLI = resolve(__dirname, "../src/cli.ts");

function copySheet() {
  const dir = mkdtempSync(join(tmpdir(), "dv-sheet-"));
  cpSync(SHEET_DIR, dir, { recursive: true });
  return dir;
}
function runCli(sheetDir: string, out: string) {
  try {
    const stdout = execFileSync(process.execPath, ["--import", "tsx", CLI, "--dir", sheetDir, "--out", out, "--fotos", mkdtempSync(join(tmpdir(), "dv-fotos-"))], { encoding: "utf8", stdio: "pipe" });
    return { code: 0, stdout, stderr: "" };
  } catch (e: any) {
    return { code: e.status as number, stdout: String(e.stdout), stderr: String(e.stderr) };
  }
}

describe("parseCsv", () => {
  it("lee comillas, comas y comillas escapadas", () => {
    expect(parseCsv('a,b\n"x, y","di ""hola"""\n')).toEqual([{ a: "x, y", b: 'di "hola"' }]);
  });
  it("ignora filas vacías y acepta CRLF", () => {
    expect(parseCsv("a,b\r\n1,2\r\n\r\n")).toEqual([{ a: "1", b: "2" }]);
  });
});

describe("buildCatalog", () => {
  const sheets = () => loadLocalSheets(SHEET_DIR);

  it("la planilla de ejemplo produce un catálogo válido", () => {
    const r = buildCatalog(sheets(), new Date("2025-01-01T00:00:00Z"));
    expect(r.errores).toEqual([]);
    const c = CatalogSchema.parse(r.catalog);
    expect(c.productos).toHaveLength(40);
    expect(c.categorias).toHaveLength(8);
    expect(c.config.beneficios).toHaveLength(3);
    const d1 = c.productos.find((p) => p.id === "d1")!;
    expect(d1.precioAnterior).toBe(21200);
    expect(d1.colores.map((x) => x.id)).toEqual(["verde", "rojo", "violeta", "dorado"]);
    expect(d1.colores[0]).toEqual({ id: "verde", nombre: "Verde", hex: "#3E8E5A" });
  });

  it("no publica filas inactivas", () => {
    const s = sheets();
    s.Productos[0].activo = "NO";
    s.Categorias.find((c) => c.id === "hogar")!.activa = "NO";
    const r = buildCatalog(s, new Date());
    expect(r.errores).toEqual([]);
    expect(r.catalog!.productos.some((p) => p.id === "d1")).toBe(false);
    expect(r.catalog!.categorias.some((c) => c.id === "hogar")).toBe(false);
    expect(r.catalog!.productos.some((p) => p.categoria === "hogar")).toBe(false);
  });

  it("informa cada error con hoja, fila y columna", () => {
    const s = sheets();
    s.Productos[0].colores = "verde, fucsia"; // fila 2 de la hoja
    s.Productos[1].categoria = "inexistente";
    s.Productos[2].precio = "abc";
    s.Productos[3].precio_anterior = "100";
    s.Productos[4].id = s.Productos[5].id; // "l1" en las filas 6 y 7
    const r = buildCatalog(s, new Date());
    expect(r.catalog).toBeNull();
    expect(r.errores).toEqual(expect.arrayContaining([
      'Productos fila 2, colores: el color "fucsia" no está en la hoja Colores',
      'Productos fila 3, categoria: la categoría "inexistente" no está en la hoja Categorias',
      "Productos fila 4, precio: tiene que ser un número entero mayor que 0",
      "Productos fila 5, precio_anterior: tiene que ser mayor que precio",
      'Productos fila 7, id: "l1" está repetido',
    ]));
  });

  it("exige las claves obligatorias de Config", () => {
    const s = sheets();
    s.Config = s.Config.filter((r) => r.clave !== "whatsapp_numero");
    const r = buildCatalog(s, new Date());
    expect(r.catalog).toBeNull();
    expect(r.errores).toContain("Config, whatsapp_numero: falta la clave");
  });

  it("valida SI/NO", () => {
    const s = sheets();
    s.Productos[0].personalizable = "quizás";
    const r = buildCatalog(s, new Date());
    expect(r.errores).toContain('Productos fila 2, personalizable: tiene que ser SI o NO (vino "quizás")');
  });
});

describe("buildCatalog: envíos (peso, medidas, cotizador, cp_origen)", () => {
  const sheets = () => loadLocalSheets(SHEET_DIR);
  const build = (s: ReturnType<typeof sheets>) => buildCatalog(s, new Date());

  it("la planilla de ejemplo: algunos productos con medidas, andreani desactivado (cotizador vacío), cp_origen vacío", () => {
    const r = build(sheets());
    expect(r.errores).toEqual([]);
    const c = r.catalog!;
    expect(c.productos.some((p) => p.pesoKg !== null && p.paqueteCm !== null)).toBe(true);
    expect(c.productos.some((p) => p.pesoKg === null && p.paqueteCm === null)).toBe(true);
    expect(c.entregas.find((e) => e.id === "correo")!.cotizador).toBeNull();
    expect(c.entregas.find((e) => e.id === "retiro")!.cotizador).toBeNull();
    expect(c.config.cpOrigen).toBeNull();
  });

  it("acepta peso con coma o punto y medidas con x, X o ×", () => {
    const s = sheets();
    s.Productos[0].peso_kg = "0,35";
    s.Productos[0].paquete_cm = "10 x 15 x 20";
    s.Productos[1].peso_kg = "1.5";
    s.Productos[1].paquete_cm = "10 X 15,5 × 20";
    const r = build(s);
    expect(r.errores).toEqual([]);
    const [a, b] = r.catalog!.productos;
    expect(a.pesoKg).toBe(0.35);
    expect(a.paqueteCm).toEqual({ alto: 10, ancho: 15, largo: 20 });
    expect(b.pesoKg).toBe(1.5);
    expect(b.paqueteCm).toEqual({ alto: 10, ancho: 15.5, largo: 20 });
  });

  it("vacío = null, y una planilla vieja sin las columnas nuevas sigue andando", () => {
    const s = sheets();
    for (const p of s.Productos) { delete p.peso_kg; delete p.paquete_cm; }
    for (const e of s.Entregas) delete e.cotizador;
    const r = build(s);
    expect(r.errores).toEqual([]);
    expect(r.catalog!.productos.every((p) => p.pesoKg === null && p.paqueteCm === null)).toBe(true);
    expect(r.catalog!.entregas.every((e) => e.cotizador === null)).toBe(true);
  });

  it("informa errores de peso, medidas, cotizador y cp_origen con hoja, fila y columna", () => {
    const s = sheets();
    s.Productos[0].peso_kg = "pesado";
    s.Productos[1].paquete_cm = "10 x 15";
    s.Productos[2].peso_kg = "0";
    s.Entregas[0].cotizador = "oca";
    s.Config.push({ clave: "cp_origen", valor: "12" });
    const r = build(s);
    expect(r.catalog).toBeNull();
    expect(r.errores).toEqual(expect.arrayContaining([
      'Productos fila 2, peso_kg: tiene que ser un número mayor que 0, ej. 0,35 (vino "pesado")',
      'Productos fila 3, paquete_cm: tiene que ser alto x ancho x largo en cm, ej. 10 x 15 x 20 (vino "10 x 15")',
      'Productos fila 4, peso_kg: tiene que ser un número mayor que 0, ej. 0,35 (vino "0")',
      'Entregas fila 2, cotizador: tiene que estar vacío o ser andreani (vino "oca")',
      'Config, cp_origen: tiene que ser un código postal de 4 dígitos (vino "12")',
    ]));
  });

  it("lee cp_origen", () => {
    const s = sheets();
    s.Config = s.Config.filter((r) => r.clave !== "cp_origen");
    s.Config.push({ clave: "cp_origen", valor: "5730" });
    expect(build(s).catalog!.config.cpOrigen).toBe("5730");
  });
});

describe("cli", () => {
  it("con planilla válida escribe el catálogo y sale con 0", () => {
    const out = join(mkdtempSync(join(tmpdir(), "dv-out-")), "catalog.json");
    const r = runCli(copySheet(), out);
    expect(r.code).toBe(0);
    expect(r.stdout).toMatch(/Catálogo publicado: 40 productos, 8 categorías/);
    expect(CatalogSchema.parse(JSON.parse(readFileSync(out, "utf8"))).productos).toHaveLength(40);
  });

  it("con errores sale con 1, los lista y no toca el catálogo anterior", () => {
    const dir = copySheet();
    const csv = readFileSync(join(dir, "Productos.csv"), "utf8").replace("18000,21200", "abc,21200");
    writeFileSync(join(dir, "Productos.csv"), csv);
    const out = join(mkdtempSync(join(tmpdir(), "dv-out-")), "catalog.json");
    writeFileSync(out, "ANTERIOR");
    const r = runCli(dir, out);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("Productos fila 2, precio: tiene que ser un número entero mayor que 0");
    expect(r.stderr).toContain("No se publicó nada");
    expect(readFileSync(out, "utf8")).toBe("ANTERIOR");
  });

  it("si falta una hoja lo dice", () => {
    const dir = copySheet();
    execFileSync(process.execPath, ["-e", `require('fs').rmSync(${JSON.stringify(join(dir, "Entregas.csv"))})`]);
    const out = join(mkdtempSync(join(tmpdir(), "dv-out-")), "catalog.json");
    const r = runCli(dir, out);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("Falta la hoja Entregas");
    expect(existsSync(out)).toBe(false);
  });
});
