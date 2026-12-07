import { beforeAll, describe, expect, it } from "vitest";
import {
  crearToken, DURACION_SESION_S, guardarPaginaAdmin, hashearClave, leerToken, protegerAdmin, protegerPaginaAdmin, verificarAcceso, verificarClave,
  type EntornoAcceso,
} from "../src/index";

const CLAVE = "clave-de-prueba-123";
const SECRETO = "s".repeat(40);
const AHORA = 1_800_000_000_000;
let HASH: string;
let ENV: EntornoAcceso;

beforeAll(async () => {
  HASH = await hashearClave(CLAVE, { iteraciones: 1000 });
  ENV = { ADMIN_USUARIO: "ana", ADMIN_CLAVE_HASH: HASH, SESION_SECRETO: SECRETO };
});

const pedido = (cookie?: string | null, url = "https://tienda.example.com/api/admin/yo", method = "GET", headers: Record<string, string> = {}) =>
  new Request(url, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...headers } });
const conSesion = (token: string) => `dv_sesion=${token}`;

describe("hash de contraseña (PBKDF2-SHA256)", () => {
  it("formato pbkdf2$<iter>$<sal>$<hash> y verifica la clave correcta", async () => {
    const p = HASH.split("$");
    expect(p).toHaveLength(4);
    expect(p[0]).toBe("pbkdf2");
    expect(p[1]).toBe("1000");
    expect(p[2]).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(p[3]).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(await verificarClave(CLAVE, HASH)).toBe(true);
  });
  it("clave incorrecta, vacía o casi igual → false", async () => {
    for (const c of ["", "otra", CLAVE + "x", CLAVE.slice(0, -1), CLAVE.toUpperCase()]) expect(await verificarClave(c, HASH), c).toBe(false);
  });
  it("la sal es aleatoria: dos hashes de la misma clave difieren y ambos verifican", async () => {
    const otro = await hashearClave(CLAVE, { iteraciones: 1000 });
    expect(otro).not.toBe(HASH);
    expect(await verificarClave(CLAVE, otro)).toBe(true);
  });
  it("por defecto usa las iteraciones documentadas (30000)", async () => {
    expect((await hashearClave(CLAVE)).split("$")[1]).toBe("30000");
  });
  it.each(["", "x", "pbkdf2$1000$abc", "md5$1000$AAAA$AAAA", "pbkdf2$0$AAAA$AAAA", "pbkdf2$abc$AAAA$AAAA", "pbkdf2$100001$AAAA$AAAA", "pbkdf2$1000$$AAAA", "pbkdf2$1000$AAAA$", "pbkdf2$1000$***$***"])(
    "hash mal formado %j → false, sin lanzar",
    async (h) => {
      expect(await verificarClave(CLAVE, h)).toBe(false);
    },
  );
});

