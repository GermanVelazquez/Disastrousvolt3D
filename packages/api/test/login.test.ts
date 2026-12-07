import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { todas } from "@dv/db";
import { hashearClave, manejarAdmin, manejarLogin, manejarLogout, verificarAcceso, type EntornoAdmin } from "../src/index";
import { dbMigrada } from "../../db/test/helpers";

const CLAVE = "clave-de-prueba-123";
const MALA = "mala-clave-123456";
const SECRETO = "s".repeat(40);
let HASH: string;
let db: ReturnType<typeof dbMigrada>;
let env: EntornoAdmin;

beforeAll(async () => {
  HASH = await hashearClave(CLAVE, { iteraciones: 1000 });
});
beforeEach(() => {
  db = dbMigrada();
  env = { DB: db, FOTOS: {} as never, ADMIN_USUARIO: "ana", ADMIN_CLAVE_HASH: HASH, SESION_SECRETO: SECRETO };
});
afterEach(() => db.close());

const login = (cuerpo: unknown, o: { ip?: string | null; url?: string; e?: Partial<EntornoAdmin>; ahora?: number; metodo?: string } = {}) =>
  manejarLogin(
    new Request(o.url ?? "https://tienda.example.com/api/admin/login", {
      method: o.metodo ?? "POST",
      headers: { "Content-Type": "application/json", ...(o.ip === null ? {} : { "CF-Connecting-IP": o.ip ?? "9.9.9.9" }) },
      body: o.metodo === "GET" ? undefined : typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
    }),
    { ...env, ...o.e },
    o.ahora,
  );
const bien = { usuario: "ana", clave: CLAVE };
const mal = { usuario: "ana", clave: MALA };

