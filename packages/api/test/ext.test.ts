import { createHmac } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { actualizarCuenta, guardarCuenta, todas } from "@dv/db";
import {
  crearToken, hashearClave, manejarAdmin, manejarExt, manejarLogin, protegerAdmin, verificarAcceso, type EntornoAdmin,
} from "../src/index";
import { dbMigrada } from "../../db/test/helpers";
import { JPG, PNG, r2Falso, WEBP } from "./helpers";

const CLAVE = "clave-de-prueba-123";
const MALA = "mala-clave-123456";
const SECRETO = "s".repeat(40);
const AHORA = Date.UTC(2025, 0, 10, 12, 0, 0);
const DIA = 86400_000;
let HASH: string;
let db: ReturnType<typeof dbMigrada>;
let r2: ReturnType<typeof r2Falso>;
let env: EntornoAdmin;

beforeAll(async () => {
  HASH = await hashearClave(CLAVE, { iteraciones: 1000 });
});
beforeEach(() => {
  db = dbMigrada();
  r2 = r2Falso();
  env = { DB: db, FOTOS: r2, ADMIN_USUARIO: "ana", ADMIN_CLAVE_HASH: HASH, SESION_SECRETO: SECRETO };
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  db.close();
  vi.restoreAllMocks();
});

const ERR_SESION = { error: "Sesión vencida: volvé a iniciar sesión en la extensión" };
const BASE = "https://tienda.example.com";
const EXISTE = "borrador/existe?link=https://a.com/x";

interface Opc {
  token?: string | null;
  headers?: Record<string, string>;
  body?: BodyInit;
  json?: unknown;
  ahora?: number;
  e?: Partial<EntornoAdmin>;
}

async function ext(metodo: string, ruta: string, o: Opc = {}) {
  const headers: Record<string, string> = { "CF-Connecting-IP": "9.9.9.9", ...o.headers };
  if (o.token) headers.Authorization = `Bearer ${o.token}`;
  let body = o.body;
  if (o.json !== undefined) {
    body = typeof o.json === "string" ? o.json : JSON.stringify(o.json);
    headers["Content-Type"] = "application/json";
  }
  const res = await manejarExt(new Request(`${BASE}/api/ext/${ruta}`, { method: metodo, headers, body }), { ...env, ...o.e }, o.ahora ?? AHORA);
  const texto = await res.text();
  return { status: res.status, headers: res.headers, json: texto ? JSON.parse(texto) : undefined };
}

async function token(ahora = AHORA) {
  const r = await ext("POST", "login", { json: { usuario: "ana", clave: CLAVE }, ahora });
  expect(r.status).toBe(200);
  return r.json.token as string;
}

type Campo = string | { bytes: Uint8Array; tipo: string };
function form(campos: Record<string, Campo>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.append(k, typeof v === "string" ? v : new File([v.bytes as BlobPart], "foto", { type: v.tipo }));
  return f;
}
const filas = async () => todas<{ id: number; link: string; link_clave: string; titulo: string; foto: string | null }>(db, "SELECT id, link, link_clave, titulo, foto FROM borrador ORDER BY id");
const estado = async () => ({ filas: await filas(), r2: [...r2.objetos.keys()].sort() });
const png = { bytes: PNG, tipo: "image/png" };

