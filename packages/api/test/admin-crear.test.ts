import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { leerCuenta } from "@dv/db";
import { CuentaCambioSchema } from "@dv/schema";
import { hashearClave, verificarClave } from "../src/index";
import { dbMigrada } from "../../db/test/helpers";
// @ts-expect-error módulo .mjs sin tipos
import { argumentosWrangler, explicarFalloWrangler, ocultar, sqlCuenta, validarClave, validarUsuario } from "../../../scripts/admin-crear-lib.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const correr = (script: string, entrada: string, args: string[] = []) =>
  spawnSync(process.execPath, [resolve(RAIZ, "scripts", script), ...args], { input: entrada, encoding: "utf8", cwd: RAIZ });

describe("pnpm admin:crear — validación (mismas reglas que la API)", () => {
  it("usuario: recorta, pasa a NFC y devuelve el valor normalizado", () => {
    expect(validarUsuario("  pequen\u0303adisas ")).toEqual({ ok: true, usuario: "pequeñadisas" });
    expect(validarUsuario("Zoë_2.0-x")).toEqual({ ok: true, usuario: "Zoë_2.0-x" });
  });
  it.each(["", "ab", "a".repeat(41), "con espacio", "pepe!", "o'brien", "x;DROP", "a/b", "tab\tx"])("usuario inválido %j", (u) => {
    const r = validarUsuario(u);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/usuario/i);
  });
  it("contraseña: 12 caracteres alcanzan, 11 no, más de 200 no; se cuentan caracteres (no bytes)", () => {
    expect(validarClave("123456789012")).toEqual({ ok: true });
    expect(validarClave("ñ".repeat(12))).toEqual({ ok: true });
    expect(validarClave("12345678901")).toEqual({ ok: false, error: "La contraseña debe tener al menos 12 caracteres (tiene 11)." });
    expect(validarClave("a".repeat(201)).ok).toBe(false);
  });
  it("paridad con CuentaCambioSchema (API y panel) para usuario y contraseña", () => {
    const usuarios = ["pequeñadisas", "abc", "ab", "a".repeat(40), "a".repeat(41), "con espacio", "o'brien", "日本語", "x_y.z-1", "pepe!", "  ana  ", "pequen\u0303adisas"];
    for (const u of usuarios) {
      const schema = CuentaCambioSchema.safeParse({ claveActual: "x", usuarioNuevo: u });
      expect(validarUsuario(u).ok, u).toBe(schema.success);
      if (schema.success) expect(validarUsuario(u).usuario).toBe(schema.data.usuarioNuevo);
    }
    for (const c of ["", "a".repeat(11), "a".repeat(12), "ñ".repeat(12), "a".repeat(200), "a".repeat(201)]) {
      expect(validarClave(c).ok, String(c.length)).toBe(CuentaCambioSchema.safeParse({ claveActual: "x", claveNueva: c }).success);
    }
  });
});