describe("POST /api/admin/login", () => {
  it("credenciales correctas → 200 {usuario} y cookie de sesión endurecida de 12 h", async () => {
    const r = await login(bien);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ usuario: "ana" });
    expect(r.headers.get("cache-control")).toBe("no-store");
    const c = r.headers.get("set-cookie") ?? "";
    expect(c).toMatch(/^dv_sesion=[A-Za-z0-9_.-]+;/);
    for (const parte of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/", "Max-Age=43200"]) expect(c, parte).toContain(parte);
  });

  it("la cookie emitida abre la sesión", async () => {
    const c = (await login(bien)).headers.get("set-cookie")!.split(";")[0];
    const r = await verificarAcceso(new Request("https://tienda.example.com/api/admin/yo", { headers: { Cookie: c } }), env);
    expect(r).toEqual({ ok: true, usuario: "ana" });
  });

  it("en http://localhost la cookie no lleva Secure (si no, el navegador la descarta)", async () => {
    const r = await login(bien, { url: "http://localhost:8788/api/admin/login" });
    const c = r.headers.get("set-cookie") ?? "";
    expect(c).not.toContain("Secure");
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Strict");
  });

  it("usuario incorrecto y contraseña incorrecta dan el mismo 401 (mismo cuerpo, sin cookie)", async () => {
    const a = await login({ usuario: "otro", clave: CLAVE });
    const b = await login(mal, { ip: "8.8.8.8" });
    const c = await login({ usuario: "otro", clave: MALA }, { ip: "7.7.7.7" });
    for (const r of [a, b, c]) {
      expect(r.status).toBe(401);
      expect(r.headers.get("set-cookie")).toBeNull();
    }
    const cuerpos = await Promise.all([a, b, c].map((r) => r.text()));
    expect(new Set(cuerpos).size).toBe(1);
    expect(JSON.parse(cuerpos[0])).toEqual({ error: "Usuario o contraseña incorrectos" });
  });

  it("el usuario distingue mayúsculas; los espacios de los costados se ignoran (teclados de celular)", async () => {
    expect((await login({ usuario: "Ana", clave: CLAVE })).status).toBe(401);
    expect((await login({ usuario: " ana ", clave: CLAVE }, { ip: "8.8.8.8" })).status).toBe(200);
  });

  it("5 fallos desde una IP → 429 con Retry-After; luego ni la clave correcta entra", async () => {
    const t = Date.now();
    for (let i = 1; i <= 4; i++) expect((await login(mal, { ahora: t })).status).toBe(401);
    const quinto = await login(mal, { ahora: t });
    expect(quinto.status).toBe(429);
    expect(quinto.headers.get("retry-after")).toBe("900");
    expect(await quinto.json()).toEqual({ error: "Demasiados intentos. Probá de nuevo en 15 minutos." });
    const conBuena = await login(bien, { ahora: t + 60_000 });
    expect(conBuena.status).toBe(429);
    expect(conBuena.headers.get("set-cookie")).toBeNull();
    expect((await login(bien, { ahora: t + 15 * 60_000 + 1 })).status).toBe(200);
  });

  it("intentos en paralelo: después del 5.º ni la clave correcta se evalúa (no se esquiva el límite con ráfagas)", async () => {
    const mal = { ...bien, clave: "incorrecta-12345" };
    const r = await Promise.all([...Array.from({ length: 7 }, () => login(mal)), login(bien)]);
    const estados = r.map((x) => x.status);
    expect(estados.filter((s) => s === 401).length).toBeLessThanOrEqual(4);
    expect(estados[7]).toBe(429); // la correcta llegó después del límite: no entra
    expect(r[7].headers.get("set-cookie")).toBeNull();
  });

  it("el bloqueo es por IP: otra IP puede entrar", async () => {
    for (let i = 0; i < 5; i++) await login(mal);
    expect((await login(bien, { ip: "5.5.5.5" })).status).toBe(200);
  });

  it("un login correcto reinicia el contador", async () => {
    for (let i = 0; i < 4; i++) await login(mal);
    expect((await login(bien)).status).toBe(200);
    expect(await todas(db, "SELECT * FROM login_intentos")).toEqual([]);
    for (let i = 0; i < 4; i++) expect((await login(mal)).status).toBe(401);
  });

  it("sin cabecera de IP los intentos se cuentan juntos (no se evita el bloqueo)", async () => {
    for (let i = 0; i < 5; i++) await login(mal, { ip: null });
    expect((await login(bien, { ip: null })).status).toBe(429);
  });

  it.each([{}, { usuario: "ana" }, { clave: CLAVE }, { usuario: "", clave: "" }, { usuario: 1, clave: 2 }, { usuario: "a", clave: "x".repeat(300) }, "no-json", "[]"])(
    "cuerpo inválido %j → 400 y no cuenta como fallo",
    async (cuerpo) => {
      const r = await login(cuerpo);
      expect(r.status).toBe(400);
      expect(r.headers.get("set-cookie")).toBeNull();
      expect(await todas(db, "SELECT * FROM login_intentos")).toEqual([]);
    },
  );

  it("sin secretos → 503 'panel sin configurar', sin cookie ni intentos registrados", async () => {
    const r = await login(bien, { e: { ADMIN_CLAVE_HASH: undefined } });
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: "panel sin configurar" });
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(await todas(db, "SELECT * FROM login_intentos")).toEqual([]);
  });

  it("solo POST", async () => {
    const r = await login(null, { metodo: "GET" });
    expect(r.status).toBe(405);
    expect(r.headers.get("allow")).toBe("POST");
  });

  it("el cuerpo del error nunca incluye la clave ni el hash", async () => {
    const t = await (await login(mal)).text();
    expect(t).not.toContain(MALA);
    expect(t).not.toContain("pbkdf2");
  });
});

describe("POST /api/admin/logout", () => {
  it("borra la cookie (Max-Age=0) y responde 200", () => {
    const r = manejarLogout(new Request("https://tienda.example.com/api/admin/logout", { method: "POST" }));
    expect(r.status).toBe(200);
    const c = r.headers.get("set-cookie") ?? "";
    expect(c).toMatch(/^dv_sesion=;/);
    expect(c).toContain("Max-Age=0");
    expect(c).toContain("Path=/");
    expect(c).toContain("HttpOnly");
  });
  it("solo POST", () => {
    expect(manejarLogout(new Request("https://tienda.example.com/api/admin/logout")).status).toBe(405);
  });
});

describe("router: login, logout y yo", () => {
  const llamar = (ruta: string, metodo: string, usuario?: string) =>
    manejarAdmin(
      new Request(`https://tienda.example.com/api/admin/${ruta}`, { method: metodo, body: metodo === "POST" ? JSON.stringify(bien) : undefined, headers: { "CF-Connecting-IP": "3.3.3.3" } }),
      { env, usuario },
    );

  it("login y logout se atienden sin usuario de sesión", async () => {
    expect((await llamar("login", "POST")).status).toBe(200);
    expect((await llamar("logout", "POST")).status).toBe(200);
  });
  it("GET /yo → {usuario}", async () => {
    const r = await llamar("yo", "GET", "ana");
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ usuario: "ana" });
  });
  it("defensa en profundidad: sin usuario del middleware, todo lo demás da 401", async () => {
    for (const ruta of ["yo", "productos", "config"]) {
      const r = await llamar(ruta, "GET");
      expect(r.status, ruta).toBe(401);
    }
  });
});