describe("token de sesión (HMAC-SHA256)", () => {
  it("válido → devuelve el usuario; dura 12 h", async () => {
    const t = await crearToken("ana", SECRETO, AHORA);
    expect(DURACION_SESION_S).toBe(12 * 3600);
    expect(await leerToken(t, SECRETO, AHORA + 1000)).toEqual({ usuario: "ana", version: 0 });
    expect(await leerToken(t, SECRETO, AHORA + 12 * 3600 * 1000 - 1000)).toEqual({ usuario: "ana", version: 0 });
  });
  it("lleva la versión de la cuenta; si se cambia la versión con la firma vieja → null", async () => {
    const t = await crearToken("ana", SECRETO, AHORA, 7);
    expect(await leerToken(t, SECRETO, AHORA)).toEqual({ usuario: "ana", version: 7 });
    const [u, , e, f] = t.split(".");
    expect(await leerToken(`${u}.8.${e}.${f}`, SECRETO, AHORA)).toBeNull();
  });
  it("el formato anterior (usuario.exp.firma, sin versión) ya no se acepta", async () => {
    const [u, , e, f] = (await crearToken("ana", SECRETO, AHORA)).split(".");
    expect(await leerToken(`${u}.${e}.${f}`, SECRETO, AHORA)).toBeNull();
  });
  it.each(["-1", "1.5", "abc", "", "1234567890123456"])("versión mal formada %j → null", async (v) => {
    const [u, , e, f] = (await crearToken("ana", SECRETO, AHORA)).split(".");
    expect(await leerToken(`${u}.${v}.${e}.${f}`, SECRETO, AHORA)).toBeNull();
  });
  it("vencido → null", async () => {
    const t = await crearToken("ana", SECRETO, AHORA);
    expect(await leerToken(t, SECRETO, AHORA + 12 * 3600 * 1000 + 1000)).toBeNull();
  });
  it("firma alterada → null", async () => {
    const t = await crearToken("ana", SECRETO, AHORA);
    const ult = t.slice(-1) === "A" ? "B" : "A";
    expect(await leerToken(t.slice(0, -1) + ult, SECRETO, AHORA)).toBeNull();
  });
  it("usuario o vencimiento alterados con la firma vieja → null", async () => {
    const [, , , f] = (await crearToken("ana", SECRETO, AHORA)).split(".");
    const otroU = (await crearToken("bob", SECRETO, AHORA)).split(".")[0];
    expect(await leerToken(`${otroU}.0.${Math.floor(AHORA / 1000) + 12 * 3600}.${f}`, SECRETO, AHORA)).toBeNull();
    const [u, v, e] = (await crearToken("ana", SECRETO, AHORA)).split(".");
    expect(await leerToken(`${u}.${v}.${Number(e) + 999999}.${f}`, SECRETO, AHORA)).toBeNull();
  });
  it("otro secreto → null", async () => {
    const t = await crearToken("ana", SECRETO, AHORA);
    expect(await leerToken(t, "t".repeat(40), AHORA)).toBeNull();
  });
  it.each(["", "a", "a.b", "a.b.c.d", "!!!.123.abc", "YW5h.abc.abc", "YW5h..abc", "YW5h.99999999999.", "....", " "])("mal formado %j → null, sin lanzar", async (t) => {
    expect(await leerToken(t, SECRETO, AHORA)).toBeNull();
  });
  it("usuarios con puntos, espacios o acentos viajan bien", async () => {
    const t = await crearToken("ana.m ñ;=", SECRETO, AHORA);
    expect(t).toMatch(/^[A-Za-z0-9_.-]+$/);
    expect(await leerToken(t, SECRETO, AHORA)).toEqual({ usuario: "ana.m ñ;=", version: 0 });
  });
});

describe("verificarAcceso — producción", () => {
  it("cookie válida → ok con el usuario", async () => {
    const t = await crearToken("ana", SECRETO);
    expect(await verificarAcceso(pedido(conSesion(t)), ENV)).toEqual({ ok: true, usuario: "ana" });
  });
  it("la cookie puede venir entre otras", async () => {
    const t = await crearToken("ana", SECRETO);
    expect(await verificarAcceso(pedido(`a=1; dv_sesion=${t}; b=2`), ENV)).toEqual({ ok: true, usuario: "ana" });
  });
  it("vencida → 401", async () => {
    const t = await crearToken("ana", SECRETO, Date.now() - 13 * 3600 * 1000);
    expect(await verificarAcceso(pedido(conSesion(t)), ENV)).toMatchObject({ ok: false, status: 401 });
  });
  it("firma alterada → 401", async () => {
    const t = await crearToken("ana", SECRETO);
    expect(await verificarAcceso(pedido(conSesion(t.slice(0, -2) + "AA")), ENV)).toMatchObject({ ok: false, status: 401 });
  });
  it("firmada con otro secreto → 401", async () => {
    const t = await crearToken("ana", "x".repeat(40));
    expect(await verificarAcceso(pedido(conSesion(t)), ENV)).toMatchObject({ ok: false, status: 401 });
  });
  it("sin cookie → 401", async () => {
    expect(await verificarAcceso(pedido(null), ENV)).toMatchObject({ ok: false, status: 401, mensaje: "No autorizado" });
  });
  it("token mal formado → 401", async () => {
    expect(await verificarAcceso(pedido(conSesion("basura")), ENV)).toMatchObject({ ok: false, status: 401 });
  });
  it("token de otro usuario (el usuario configurado cambió) → 401", async () => {
    const t = await crearToken("bob", SECRETO);
    expect(await verificarAcceso(pedido(conSesion(t)), ENV)).toMatchObject({ ok: false, status: 401 });
  });
  it("la respuesta de error no filtra detalles del token", async () => {
    const r = await verificarAcceso(pedido(conSesion("a.b.c")), ENV);
    expect(JSON.stringify(r)).not.toMatch(/hmac|firma|expir|secret/i);
  });
});

