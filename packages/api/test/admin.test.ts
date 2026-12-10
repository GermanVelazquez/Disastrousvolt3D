import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leerCatalogo, todas } from "@dv/db";
import { manejarAdmin, type EntornoAdmin } from "../src/index";
import { dbConDatos, JPG, PNG, r2Falso, WEBP } from "./helpers";

let db: ReturnType<typeof dbConDatos>;
let r2: ReturnType<typeof r2Falso>;
let hook: ReturnType<typeof vi.fn>;
let env: EntornoAdmin;

beforeEach(() => {
  db = dbConDatos();
  r2 = r2Falso();
  env = { DB: db, FOTOS: r2 };
  hook = vi.fn();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  db.close();
  vi.restoreAllMocks();
});

async function llamar(metodo: string, ruta: string, cuerpo?: unknown, extra: { headers?: Record<string, string>; bytes?: Uint8Array; e?: Partial<EntornoAdmin>; fetch?: typeof fetch } = {}) {
  const headers: Record<string, string> = { ...extra.headers };
  let body: BodyInit | undefined;
  if (extra.bytes) body = extra.bytes as unknown as BodyInit;
  else if (cuerpo !== undefined) {
    body = typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo);
    headers["Content-Type"] ??= "application/json";
  }
  const res = await manejarAdmin(new Request(`http://127.0.0.1:8788/api/admin/${ruta}`, { method: metodo, headers, body }), {
    env: { ...env, ...extra.e },
    usuario: "ana",
    fetch: extra.fetch ?? (hook as unknown as typeof fetch),
  });
  const texto = await res.text();
  return { status: res.status, headers: res.headers, json: texto ? JSON.parse(texto) : undefined, texto };
}

const producto = (o: object = {}) => ({
  id: "nuevo", categorias: ["hogar"], titulo: "Nuevo", descripcionCorta: "", descripcion: "", precio: 1500, precioAnterior: null,
  material: "PLA", colores: ["azul", "rojo"], personalizable: false, retiroInmediato: false, destacado: false,
  dimensiones: "", pesoKg: null, paqueteCm: null, fotos: [], orden: 5, activo: true, ...o,
});

describe("generales", () => {
  it("GET /yo devuelve el usuario; las respuestas son JSON no cacheables", async () => {
    const r = await llamar("GET", "yo");
    expect(r).toMatchObject({ status: 200, json: { usuario: "ana" } });
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("content-type")).toContain("application/json");
  });
  it("ruta inexistente → 404, método no permitido → 405 con Allow", async () => {
    expect(await llamar("GET", "nada")).toMatchObject({ status: 404, json: { error: expect.any(String) } });
    expect(await llamar("GET", "productos/a/b")).toMatchObject({ status: 404 });
    const r = await llamar("POST", "productos");
    expect(r.status).toBe(405);
    expect(r.headers.get("allow")).toContain("GET");
    expect((await llamar("DELETE", "yo")).status).toBe(405);
  });
  it("un error interno responde 500 genérico sin filtrar SQL ni stack", async () => {
    const roto = { prepare: () => { throw new Error("SQLITE_ERROR: no such table secreta at /src/db.ts:12"); }, batch: async () => [] };
    const r = await llamar("GET", "productos", undefined, { e: { DB: roto as never } });
    expect(r.status).toBe(500);
    expect(r.json).toEqual({ error: "Error interno" });
    expect(r.texto).not.toMatch(/SQLITE|secreta|\.ts|at /);
  });
  it("JSON inválido → 400; cuerpo demasiado grande → 413 y no se guarda", async () => {
    expect(await llamar("PUT", "productos/nuevo", "{no es json")).toMatchObject({ status: 400, json: { error: expect.any(String) } });
    const grande = producto({ descripcion: "x".repeat(300_000) });
    expect((await llamar("PUT", "productos/nuevo", grande)).status).toBe(413);
    expect((await llamar("GET", "productos/nuevo")).status).toBe(404);
  });
});