describe("POST /api/ext/login", () => {
  it("credenciales correctas → 200 {token, usuario, vence} (30 días), sin cookie", async () => {
    const r = await ext("POST", "login", { json: { usuario: "ana", clave: CLAVE } });
    expect(r.status).toBe(200);
    expect(Object.keys(r.json).sort()).toEqual(["token", "usuario", "vence"]);
    expect(r.json.usuario).toBe("ana");
    expect(typeof r.json.token).toBe("string");
    expect(r.json.vence).toBe(new Date(AHORA + 30 * DIA).toISOString());
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(r.headers.get("cache-control")).toBe("no-store");
  });

  it("credenciales incorrectas → 401 con el mismo cuerpo para usuario y clave; cuentan en login_intentos", async () => {
    const a = await ext("POST", "login", { json: { usuario: "ana", clave: MALA } });
    const b = await ext("POST", "login", { json: { usuario: "otro", clave: CLAVE } });
    for (const r of [a, b]) {
      expect(r.status).toBe(401);
      expect(r.json).toEqual({ error: "Usuario o contraseña incorrectos" });
    }
    expect(await todas(db, "SELECT ip, fallos FROM login_intentos")).toEqual([{ ip: "9.9.9.9", fallos: 2 }]);
  });

  it("mismo bloqueo que el panel: 5 fallos → 429 con Retry-After, incluso con la clave buena; el login bueno limpia los fallos", async () => {
    for (let i = 0; i < 4; i++) await ext("POST", "login", { json: { usuario: "ana", clave: MALA } });
    expect((await ext("POST", "login", { json: { usuario: "ana", clave: CLAVE } })).status).toBe(200);
    expect(await todas(db, "SELECT * FROM login_intentos")).toEqual([]);
    for (let i = 0; i < 5; i++) await ext("POST", "login", { json: { usuario: "ana", clave: MALA } });
    const r = await ext("POST", "login", { json: { usuario: "ana", clave: CLAVE } });
    expect(r.status).toBe(429);
    expect(r.json).toEqual({ error: "Demasiados intentos. Probá de nuevo en 15 minutos." });
    expect(r.headers.get("retry-after")).toMatch(/^\d+$/);
  });

  it("el bloqueo por IP se comparte con el login del panel", async () => {
    for (let i = 0; i < 5; i++) await ext("POST", "login", { json: { usuario: "ana", clave: MALA } });
    const r = await manejarLogin(
      new Request(`${BASE}/api/admin/login`, { method: "POST", headers: { "CF-Connecting-IP": "9.9.9.9", "Content-Type": "application/json" }, body: JSON.stringify({ usuario: "ana", clave: CLAVE }) }),
      env,
      AHORA,
    );
    expect(r.status).toBe(429);
  });

  it("usa la cuenta de D1 (admin_cuenta) antes que el entorno", async () => {
    await guardarCuenta(db, { usuario: "bruno", claveHash: HASH }, AHORA);
    expect((await ext("POST", "login", { json: { usuario: "ana", clave: CLAVE } })).status).toBe(401);
    const r = await ext("POST", "login", { json: { usuario: "bruno", clave: CLAVE }, headers: { "CF-Connecting-IP": "1.1.1.1" } });
    expect(r.status).toBe(200);
    expect(r.json.usuario).toBe("bruno");
  });

  it("cuerpo inválido → 400, no JSON → 400, método distinto de POST → 405, sin secreto → 503; nada de eso cuenta como intento", async () => {
    expect(await ext("POST", "login", { json: { usuario: "ana" } })).toMatchObject({ status: 400, json: { error: "Datos inválidos" } });
    expect(await ext("POST", "login", { json: "{no json" })).toMatchObject({ status: 400, json: { error: "El cuerpo no es JSON válido" } });
    const g = await ext("GET", "login");
    expect(g.status).toBe(405);
    expect(g.headers.get("allow")).toBe("POST");
    expect(await ext("POST", "login", { json: { usuario: "ana", clave: CLAVE }, e: { SESION_SECRETO: "corto" } })).toMatchObject({ status: 503, json: { error: "panel sin configurar" } });
    expect(await todas(db, "SELECT * FROM login_intentos")).toEqual([]);
  });
});