describe("verificarAcceso — sin configurar (falla cerrado)", () => {
  it.each([
    ["nada", {}],
    ["falta ADMIN_USUARIO", { SESION_SECRETO: SECRETO }],
    ["falta ADMIN_CLAVE_HASH", { ADMIN_USUARIO: "ana", SESION_SECRETO: SECRETO }],
    ["falta SESION_SECRETO", { ADMIN_USUARIO: "ana" }],
    ["vacíos", { ADMIN_USUARIO: "", ADMIN_CLAVE_HASH: "", SESION_SECRETO: "" }],
    ["secreto corto (<32 bytes)", { ADMIN_USUARIO: "ana", SESION_SECRETO: "corto" }],
    ["hash mal formado", { ADMIN_USUARIO: "ana", ADMIN_CLAVE_HASH: "no-es-un-hash", SESION_SECRETO: SECRETO }],
  ] as [string, EntornoAcceso][])("%s → 503 'panel sin configurar', aunque venga una cookie bien firmada", async (_n, env) => {
    const t = await crearToken("ana", SECRETO);
    const r = await verificarAcceso(pedido(conSesion(t)), env);
    expect(r).toEqual({ ok: false, status: 503, mensaje: "panel sin configurar" });
  });
  it("ADMIN_LOCAL=1 en un host que no es local sigue siendo 503 sin configurar", async () => {
    expect(await verificarAcceso(pedido(null, "https://tienda.example.com/api/admin/yo"), { ADMIN_LOCAL: "1" })).toMatchObject({ ok: false, status: 503 });
  });
  it("sin ADMIN_LOCAL, localhost sin configurar → 503", async () => {
    expect(await verificarAcceso(pedido(null, "http://127.0.0.1:8788/api/admin/yo"), {})).toMatchObject({ ok: false, status: 503 });
  });
});

describe("verificarAcceso — bypass local (ADMIN_LOCAL=1 + localhost/127.0.0.1)", () => {
  it.each(["http://127.0.0.1:8788/api/admin/yo", "http://localhost:8788/api/admin/yo"])("%s → usuario local, sin cookie ni secretos", async (url) => {
    expect(await verificarAcceso(pedido(null, url), { ADMIN_LOCAL: "1" })).toEqual({ ok: true, usuario: "local" });
  });
  it.each(["0", "true", "", "01", " 1"])("ADMIN_LOCAL=%j no habilita el bypass", async (v) => {
    expect(await verificarAcceso(pedido(null, "http://127.0.0.1:8788/api/admin/yo"), { ADMIN_LOCAL: v })).toMatchObject({ ok: false, status: 503 });
  });
  it("solo la variable (host de producción) no alcanza, con o sin secretos", async () => {
    expect(await verificarAcceso(pedido(null, "https://tienda.example.com/x"), { ...ENV, ADMIN_LOCAL: "1" })).toMatchObject({ ok: false, status: 401 });
  });
  it("solo el host local (sin ADMIN_LOCAL) no alcanza", async () => {
    expect(await verificarAcceso(pedido(null, "http://localhost:8788/x"), ENV)).toMatchObject({ ok: false, status: 401 });
  });
  it.each(["https://localhost.evil.com/x", "https://127.0.0.1.evil.com/x", "http://[::1]:8788/x", "https://evil.localhost/x", "https://notlocalhost/x"])(
    "host parecido (%s) con ADMIN_LOCAL=1 → rechazado",
    async (url) => {
      expect(await verificarAcceso(pedido(null, url), { ADMIN_LOCAL: "1" })).toMatchObject({ ok: false, status: 503 });
      expect(await verificarAcceso(pedido(null, url), { ...ENV, ADMIN_LOCAL: "1" })).toMatchObject({ ok: false, status: 401 });
    },
  );
});

