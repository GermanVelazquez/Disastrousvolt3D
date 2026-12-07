import { describe, expect, it } from "vitest";
import { mensajeCuenta, validarFormCuenta } from "@/lib/admin-cuenta";

const form = (o: Partial<Record<"claveActual" | "usuarioNuevo" | "claveNueva" | "claveNueva2", string>> = {}) => ({
  claveActual: "actual-123456",
  usuarioNuevo: "",
  claveNueva: "",
  claveNueva2: "",
  ...o,
});

describe("validarFormCuenta", () => {
  it("cambio de contraseña: arma el cuerpo sin usuario", () => {
    const r = validarFormCuenta(form({ claveNueva: "nueva-clave-1234", claveNueva2: "nueva-clave-1234" }), "ana");
    expect(r.errores).toEqual({});
    expect(r.cuerpo).toEqual({ claveActual: "actual-123456", claveNueva: "nueva-clave-1234" });
  });
  it("cambio de usuario solo: recorta, pasa a NFC y arma el cuerpo sin contraseña", () => {
    const r = validarFormCuenta(form({ usuarioNuevo: "  pequen\u0303adisas " }), "ana");
    expect(r.errores).toEqual({});
    expect(r.cuerpo).toEqual({ claveActual: "actual-123456", usuarioNuevo: "pequeñadisas" });
  });
  it("ambos a la vez", () => {
    const r = validarFormCuenta(form({ usuarioNuevo: "beto", claveNueva: "nueva-clave-1234", claveNueva2: "nueva-clave-1234" }), "ana");
    expect(r.cuerpo).toEqual({ claveActual: "actual-123456", usuarioNuevo: "beto", claveNueva: "nueva-clave-1234" });
  });
  it("la contraseña actual es obligatoria y no se recorta", () => {
    expect(validarFormCuenta(form({ claveActual: "", claveNueva: "nueva-clave-1234", claveNueva2: "nueva-clave-1234" }), "ana")).toEqual({
      errores: { claveActual: "Escribí tu contraseña actual." },
      cuerpo: null,
    });
    const r = validarFormCuenta(form({ claveActual: " con espacios ", claveNueva: "nueva-clave-1234", claveNueva2: "nueva-clave-1234" }), "ana");
    expect(r.cuerpo?.claveActual).toBe(" con espacios ");
  });
  it("contraseña nueva de menos de 12 caracteres", () => {
    const r = validarFormCuenta(form({ claveNueva: "corta-1234", claveNueva2: "corta-1234" }), "ana");
    expect(r.errores).toEqual({ claveNueva: "La contraseña nueva debe tener al menos 12 caracteres." });
    expect(r.cuerpo).toBeNull();
  });
  it("las dos contraseñas nuevas tienen que coincidir", () => {
    const r = validarFormCuenta(form({ claveNueva: "nueva-clave-1234", claveNueva2: "nueva-clave-1235" }), "ana");
    expect(r.errores).toEqual({ claveNueva2: "Las contraseñas nuevas no coinciden." });
    expect(r.cuerpo).toBeNull();
  });
  it("repetir la contraseña sin escribir la nueva", () => {
    expect(validarFormCuenta(form({ claveNueva2: "algo-largo-12345" }), "ana").errores.claveNueva).toBe("Escribí la contraseña nueva.");
  });
  it.each([
    ["muy corto", "ab", "El usuario debe tener entre 3 y 40 caracteres."],
    ["con espacio", "pe queña", "El usuario solo puede llevar letras, números y los símbolos . _ - (sin espacios)."],
  ])("usuario nuevo %s", (_n, usuarioNuevo, msg) => {
    const r = validarFormCuenta(form({ usuarioNuevo }), "ana");
    expect(r.errores).toEqual({ usuarioNuevo: msg });
    expect(r.cuerpo).toBeNull();
  });
  it("sin nada que cambiar (o usuario igual al actual, aunque venga en NFD) → error general", () => {
    const msg = "Escribí una contraseña nueva o un usuario nuevo para cambiar.";
    expect(validarFormCuenta(form(), "ana")).toEqual({ errores: { general: msg }, cuerpo: null });
    expect(validarFormCuenta(form({ usuarioNuevo: "ana" }), "ana").errores).toEqual({ general: msg });
    expect(validarFormCuenta(form({ usuarioNuevo: "pequen\u0303adisas" }), "pequeñadisas").errores).toEqual({ general: msg });
  });
  it("reporta todos los errores de campo juntos (sin error general)", () => {
    const r = validarFormCuenta(form({ claveActual: "", usuarioNuevo: "x", claveNueva: "corta", claveNueva2: "otra" }), "ana");
    expect(Object.keys(r.errores).sort()).toEqual(["claveActual", "claveNueva", "usuarioNuevo"]); // la coincidencia se revisa recién con una contraseña nueva válida
  });
});

describe("mensajeCuenta", () => {
  it("401 'No autorizado' = sesión vencida; cualquier otro 401 = contraseña actual incorrecta", () => {
    expect(mensajeCuenta(401, { error: "No autorizado" })).toEqual({ tipo: "sesion", mensaje: "Tu sesión venció. Ingresá de nuevo." });
    expect(mensajeCuenta(401, { error: "La contraseña actual no es correcta" })).toEqual({ tipo: "clave-actual", mensaje: "La contraseña actual no es correcta." });
    expect(mensajeCuenta(401, null).tipo).toBe("clave-actual");
  });
  it("429: bloqueo de 15 minutos", () => {
    expect(mensajeCuenta(429, {})).toEqual({ tipo: "bloqueado", mensaje: "Demasiados intentos fallidos. Esperá 15 minutos y probá de nuevo." });
  });
  it("400 muestra los detalles del servidor; sin detalles usa el error o un texto por defecto", () => {
    expect(mensajeCuenta(400, { error: "Datos inválidos", detalles: ["El usuario debe tener entre 3 y 40 caracteres."] })).toEqual({
      tipo: "validacion",
      mensaje: "El usuario debe tener entre 3 y 40 caracteres.",
    });
    expect(mensajeCuenta(400, { error: "No hay nada para cambiar" }).mensaje).toBe("No hay nada para cambiar");
    expect(mensajeCuenta(400, null).mensaje).toBe("Hay datos que no son válidos.");
  });
  it("409, 503, sin conexión y otros", () => {
    expect(mensajeCuenta(409, {})).toEqual({ tipo: "conflicto", mensaje: "La cuenta cambió mientras tanto. Ingresá de nuevo e intentá otra vez." });
    expect(mensajeCuenta(503, {}).tipo).toBe("no-configurado");
    expect(mensajeCuenta(0, null)).toEqual({ tipo: "red", mensaje: "No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo." });
    expect(mensajeCuenta(500, "<html>")).toEqual({ tipo: "otro", mensaje: "Algo salió mal (error 500). Intentá de nuevo." });
  });
  it("nunca devuelve la contraseña aunque el servidor la repitiera", () => {
    expect(mensajeCuenta(401, { error: "mi-clave-secreta" }).mensaje).not.toContain("mi-clave-secreta");
  });
});
