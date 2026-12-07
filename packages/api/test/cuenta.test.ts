import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { guardarCuenta, leerCuenta, todas } from "@dv/db";
import { crearDbEnMemoria } from "@dv/db/node-sqlite";
import { CuentaCambioSchema } from "@dv/schema";
import {
  crearToken, hashearClave, manejarAdmin, manejarCuenta, manejarLogin, protegerAdmin, verificarAcceso, verificarClave, type EntornoAdmin,
} from "../src/index";
import { dbMigrada } from "../../db/test/helpers";

const CLAVE = "clave-de-prueba-123";
const NUEVA = "otra-clave-bien-larga-9";
const SECRETO = "s".repeat(40);
const ORIGEN = "https://tienda.example.com";
let HASH: string;
let db: ReturnType<typeof dbMigrada>;
let env: EntornoAdmin;

beforeAll(async () => {
  HASH = await hashearClave(CLAVE, { iteraciones: 1000 });
});
beforeEach(() => {
  db = dbMigrada();
  env = { DB: db, FOTOS: {} as never, ADMIN_USUARIO: "pequeñadisas", ADMIN_CLAVE_HASH: HASH, SESION_SECRETO: SECRETO };
});
afterEach(() => db.close());

interface Op {
  ip?: string;
  usuario?: string | null;
  url?: string;
  e?: Partial<EntornoAdmin>;
  ahora?: number;
  metodo?: string;
  headers?: Record<string, string>;
}
const cuenta = (cuerpo: unknown, o: Op = {}) =>
  manejarCuenta(
    new Request(o.url ?? `${ORIGEN}/api/admin/cuenta`, {
      method: o.metodo ?? "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": o.ip ?? "9.9.9.9", ...o.headers },
      body: o.metodo === "GET" ? undefined : typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
    }),
    { ...env, ...o.e },
    o.usuario === undefined ? "pequeñadisas" : (o.usuario ?? undefined),
    o.ahora,
  );
const login = (usuario: string, clave: string, ip = "1.1.1.1") =>
  manejarLogin(
    new Request(`${ORIGEN}/api/admin/login`, { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip }, body: JSON.stringify({ usuario, clave }) }),
    env,
  );
const cookieDe = (r: Response) => (r.headers.get("set-cookie") ?? "").split(";")[0];
const acceso = (cookie: string, e: Partial<EntornoAdmin> = {}) =>
  verificarAcceso(new Request(`${ORIGEN}/api/admin/yo`, { headers: { Cookie: cookie } }), { ...env, ...e });
const intentos = () => todas<{ ip: string; fallos: number }>(db, "SELECT ip, fallos FROM login_intentos");

describe("CuentaCambioSchema", () => {
  const ok = (x: unknown) => CuentaCambioSchema.safeParse(x);
  it("acepta clave actual sola, con usuario nuevo, con clave nueva o con ambos", () => {
    expect(ok({ claveActual: "x" }).success).toBe(true);
    expect(ok({ claveActual: "x", usuarioNuevo: "pequeñadisas", claveNueva: "123456789012" }).success).toBe(true);
  });
  it("normaliza el usuario nuevo: recorta y pasa a NFC", () => {
    const r = ok({ claveActual: "x", usuarioNuevo: "  pequen\u0303adisas " });
    expect(r.success && r.data.usuarioNuevo).toBe("pequeñadisas");
  });
  it.each([
    ["sin clave actual", { usuarioNuevo: "abc" }],
    ["clave actual vacía", { claveActual: "" }],
    ["clave actual enorme", { claveActual: "x".repeat(201) }],
    ["usuario de 2 caracteres", { claveActual: "x", usuarioNuevo: "ab" }],
    ["usuario de 41 caracteres", { claveActual: "x", usuarioNuevo: "a".repeat(41) }],
    ["usuario con espacio", { claveActual: "x", usuarioNuevo: "pe queña" }],
    ["usuario con símbolo", { claveActual: "x", usuarioNuevo: "pepe!" }],
    ["usuario con comilla", { claveActual: "x", usuarioNuevo: "o'brien" }],
    ["clave nueva de 11 caracteres", { claveActual: "x", claveNueva: "12345678901" }],
    ["clave nueva de 201 caracteres", { claveActual: "x", claveNueva: "a".repeat(201) }],
    ["campos con tipo incorrecto", { claveActual: 1, usuarioNuevo: 2 }],
  ])("rechaza: %s", (_n, x) => {
    expect(ok(x).success).toBe(false);
  });
  it("usuarios válidos: letras Unicode, dígitos y . _ - (3 a 40)", () => {
    for (const u of ["abc", "ñandú", "Zoë_2.0-x", "a".repeat(40), "日本語"]) expect(ok({ claveActual: "x", usuarioNuevo: u }).success, u).toBe(true);
  });
});