describe("protegerAdmin", () => {
  it("devuelve ErrorApi JSON: 401 y 503", async () => {
    const r401 = await protegerAdmin(pedido(null), ENV);
    expect(r401.ok).toBe(false);
    if (!r401.ok) {
      expect(r401.respuesta.status).toBe(401);
      expect(r401.respuesta.headers.get("content-type")).toContain("application/json");
      expect(await r401.respuesta.json()).toEqual({ error: "No autorizado" });
    }
    const r503 = await protegerAdmin(pedido(null), {});
    expect(r503.ok).toBe(false);
    if (!r503.ok) {
      expect(r503.respuesta.status).toBe(503);
      expect(await r503.respuesta.json()).toEqual({ error: "panel sin configurar" });
    }
  });

  it("login y logout se alcanzan sin sesión (pero no otras rutas)", async () => {
    for (const ruta of ["login", "logout", "login/", "/login"]) {
      const r = await protegerAdmin(pedido(null, `https://tienda.example.com/api/admin/${ruta}`, "POST"), ENV);
      expect(r.ok, ruta).toBe(true);
    }
    for (const ruta of ["yo", "login/x", "productos", "loginx", "%6Cogin%2f", "logout/../productos"]) {
      const r = await protegerAdmin(pedido(null, `https://tienda.example.com/api/admin/${ruta}`, "POST"), ENV);
      expect(r.ok, ruta).toBe(false);
    }
  });

  it("login y logout sin configurar tampoco los frena el middleware (el handler decide el 503)", async () => {
    expect((await protegerAdmin(pedido(null, "https://tienda.example.com/api/admin/login", "POST"), {})).ok).toBe(true);
  });

  it("login y logout siguen sujetos al chequeo de Origin", async () => {
    for (const ruta of ["login", "logout"]) {
      const r = await protegerAdmin(pedido(null, `https://tienda.example.com/api/admin/${ruta}`, "POST", { Origin: "https://evil.com" }), ENV);
      expect(r.ok, ruta).toBe(false);
      if (!r.ok) expect(r.respuesta.status).toBe(403);
    }
  });

  it("deja pasar lecturas y escrituras del mismo origen o sin Origin", async () => {
    const c = conSesion(await crearToken("ana", SECRETO));
    for (const [m, h] of [
      ["GET", {}],
      ["POST", {}],
      ["PUT", { Origin: "https://tienda.example.com" }],
      ["DELETE", { Origin: "https://tienda.example.com" }],
    ] as const) {
      const r = await protegerAdmin(pedido(c, "https://tienda.example.com/api/admin/x", m, h), ENV);
      expect(r, m).toEqual({ ok: true, usuario: "ana" });
    }
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"])("%s con Origin distinto → 403", async (m) => {
    const c = conSesion(await crearToken("ana", SECRETO));
    const r = await protegerAdmin(pedido(c, "https://tienda.example.com/api/admin/x", m, { Origin: "https://evil.com" }), ENV);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.respuesta.status).toBe(403);
      expect(await r.respuesta.json()).toEqual({ error: "Origen no permitido" });
    }
  });

  it("Origin 'null' y esquema/puerto distintos también se rechazan", async () => {
    const c = conSesion(await crearToken("ana", SECRETO));
    for (const origin of ["null", "http://tienda.example.com", "https://tienda.example.com:8443"]) {
      const r = await protegerAdmin(pedido(c, "https://tienda.example.com/api/admin/x", "POST", { Origin: origin }), ENV);
      expect(r.ok, origin).toBe(false);
    }
  });

  it("un GET con Origin ajeno no se bloquea (solo mutaciones)", async () => {
    const c = conSesion(await crearToken("ana", SECRETO));
    expect((await protegerAdmin(pedido(c, "https://tienda.example.com/api/admin/x", "GET", { Origin: "https://evil.com" }), ENV)).ok).toBe(true);
  });

  it("el bypass local también valida Origin", async () => {
    const r = await protegerAdmin(pedido(null, "http://127.0.0.1:8788/api/admin/x", "POST", { Origin: "http://evil.com" }), { ADMIN_LOCAL: "1" });
    expect(r.ok).toBe(false);
    const ok = await protegerAdmin(pedido(null, "http://127.0.0.1:8788/api/admin/x", "POST", { Origin: "http://127.0.0.1:8788" }), { ADMIN_LOCAL: "1" });
    expect(ok).toEqual({ ok: true, usuario: "local" });
  });
});