describe("token de la extensión", () => {
  it("no sirve como cookie dv_sesion del panel", async () => {
    const t = await token();
    const r = await verificarAcceso(new Request(`${BASE}/api/admin/yo`, { headers: { Cookie: `dv_sesion=${t}` } }), env, AHORA);
    expect(r).toMatchObject({ ok: false, status: 401 });
    const p = await protegerAdmin(new Request(`${BASE}/api/admin/borrador`, { headers: { Cookie: `dv_sesion=${t}` } }), env, AHORA);
    expect(p.ok).toBe(false);
  });

  it("un token del panel no sirve como Bearer, y una cookie sola se ignora", async () => {
    const panel = await crearToken("ana", SECRETO, AHORA, 0);
    for (const o of [{ token: panel }, { token: null, headers: { Cookie: `dv_sesion=${panel}` } }, { token: null }]) {
      expect(await ext("GET", EXISTE, o)).toMatchObject({ status: 401, json: ERR_SESION });
    }
  });

  it("vencido, adulterado, con otro secreto, esquema distinto o basura → 401; a los 29 días todavía sirve", async () => {
    const t = await token();
    const casos: Record<string, Opc> = {
      vencido: { token: t, ahora: AHORA + 30 * DIA + 1000 },
      adulterado: { token: t.slice(0, -2) + (t.endsWith("AA") ? "BB" : "AA") },
      "otro secreto": { token: t, e: { SESION_SECRETO: "x".repeat(40) } },
      basura: { token: "abc.def" },
      basic: { token: null, headers: { Authorization: `Basic ${t}` } },
      vacio: { token: null, headers: { Authorization: "Bearer " } },
    };
    for (const [nombre, o] of Object.entries(casos)) {
      expect(await ext("GET", EXISTE, o), nombre).toMatchObject({ status: 401, json: ERR_SESION });
    }
    expect((await ext("GET", EXISTE, { token: t, ahora: AHORA + 29 * DIA })).status).toBe(200);
  });

  it("cambiar la contraseña o el usuario (version) lo invalida", async () => {
    const t = await token();
    await guardarCuenta(db, { usuario: "ana", claveHash: HASH }, AHORA);
    expect((await ext("GET", EXISTE, { token: t })).status).toBe(401);
    const t2 = await token();
    expect((await ext("GET", EXISTE, { token: t2 })).status).toBe(200);
    await actualizarCuenta(db, 1, { usuario: "ana2" }, AHORA);
    expect((await ext("GET", EXISTE, { token: t2 })).status).toBe(401);
  });

  it("sin cuenta configurada → 503 (cerrado)", async () => {
    const t = await token();
    const sinTabla = { prepare: () => { throw new Error("no such table: admin_cuenta"); } } as never;
    const r = await ext("GET", EXISTE, { token: t, e: { ADMIN_USUARIO: "", ADMIN_CLAVE_HASH: undefined, DB: sinTabla } });
    expect(r).toMatchObject({ status: 503, json: { error: "panel sin configurar" } });
  });

  it("no hay bypass ADMIN_LOCAL en la API de la extensión", async () => {
    const r = await manejarExt(new Request("http://localhost:8788/api/ext/borrador/existe?link=https://a.com/x"), { ...env, ADMIN_LOCAL: "1" }, AHORA);
    expect(r.status).toBe(401);
  });
});

describe("rutas de /api/ext", () => {
  it("ruta desconocida → 404 con token y 401 sin token; método no permitido → 405 con Allow", async () => {
    const t = await token();
    expect(await ext("GET", "nada", { token: t })).toMatchObject({ status: 404, json: { error: "No existe" } });
    expect(await ext("GET", "borrador/existe/x", { token: t })).toMatchObject({ status: 404 });
    expect((await ext("GET", "nada")).status).toBe(401);
    const a = await ext("POST", "borrador/existe", { token: t });
    expect(a.status).toBe(405);
    expect(a.headers.get("allow")).toBe("GET");
    const b = await ext("DELETE", "borrador", { token: t });
    expect(b.status).toBe(405);
    expect(b.headers.get("allow")).toBe("POST");
  });
});

describe("GET /api/ext/borrador/existe", () => {
  it("devuelve los guardados con el mismo link_clave (id, titulo, creado, fotoUrl), más nuevo primero", async () => {
    const t = await token();
    const f1 = await ext("POST", "borrador", { token: t, body: form({ link: "https://makerworld.com/es/models/123-x#a", titulo: "Uno", foto: png }) });
    const f2 = await ext("POST", "borrador", { token: t, body: form({ link: "https://www.makerworld.com/en/models/123/", titulo: "Dos" }) });
    await ext("POST", "borrador", { token: t, body: form({ link: "https://makerworld.com/models/999", titulo: "Otro" }) });
    const q = encodeURIComponent("https://makerworld.com/pt-br/models/123-zzz?x=1");
    const r = await ext("GET", `borrador/existe?link=${q}`, { token: t });
    expect(r.status).toBe(200);
    expect(r.json).toEqual({
      repetidos: [
        { id: f2.json.id, titulo: "Dos", creado: f2.json.creado, fotoUrl: null },
        { id: f1.json.id, titulo: "Uno", creado: f1.json.creado, fotoUrl: f1.json.fotoUrl },
      ],
    });
    expect((await ext("GET", `borrador/existe?link=${encodeURIComponent("https://nuevo.com/a")}`, { token: t })).json).toEqual({ repetidos: [] });
  });

  it("link ausente o inválido → 400", async () => {
    const t = await token();
    for (const q of ["", "?link=", "?link=no-es-url", `?link=${encodeURIComponent("ftp://a.com/x")}`, `?link=${encodeURIComponent("javascript:alert(1)")}`]) {
      const r = await ext("GET", `borrador/existe${q}`, { token: t });
      expect(r.status, q).toBe(400);
      expect(r.json).toEqual({ error: "Datos inválidos", detalles: ["link: tiene que ser una dirección http o https"] });
    }
  });
});