describe("POST /api/admin/cuenta — contrato", () => {
  it("sin usuario de sesión (defensa en profundidad) → 401 desde el router", async () => {
    const r = await manejarAdmin(new Request(`${ORIGEN}/api/admin/cuenta`, { method: "POST", body: JSON.stringify({ claveActual: CLAVE, claveNueva: NUEVA }) }), { env });
    expect(r.status).toBe(401);
  });
  it("el router la atiende con sesión", async () => {
    const r = await manejarAdmin(
      new Request(`${ORIGEN}/api/admin/cuenta`, { method: "POST", headers: { "CF-Connecting-IP": "2.2.2.2" }, body: JSON.stringify({ claveActual: CLAVE, claveNueva: NUEVA }) }),
      { env, usuario: "pequeñadisas" },
    );
    expect(r.status).toBe(200);
  });
  it("solo POST", async () => {
    const r = await cuenta(null, { metodo: "GET" });
    expect(r.status).toBe(405);
    expect(r.headers.get("allow")).toBe("POST");
  });
  it("una mutación con Origin ajeno la frena protegerAdmin (403) antes del handler", async () => {
    const t = await crearToken("pequeñadisas", SECRETO, Date.now(), 0);
    const r = await protegerAdmin(
      new Request(`${ORIGEN}/api/admin/cuenta`, { method: "POST", headers: { Origin: "https://evil.com", Cookie: `dv_sesion=${t}` } }),
      env,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.respuesta.status).toBe(403);
  });
});

describe("POST /api/admin/cuenta — validación (400: no cuenta como fallo ni cambia nada)", () => {
  it.each([
    ["JSON roto", "no-json"],
    ["sin claveActual", { claveNueva: NUEVA }],
    ["clave nueva corta", { claveActual: CLAVE, claveNueva: "corta" }],
    ["usuario nuevo inválido", { claveActual: CLAVE, usuarioNuevo: "con espacio" }],
    ["nada para cambiar", { claveActual: CLAVE }],
    ["usuario nuevo igual al actual y nada más", { claveActual: CLAVE, usuarioNuevo: "pequeñadisas" }],
    ["usuario igual al actual escrito en NFD", { claveActual: CLAVE, usuarioNuevo: "pequen\u0303adisas" }],
  ])("%s → 400", async (_n, cuerpo) => {
    const r = await cuenta(cuerpo);
    expect(r.status).toBe(400);
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(await intentos()).toEqual([]);
    expect(await leerCuenta(db)).toBeNull();
  });
});

describe("POST /api/admin/cuenta — contraseña actual y bloqueo", () => {
  it("contraseña actual incorrecta → 401, cuenta como fallo, no crea fila ni cookie", async () => {
    const r = await cuenta({ claveActual: "incorrecta-12345", claveNueva: NUEVA });
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ error: "La contraseña actual no es correcta" });
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(await intentos()).toEqual([{ ip: "9.9.9.9", fallos: 1 }]);
    expect(await leerCuenta(db)).toBeNull();
  });
  it("5 fallos por IP → 429 con Retry-After; luego ni la clave correcta cambia nada", async () => {
    const t = Date.now();
    for (let i = 1; i <= 4; i++) expect((await cuenta({ claveActual: "mala-clave-12345", claveNueva: NUEVA }, { ahora: t })).status).toBe(401);
    const quinto = await cuenta({ claveActual: "mala-clave-12345", claveNueva: NUEVA }, { ahora: t });
    expect(quinto.status).toBe(429);
    expect(quinto.headers.get("retry-after")).toBe("900");
    const buena = await cuenta({ claveActual: CLAVE, claveNueva: NUEVA }, { ahora: t + 1000 });
    expect(buena.status).toBe(429);
    expect(await leerCuenta(db)).toBeNull();
    // y el login de esa IP también queda bloqueado (mismo contador)
    const l = await manejarLogin(
      new Request(`${ORIGEN}/api/admin/login`, { method: "POST", headers: { "CF-Connecting-IP": "9.9.9.9" }, body: JSON.stringify({ usuario: "pequeñadisas", clave: CLAVE }) }),
      env,
      t + 2000,
    );
    expect(l.status).toBe(429);
  });
  it("el intento se reserva antes de PBKDF2: una ráfaga no prueba más de 5 claves", async () => {
    const r = await Promise.all([...Array.from({ length: 7 }, () => cuenta({ claveActual: "mala-clave-12345", claveNueva: NUEVA })), cuenta({ claveActual: CLAVE, claveNueva: NUEVA })]);
    const estados = r.map((x) => x.status);
    expect(estados.filter((s) => s === 401).length).toBeLessThanOrEqual(4);
    expect(estados[7]).toBe(429);
    expect(await leerCuenta(db)).toBeNull();
  });
  it("un cambio correcto borra los fallos de esa IP", async () => {
    await cuenta({ claveActual: "mala-clave-12345", claveNueva: NUEVA });
    expect((await cuenta({ claveActual: CLAVE, claveNueva: NUEVA })).status).toBe(200);
    expect(await intentos()).toEqual([]);
  });
  it("sin credenciales configuradas → 503 'panel sin configurar' (no crea nada)", async () => {
    const r = await cuenta({ claveActual: CLAVE, claveNueva: NUEVA }, { e: { ADMIN_USUARIO: undefined, ADMIN_CLAVE_HASH: undefined } });
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: "panel sin configurar" });
    expect(await leerCuenta(db)).toBeNull();
    expect(await intentos()).toEqual([]);
  });
});