describe("pnpm admin:crear — SQL", () => {
  it("crea la fila (version 1) y, al repetir, la reemplaza subiendo la version; el hash con \\$ y base64 llega intacto", async () => {
    const db = dbMigrada();
    try {
      const h1 = await hashearClave("clave-uno-larga-1", { iteraciones: 1000 });
      db.exec(sqlCuenta("pequeñadisas", h1));
      const a = await leerCuenta(db);
      expect(a).toMatchObject({ usuario: "pequeñadisas", claveHash: h1, version: 1 });
      expect(a!.actualizado).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
      expect(await verificarClave("clave-uno-larga-1", a!.claveHash)).toBe(true);
      const h2 = await hashearClave("clave-dos-larga-22", { iteraciones: 1000 });
      db.exec(sqlCuenta("otro.usuario", h2));
      const b = await leerCuenta(db);
      expect(b).toMatchObject({ usuario: "otro.usuario", claveHash: h2, version: 2 });
      expect(await db.prepare("SELECT COUNT(*) AS n FROM admin_cuenta").first()).toEqual({ n: 1 });
    } finally {
      db.close();
    }
  });
  it("es una sola sentencia con valores entre comillas simples", () => {
    const sql = sqlCuenta("ana", "pbkdf2$1000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
    expect(sql.startsWith("INSERT INTO admin_cuenta")).toBe(true);
    expect(sql).toContain("'ana'");
    expect(sql).toContain("'pbkdf2$1000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='");
    expect(sql.match(/;/g)).toHaveLength(1);
  });
  it.each(["o'brien", "x'); DROP TABLE admin_cuenta; --", "con espacio", "", "  ana"])("nunca arma SQL con un usuario sin validar (%j)", (u) => {
    expect(() => sqlCuenta(u, "pbkdf2$1000$AAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAA==")).toThrow();
  });
  it.each(["", "x", "pbkdf2$1000$a'b$c", "pbkdf2$1000$AAAA$AAAA'); DROP TABLE x;--", "md5$1$AA$AA"])("ni con un hash de formato inválido (%j)", (h) => {
    expect(() => sqlCuenta("ana", h)).toThrow();
  });
  it("wrangler: lista de argumentos sin shell; --remote por defecto y --local con el flag", () => {
    expect(argumentosWrangler({ local: false, sql: "S" })).toEqual(["d1", "execute", "DB", "--remote", "--command", "S"]);
    expect(argumentosWrangler({ local: true, sql: "S" })).toEqual(["d1", "execute", "DB", "--local", "--command", "S"]);
  });
});

describe("pnpm admin:crear — mensajes de error de wrangler", () => {
  it.each([
    "✘ [ERROR] You are not authenticated. Please run `wrangler login`.",
    "In a non-interactive environment, it's necessary to set a CLOUDFLARE_API_TOKEN environment variable",
    "Authentication error [code: 10000]",
  ])("sin sesión de Cloudflare (%s) → explica npx wrangler login", (salida) => {
    const m = explicarFalloWrangler(salida);
    expect(m).toContain("npx wrangler login");
    expect(m).toContain("Cloudflare");
  });
  it("tabla inexistente → indica la migración correcta según local o remoto", () => {
    expect(explicarFalloWrangler("SQLITE_ERROR: no such table: admin_cuenta")).toContain("npx wrangler d1 migrations apply DB --remote");
    expect(explicarFalloWrangler("no such table: admin_cuenta", { local: true })).toContain("pnpm db:migrar");
  });
  it("en local no sugiere iniciar sesión en Cloudflare", () => {
    expect(explicarFalloWrangler("not authenticated", { local: true })).not.toContain("wrangler login");
  });
  it("error desconocido → detalle recortado, con el hash y el SQL ocultos", () => {
    const hash = "pbkdf2$30000$QUJDREVGR0hJSktMTU5PUA==$SECRETOSECRETOSECRETO";
    const sql = `INSERT ... '${hash}' ...`;
    const m = explicarFalloWrangler(`algo raro\n${sql}\nfin`, { secretos: [hash, sql] });
    expect(m).toContain("algo raro");
    expect(m).not.toContain("SECRETOSECRETO");
    expect(m).toContain("[oculto]");
  });
  it("ocultar reemplaza todas las apariciones y tolera secretos vacíos", () => {
    expect(ocultar("a X b X", ["X", ""])).toBe("a [oculto] b [oculto]");
  });
});

describe("pnpm admin:crear — comando (entrada sin terminal)", () => {
  it("usuario inválido → error en español, código 1, sin llegar a wrangler", () => {
    const r = correr("admin-crear.mjs", "con espacio\nuna-clave-bien-larga-2024\n", ["--local"]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("El usuario solo puede llevar letras");
    expect(r.stdout).toBe("");
  });
  it("contraseña corta → error, código 1, y la contraseña no se imprime", () => {
    const r = correr("admin-crear.mjs", "pequeñadisas\ncorta-123\n", ["--local"]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("al menos 12 caracteres");
    expect(r.stdout + r.stderr).not.toContain("corta-123");
  });
  it("sin contraseña (solo usuario) → error", () => {
    const r = correr("admin-crear.mjs", "pequeñadisas\n", ["--local"]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("contraseña");
  });
});

describe("pnpm admin:secreto", () => {
  it("canalizado imprime 32 bytes aleatorios en base64, sin salto de línea; cada corrida es distinta", () => {
    const a = correr("admin-secreto.mjs", "");
    const b = correr("admin-secreto.mjs", "");
    expect(a.status).toBe(0);
    expect(a.stdout).toMatch(/^[A-Za-z0-9+/]{43}=$/);
    expect(Buffer.from(a.stdout, "base64")).toHaveLength(32);
    expect(a.stdout).not.toBe(b.stdout);
  });
});

describe("package.json", () => {
  const scripts = JSON.parse(readFileSync(resolve(RAIZ, "package.json"), "utf8")).scripts as Record<string, string>;
  it("admin:crear y admin:secreto existen; admin:clave se reemplazó", () => {
    expect(scripts["admin:crear"]).toBe("node scripts/admin-crear.mjs");
    expect(scripts["admin:secreto"]).toBe("node scripts/admin-secreto.mjs");
    expect(scripts["admin:clave"]).toBeUndefined();
  });
});
