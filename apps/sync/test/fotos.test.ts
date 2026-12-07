import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Catalog } from "@dv/schema";
import { buildCatalog } from "../src/build";
import { loadLocalSheets } from "../src/sources";
import { descargarFotos, idDeDrive, urlDescarga, type Fetcher } from "../src/fotos";

const SHEET_DIR = resolve(__dirname, "../../../sheet");
const CLI = resolve(__dirname, "../src/cli.ts");
const PNG = Buffer.from("89504e470d0a1a0a", "hex");
const DRIVE_ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";

const tmp = (p: string) => mkdtempSync(join(tmpdir(), p));

/** Catálogo de ejemplo con fotos en d1 y d2. */
function catalogo(fotosD1: string[], fotosD2: string[] = []): Catalog {
  const c = buildCatalog(loadLocalSheets(SHEET_DIR), new Date()).catalog!;
  return {
    ...c,
    productos: c.productos.map((p) => (p.id === "d1" ? { ...p, fotos: fotosD1 } : p.id === "d2" ? { ...p, fotos: fotosD2 } : p)),
  };
}

/** Fetch falso: registra las URLs pedidas y responde según `respuestas`. */
function fetchFalso(respuestas: Record<string, { tipo: string; status?: number }>) {
  const pedidas: string[] = [];
  const f: Fetcher = async (url) => {
    pedidas.push(url);
    const r = respuestas[url] ?? { tipo: "text/html", status: 404 };
    return {
      ok: (r.status ?? 200) < 400,
      status: r.status ?? 200,
      headers: { get: (n: string) => (n.toLowerCase() === "content-type" ? r.tipo : null) },
      arrayBuffer: async () => PNG.buffer.slice(PNG.byteOffset, PNG.byteOffset + PNG.byteLength),
    };
  };
  return { f, pedidas };
}

describe("links de Google Drive", () => {
  it("saca el id de los formatos de link de compartir", () => {
    expect(idDeDrive(`https://drive.google.com/file/d/${DRIVE_ID}/view?usp=sharing`)).toBe(DRIVE_ID);
    expect(idDeDrive(`https://drive.google.com/open?id=${DRIVE_ID}`)).toBe(DRIVE_ID);
    expect(idDeDrive(`https://drive.google.com/uc?export=view&id=${DRIVE_ID}`)).toBe(DRIVE_ID);
    expect(idDeDrive("https://i.ibb.co/abc/foto.jpg")).toBeNull();
  });
  it("convierte el link de Drive en link de descarga y deja los demás igual", () => {
    expect(urlDescarga(`https://drive.google.com/file/d/${DRIVE_ID}/view`)).toBe(`https://drive.google.com/uc?export=download&id=${DRIVE_ID}`);
    expect(urlDescarga("https://i.ibb.co/abc/foto.jpg")).toBe("https://i.ibb.co/abc/foto.jpg");
  });
});