describe("protegerPaginaAdmin (borde: /admin, /admin/*, payloads .txt)", () => {
  const web = (ruta: string, headers: Record<string, string> = {}) => new Request(`https://tienda.example.com${ruta}`, { headers });

  it.each(["/admin", "/admin/", "/admin/pedidos", "/admin/producto?id=x", "/admin/login/otra", "/admin/loginx"])("HTML %s sin sesión → 302 a /admin/login", async (ruta) => {
    const r = await protegerPaginaAdmin(web(ruta), ENV);
    expect(r?.status, ruta).toBe(302);
    expect(r?.headers.get("location")).toBe("/admin/login");
    expect(r?.headers.get("cache-control")).toContain("no-store");
  });

  it.each(["/admin.txt", "/admin/pedidos.txt", "/admin/producto.txt?_rsc=abc", "/admin/login/x.txt"])("payload %s sin sesión → 401 sin redirección", async (ruta) => {
    const r = await protegerPaginaAdmin(web(ruta), ENV);
    expect(r?.status, ruta).toBe(401);
    expect(r?.headers.get("location")).toBeNull();
    expect(await r?.text()).not.toMatch(/<html|\$Sreact|"children"/i);
  });

  it.each(["/admin/login", "/admin/login.txt", "/admin/login.html"])("%s es público (pasa)", async (ruta) => {
    expect(await protegerPaginaAdmin(web(ruta), ENV)).toBeNull();
  });

  it("con sesión válida pasa (HTML y payload)", async () => {
    const c = conSesion(await crearToken("ana", SECRETO));
    for (const ruta of ["/admin", "/admin/pedidos", "/admin.txt", "/admin/pedidos.txt"]) {
      expect(await protegerPaginaAdmin(web(ruta, { Cookie: c }), ENV), ruta).toBeNull();
    }
  });

  it("cookie vencida, firma mala o token basura → no pasa", async () => {
    const vieja = conSesion(await crearToken("ana", SECRETO, Date.now() - 13 * 3600 * 1000));
    const otra = conSesion(await crearToken("ana", "z".repeat(40)));
    for (const c of [vieja, "dv_sesion=basura", otra]) {
      expect((await protegerPaginaAdmin(web("/admin", { Cookie: c }), ENV))?.status).toBe(302);
      expect((await protegerPaginaAdmin(web("/admin.txt", { Cookie: c }), ENV))?.status).toBe(401);
    }
  });

  it("sin configurar: el HTML va al login y el payload recibe 503 (nunca el panel)", async () => {
    expect((await protegerPaginaAdmin(web("/admin"), {}))?.status).toBe(302);
    expect((await protegerPaginaAdmin(web("/admin.txt"), {}))?.status).toBe(503);
  });

  it("el bypass local también aplica a las pantallas", async () => {
    const local = (ruta: string) => new Request(`http://localhost:8788${ruta}`);
    expect(await protegerPaginaAdmin(local("/admin"), { ADMIN_LOCAL: "1" })).toBeNull();
    expect(await protegerPaginaAdmin(local("/admin.txt"), { ADMIN_LOCAL: "1" })).toBeNull();
    expect((await protegerPaginaAdmin(new Request("https://tienda.example.com/admin"), { ADMIN_LOCAL: "1" }))?.status).toBe(302);
  });
});

describe("guardarPaginaAdmin (envoltorio del middleware de pantallas)", () => {
  const siguiente = () => {
    const llamadas: number[] = [];
    return { llamadas, next: async () => (llamadas.push(1), new Response("<html>panel</html>", { headers: { "Cache-Control": "public, max-age=3600", "X-Otro": "1" } })) };
  };

  it("sin sesión no llama a next(): el panel nunca se pide al estático", async () => {
    const { llamadas, next } = siguiente();
    const r = await guardarPaginaAdmin(new Request("https://tienda.example.com/admin"), ENV, next);
    expect(r.status).toBe(302);
    expect(llamadas).toHaveLength(0);
  });

  it("con sesión entrega la pantalla sin cache compartida y conserva el resto de las cabeceras", async () => {
    const { llamadas, next } = siguiente();
    const c = conSesion(await crearToken("ana", SECRETO));
    const r = await guardarPaginaAdmin(new Request("https://tienda.example.com/admin", { headers: { Cookie: c } }), ENV, next);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe("<html>panel</html>");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("x-otro")).toBe("1");
    expect(llamadas).toHaveLength(1);
  });

  it("el login público pasa a next() sin tocar su cache", async () => {
    const { next } = siguiente();
    const r = await guardarPaginaAdmin(new Request("https://tienda.example.com/admin/login"), ENV, next);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("public, max-age=3600");
  });
});
