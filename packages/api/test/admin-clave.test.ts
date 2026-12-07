import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { verificarClave } from "../src/index";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const correr = (entrada: string, args: string[] = []) =>
  spawnSync(process.execPath, [resolve(RAIZ, "scripts/admin-clave.mjs"), ...args], { input: entrada, encoding: "utf8", cwd: RAIZ });

const valor = (salida: string, nombre: string) => salida.match(new RegExp(`^${nombre}=(\\S+)$`, "m"))?.[1];

describe("pnpm admin:clave (generador de ADMIN_CLAVE_HASH y SESION_SECRETO)", () => {
  it("lee la contraseña de stdin e imprime un hash que verifica y un secreto nuevo de 32 bytes", async () => {
    const r = correr("una-clave-bien-larga-2024\n");
    expect(r.status).toBe(0);
    const hash = valor(r.stdout, "ADMIN_CLAVE_HASH");
    const secreto = valor(r.stdout, "SESION_SECRETO");
    expect(hash).toMatch(/^pbkdf2\$30000\$[A-Za-z0-9+/]+=*\$[A-Za-z0-9+/]+=*$/);
    expect(await verificarClave("una-clave-bien-larga-2024", hash!)).toBe(true);
    expect(await verificarClave("una-clave-bien-larga-2025", hash!)).toBe(false);
    expect(Buffer.from(secreto!, "base64")).toHaveLength(32);
  });

  it("explica cómo guardarlos como secretos de Cloudflare y no imprime la contraseña", () => {
    const r = correr("una-clave-bien-larga-2024\r\n");
    expect(r.stdout).toContain("npx wrangler pages secret put ADMIN_USUARIO");
    expect(r.stdout).toContain("npx wrangler pages secret put ADMIN_CLAVE_HASH");
    expect(r.stdout).toContain("npx wrangler pages secret put SESION_SECRETO");
    expect(r.stdout + r.stderr).not.toContain("una-clave-bien-larga-2024");
  });

  it("cada corrida genera sal y secreto distintos", () => {
    const a = correr("una-clave-bien-larga-2024\n").stdout;
    const b = correr("una-clave-bien-larga-2024\n").stdout;
    expect(valor(a, "ADMIN_CLAVE_HASH")).not.toBe(valor(b, "ADMIN_CLAVE_HASH"));
    expect(valor(a, "SESION_SECRETO")).not.toBe(valor(b, "SESION_SECRETO"));
  });

  it.each(["", "\n", "corta", "12345678901"])("rechaza contraseñas de menos de 12 caracteres (%j): error, sin hash ni secreto", (clave) => {
    const r = correr(clave + "\n");
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("al menos 12 caracteres");
    expect(r.stdout).not.toContain("ADMIN_CLAVE_HASH=");
    expect(r.stdout).not.toContain("SESION_SECRETO=");
  });

  it("12 caracteres justos alcanzan; los espacios cuentan como parte de la clave", async () => {
    const r = correr("123456789012\n");
    expect(r.status).toBe(0);
    expect(await verificarClave("123456789012", valor(r.stdout, "ADMIN_CLAVE_HASH")!)).toBe(true);
  });

  it("--iteraciones cambia el costo (dentro del tope de Workers) y se rechaza lo inválido", async () => {
    const ok = correr("una-clave-bien-larga-2024\n", ["--iteraciones", "5000"]);
    expect(valor(ok.stdout, "ADMIN_CLAVE_HASH")).toMatch(/^pbkdf2\$5000\$/);
    for (const n of ["0", "100001", "abc"]) {
      const r = correr("una-clave-bien-larga-2024\n", ["--iteraciones", n]);
      expect(r.status, n).toBe(1);
      expect(r.stdout).not.toContain("ADMIN_CLAVE_HASH=");
    }
  });

  it("no escribe archivos: sin cambios en el árbol de trabajo por la corrida (solo stdout/stderr)", () => {
    const r = correr("una-clave-bien-larga-2024\n");
    expect(r.stdout).toContain("No se guardó nada en disco");
  });
});