describe("descargarFotos", () => {
  const drive = `https://drive.google.com/file/d/${DRIVE_ID}/view?usp=sharing`;
  const descarga = `https://drive.google.com/uc?export=download&id=${DRIVE_ID}`;
  const otra = "https://i.ibb.co/abc/foto.webp";

  it("descarga, guarda con el id del producto y reescribe las rutas", async () => {
    const dir = tmp("dv-fotos-");
    const { f, pedidas } = fetchFalso({ [descarga]: { tipo: "image/jpeg" }, [otra]: { tipo: "image/webp; charset=binary" } });
    const r = await descargarFotos(catalogo([drive, otra]), dir, f);
    expect(r.errores).toEqual([]);
    expect(pedidas).toEqual([descarga, otra]);
    expect(r.catalog!.productos.find((p) => p.id === "d1")!.fotos).toEqual(["/fotos/d1-1.jpg", "/fotos/d1-2.webp"]);
    expect(readdirSync(dir).sort()).toEqual([".fuentes.json", "d1-1.jpg", "d1-2.webp"]);
    expect(r.descargadas).toBe(2);
  });

  it("no vuelve a bajar fotos que no cambiaron, baja las cambiadas y borra las que ya no se usan", async () => {
    const dir = tmp("dv-fotos-");
    const primera = fetchFalso({ [descarga]: { tipo: "image/jpeg" }, [otra]: { tipo: "image/webp" } });
    await descargarFotos(catalogo([drive], [otra]), dir, primera.f);

    const nueva = "https://i.ibb.co/xyz/nueva.png";
    const segunda = fetchFalso({ [nueva]: { tipo: "image/png" } });
    const r = await descargarFotos(catalogo([drive, nueva]), dir, segunda.f);
    expect(r.errores).toEqual([]);
    expect(segunda.pedidas).toEqual([nueva]); // d1-1 ya estaba
    expect(r.descargadas).toBe(1);
    expect(readdirSync(dir).sort()).toEqual([".fuentes.json", "d1-1.jpg", "d1-2.png"]); // d2-1.webp se borró
  });

  it("si Drive devuelve una página (archivo privado) informa el producto y no publica", async () => {
    const dir = tmp("dv-fotos-");
    const { f } = fetchFalso({ [descarga]: { tipo: "text/html" } });
    const r = await descargarFotos(catalogo([drive]), dir, f);
    expect(r.catalog).toBeNull();
    expect(r.errores).toEqual([
      'Productos "d1", fotos: no se pudo descargar la foto 1 (vino text/html, no una imagen). Revisá el link y que la foto esté compartida como "Cualquier persona con el enlace".',
    ]);
  });

  it("informa errores HTTP", async () => {
    const { f } = fetchFalso({ [otra]: { tipo: "text/plain", status: 404 } });
    const r = await descargarFotos(catalogo([otra]), tmp("dv-fotos-"), f);
    expect(r.errores[0]).toContain("no se pudo descargar la foto 1 (HTTP 404)");
  });

  it("puede guardar el registro de fuentes fuera de la carpeta publicada", async () => {
    const dir = tmp("dv-fotos-");
    const manifiesto = join(tmp("dv-datos-"), "fotos-fuentes.json");
    const { f } = fetchFalso({ [otra]: { tipo: "image/webp" } });
    await descargarFotos(catalogo([otra]), dir, f, manifiesto);
    expect(readdirSync(dir)).toEqual(["d1-1.webp"]); // nada interno queda publicado
    expect(JSON.parse(readFileSync(manifiesto, "utf8"))).toEqual({ "d1-1.webp": otra });
    // Con el registro, la segunda corrida no vuelve a bajar.
    const segunda = fetchFalso({});
    await descargarFotos(catalogo([otra]), dir, segunda.f, manifiesto);
    expect(segunda.pedidas).toEqual([]);
  });

  it("nunca borra archivos que no descargó él", async () => {
    const dir = tmp("dv-fotos-");
    writeFileSync(join(dir, "mio.txt"), "no tocar");
    await descargarFotos(catalogo([]), dir, fetchFalso({}).f);
    expect(existsSync(join(dir, "mio.txt"))).toBe(true);
  });
});

describe("cli con fotos", () => {
  let server: Server;
  let base = "";
  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === "/ok.png") res.writeHead(200, { "content-type": "image/png" }).end(PNG);
      else res.writeHead(200, { "content-type": "text/html" }).end("<html>privado</html>");
    });
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterAll(() => server.close());

  const run = async (foto: string) => {
    const dir = tmp("dv-sheet-");
    cpSync(SHEET_DIR, dir, { recursive: true });
    const csv = readFileSync(join(dir, "Productos.csv"), "utf8").replace("30 × 8 × 4 cm,,1,SI", `30 × 8 × 4 cm,${foto},1,SI`);
    writeFileSync(join(dir, "Productos.csv"), csv);
    const out = join(tmp("dv-out-"), "catalog.json");
    const fotos = tmp("dv-fotos-");
    try {
      const r = await promisify(execFile)(process.execPath, ["--import", "tsx", CLI, "--dir", dir, "--out", out, "--fotos", fotos], { encoding: "utf8" });
      return { code: 0, stdout: r.stdout, stderr: r.stderr, out, fotos };
    } catch (e: any) {
      return { code: e.code as number, stdout: String(e.stdout), stderr: String(e.stderr), out, fotos };
    }
  };

  it("publica con la foto descargada dentro del sitio", async () => {
    const r = await run(`${base}/ok.png`);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("Fotos: 1 descargada(s)");
    const c = JSON.parse(readFileSync(r.out, "utf8"));
    expect(c.productos.find((p: any) => p.id === "d1").fotos).toEqual(["/fotos/d1-1.png"]);
    expect(existsSync(join(r.fotos, "d1-1.png"))).toBe(true);
  });

  it("con una foto rota sale con 1 y no publica", async () => {
    const r = await run(`${base}/privada.jpg`);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('Productos "d1", fotos: no se pudo descargar la foto 1');
    expect(r.stderr).toContain("No se publicó nada.");
    expect(existsSync(r.out)).toBe(false);
  });
});