describe("productos", () => {
  it("GET lista con pausados y GET :id; 404 si no existe", async () => {
    const l = await llamar("GET", "productos");
    expect(l.status).toBe(200);
    expect(l.json.map((p: { id: string }) => p.id).sort()).toEqual(["p1", "p2", "p3", "p4"]);
    const p = await llamar("GET", "productos/p1");
    expect(p.json).toMatchObject({ id: "p1", colores: ["rojo", "azul", "verde"], fotosUrl: ["/fotos/productos/p1/a.webp", "/fotos/productos/p1/b.webp"] });
    expect(await llamar("GET", "productos/zzz")).toMatchObject({ status: 404, json: { error: expect.any(String) } });
  });

  it("PUT crea y reemplaza", async () => {
    const c = await llamar("PUT", "productos/nuevo", producto());
    expect(c.status).toBe(200);
    expect(c.json).toMatchObject({ id: "nuevo", titulo: "Nuevo", colores: ["azul", "rojo"] });
    const e = await llamar("PUT", "productos/nuevo", producto({ titulo: "Editado" }));
    expect(e.json.titulo).toBe("Editado");
    expect((await llamar("GET", "productos")).json.filter((p: { id: string }) => p.id === "nuevo")).toHaveLength(1);
  });

  it("PUT valida: esquema (400 con detalles), id distinto (400), color/categoría inexistente (400); no guarda", async () => {
    const r1 = await llamar("PUT", "productos/nuevo", producto({ precio: -5, colores: [] }));
    expect(r1.status).toBe(400);
    expect(r1.json.error).toBeTruthy();
    expect(r1.json.detalles.join(" ")).toMatch(/precio/);
    expect((await llamar("PUT", "productos/otro", producto())).status).toBe(400);
    expect((await llamar("PUT", "productos/nuevo", producto({ colores: ["fucsia"] }))).status).toBe(400);
    expect((await llamar("PUT", "productos/nuevo", producto({ categorias: ["hogar", "nada"] }))).status).toBe(400);
    expect((await llamar("PUT", "productos/Mal Id", producto({ id: "Mal Id" }))).status).toBe(400);
    expect((await llamar("GET", "productos/nuevo")).status).toBe(404);
  });

  it("PATCH pausa y activa; el catálogo público lo refleja", async () => {
    const pausado = await llamar("PATCH", "productos/p1", { activo: false });
    expect(pausado).toMatchObject({ status: 200, json: { id: "p1", activo: false } });
    expect((await leerCatalogo(db)).productos.map((p) => p.id)).not.toContain("p1");
    expect((await llamar("PATCH", "productos/p1", { activo: true })).json.activo).toBe(true);
    expect((await leerCatalogo(db)).productos.map((p) => p.id)).toContain("p1");
  });

  it("PATCH valida el cuerpo y el id", async () => {
    expect((await llamar("PATCH", "productos/p1", { activo: "no" })).status).toBe(400);
    expect((await llamar("PATCH", "productos/p1", {})).status).toBe(400);
    expect((await llamar("PATCH", "productos/zzz", { activo: false })).status).toBe(404);
  });

  it("DELETE → 204, borra todas las claves de R2 de ese producto y solo esas", async () => {
    for (const k of ["productos/p1/a.webp", "productos/p1/b.webp", "productos/p1/c.webp", "productos/p1-2/x.webp", "productos/p4/y.webp"]) r2.objetos.set(k, { bytes: WEBP });
    const r = await llamar("DELETE", "productos/p1");
    expect(r.status).toBe(204);
    expect(r.texto).toBe("");
    expect([...r2.objetos.keys()].sort()).toEqual(["productos/p1-2/x.webp", "productos/p4/y.webp"]);
    expect((await llamar("GET", "productos/p1")).status).toBe(404);
    expect((await llamar("DELETE", "productos/p1")).status).toBe(404);
  });

  it("DELETE de un producto inexistente no toca R2", async () => {
    r2.objetos.set("productos/zzz/a.webp", { bytes: WEBP });
    await llamar("DELETE", "productos/zzz");
    expect(r2.objetos.size).toBe(1);
  });

  it("PUT borra de R2 las claves que ya no figuran (con paginación) y deja las listadas y las de otros", async () => {
    for (const k of ["productos/p1/a.webp", "productos/p1/b.webp", "productos/p1/c.webp", "productos/p1/d.webp", "productos/p1/e.png", "productos/p1-2/z.webp", "productos/p4/y.webp"]) r2.objetos.set(k, { bytes: WEBP });
    const r = await llamar("PUT", "productos/p1", producto({ id: "p1", fotos: ["productos/p1/b.webp", "https://x.com/f.jpg", "productos/p1/e.png"] }));
    expect(r.status).toBe(200);
    expect(r.json.fotos).toEqual(["productos/p1/b.webp", "https://x.com/f.jpg", "productos/p1/e.png"]);
    expect([...r2.objetos.keys()].sort()).toEqual(["productos/p1-2/z.webp", "productos/p1/b.webp", "productos/p1/e.png", "productos/p4/y.webp"]);
  });

  it("un PUT inválido no borra nada de R2", async () => {
    r2.objetos.set("productos/p1/a.webp", { bytes: WEBP });
    await llamar("PUT", "productos/p1", producto({ id: "p1", precio: -1 }));
    await llamar("PUT", "productos/p1", producto({ id: "p1", colores: ["fucsia"] }));
    expect(r2.objetos.size).toBe(1);
  });

  it("si R2 falla al limpiar, el producto igual queda guardado", async () => {
    r2.objetos.set("productos/p1/a.webp", { bytes: WEBP });
    r2.fallar = true;
    const r = await llamar("PUT", "productos/p1", producto({ id: "p1", titulo: "Guardado" }));
    expect(r).toMatchObject({ status: 200, json: { titulo: "Guardado" } });
  });

  it("PUT guarda varias categorías; GET las devuelve y el catálogo publica el producto en cada una", async () => {
    const r = await llamar("PUT", "productos/nuevo", producto({ categorias: ["jugueteria", "hogar"] }));
    expect(r).toMatchObject({ status: 200, json: { categorias: ["jugueteria", "hogar"] } });
    expect((await llamar("GET", "productos/nuevo")).json.categorias).toEqual(["jugueteria", "hogar"]);
    const c = (await leerCatalogo(db)).productos.find((p) => p.id === "nuevo")!;
    expect([c.categoria, c.categorias]).toEqual(["jugueteria", ["jugueteria", "hogar"]]);
  });

  it("PUT sin categorías o con el campo viejo `categoria` → 400 y no guarda", async () => {
    expect((await llamar("PUT", "productos/nuevo", producto({ categorias: [] }))).status).toBe(400);
    const { categorias: _c, ...sin } = producto();
    expect((await llamar("PUT", "productos/nuevo", { ...sin, categoria: "hogar" })).status).toBe(400);
    expect((await llamar("GET", "productos/nuevo")).status).toBe(404);
  });

  it("reemplazar una foto en el mismo lugar (misma posición, otra clave) borra el objeto viejo de R2", async () => {
    for (const k of ["productos/p1/a.webp", "productos/p1/b.webp"]) r2.objetos.set(k, { bytes: WEBP });
    const nueva = (await llamar("POST", "fotos?producto=p1", undefined, { headers: { "Content-Type": "image/png" }, bytes: PNG })).json.clave as string;
    const r = await llamar("PUT", "productos/p1", producto({ id: "p1", categorias: ["jugueteria"], fotos: ["productos/p1/a.webp", nueva] }));
    expect(r.json.fotos).toEqual(["productos/p1/a.webp", nueva]);
    expect(r.json.fotosUrl).toEqual(["/fotos/productos/p1/a.webp", `/fotos/${nueva}`]);
    expect([...r2.objetos.keys()].sort()).toEqual(["productos/p1/a.webp", nueva].sort());
    expect(r2.objetos.has("productos/p1/b.webp")).toBe(false);
  });

  it("PUT rechaza fotos de R2 de otro producto", async () => {
    const r = await llamar("PUT", "productos/nuevo", producto({ fotos: ["productos/p1/a.webp"] }));
    expect(r.status).toBe(400);
  });
});