describe("POST /api/admin/cuenta — cambio desde el respaldo de entorno (no hay fila)", () => {
  it("cambia la contraseña: crea la fila (usuario del entorno, version 1) y devuelve una cookie nueva válida", async () => {
    const r = await cuenta({ claveActual: CLAVE, claveNueva: NUEVA });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ usuario: "pequeñadisas" });
    const fila = await leerCuenta(db);
    expect(fila).toMatchObject({ usuario: "pequeñadisas", version: 1 });
    expect(await verificarClave(NUEVA, fila!.claveHash)).toBe(true);
    const c = r.headers.get("set-cookie") ?? "";
    for (const parte of ["dv_sesion=", "HttpOnly", "Secure", "SameSite=Strict", "Path=/", "Max-Age=43200"]) expect(c, parte).toContain(parte);
    expect(await acceso(cookieDe(r))).toEqual({ ok: true, usuario: "pequeñadisas" });
  });

  it("la cookie vieja (version 0) deja de valer, la clave vieja ya no entra, la nueva sí, y el entorno no se usa más", async () => {
    const vieja = `dv_sesion=${await crearToken("pequeñadisas", SECRETO, Date.now(), 0)}`;
    expect(await acceso(vieja)).toEqual({ ok: true, usuario: "pequeñadisas" });
    await cuenta({ claveActual: CLAVE, claveNueva: NUEVA });
    expect(await acceso(vieja)).toMatchObject({ ok: false, status: 401 });
    expect((await login("pequeñadisas", CLAVE)).status).toBe(401);
    const ok = await login("pequeñadisas", NUEVA, "2.2.2.2");
    expect(ok.status).toBe(200);
    expect(await acceso(cookieDe(ok))).toEqual({ ok: true, usuario: "pequeñadisas" });
  });

  it("solo usuario nuevo: la fila guarda el hash del entorno (misma contraseña) y el usuario normalizado a NFC", async () => {
    const r = await cuenta({ claveActual: CLAVE, usuarioNuevo: "  nuevo.usuario-ñ  " });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ usuario: "nuevo.usuario-ñ" });
    expect((await login("nuevo.usuario-ñ", CLAVE, "3.3.3.3")).status).toBe(200);
    expect((await login("pequeñadisas", CLAVE, "4.4.4.4")).status).toBe(401);
  });

  it("usuario y contraseña a la vez", async () => {
    expect((await cuenta({ claveActual: CLAVE, usuarioNuevo: "otra", claveNueva: NUEVA })).status).toBe(200);
    expect((await login("otra", NUEVA)).status).toBe(200);
  });
});

