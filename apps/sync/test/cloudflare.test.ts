import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CatalogSchema, type Catalog } from "@dv/schema";
import { buildCatalog } from "../src/build";
import { loadLocalSheets } from "../src/sources";

const SHEET_DIR = resolve(__dirname, "../../../sheet");
const CLI = resolve(__dirname, "../src/cli.ts");
const tmp = (p: string) => mkdtempSync(join(tmpdir(), p));
const base = () => buildCatalog(loadLocalSheets(SHEET_DIR), new Date()).catalog!;

describe("sync en Cloudflare Pages (CF_PAGES=1)", () => {
  let server: Server;
  let url = "";
  let pedidos: string[] = [];
  let cuerpo: () => { status: number; texto: string } = () => ({ status: 200, texto: "{}" });

  beforeAll(async () => {
    server = createServer((req, res) => {
      pedidos.push(req.url ?? "");
      const c = cuerpo();
      res.writeHead(c.status, { "content-type": "application/json" }).end(c.texto);
    });
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterAll(() => server.close());

  const correr = async (env: Record<string, string>) => {
    pedidos = [];
    const out = join(tmp("dv-out-"), "catalog.json");
    const fotos = tmp("dv-fotos-");
    const limpio = { ...process.env, SHEET_ID: "", CATALOGO_URL: "", CF_PAGES: "", WORKERS_CI: "" };
    try {
      const r = await promisify(execFile)(process.execPath, ["--import", "tsx", CLI, "--out", out, "--fotos", fotos], { encoding: "utf8", env: { ...limpio, ...env } });
      return { code: 0, stdout: r.stdout, stderr: r.stderr, out };
    } catch (e: any) {
      return { code: e.code as number, stdout: String(e.stdout), stderr: String(e.stderr), out };
    }
  };
  const vacioPublicado = (out: string) => {
    const c = JSON.parse(readFileSync(out, "utf8")) as Catalog;
    expect(CatalogSchema.safeParse(c).success).toBe(true);
    expect(c.productos).toEqual([]);
    expect(c.categorias).toEqual([]);
    expect(c.entregas).toEqual([]);
    expect(c.banners).toEqual([]);
    expect(c.config.whatsappNumero).toBe("");
    expect(c.config.nombreTienda).toBe("disastrousvolt.3D");
  };

  it("sin CATALOGO_URL: publica el catálogo vacío (nunca sheet/), avisa y sale con 0", async () => {
    const r = await correr({ CF_PAGES: "1" });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("CATALOGO_URL");
    expect(r.stdout).toContain("tienda vacía");
    vacioPublicado(r.out);
  });

  it("CATALOGO_URL alcanzable: publica ese catálogo", async () => {
    cuerpo = () => ({ status: 200, texto: JSON.stringify(base()) });
    const r = await correr({ CF_PAGES: "1", CATALOGO_URL: `${url}/api/catalogo` });
    expect(r.code).toBe(0);
    expect(pedidos).toEqual(["/api/catalogo"]);
    expect((JSON.parse(readFileSync(r.out, "utf8")) as Catalog).productos.length).toBe(base().productos.length);
  });

  it("CATALOGO_URL alcanzable con el catálogo vacío de la base: lo publica", async () => {
    cuerpo = () => ({ status: 200, texto: JSON.stringify(CatalogSchema.parse({ ...base(), productos: [], categorias: [], banners: [], entregas: [] })) });
    const r = await correr({ CF_PAGES: "1", CATALOGO_URL: `${url}/api/catalogo` });
    expect(r.code).toBe(0);
    expect((JSON.parse(readFileSync(r.out, "utf8")) as Catalog).productos).toEqual([]);
  });

  // Con CATALOGO_URL configurada la tienda ya está publicada: una caída momentánea NO puede publicar
  // la tienda vacía encima. El build falla y Cloudflare mantiene el despliegue anterior.
  it("CATALOGO_URL inalcanzable: falla (exit 1), no publica vacío y no escribe", async () => {
    const r = await correr({ CF_PAGES: "1", CATALOGO_URL: "http://127.0.0.1:9/api/catalogo" });
    expect(r.code).toBe(1);
    expect(r.stdout).not.toContain("tienda vacía");
    expect(r.stderr).toContain("No se publicó nada.");
    expect(existsSync(r.out)).toBe(false);
  });

  it("CATALOGO_URL con HTTP 500: falla (exit 1) y no escribe", async () => {
    cuerpo = () => ({ status: 500, texto: "{}" });
    const r = await correr({ CF_PAGES: "1", CATALOGO_URL: `${url}/api/catalogo` });
    expect(r.code).toBe(1);
    expect(existsSync(r.out)).toBe(false);
  });

  it("alcanzable pero inválido: error, exit 1, 'No se publicó nada.' y no escribe", async () => {
    cuerpo = () => ({ status: 200, texto: JSON.stringify({ ...base(), productos: [{ ...base().productos[0], precio: -1 }] }) });
    const r = await correr({ CF_PAGES: "1", CATALOGO_URL: `${url}/api/catalogo` });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("No se publicó nada.");
    expect(existsSync(r.out)).toBe(false);
  });

  it("alcanzable pero no es JSON: error, exit 1 y no escribe", async () => {
    cuerpo = () => ({ status: 200, texto: "<html>" });
    const r = await correr({ CF_PAGES: "1", CATALOGO_URL: `${url}/api/catalogo` });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("No se publicó nada.");
    expect(existsSync(r.out)).toBe(false);
  });

  it("fuera de Cloudflare, un CATALOGO_URL inalcanzable sigue siendo error (sin cambios)", async () => {
    const r = await correr({ CATALOGO_URL: "http://127.0.0.1:9/api/catalogo" });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("No se publicó nada.");
    expect(existsSync(r.out)).toBe(false);
  });

  it("fuera de Cloudflare, sin CATALOGO_URL lee sheet/ (sin cambios)", async () => {
    const r = await correr({});
    expect(r.code).toBe(0);
    expect((JSON.parse(readFileSync(r.out, "utf8")) as Catalog).productos.length).toBe(base().productos.length);
  });

  it("un build de Cloudflare Workers (WORKERS_CI=1) tampoco usa sheet/: publica vacío", async () => {
    const r = await correr({ WORKERS_CI: "1" });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("tienda vacía");
    vacioPublicado(r.out);
  });

  it("CF_PAGES distinto de 1 no activa el modo Cloudflare", async () => {
    const r = await correr({ CF_PAGES: "0" });
    expect((JSON.parse(readFileSync(r.out, "utf8")) as Catalog).productos.length).toBe(base().productos.length);
  });
});