describe("categorías, colores, entregas", () => {
  const cat = { id: "nueva", nombre: "Nueva", descripcion: "", colorFondo: "#111111", colorAcento: "#222222", orden: 9, activa: true };
  it("categorías: lista, PUT, validación, id distinto, DELETE 204 / 409 / 404", async () => {
    const l = await llamar("GET", "categorias");
    expect(l.json.find((c: { id: string }) => c.id === "jugueteria").productos).toBe(2);
    expect(await llamar("PUT", "categorias/nueva", cat)).toMatchObject({ status: 200, json: { ...cat, productos: 0 } });
    expect((await llamar("PUT", "categorias/nueva", { ...cat, colorFondo: "rojo" })).status).toBe(400);
    expect((await llamar("PUT", "categorias/otra", cat)).status).toBe(400);
    expect((await llamar("DELETE", "categorias/jugueteria")).status).toBe(409);
    expect((await llamar("DELETE", "categorias/jugueteria")).json.error).toEqual(expect.any(String));
    expect((await llamar("DELETE", "categorias/nueva")).status).toBe(204);
    expect((await llamar("DELETE", "categorias/nueva")).status).toBe(404);
  });
  it("colores: lista, PUT, DELETE 409 en uso / 204", async () => {
    expect((await llamar("GET", "colores")).json.find((c: { id: string }) => c.id === "rojo").productos).toBe(3);
    expect((await llamar("PUT", "colores/negro", { id: "negro", nombre: "Negro", hex: "#000000" })).json).toMatchObject({ id: "negro", productos: 0 });
    expect((await llamar("PUT", "colores/negro", { id: "negro", nombre: "Negro", hex: "negro" })).status).toBe(400);
    expect((await llamar("DELETE", "colores/rojo")).status).toBe(409);
    expect((await llamar("DELETE", "colores/negro")).status).toBe(204);
  });
  it("entregas: lista (incluye inactivas), PUT, DELETE", async () => {
    const e = { id: "moto", nombre: "Moto", descripcion: "", costoTexto: "$1", gratis: false, pideDireccion: true, cotizador: null, orden: 4, activa: true };
    expect((await llamar("GET", "entregas")).json.map((x: { id: string }) => x.id)).toContain("viejo");
    expect((await llamar("PUT", "entregas/moto", e)).json).toEqual(e);
    expect((await llamar("PUT", "entregas/moto", { ...e, cotizador: "fedex" })).status).toBe(400);
    expect((await llamar("DELETE", "entregas/moto")).status).toBe(204);
    expect((await llamar("DELETE", "entregas/moto")).status).toBe(404);
    await llamar("DELETE", "entregas/viejo");
    await llamar("DELETE", "entregas/correo");
    expect((await llamar("DELETE", "entregas/retiro")).status).toBe(409);
  });
});

