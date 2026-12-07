import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Catalog } from "@dv/schema";
import { buildCatalog } from "../src/build";
import { descargarFotos } from "../src/fotos";
import { leerCatalogoRemoto } from "../src/sources";
import { loadLocalSheets } from "../src/sources";

const SHEET_DIR = resolve(__dirname, "../../../sheet");
const CLI = resolve(__dirname, "../src/cli.ts");
const PNG = Buffer.from("89504e470d0a1a0a", "hex");
const tmp = (p: string) => mkdtempSync(join(tmpdir(), p));

const base = () => buildCatalog(loadLocalSheets(SHEET_DIR), new Date()).catalog!;
function conFotos(fotosD1: string[]): Catalog {
  const c = base();
  return { ...c, productos: c.productos.map((p) => (p.id === "d1" ? { ...p, fotos: fotosD1 } : { ...p, fotos: [] })) };
}

describe("descargarFotos con rutas /fotos", () => {
  it("no descarga las que ya son /fotos/... y las deja tal cual; baja solo los http(s)", async () => {
    const pedidas: string[] = [];
    const fetcher = async (url: string) => {
      pedidas.push(url);
      return { ok: true, status: 200, headers: { get: () => "image/png" }, arrayBuffer: async () => PNG.buffer.slice(PNG.byteOffset, PNG.byteOffset + PNG.byteLength) };
    };
    const dir = tmp("dv-fotos-");
    const r = await descargarFotos(conFotos(["/fotos/productos/d1/a.webp", "https://x.test/b.png", "/fotos/productos/d1/c.webp"]), dir, fetcher);
    expect(r.errores).toEqual([]);
    expect(pedidas).toEqual(["https://x.test/b.png"]);
    expect(r.catalog!.productos.find((p) => p.id === "d1")!.fotos).toEqual(["/fotos/productos/d1/a.webp", "/fotos/d1-2.png", "/fotos/productos/d1/c.webp"]);
    expect(readdirSync(dir).sort()).toEqual([".fuentes.json", "d1-2.png"]);
    expect(r.descargadas).toBe(1);
  });
});

describe("catálogo desde CATALOGO_URL", () => {
  let server: Server;
  let url = "";
  let pedidos: string[] = [];
  let cuerpo: () => { status: number; tipo: string; texto: string } = () => ({ status: 200, tipo: "application/json", texto: "{}" });

  beforeAll(async () => {
    server = createServer((req, res) => {
      pedidos.push(req.url ?? "");
      if (req.url === "/img.png") return void res.writeHead(200, { "content-type": "image/png" }).end(PNG);
      if (req.url?.startsWith("/fotos/")) return void res.writeHead(404).end();
      const c = cuerpo();
      res.writeHead(c.status, { "content-type": c.tipo }).end(c.texto);
    });
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterAll(() => server.close());
  beforeEach(() => {
    pedidos = [];
  });

  const correr = async (env: Record<string, string>, args: string[] = []) => {
    const out = join(tmp("dv-out-"), "catalog.json");
    const fotos = tmp("dv-fotos-");
    const limpio = { ...process.env, SHEET_ID: "", CATALOGO_URL: "" };
    try {
      const r = await promisify(execFile)(process.execPath, ["--import", "tsx", CLI, "--out", out, "--fotos", fotos, ...args], { encoding: "utf8", env: { ...limpio, ...env } });
      return { code: 0, stdout: r.stdout, stderr: r.stderr, out, fotos };
    } catch (e: any) {
      return { code: e.code as number, stdout: String(e.stdout), stderr: String(e.stderr), out, fotos };
    }
  };

  it("leerCatalogoRemoto: devuelve el catálogo validado", async () => {
    cuerpo = () => ({ status: 200, tipo: "application/json", texto: JSON.stringify(base()) });
    const r = await leerCatalogoRemoto(`${url}/api/catalogo`);
    expect(r.errores).toEqual([]);
    expect(r.catalog!.productos.length).toBe(base().productos.length);
  });

  it("publica el catálogo de la URL; las fotos /fotos/... no se descargan y las http(s) sí", async () => {
    const c = conFotos(["/fotos/productos/d1/a.webp", `${url}/img.png`]);
    cuerpo = () => ({ status: 200, tipo: "application/json", texto: JSON.stringify(c) });
    const r = await correr({ CATALOGO_URL: `${url}/api/catalogo` });
    expect(r.stderr).toBe("");
    expect(r.code).toBe(0);
    const pub = JSON.parse(readFileSync(r.out, "utf8")) as Catalog;
    expect(pub.productos.find((p) => p.id === "d1")!.fotos).toEqual(["/fotos/productos/d1/a.webp", "/fotos/d1-2.png"]);
    expect(pedidos).toEqual(["/api/catalogo", "/img.png"]);
    expect(readdirSync(r.fotos).sort()).toEqual([".fuentes.json", "d1-2.png"]);
    expect(r.stdout).toContain("Catálogo publicado");
  });

  it("catálogo inválido: lista los errores, sale con 1 y no escribe nada", async () => {
    const mal = { ...base(), productos: [{ ...base().productos[0], precio: -1 }] };
    cuerpo = () => ({ status: 200, tipo: "application/json", texto: JSON.stringify(mal) });
    const r = await correr({ CATALOGO_URL: `${url}/api/catalogo` });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("error(es)");
    expect(r.stderr).toContain("precio");
    expect(r.stderr).toContain("No se publicó nada.");
    expect(existsSync(r.out)).toBe(false);
  });

  it.each([
    ["HTTP 500", { status: 500, tipo: "application/json", texto: "{}" }, "HTTP 500"],
    ["no es JSON", { status: 200, tipo: "text/html", texto: "<html>" }, "JSON"],
  ])("falla de la fuente (%s): mensaje claro, sale con 1 y no escribe nada", async (_n, c, texto) => {
    cuerpo = () => c;
    const r = await correr({ CATALOGO_URL: `${url}/api/catalogo` });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain(texto);
    expect(r.stderr).toContain("No se publicó nada.");
    expect(existsSync(r.out)).toBe(false);
  });

  it("servidor inalcanzable: sale con 1, 'No se publicó nada.'", async () => {
    const r = await correr({ CATALOGO_URL: "http://127.0.0.1:9/api/catalogo" });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("No se publicó nada.");
    expect(existsSync(r.out)).toBe(false);
  });

  it("si una foto http falla, tampoco publica", async () => {
    const c = conFotos([`${url}/no-es-imagen`]);
    cuerpo = () => ({ status: 200, tipo: "application/json", texto: JSON.stringify(c) });
    const r = await correr({ CATALOGO_URL: `${url}/api/catalogo` });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("No se publicó nada.");
    expect(existsSync(r.out)).toBe(false);
  });

  it("--dir tiene prioridad sobre CATALOGO_URL (lee la carpeta, no la URL)", async () => {
    const r = await correr({ CATALOGO_URL: `${url}/api/catalogo` }, ["--dir", SHEET_DIR]);
    expect(r.code).toBe(0);
    expect(pedidos).toEqual([]);
  });

  it("sin CATALOGO_URL sigue leyendo sheet/ (comportamiento previo)", async () => {
    const r = await correr({});
    expect(r.code).toBe(0);
    expect(pedidos).toEqual([]);
    expect(JSON.parse(readFileSync(r.out, "utf8")).productos.length).toBe(base().productos.length);
  });

  it("rechaza una URL que no es http(s)", async () => {
    const r = await correr({ CATALOGO_URL: "file:///etc/passwd" });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("No se publicó nada.");
  });
});
