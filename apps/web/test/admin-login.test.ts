import { describe, expect, it } from "vitest";
import { DESTINO_TRAS_LOGIN, mensajeLogin, rutaLogin, validarFormLogin } from "@/lib/admin-login";

describe("mensajeLogin", () => {
  it("401: mismo texto para usuario o clave erróneos", () => {
    expect(mensajeLogin(401, { error: "Usuario o contraseña incorrectos" })).toEqual({ tipo: "credenciales", mensaje: "Usuario o contraseña incorrectos" });
    expect(mensajeLogin(401, null).mensaje).toBe("Usuario o contraseña incorrectos");
  });
  it("429: bloqueo de 15 minutos", () => {
    expect(mensajeLogin(429, { error: "x" })).toEqual({ tipo: "bloqueado", mensaje: "Demasiados intentos fallidos. Esperá 15 minutos y probá de nuevo." });
  });
  it("503: panel sin configurar", () => {
    const m = mensajeLogin(503, { error: "panel sin configurar" });
    expect(m.tipo).toBe("no-configurado");
    expect(m.mensaje).toContain("todavía no está configurado");
  });
  it("sin conexión (0) y otros errores", () => {
    expect(mensajeLogin(0, null)).toEqual({ tipo: "red", mensaje: "No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo." });
    expect(mensajeLogin(500, "<html>")).toEqual({ tipo: "otro", mensaje: "Algo salió mal (error 500). Intentá de nuevo." });
    expect(mensajeLogin(400, null).tipo).toBe("otro");
  });
  it("nunca muestra texto del servidor para 401/429 (no se filtra nada)", () => {
    expect(mensajeLogin(401, { error: "el usuario no existe" }).mensaje).not.toContain("no existe");
  });
});

describe("validarFormLogin", () => {
  it("campos vacíos o solo espacios", () => {
    expect(validarFormLogin("", "")).toEqual({ usuario: "Escribí tu usuario.", clave: "Escribí tu contraseña." });
    expect(validarFormLogin("   ", "x")).toEqual({ usuario: "Escribí tu usuario." });
    expect(validarFormLogin("ana", "")).toEqual({ clave: "Escribí tu contraseña." });
  });
  it("completo → sin errores (la contraseña no se recorta)", () => {
    expect(validarFormLogin("ana", " con espacios ")).toEqual({});
  });
});

describe("rutaLogin (cualquier 401 del panel lleva al login)", () => {
  it("401 en una llamada del panel → /admin/login", () => {
    expect(rutaLogin(401, "/api/admin/productos", "/admin")).toBe("/admin/login");
    expect(rutaLogin(401, "/api/admin/yo", "/admin/pedidos")).toBe("/admin/login");
  });
  it("otros estados no redirigen (403 es Origin, 503 es sin configurar)", () => {
    for (const s of [0, 200, 400, 403, 404, 409, 429, 500, 503]) expect(rutaLogin(s, "/api/admin/productos", "/admin"), String(s)).toBeNull();
  });
  it("el 401 del propio login son credenciales malas, no sesión vencida", () => {
    expect(rutaLogin(401, "/api/admin/login", "/admin/login")).toBeNull();
  });
  it("ya estando en el login no se vuelve a redirigir (evita bucles)", () => {
    expect(rutaLogin(401, "/api/admin/yo", "/admin/login")).toBeNull();
    expect(rutaLogin(401, "/api/admin/yo", "/admin/login/")).toBeNull();
  });
  it("tras el login se va a /admin", () => {
    expect(DESTINO_TRAS_LOGIN).toBe("/admin");
  });
});
