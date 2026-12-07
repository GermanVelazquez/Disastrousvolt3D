/** Credenciales en D1 (S13): tabla de decisión de `verificarAcceso`, `cargarCuenta` y `manejarLogin` con fila y con respaldo de entorno. */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actualizarCuenta, guardarCuenta, todas } from "@dv/db";
import { crearDbEnMemoria } from "@dv/db/node-sqlite";
import {
  cargarCuenta, crearToken, hashearClave, manejarLogin, normalizarUsuario, protegerPaginaAdmin, protegerAdmin, verificarAcceso,
  type EntornoAdmin,
} from "../src/index";
import { dbMigrada } from "../../db/test/helpers";

const CLAVE_ENV = "clave-del-entorno-1";
const CLAVE_DB = "clave-de-la-base-22";
const SECRETO = "s".repeat(40);
const ORIGEN = "https://tienda.example.com";
let HASH_ENV: string;
let HASH_DB: string;
let db: ReturnType<typeof dbMigrada>;
let env: EntornoAdmin;

beforeAll(async () => {
  HASH_ENV = await hashearClave(CLAVE_ENV, { iteraciones: 1000 });
  HASH_DB = await hashearClave(CLAVE_DB, { iteraciones: 1000 });
});
beforeEach(() => {
  db = dbMigrada();
  env = { DB: db, FOTOS: {} as never, ADMIN_USUARIO: "pequeñadisas", ADMIN_CLAVE_HASH: HASH_ENV, SESION_SECRETO: SECRETO };
});
afterEach(() => db.close());

const yo = (cookie: string | null, e: Partial<EntornoAdmin> = {}) =>
  verificarAcceso(new Request(`${ORIGEN}/api/admin/yo`, { headers: cookie ? { Cookie: cookie } : {} }), { ...env, ...e });