describe("banners y config", () => {
  const b = { imagen: null as string | null, etiqueta: "", titulo: "Nuevo", texto: "", boton: "Ver", categoria: "hogar" as string | null, colorFondo: "#000000", colorTexto: "#FFFFFF", orden: 3, activo: true, focoMovil: 50 };
  const KEY1 = "banners/11111111-1111-1111-1111-111111111111.webp";
  const KEY2 = "banners/22222222-2222-2222-2222-222222222222.png";
  it("banners con foto: crea, devuelve imagenUrl, sin categoría ni título; el catálogo la publica", async () => {
    const c = await llamar("POST", "banners", { ...b, imagen: KEY1, titulo: "", boton: "", categoria: null });
    expect(c).toMatchObject({ status: 200, json: { imagen: KEY1, imagenUrl: `/fotos/${KEY1}`, categoria: null } });
    const pub = (await leerCatalogo(db)).banners.find((x) => x.imagen);
    expect(pub).toMatchObject({ imagen: `/fotos/${KEY1}`, categoria: null, titulo: "" });
  });
  it("banners: valida foto o título, botón con categoría y claves solo bajo banners/ (400, no guarda)", async () => {
    expect((await llamar("POST", "banners", { ...b, titulo: "", imagen: null })).status).toBe(400);
    expect((await llamar("POST", "banners", { ...b, categoria: null })).status).toBe(400);
    expect((await llamar("POST", "banners", { ...b, imagen: "productos/p1/a.webp" })).status).toBe(400);
    expect((await llamar("POST", "banners", { ...b, imagen: "banners/../x.png" })).status).toBe(400);
    expect((await llamar("POST", "banners", { ...b, imagen: "https://x.test/a.jpg" })).status).toBe(400);
    expect((await llamar("GET", "banners")).json).toHaveLength(2);
  });
  it("cambiar la imagen de un banner borra la anterior de R2; mantenerla o quitar a otra no toca las demás", async () => {
    r2.objetos.set(KEY1, { bytes: WEBP });
    r2.objetos.set(KEY2, { bytes: PNG });
    r2.objetos.set("banners/otro.webp", { bytes: WEBP });
    const { id } = (await llamar("POST", "banners", { ...b, imagen: KEY1 })).json;
    expect((await llamar("PUT", `banners/${id}`, { ...b, imagen: KEY1, titulo: "Mismo" })).status).toBe(200);
    expect(r2.objetos.has(KEY1)).toBe(true);
    const r = await llamar("PUT", `banners/${id}`, { ...b, imagen: KEY2 });
    expect(r.json.imagenUrl).toBe(`/fotos/${KEY2}`);
    expect([...r2.objetos.keys()].sort()).toEqual([KEY2, "banners/otro.webp"]);
    // Quitar la foto (queda con título) también la borra.
    expect((await llamar("PUT", `banners/${id}`, { ...b, imagen: null })).json.imagenUrl).toBeNull();
    expect([...r2.objetos.keys()]).toEqual(["banners/otro.webp"]);
  });
  it("un PUT inválido o de un banner inexistente no borra nada de R2", async () => {
    r2.objetos.set(KEY1, { bytes: WEBP });
    const { id } = (await llamar("POST", "banners", { ...b, imagen: KEY1 })).json;
    expect((await llamar("PUT", `banners/${id}`, { ...b, imagen: KEY2, colorFondo: "x" })).status).toBe(400);
    expect((await llamar("PUT", `banners/${id}`, { ...b, imagen: KEY2, categoria: "nada" })).status).toBe(400);
    expect((await llamar("PUT", "banners/9999", { ...b, imagen: KEY2 })).status).toBe(404);
    expect(r2.objetos.has(KEY1)).toBe(true);
  });
  it("borrar un banner borra su imagen de R2 (y si R2 falla el banner igual se borra)", async () => {
    r2.objetos.set(KEY1, { bytes: WEBP });
    r2.objetos.set(KEY2, { bytes: WEBP });
    const a = (await llamar("POST", "banners", { ...b, imagen: KEY1 })).json.id;
    const c = (await llamar("POST", "banners", { ...b, imagen: KEY2 })).json.id;
    expect((await llamar("DELETE", `banners/${a}`)).status).toBe(204);
    expect([...r2.objetos.keys()]).toEqual([KEY2]);
    r2.fallar = true;
    expect((await llamar("DELETE", `banners/${c}`)).status).toBe(204);
    expect((await llamar("GET", "banners")).json).toHaveLength(2);
    expect((await llamar("DELETE", `banners/${c}`)).status).toBe(404);
  });
  it("banners: focoMovil se guarda y se publica; valida entero de 0 a 100 (400, no guarda) (S17)", async () => {
    const c = await llamar("POST", "banners", { ...b, focoMovil: 25 });
    expect(c).toMatchObject({ status: 200, json: { focoMovil: 25 } });
    expect((await llamar("PUT", `banners/${c.json.id}`, { ...b, focoMovil: 0 })).json.focoMovil).toBe(0);
    expect((await llamar("PUT", `banners/${c.json.id}`, { ...b, focoMovil: 100 })).json.focoMovil).toBe(100);
    for (const malo of [101, -1, 50.5, "50", null]) {
      expect((await llamar("POST", "banners", { ...b, focoMovil: malo })).status).toBe(400);
      expect((await llamar("PUT", `banners/${c.json.id}`, { ...b, focoMovil: malo })).status).toBe(400);
    }
    const { focoMovil: _f, ...sin } = b;
    expect((await llamar("POST", "banners", sin)).status).toBe(400);
    expect((await llamar("GET", "banners")).json.find((x: { id: number }) => x.id === c.json.id).focoMovil).toBe(100);
    expect((await llamar("GET", "banners")).json).toHaveLength(3);
    expect((await leerCatalogo(db)).banners.map((x) => x.focoMovil)).toContain(100);
  });
  it("banners: lista, POST, PUT, DELETE", async () => {
    expect((await llamar("GET", "banners")).json).toHaveLength(2);
    const c = await llamar("POST", "banners", b);
    expect(c).toMatchObject({ status: 200, json: { ...b, imagenUrl: null, id: expect.any(Number) } });
    const id = c.json.id;
    expect((await llamar("PUT", `banners/${id}`, { ...b, titulo: "Otro" })).json.titulo).toBe("Otro");
    expect((await llamar("PUT", "banners/9999", b)).status).toBe(404);
    expect((await llamar("PUT", "banners/abc", b)).status).toBe(400);
    expect((await llamar("POST", "banners", { ...b, colorFondo: "x" })).status).toBe(400);
    expect((await llamar("POST", "banners", { ...b, categoria: "nada" })).status).toBe(400);
    expect((await llamar("DELETE", `banners/${id}`)).status).toBe(204);
    expect((await llamar("DELETE", `banners/${id}`)).status).toBe(404);
    expect((await llamar("GET", "banners")).json).toHaveLength(2);
  });
  it("config: GET, PUT válido y PUT inválido (400, no cambia nada)", async () => {
    const c = (await llamar("GET", "config")).json;
    expect(c.nombre_tienda).toBe("Tienda");
    expect((await llamar("PUT", "config", { ...c, nombre_tienda: "Otra" })).json.nombre_tienda).toBe("Otra");
    const mal = await llamar("PUT", "config", { ...c, nombre_tienda: "Rota", whatsapp_numero: "abc" });
    expect(mal.status).toBe(400);
    expect((await llamar("GET", "config")).json.nombre_tienda).toBe("Otra");
    expect((await llamar("PUT", "config", { nombre_tienda: "x" })).status).toBe(400);
  });
});