describe("POST /api/ext/borrador", () => {
  it("guarda link, título (recortado) y foto → 201 BorradorItem; la foto queda en R2 borrador/<uuid>.<ext>", async () => {
    const t = await token();
    const r = await ext("POST", "borrador", { token: t, body: form({ link: "https://www.printables.com/model/456-x", titulo: "  Mi modelo  ", foto: { bytes: WEBP, tipo: "image/webp" } }) });
    expect(r.status).toBe(201);
    expect(r.json).toEqual({
      id: expect.any(Number),
      link: "https://www.printables.com/model/456-x",
      titulo: "Mi modelo",
      fotoUrl: expect.stringMatching(/^\/fotos\/borrador\/[0-9a-f-]{36}\.webp$/),
      creado: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/),
      repetido: false,
    });
    const clave = r.json.fotoUrl.replace("/fotos/", "");
    expect(r2.objetos.get(clave)?.tipo).toBe("image/webp");
    expect([...r2.objetos.get(clave)!.bytes]).toEqual([...WEBP]);
    expect(await filas()).toEqual([{ id: r.json.id, link: "https://www.printables.com/model/456-x", link_clave: "printables.com/model/456", titulo: "Mi modelo", foto: clave }]);
  });

  it("acepta jpeg y png, y sin foto → fotoUrl null", async () => {
    const t = await token();
    const j = await ext("POST", "borrador", { token: t, body: form({ link: "https://a.com/1", titulo: "J", foto: { bytes: JPG, tipo: "image/jpeg" } }) });
    const p = await ext("POST", "borrador", { token: t, body: form({ link: "https://a.com/2", titulo: "P", foto: png }) });
    const n = await ext("POST", "borrador", { token: t, body: form({ link: "https://a.com/3", titulo: "N" }) });
    expect(j.json.fotoUrl).toMatch(/\.jpg$/);
    expect(p.json.fotoUrl).toMatch(/\.png$/);
    expect([j.status, p.status, n.status]).toEqual([201, 201, 201]);
    expect(n.json.fotoUrl).toBeNull();
    expect(r2.objetos.size).toBe(2);
  });

  it("duplicados permitidos: cada guardado es una fila nueva y `repetido` avisa", async () => {
    const t = await token();
    const a = await ext("POST", "borrador", { token: t, body: form({ link: "https://thingiverse.com/thing:789/files", titulo: "A" }) });
    const b = await ext("POST", "borrador", { token: t, body: form({ link: "https://www.thingiverse.com/thing:789", titulo: "B" }) });
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.json.repetido).toBe(false);
    expect(b.json.repetido).toBe(true);
    expect(b.json.id).not.toBe(a.json.id);
    expect((await filas()).length).toBe(2);
  });

  it("guardados en paralelo (varias PCs) no se pisan", async () => {
    const t = await token();
    const rs = await Promise.all(Array.from({ length: 6 }, (_, i) => ext("POST", "borrador", { token: t, body: form({ link: `https://a.com/${i}`, titulo: `T${i}`, foto: png }) })));
    expect(rs.every((r) => r.status === 201)).toBe(true);
    expect(new Set(rs.map((r) => r.json.id)).size).toBe(6);
    expect((await filas()).length).toBe(6);
    expect(r2.objetos.size).toBe(6);
  });

  describe("entradas inválidas → 400 {error, detalles} y no cambian D1 ni R2", () => {
    const largo = "https://a.com/" + "x".repeat(2000);
    const grande = new Uint8Array(5 * 1024 * 1024 + 1);
    grande.set(PNG);
    const bien = { link: "https://a.com/x", titulo: "T" };
    const casos: [string, () => FormData, string][] = [
      ["sin link", () => form({ titulo: "T" }), "link: tiene que ser una dirección http o https"],
      ["link ftp", () => form({ link: "ftp://a.com/x", titulo: "T" }), "link: tiene que ser una dirección http o https"],
      ["link no URL", () => form({ link: "hola", titulo: "T" }), "link: tiene que ser una dirección http o https"],
      ["link > 2000", () => form({ link: largo, titulo: "T" }), "link: máximo 2000 caracteres"],
      ["sin título", () => form({ link: "https://a.com/x" }), "titulo: es obligatorio (1 a 200 caracteres)"],
      ["título en blanco", () => form({ link: "https://a.com/x", titulo: "   " }), "titulo: es obligatorio (1 a 200 caracteres)"],
      ["título > 200", () => form({ link: "https://a.com/x", titulo: "t".repeat(201) }), "titulo: es obligatorio (1 a 200 caracteres)"],
      ["foto de tipo no permitido", () => form({ ...bien, foto: { bytes: PNG, tipo: "image/gif" } }), "foto: solo se aceptan imágenes WebP, JPEG o PNG"],
      ["foto con firma que no coincide", () => form({ ...bien, foto: { bytes: JPG, tipo: "image/png" } }), "foto: el archivo no es una imagen del tipo indicado"],
      ["foto vacía", () => form({ ...bien, foto: { bytes: new Uint8Array(0), tipo: "image/png" } }), "foto: la imagen está vacía"],
      ["foto de más de 5 MB", () => form({ ...bien, foto: { bytes: grande, tipo: "image/png" } }), "foto: la imagen supera los 5 MB"],
      ["foto que no es archivo", () => form({ ...bien, foto: "texto" }), "foto: tiene que ser un archivo"],
    ];
    it.each(casos)("%s", async (_n, armar, detalle) => {
      const t = await token();
      await ext("POST", "borrador", { token: t, body: form({ link: "https://previo.com/a", titulo: "Previo", foto: png }) });
      const antes = await estado();
      const r = await ext("POST", "borrador", { token: t, body: armar() });
      expect(r.status).toBe(400);
      expect(r.json).toEqual({ error: "Datos inválidos", detalles: expect.arrayContaining([detalle]) });
      expect(await estado()).toEqual(antes);
    });

    it("no es multipart / multipart roto → 400 sin cambios", async () => {
      const t = await token();
      const j = await ext("POST", "borrador", { token: t, json: { link: "https://a.com/x", titulo: "T" } });
      expect(j).toMatchObject({ status: 400, json: { error: "Se esperaba un formulario multipart/form-data" } });
      const roto = await ext("POST", "borrador", { token: t, headers: { "Content-Type": "multipart/form-data; boundary=zzz" }, body: "no es multipart" });
      expect(roto).toMatchObject({ status: 400, json: { error: "El formulario no es válido" } });
      expect(await estado()).toEqual({ filas: [], r2: [] });
    });

    it("cuerpo enorme → 413 sin cambios", async () => {
      const t = await token();
      const r = await ext("POST", "borrador", { token: t, body: form({ ...bien, foto: { bytes: new Uint8Array(6 * 1024 * 1024 + 200_000), tipo: "image/png" } }) });
      expect(r.status).toBe(413);
      expect(await estado()).toEqual({ filas: [], r2: [] });
    });
  });

  it("sin token o con token inválido → 401 y no cambia nada; no exige Origin (es Bearer)", async () => {
    const t = await token();
    const cuerpo = () => form({ link: "https://a.com/x", titulo: "T", foto: png });
    expect(await ext("POST", "borrador", { body: cuerpo() })).toMatchObject({ status: 401, json: ERR_SESION });
    expect((await ext("POST", "borrador", { token: "x.y.z", body: cuerpo() })).status).toBe(401);
    expect(await estado()).toEqual({ filas: [], r2: [] });
    const ok = await ext("POST", "borrador", { token: t, headers: { Origin: "chrome-extension://abcdef" }, body: cuerpo() });
    expect(ok.status).toBe(201);
  });

  it("si falla el INSERT se borra la foto subida (no quedan huérfanas) y responde 500 genérico", async () => {
    const t = await token();
    const roto = { ...db, prepare: (sql: string) => (sql.startsWith("INSERT INTO borrador") ? { bind: () => ({ run: async () => { throw new Error("SQLITE boom"); } }) } : db.prepare(sql)) };
    const r = await ext("POST", "borrador", { token: t, body: form({ link: "https://a.com/x", titulo: "T", foto: png }), e: { DB: roto as never } });
    expect(r).toMatchObject({ status: 500, json: { error: "Error interno" } });
    expect(r2.objetos.size).toBe(0);
  });
});