const sesion = async (usuario: string, version: number, secreto = SECRETO) => `dv_sesion=${await crearToken(usuario, secreto, Date.now(), version)}`;
const login = (usuario: string, clave: string, o: { ip?: string; e?: Partial<EntornoAdmin> } = {}) =>
  manejarLogin(
    new Request(`${ORIGEN}/api/admin/login`, { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": o.ip ?? "9.9.9.9" }, body: JSON.stringify({ usuario, clave }) }),
    { ...env, ...o.e },
  );

describe("normalizarUsuario", () => {
  it("NFC y recorte; distingue mayúsculas", () => {
    expect(normalizarUsuario("  pequen\u0303adisas\t")).toBe("pequeñadisas");
    expect(normalizarUsuario("pequeñadisas")).toBe("pequeñadisas");
    expect(normalizarUsuario("Pequeñadisas")).not.toBe("pequeñadisas");
  });
});

describe("cargarCuenta (fila de D1 o respaldo de entorno)", () => {
  it("sin fila → entorno con version 0", async () => {
    expect(await cargarCuenta(env)).toEqual({ usuario: "pequeñadisas", claveHash: HASH_ENV, version: 0, origen: "entorno" });
  });
  it("con fila → la fila gana (aunque el entorno exista), usuario normalizado", async () => {
    await guardarCuenta(db, { usuario: "pequen\u0303adisas", claveHash: HASH_DB });
    expect(await cargarCuenta(env)).toEqual({ usuario: "pequeñadisas", claveHash: HASH_DB, version: 1, origen: "base" });
  });
  it("el usuario del entorno también se normaliza (NFD o espacios)", async () => {
    expect((await cargarCuenta({ ...env, ADMIN_USUARIO: " pequen\u0303adisas " }))!.usuario).toBe("pequeñadisas");
  });
  it.each([
    ["sin entorno", { ADMIN_USUARIO: undefined, ADMIN_CLAVE_HASH: undefined }],
    ["usuario vacío", { ADMIN_USUARIO: "  " }],
    ["hash mal formado", { ADMIN_CLAVE_HASH: "no-es-un-hash" }],
    ["hash ausente", { ADMIN_CLAVE_HASH: undefined }],
  ] as [string, Partial<EntornoAdmin>][])("sin fila y %s → null", async (_n, e) => {
    expect(await cargarCuenta({ ...env, ...e })).toBeNull();
  });
  it("sin DB (solo entorno) → respaldo de entorno", async () => {
    expect((await cargarCuenta({ ...env, DB: undefined }))!.origen).toBe("entorno");
  });
  it("la migración 0004 sin aplicar ('no such table') → respaldo de entorno (el despliegue no corta el acceso)", async () => {
    const sinTabla = crearDbEnMemoria();
    try {
      expect((await cargarCuenta({ ...env, DB: sinTabla }))!.origen).toBe("entorno");
    } finally {
      sinTabla.close();
    }
  });
  it("cualquier otro error de la base se propaga (falla cerrado: nunca cae al entorno)", async () => {
    const caida = { prepare: () => { throw new Error("D1 caído"); }, batch: async () => [] } as never;
    await expect(cargarCuenta({ ...env, DB: caida })).rejects.toThrow("D1 caído");
    await expect(yo(await sesion("pequeñadisas", 0), { DB: caida })).rejects.toThrow("D1 caído");
  });
});

describe("verificarAcceso — tabla de decisión con credenciales en D1", () => {
  it("fila + token de su version y usuario → ok con el usuario de la fila", async () => {
    await guardarCuenta(db, { usuario: "ana", claveHash: HASH_DB });
    expect(await yo(await sesion("ana", 1))).toEqual({ ok: true, usuario: "ana" });
  });
  it("fila + token de la version anterior → 401", async () => {
    await guardarCuenta(db, { usuario: "ana", claveHash: HASH_DB });
    const vieja = await sesion("ana", 1);
    await actualizarCuenta(db, 1, { claveHash: HASH_DB });
    expect(await yo(vieja)).toMatchObject({ ok: false, status: 401, mensaje: "No autorizado" });
    expect(await yo(await sesion("ana", 2))).toEqual({ ok: true, usuario: "ana" });
  });
  it("fila + token de otra version futura → 401", async () => {
    await guardarCuenta(db, { usuario: "ana", claveHash: HASH_DB });
    expect(await yo(await sesion("ana", 9))).toMatchObject({ ok: false, status: 401 });
  });
  it("fila + token de otro usuario → 401", async () => {
    await guardarCuenta(db, { usuario: "ana", claveHash: HASH_DB });
    expect(await yo(await sesion("bob", 1))).toMatchObject({ ok: false, status: 401 });
  });
  it("fila + token emitido con el respaldo de entorno (version 0) → 401", async () => {
    await guardarCuenta(db, { usuario: "pequeñadisas", claveHash: HASH_DB });
    expect(await yo(await sesion("pequeñadisas", 0))).toMatchObject({ ok: false, status: 401 });
  });
  it("sin fila + entorno + token version 0 → ok", async () => {
    expect(await yo(await sesion("pequeñadisas", 0))).toEqual({ ok: true, usuario: "pequeñadisas" });
  });
  it("sin fila + entorno + token con version 1 (de una fila que ya no existe) → 401", async () => {
    expect(await yo(await sesion("pequeñadisas", 1))).toMatchObject({ ok: false, status: 401 });
  });
  it("sin fila + sin entorno → 503 'panel sin configurar' aunque venga una cookie bien firmada", async () => {
    const r = await yo(await sesion("pequeñadisas", 0), { ADMIN_USUARIO: undefined, ADMIN_CLAVE_HASH: undefined });
    expect(r).toEqual({ ok: false, status: 503, mensaje: "panel sin configurar" });
  });
  it.each([["ausente", undefined], ["vacío", ""], ["corto (<32 bytes)", "s".repeat(31)]])("con fila pero SESION_SECRETO %s → 503", async (_n, secreto) => {
    await guardarCuenta(db, { usuario: "ana", claveHash: HASH_DB });
    expect(await yo(await sesion("ana", 1), { SESION_SECRETO: secreto })).toEqual({ ok: false, status: 503, mensaje: "panel sin configurar" });
  });
  it("sin cookie → 401; cookie con otro secreto → 401", async () => {
    await guardarCuenta(db, { usuario: "ana", claveHash: HASH_DB });
    expect(await yo(null)).toMatchObject({ ok: false, status: 401 });
    expect(await yo(await sesion("ana", 1, "x".repeat(40)))).toMatchObject({ ok: false, status: 401 });
  });
  it("usuario guardado en NFD y token en NFC (o al revés) coinciden", async () => {
    await guardarCuenta(db, { usuario: "pequen\u0303adisas", claveHash: HASH_DB });
    expect(await yo(await sesion("pequeñadisas", 1))).toEqual({ ok: true, usuario: "pequeñadisas" });
  });
  it("el bypass local no lee la base ni pide secretos", async () => {
    const caida = { prepare: () => { throw new Error("no se debe consultar"); }, batch: async () => [] } as never;
    const r = await verificarAcceso(new Request("http://localhost:8788/api/admin/yo"), { ADMIN_LOCAL: "1", DB: caida });
    expect(r).toEqual({ ok: true, usuario: "local" });
  });
  it("protegerAdmin y protegerPaginaAdmin usan la misma regla (version vieja → 401 / 302)", async () => {
    await guardarCuenta(db, { usuario: "ana", claveHash: HASH_DB });
    const vieja = await sesion("ana", 0);
    const a = await protegerAdmin(new Request(`${ORIGEN}/api/admin/yo`, { headers: { Cookie: vieja } }), env);
    expect(a.ok).toBe(false);
    if (!a.ok) expect(a.respuesta.status).toBe(401);
    expect((await protegerPaginaAdmin(new Request(`${ORIGEN}/admin`, { headers: { Cookie: vieja } }), env))?.status).toBe(302);
    expect(await protegerPaginaAdmin(new Request(`${ORIGEN}/admin`, { headers: { Cookie: await sesion("ana", 1) } }), env)).toBeNull();
  });
});

describe("POST /api/admin/login con credenciales en D1", () => {
  it("sin fila entra con ADMIN_USUARIO/ADMIN_CLAVE_HASH (respaldo) y la cookie es version 0", async () => {
    const r = await login("pequeñadisas", CLAVE_ENV);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ usuario: "pequeñadisas" });
    expect(await yo(r.headers.get("set-cookie")!.split(";")[0])).toEqual({ ok: true, usuario: "pequeñadisas" });
  });
  it("con fila entra con la fila; el entorno deja de valer; la cookie lleva la version de la fila", async () => {
    await guardarCuenta(db, { usuario: "ana", claveHash: HASH_DB });
    await actualizarCuenta(db, 1, { claveHash: HASH_DB });
    expect((await login("pequeñadisas", CLAVE_ENV)).status).toBe(401);
    expect((await login("ana", CLAVE_ENV, { ip: "2.2.2.2" })).status).toBe(401);
    const ok = await login("ana", CLAVE_DB, { ip: "3.3.3.3" });
    expect(ok.status).toBe(200);
    const cookie = ok.headers.get("set-cookie")!.split(";")[0];
    expect(await yo(cookie)).toEqual({ ok: true, usuario: "ana" });
    await actualizarCuenta(db, 2, { usuario: "ana2" });
    expect(await yo(cookie)).toMatchObject({ ok: false, status: 401 });
  });
  it("mismo 401 y mismo cuerpo para usuario o contraseña incorrectos (con fila)", async () => {
    await guardarCuenta(db, { usuario: "ana", claveHash: HASH_DB });
    const rs = [await login("otro", CLAVE_DB, { ip: "1.1.1.1" }), await login("ana", "mala-clave-12345", { ip: "2.2.2.2" }), await login("otro", "mala-clave-12345", { ip: "3.3.3.3" })];
    expect(rs.map((r) => r.status)).toEqual([401, 401, 401]);
    expect(new Set(await Promise.all(rs.map((r) => r.text()))).size).toBe(1);
  });
  it.each([
    ["NFD escrito en otro teclado", "pequen\u0303adisas"],
    ["con espacios en los costados", "  pequeñadisas "],
  ])("usuario con ñ: %s entra (respaldo de entorno y fila)", async (_n, escrito) => {
    expect((await login(escrito, CLAVE_ENV)).status).toBe(200);
    await guardarCuenta(db, { usuario: "pequeñadisas", claveHash: HASH_DB });
    expect((await login(escrito, CLAVE_DB, { ip: "5.5.5.5" })).status).toBe(200);
  });
  it("el usuario del entorno en NFD también coincide con lo escrito en NFC", async () => {
    expect((await login("pequeñadisas", CLAVE_ENV, { e: { ADMIN_USUARIO: "pequen\u0303adisas" } })).status).toBe(200);
  });
  it("sigue distinguiendo mayúsculas", async () => {
    expect((await login("Pequeñadisas", CLAVE_ENV)).status).toBe(401);
  });
  it("sin fila y sin entorno → 503 'panel sin configurar', sin contar intentos", async () => {
    const r = await login("pequeñadisas", CLAVE_ENV, { e: { ADMIN_USUARIO: undefined, ADMIN_CLAVE_HASH: undefined } });
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: "panel sin configurar" });
    expect(await todas(db, "SELECT * FROM login_intentos")).toEqual([]);
  });
  it("SESION_SECRETO corto → 503 aunque haya fila", async () => {
    await guardarCuenta(db, { usuario: "ana", claveHash: HASH_DB });
    expect((await login("ana", CLAVE_DB, { e: { SESION_SECRETO: "corto" } })).status).toBe(503);
  });
  it("el intento se sigue reservando antes de evaluar la clave (la correcta, tras 5, no entra)", async () => {
    await guardarCuenta(db, { usuario: "ana", claveHash: HASH_DB });
    const r = await Promise.all([...Array.from({ length: 7 }, () => login("ana", "mala-clave-12345")), login("ana", CLAVE_DB)]);
    expect(r[7].status).toBe(429);
    expect(r[7].headers.get("set-cookie")).toBeNull();
  });
});