describe("fotos", () => {
  const subir = (tipo: string, bytes: Uint8Array, q = "?producto=p1") => llamar("POST", `fotos${q}`, undefined, { headers: { "Content-Type": tipo }, bytes });
  it.each([["image/webp", WEBP, "webp"], ["image/jpeg", JPG, "jpg"], ["image/png", PNG, "png"]] as const)("sube %s a productos/<id>/<uuid>.%s", async (tipo, bytes, ext) => {
    const r = await subir(tipo, bytes);
    expect(r.status).toBe(200);
    expect(r.json.clave).toMatch(new RegExp(`^productos/p1/[0-9a-f-]{36}\\.${ext}$`));
    expect(r.json.url).toBe(`/fotos/${r.json.clave}`);
    expect(r2.objetos.get(r.json.clave)).toMatchObject({ tipo });
    expect([...r2.objetos.get(r.json.clave)!.bytes]).toEqual([...bytes]);
  });
  it("acepta Content-Type con parámetros y sube para un producto que todavía no existe", async () => {
    const r = await subir("image/webp; charset=binary", WEBP, "?producto=aun-no-existe");
    expect(r.json.clave).toMatch(/^productos\/aun-no-existe\//);
  });
  it("la foto subida se puede asociar al guardar el producto", async () => {
    const f = (await subir("image/webp", WEBP, "?producto=nuevo")).json;
    const r = await llamar("PUT", "productos/nuevo", producto({ fotos: [f.clave] }));
    expect(r.json.fotosUrl).toEqual([f.url]);
  });
  it("rechaza tipos no permitidos (gif, svg, html, sin tipo) sin guardar", async () => {
    for (const t of ["image/gif", "image/svg+xml", "text/html", "application/octet-stream", ""]) {
      const r = await subir(t, WEBP);
      expect(r.status, t).toBe(400);
    }
    expect(r2.objetos.size).toBe(0);
  });
  it("rechaza si los bytes no son del tipo declarado", async () => {
    expect((await subir("image/png", new TextEncoder().encode("<script>alert(1)</script>"))).status).toBe(400);
    expect((await subir("image/webp", PNG)).status).toBe(400);
    expect(r2.objetos.size).toBe(0);
  });
  it("rechaza vacío y más de 5 MB (413)", async () => {
    expect((await subir("image/png", new Uint8Array(0))).status).toBe(400);
    const justo = new Uint8Array(5 * 1024 * 1024);
    justo.set(PNG);
    expect((await subir("image/png", justo)).status).toBe(200);
    const grande = new Uint8Array(5 * 1024 * 1024 + 1);
    grande.set(PNG);
    expect((await subir("image/png", grande)).status).toBe(413);
    expect(r2.objetos.size).toBe(1);
  });
  it.each([["image/webp", WEBP, "webp"], ["image/jpeg", JPG, "jpg"], ["image/png", PNG, "png"]] as const)("?banner=1 sube %s a banners/<uuid>.%s", async (tipo, bytes, ext) => {
    const r = await subir(tipo, bytes, "?banner=1");
    expect(r.status).toBe(200);
    expect(r.json.clave).toMatch(new RegExp(`^banners/[0-9a-f-]{36}\\.${ext}$`));
    expect(r.json.url).toBe(`/fotos/${r.json.clave}`);
    expect(r2.objetos.get(r.json.clave)).toMatchObject({ tipo });
    expect([...r2.objetos.get(r.json.clave)!.bytes]).toEqual([...bytes]);
  });
  it("la foto de banner subida se asocia al guardar el banner", async () => {
    const f = (await subir("image/webp", WEBP, "?banner=1")).json;
    const r = await llamar("POST", "banners", { imagen: f.clave, etiqueta: "", titulo: "", texto: "", boton: "", categoria: null, colorFondo: "#000000", colorTexto: "#FFFFFF", orden: 1, activo: true, focoMovil: 50 });
    expect(r).toMatchObject({ status: 200, json: { imagenUrl: f.url } });
  });
  it("?banner= aplica las mismas validaciones (tipo, bytes, vacío, tamaño)", async () => {
    expect((await subir("image/gif", WEBP, "?banner=1")).status).toBe(400);
    expect((await subir("image/png", new TextEncoder().encode("<script>"), "?banner=1")).status).toBe(400);
    expect((await subir("image/png", new Uint8Array(0), "?banner=1")).status).toBe(400);
    const grande = new Uint8Array(5 * 1024 * 1024 + 1);
    grande.set(PNG);
    expect((await subir("image/png", grande, "?banner=1")).status).toBe(413);
    expect(r2.objetos.size).toBe(0);
  });
  it("exige exactamente uno de ?producto= o ?banner=1", async () => {
    expect((await subir("image/png", PNG, "?producto=p1&banner=1")).status).toBe(400);
    expect((await subir("image/png", PNG, "?banner=0")).status).toBe(400);
    expect((await subir("image/png", PNG, "?banner=")).status).toBe(400);
    expect((await subir("image/png", PNG, "?banner=si")).status).toBe(400);
    expect(r2.objetos.size).toBe(0);
  });
  it("exige ?producto= válido", async () => {
    expect((await subir("image/png", PNG, "")).status).toBe(400);
    expect((await subir("image/png", PNG, "?producto=../x")).status).toBe(400);
    expect((await subir("image/png", PNG, "?producto=A B")).status).toBe(400);
    expect(r2.objetos.size).toBe(0);
  });
  it("solo POST", async () => {
    expect((await llamar("GET", "fotos?producto=p1")).status).toBe(405);
  });
});

describe("pedidos", () => {
  const nuevo = (o: object = {}) => ({
    nombre: "Ana", entregaId: "retiro", localidad: "", cp: "", consultas: [], consulta: "", sitio: "", envio: null,
    items: [{ productoId: "p4", colorId: "azul", texto: "", cantidad: 1 }], ...o,
  });
  async function crear(nombre: string) {
    const { crearPedido } = await import("@dv/db");
    return crearPedido(db, nuevo({ nombre }) as never);
  }
  it("lista más nuevos primero, filtra por estado y q, valida estado", async () => {
    await crear("Ana");
    await crear("Beto");
    expect((await llamar("GET", "pedidos")).json.map((p: { numero: number }) => p.numero)).toEqual([2, 1]);
    await llamar("PATCH", "pedidos/1", { estado: "pagado" });
    expect((await llamar("GET", "pedidos?estado=pagado")).json.map((p: { numero: number }) => p.numero)).toEqual([1]);
    expect((await llamar("GET", "pedidos?q=beto")).json.map((p: { numero: number }) => p.numero)).toEqual([2]);
    expect((await llamar("GET", "pedidos?estado=inventado")).status).toBe(400);
  });
  it("PATCH cambia estado/nota; valida cuerpo y existencia", async () => {
    await crear("Ana");
    const r = await llamar("PATCH", "pedidos/1", { estado: "en-impresion", notaInterna: "ya" });
    expect(r.json).toMatchObject({ numero: 1, estado: "en-impresion", notaInterna: "ya" });
    expect((await llamar("PATCH", "pedidos/1", {})).status).toBe(400);
    expect((await llamar("PATCH", "pedidos/1", { estado: "volando" })).status).toBe(400);
    expect((await llamar("PATCH", "pedidos/99", { estado: "pagado" })).status).toBe(404);
    expect((await llamar("PATCH", "pedidos/abc", { estado: "pagado" })).status).toBe(400);
    expect(((await todas(db, "SELECT estado FROM pedidos")) as { estado: string }[])[0]!.estado).toBe("en-impresion");
  });
});

describe("publicar", () => {
  it("con DEPLOY_HOOK_URL hace POST al hook y responde 'publicando'", async () => {
    hook.mockResolvedValue(new Response("{}", { status: 200 }));
    const r = await llamar("POST", "publicar", undefined, { e: { DEPLOY_HOOK_URL: "https://api.cloudflare.com/hook/abc" } });
    expect(r).toMatchObject({ status: 200, json: { estado: "publicando", mensaje: expect.any(String) } });
    expect(hook).toHaveBeenCalledTimes(1);
    expect(hook.mock.calls[0]![0]).toBe("https://api.cloudflare.com/hook/abc");
    expect(hook.mock.calls[0]![1]).toMatchObject({ method: "POST" });
  });
  it("sin hook responde 'local' con el mensaje de pnpm build y no llama a nadie", async () => {
    const r = await llamar("POST", "publicar");
    expect(r.json).toEqual({ estado: "local", mensaje: "En local: corré pnpm build para ver los cambios en la tienda." });
    expect(hook).not.toHaveBeenCalled();
  });
  it("hook vacío cuenta como sin configurar", async () => {
    expect((await llamar("POST", "publicar", undefined, { e: { DEPLOY_HOOK_URL: "" } })).json.estado).toBe("local");
  });
  it("si el hook falla (HTTP 500 o excepción) → 502 ErrorApi sin filtrar la URL", async () => {
    hook.mockResolvedValueOnce(new Response("boom", { status: 500 }));
    const a = await llamar("POST", "publicar", undefined, { e: { DEPLOY_HOOK_URL: "https://hook.example/secreto123" } });
    expect(a.status).toBe(502);
    expect(a.json.error).toEqual(expect.any(String));
    expect(a.texto).not.toContain("secreto123");
    hook.mockRejectedValueOnce(new Error("conexión https://hook.example/secreto123"));
    const b = await llamar("POST", "publicar", undefined, { e: { DEPLOY_HOOK_URL: "https://hook.example/secreto123" } });
    expect(b.status).toBe(502);
    expect(b.texto).not.toContain("secreto123");
  });
  it("solo POST", async () => {
    expect((await llamar("GET", "publicar")).status).toBe(405);
  });

  describe("borra de R2 las fotos subidas que nunca se guardaron", () => {
    const HACE_2_DIAS = new Date(Date.now() - 48 * 3600_000);
    const poner = (clave: string, subido: Date | undefined) => r2.objetos.set(clave, { bytes: PNG, subido });
    beforeEach(async () => {
      db.exec("UPDATE banners SET imagen = 'banners/usado.webp' WHERE titulo = 'B1'");
      poner("productos/p1/a.webp", HACE_2_DIAS);
      poner("productos/p1/b.webp", HACE_2_DIAS);
      poner("productos/p1/viejo-sin-guardar.webp", HACE_2_DIAS);
      poner("productos/borrado/huerfana.webp", HACE_2_DIAS);
      poner("productos/p1/recien-subida.webp", new Date());
      poner("banners/usado.webp", HACE_2_DIAS);
      poner("banners/viejo-sin-guardar.webp", HACE_2_DIAS);
      poner("banners/recien-subido.webp", new Date());
      poner("banners/sin-fecha.webp", undefined);
      poner("otra-carpeta/x.webp", HACE_2_DIAS);
    });
    it("conserva las usadas, las de menos de 24 h y las de otras carpetas; borra el resto", async () => {
      hook.mockResolvedValue(new Response("{}", { status: 200 }));
      const r = await llamar("POST", "publicar", undefined, { e: { DEPLOY_HOOK_URL: "https://hook.example/x" } });
      expect(r.json.estado).toBe("publicando");
      expect([...r2.objetos.keys()].sort()).toEqual([
        "banners/recien-subido.webp", "banners/sin-fecha.webp", "banners/usado.webp", "otra-carpeta/x.webp",
        "productos/p1/a.webp", "productos/p1/b.webp", "productos/p1/recien-subida.webp",
      ]);
    });
    it("también en local (sin hook)", async () => {
      await llamar("POST", "publicar");
      expect(r2.objetos.has("banners/viejo-sin-guardar.webp")).toBe(false);
      expect(r2.objetos.has("banners/usado.webp")).toBe(true);
    });
    it("si la base falla, no borra nada y publica igual", async () => {
      hook.mockResolvedValue(new Response("{}", { status: 200 }));
      const antes = [...r2.objetos.keys()].sort();
      db.exec("DROP TABLE producto_fotos");
      const r = await llamar("POST", "publicar", undefined, { e: { DEPLOY_HOOK_URL: "https://hook.example/x" } });
      expect(r).toMatchObject({ status: 200, json: { estado: "publicando" } });
      expect([...r2.objetos.keys()].sort()).toEqual(antes);
    });
    it("si R2 falla, publica igual y la base no cambia", async () => {
      hook.mockResolvedValue(new Response("{}", { status: 200 }));
      r2.fallar = true;
      const antes = await todas(db, "SELECT clave FROM producto_fotos UNION ALL SELECT imagen FROM banners");
      const r = await llamar("POST", "publicar", undefined, { e: { DEPLOY_HOOK_URL: "https://hook.example/x" } });
      expect(r).toMatchObject({ status: 200, json: { estado: "publicando" } });
      expect(await todas(db, "SELECT clave FROM producto_fotos UNION ALL SELECT imagen FROM banners")).toEqual(antes);
      expect(r2.objetos.has("banners/viejo-sin-guardar.webp")).toBe(true);
    });
  });
});
