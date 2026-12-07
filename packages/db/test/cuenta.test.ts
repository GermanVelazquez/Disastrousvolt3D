import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { actualizarCuenta, guardarCuenta, leerCuenta, todas } from "../src/index";
import { dbMigrada } from "./helpers";

let db: ReturnType<typeof dbMigrada>;
beforeEach(() => {
  db = dbMigrada();
});
afterEach(() => db.close());

const T0 = Date.UTC(2025, 0, 2, 3, 4, 5);

describe("migración 0004: admin_cuenta", () => {
  it("columnas: id, usuario, clave_hash, version, actualizado", async () => {
    const cols = await todas<{ name: string }>(db, "PRAGMA table_info(admin_cuenta)");
    expect(cols.map((c) => c.name).sort()).toEqual(["actualizado", "clave_hash", "id", "usuario", "version"]);
  });
  it("es de una sola fila: solo se admite id = 1", () => {
    db.exec("INSERT INTO admin_cuenta (id, usuario, clave_hash, actualizado) VALUES (1, 'a', 'h', 'x')");
    expect(() => db.exec("INSERT INTO admin_cuenta (id, usuario, clave_hash, actualizado) VALUES (2, 'b', 'h', 'x')")).toThrow();
    expect(() => db.exec("INSERT INTO admin_cuenta (id, usuario, clave_hash, actualizado) VALUES (1, 'b', 'h', 'x')")).toThrow();
  });
  it("version arranca en 1 por defecto", async () => {
    db.exec("INSERT INTO admin_cuenta (id, usuario, clave_hash, actualizado) VALUES (1, 'a', 'h', 'x')");
    expect((await todas<{ version: number }>(db, "SELECT version FROM admin_cuenta"))[0].version).toBe(1);
  });
});

describe("repositorio de la cuenta", () => {
  it("sin fila → null", async () => {
    expect(await leerCuenta(db)).toBeNull();
  });

  it("guardarCuenta crea la fila con version 1", async () => {
    const c = await guardarCuenta(db, { usuario: "pequeñadisas", claveHash: "pbkdf2$1$a$b" }, T0);
    expect(c).toEqual({ usuario: "pequeñadisas", claveHash: "pbkdf2$1$a$b", version: 1, actualizado: new Date(T0).toISOString() });
    expect(await leerCuenta(db)).toEqual(c);
  });

  it("guardarCuenta sobre una fila existente la reemplaza e incrementa la version (sigue habiendo una sola fila)", async () => {
    await guardarCuenta(db, { usuario: "uno", claveHash: "h1" }, T0);
    const c = await guardarCuenta(db, { usuario: "dos", claveHash: "h2" }, T0 + 1000);
    expect(c).toEqual({ usuario: "dos", claveHash: "h2", version: 2, actualizado: new Date(T0 + 1000).toISOString() });
    expect(await todas(db, "SELECT id FROM admin_cuenta")).toEqual([{ id: 1 }]);
    expect((await guardarCuenta(db, { usuario: "dos", claveHash: "h3" })).version).toBe(3);
  });

  it("actualizarCuenta cambia solo lo indicado, incrementa la version y devuelve la cuenta nueva", async () => {
    await guardarCuenta(db, { usuario: "uno", claveHash: "h1" }, T0);
    const a = await actualizarCuenta(db, 1, { claveHash: "h2" }, T0 + 5);
    expect(a).toEqual({ usuario: "uno", claveHash: "h2", version: 2, actualizado: new Date(T0 + 5).toISOString() });
    const b = await actualizarCuenta(db, 2, { usuario: "tres" }, T0 + 6);
    expect(b).toMatchObject({ usuario: "tres", claveHash: "h2", version: 3 });
    const c = await actualizarCuenta(db, 3, { usuario: "cuatro", claveHash: "h4" });
    expect(c).toMatchObject({ usuario: "cuatro", claveHash: "h4", version: 4 });
    expect(await leerCuenta(db)).toEqual(c);
  });

  it("actualizarCuenta con una version vieja (otro cambio ganó) → null y no toca nada", async () => {
    const base = await guardarCuenta(db, { usuario: "uno", claveHash: "h1" }, T0);
    await actualizarCuenta(db, 1, { claveHash: "h2" });
    expect(await actualizarCuenta(db, 1, { usuario: "intruso", claveHash: "h9" })).toBeNull();
    expect(await leerCuenta(db)).toMatchObject({ usuario: "uno", claveHash: "h2", version: 2 });
    expect(base.version).toBe(1);
  });

  it("actualizarCuenta sin fila → null y no crea nada", async () => {
    expect(await actualizarCuenta(db, 1, { claveHash: "h" })).toBeNull();
    expect(await leerCuenta(db)).toBeNull();
  });
});