describe("POST /api/admin/cuenta — cambio con fila", () => {
  let hashFila: string;
  beforeEach(async () => {
    hashFila = await hashearClave(CLAVE, { iteraciones: 1000 });
    await guardarCuenta(db, { usuario: "ana", claveHash: hashFila });
  });
  const sesion = async (usuario = "ana", version = 1) => `dv_sesion=${await crearToken(usuario, SECRETO, Date.now(), version)}`;

  it("verifica contra la fila (no contra el entorno) y sube la version; invalida las otras sesiones", async () => {
    const otra = await sesion();
    expect((await cuenta({ claveActual: "no-es-la-del-entorno", claveNueva: NUEVA }, { usuario: "ana" })).status).toBe(401);
    const r = await cuenta({ claveActual: CLAVE, claveNueva: NUEVA }, { usuario: "ana" });
    expect(r.status).toBe(200);
    expect(await leerCuenta(db)).toMatchObject({ usuario: "ana", version: 2 });
    expect(await acceso(otra)).toMatchObject({ ok: false, status: 401 });
    expect(await acceso(cookieDe(r))).toEqual({ ok: true, usuario: "ana" });
  });

  it("solo usuario: la contraseña no cambia; solo clave: el usuario no cambia", async () => {
    await cuenta({ claveActual: CLAVE, usuarioNuevo: "beto" }, { usuario: "ana" });
    expect(await leerCuenta(db)).toMatchObject({ usuario: "beto", claveHash: hashFila, version: 2 });
    await cuenta({ claveActual: CLAVE, claveNueva: NUEVA }, { usuario: "beto" });
    const f = await leerCuenta(db);
    expect(f).toMatchObject({ usuario: "beto", version: 3 });
    expect(await verificarClave(NUEVA, f!.claveHash)).toBe(true);
  });

  it("el usuario nuevo en NFD se guarda en NFC", async () => {
    await cuenta({ claveActual: CLAVE, usuarioNuevo: "pequen\u0303adisas" }, { usuario: "ana" });
    expect((await leerCuenta(db))!.usuario).toBe("pequeñadisas");
    expect((await leerCuenta(db))!.usuario.length).toBe(12);
  });

  it("si la cuenta cambió mientras se hacía (otra sesión ganó) → 409 y no pisa nada", async () => {
    // Simula la carrera: la lectura ve version 1 pero, antes del UPDATE, otro cambio sube la version.
    const envCarrera = {
      ...env,
      DB: {
        ...db,
        prepare: (sql: string) => {
          const p = db.prepare(sql);
          if (!sql.startsWith("UPDATE admin_cuenta")) return p;
          db.exec("UPDATE admin_cuenta SET version = version + 1, usuario = 'ganador'");
          return p;
        },
        batch: db.batch.bind(db),
      },
    };
    const r = await cuenta({ claveActual: CLAVE, claveNueva: NUEVA }, { e: envCarrera as Partial<EntornoAdmin>, usuario: "ana" });
    expect(r.status).toBe(409);
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(await leerCuenta(db)).toMatchObject({ usuario: "ganador", claveHash: hashFila, version: 2 });
  });

  it("la respuesta nunca incluye contraseñas ni hashes", async () => {
    const r = await cuenta({ claveActual: CLAVE, claveNueva: NUEVA }, { usuario: "ana" });
    const t = await r.text();
    for (const x of [CLAVE, NUEVA, "pbkdf2"]) expect(t).not.toContain(x);
  });
});

describe("POST /api/admin/cuenta — bypass local (ADMIN_LOCAL=1)", () => {
  const local = { url: "http://localhost:8788/api/admin/cuenta", usuario: "local", e: { ADMIN_LOCAL: "1" } as Partial<EntornoAdmin> };
  it("funciona contra la base local (respaldo de entorno → crea la fila)", async () => {
    const r = await cuenta({ claveActual: CLAVE, claveNueva: NUEVA }, local);
    expect(r.status).toBe(200);
    expect(await leerCuenta(db)).toMatchObject({ usuario: "pequeñadisas", version: 1 });
    expect(r.headers.get("set-cookie")).not.toContain("Secure");
  });
  it("sin SESION_SECRETO igual cambia la cuenta (no hay cookie que emitir)", async () => {
    const r = await cuenta({ claveActual: CLAVE, claveNueva: NUEVA }, { ...local, e: { ...local.e, SESION_SECRETO: undefined } });
    expect(r.status).toBe(200);
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(await leerCuenta(db)).toMatchObject({ version: 1 });
  });
  it("sigue pidiendo la contraseña actual", async () => {
    expect((await cuenta({ claveActual: "incorrecta-12345", claveNueva: NUEVA }, local)).status).toBe(401);
    expect(await leerCuenta(db)).toBeNull();
  });
  it("sin ninguna credencial (ni fila ni entorno) → 503", async () => {
    const r = await cuenta({ claveActual: CLAVE, claveNueva: NUEVA }, { ...local, e: { ...local.e, ADMIN_USUARIO: undefined, ADMIN_CLAVE_HASH: undefined } });
    expect(r.status).toBe(503);
  });
});

describe("POST /api/admin/cuenta — sin tabla (migración 0004 sin aplicar)", () => {
  it("la tabla no existe: el respaldo de entorno sigue valiendo para verificar, pero guardar falla cerrado con 500 (no pierde la cuenta)", async () => {
    const sinTabla = crearDbEnMemoria();
    try {
      const r = await cuenta({ claveActual: CLAVE, claveNueva: NUEVA }, { e: { DB: sinTabla } }).then(
        (x) => x.status,
        () => 500,
      );
      expect(r).toBe(500);
    } finally {
      sinTabla.close();
    }
  });
});