describe("panel: /api/admin/borrador", () => {
  async function panel(metodo: string, ruta: string) {
    const res = await manejarAdmin(new Request(`http://127.0.0.1:8788/api/admin/${ruta}`, { method: metodo }), { env, usuario: "ana" });
    const texto = await res.text();
    return { status: res.status, json: texto ? JSON.parse(texto) : undefined };
  }

  it("GET lista BorradorItem[] más nuevos primero, con repetido y fotoUrl", async () => {
    const t = await token();
    await ext("POST", "borrador", { token: t, body: form({ link: "https://a.com/x", titulo: "A", foto: png }) });
    await ext("POST", "borrador", { token: t, body: form({ link: "https://www.a.com/x/", titulo: "B" }) });
    await ext("POST", "borrador", { token: t, body: form({ link: "https://a.com/otro", titulo: "C" }) });
    const r = await panel("GET", "borrador");
    expect(r.status).toBe(200);
    expect(r.json.map((i: { titulo: string; repetido: boolean }) => [i.titulo, i.repetido])).toEqual([["C", false], ["B", true], ["A", true]]);
    expect(r.json[2].fotoUrl).toMatch(/^\/fotos\/borrador\//);
    expect(r.json[0].fotoUrl).toBeNull();
    expect(Object.keys(r.json[0]).sort()).toEqual(["creado", "fotoUrl", "id", "link", "repetido", "titulo"]);
  });

  it("GET vacío → []; método no permitido → 405", async () => {
    expect(await panel("GET", "borrador")).toEqual({ status: 200, json: [] });
    expect((await panel("POST", "borrador")).status).toBe(405);
    expect((await panel("GET", "borrador/1")).status).toBe(405);
  });

  it("DELETE :id → 204, borra la fila y la foto de R2; las demás quedan", async () => {
    const t = await token();
    const a = await ext("POST", "borrador", { token: t, body: form({ link: "https://a.com/x", titulo: "A", foto: png }) });
    const b = await ext("POST", "borrador", { token: t, body: form({ link: "https://a.com/y", titulo: "B", foto: { bytes: JPG, tipo: "image/jpeg" } }) });
    expect(await panel("DELETE", `borrador/${a.json.id}`)).toEqual({ status: 204, json: undefined });
    expect((await filas()).map((f) => f.id)).toEqual([b.json.id]);
    expect([...r2.objetos.keys()]).toEqual([b.json.fotoUrl.replace("/fotos/", "")]);
  });

  it("DELETE inexistente → 404 y no toca nada; id inválido → 400", async () => {
    const t = await token();
    await ext("POST", "borrador", { token: t, body: form({ link: "https://a.com/x", titulo: "A", foto: png }) });
    const antes = await estado();
    expect(await panel("DELETE", "borrador/999")).toEqual({ status: 404, json: { error: "No existe" } });
    expect(await panel("DELETE", "borrador/abc")).toMatchObject({ status: 400, json: { error: "Número inválido" } });
    expect(await estado()).toEqual(antes);
  });

  it("si R2 falla al borrar la foto igual responde 204 (mejor esfuerzo) y la fila se fue", async () => {
    const t = await token();
    const a = await ext("POST", "borrador", { token: t, body: form({ link: "https://a.com/x", titulo: "A", foto: png }) });
    r2.fallar = true;
    expect((await panel("DELETE", `borrador/${a.json.id}`)).status).toBe(204);
    expect(await filas()).toEqual([]);
  });

  it("sin la sesión del panel (usuario ausente) → 401", async () => {
    const res = await manejarAdmin(new Request("http://127.0.0.1:8788/api/admin/borrador"), { env });
    expect(res.status).toBe(401);
  });

  it("publicar barre borrador/: conserva las referenciadas y las recientes, borra las huérfanas viejas", async () => {
    const t = await token();
    const viva = await ext("POST", "borrador", { token: t, body: form({ link: "https://a.com/x", titulo: "A", foto: png }) });
    const claveViva = viva.json.fotoUrl.replace("/fotos/", "");
    const viejo = new Date(Date.now() - 48 * 3600_000);
    r2.objetos.get(claveViva)!.subido = viejo; // referenciada pero vieja: se queda
    for (const k of ["borrador/huerfana-vieja.png", "borrador/huerfana-reciente.png", "borrador/sin-fecha.png"]) await r2.put(k, PNG);
    r2.objetos.get("borrador/huerfana-vieja.png")!.subido = viejo;
    r2.objetos.get("borrador/sin-fecha.png")!.subido = undefined;
    expect((await panel("POST", "publicar")).status).toBe(200);
    expect([...r2.objetos.keys()].sort()).toEqual([claveViva, "borrador/huerfana-reciente.png", "borrador/sin-fecha.png"].sort());
  });
});

describe("PRESERVE: el login, la cookie y el CSRF del panel no cambian", () => {
  const login = (body: unknown) =>
    manejarLogin(new Request(`${BASE}/api/admin/login`, { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "5.5.5.5" }, body: JSON.stringify(body) }), env, AHORA);

  it("login del panel: 200 {usuario} + cookie de 12 h con el formato de siempre; 401 con credenciales malas", async () => {
    const r = await login({ usuario: "ana", clave: CLAVE });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ usuario: "ana" });
    const m = /^dv_sesion=([^;]+); HttpOnly; Secure; SameSite=Strict; Path=\/; Max-Age=43200$/.exec(r.headers.get("set-cookie")!);
    expect(m).not.toBeNull();
    expect(m![1]!.split(".")).toHaveLength(4);
    const mal = await login({ usuario: "ana", clave: MALA });
    expect(mal.status).toBe(401);
    expect(await mal.json()).toEqual({ error: "Usuario o contraseña incorrectos" });
    expect(mal.headers.get("set-cookie")).toBeNull();
  });

  it("el token del panel sigue siendo exactamente usuario.version.exp.HMAC(usuario.version.exp)", async () => {
    const t = await crearToken("ana", SECRETO, AHORA, 3);
    const cuerpo = `${Buffer.from("ana").toString("base64url")}.3.${Math.floor(AHORA / 1000) + 43200}`;
    expect(t).toBe(`${cuerpo}.${createHmac("sha256", SECRETO).update(cuerpo).digest("base64url")}`);
  });

  it("ruta protegida por cookie: sin cookie 401; con cookie válida pasa; Origin ajeno en mutación 403; el Bearer no abre el panel", async () => {
    const t = await crearToken("ana", SECRETO, AHORA, 0);
    const pedido = (init: RequestInit = {}) => new Request(`${BASE}/api/admin/borrador`, init);
    expect(await protegerAdmin(pedido(), env, AHORA)).toMatchObject({ ok: false });
    expect(await protegerAdmin(pedido({ headers: { Cookie: `dv_sesion=${t}` } }), env, AHORA)).toEqual({ ok: true, usuario: "ana" });
    const csrf = await protegerAdmin(pedido({ method: "DELETE", headers: { Cookie: `dv_sesion=${t}`, Origin: "https://malo.example" } }), env, AHORA);
    expect(csrf.ok).toBe(false);
    if (!csrf.ok) expect(csrf.respuesta.status).toBe(403);
    const bearer = await protegerAdmin(pedido({ headers: { Authorization: `Bearer ${await token()}` } }), env, AHORA);
    expect(bearer.ok).toBe(false);
    if (!bearer.ok) expect(bearer.respuesta.status).toBe(401);
  });
});
