import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BLOQUEO_LOGIN_MS, limpiarFallos, leerBloqueo, MAX_FALLOS_LOGIN, registrarFallo, todas } from "../src/index";
import { dbMigrada } from "./helpers";

let db: ReturnType<typeof dbMigrada>;
beforeEach(() => {
  db = dbMigrada();
});
afterEach(() => db.close());

const T0 = 1_700_000_000_000;

describe("bloqueo de login por IP (D1)", () => {
  it("la migración 0003 crea login_intentos", async () => {
    const cols = await todas<{ name: string }>(db, "PRAGMA table_info(login_intentos)");
    expect(cols.map((c) => c.name).sort()).toEqual(["bloqueado_hasta", "fallos", "ip", "ultimo"]);
  });

  it("sin fallos no hay bloqueo", async () => {
    expect(await leerBloqueo(db, "1.1.1.1", T0)).toBe(0);
  });

  it("4 fallos no bloquean; el 5º bloquea por 15 minutos", async () => {
    for (let i = 1; i < MAX_FALLOS_LOGIN; i++) {
      expect(await registrarFallo(db, "1.1.1.1", T0 + i)).toEqual({ fallos: i, bloqueadoHasta: 0 });
      expect(await leerBloqueo(db, "1.1.1.1", T0 + i)).toBe(0);
    }
    const r = await registrarFallo(db, "1.1.1.1", T0 + 10);
    expect(r).toEqual({ fallos: 5, bloqueadoHasta: T0 + 10 + 15 * 60 * 1000 });
    expect(BLOQUEO_LOGIN_MS).toBe(15 * 60 * 1000);
    expect(await leerBloqueo(db, "1.1.1.1", T0 + 11)).toBe(T0 + 10 + BLOQUEO_LOGIN_MS);
  });

  it("el bloqueo vence a los 15 minutos y el contador vuelve a empezar", async () => {
    for (let i = 0; i < 5; i++) await registrarFallo(db, "1.1.1.1", T0);
    const fin = T0 + BLOQUEO_LOGIN_MS;
    expect(await leerBloqueo(db, "1.1.1.1", fin - 1)).toBe(fin);
    expect(await leerBloqueo(db, "1.1.1.1", fin)).toBe(0);
    expect(await registrarFallo(db, "1.1.1.1", fin)).toEqual({ fallos: 1, bloqueadoHasta: 0 });
  });

  it("fallos viejos (más de 15 minutos sin fallar) no se acumulan", async () => {
    await registrarFallo(db, "1.1.1.1", T0);
    await registrarFallo(db, "1.1.1.1", T0 + 1000);
    expect(await registrarFallo(db, "1.1.1.1", T0 + 1000 + BLOQUEO_LOGIN_MS)).toEqual({ fallos: 1, bloqueadoHasta: 0 });
  });

  it("las IP son independientes", async () => {
    for (let i = 0; i < 5; i++) await registrarFallo(db, "1.1.1.1", T0);
    expect(await leerBloqueo(db, "2.2.2.2", T0 + 1)).toBe(0);
    expect(await registrarFallo(db, "2.2.2.2", T0 + 1)).toEqual({ fallos: 1, bloqueadoHasta: 0 });
  });

  it("un login correcto reinicia los fallos de esa IP", async () => {
    await registrarFallo(db, "1.1.1.1", T0);
    await registrarFallo(db, "1.1.1.1", T0);
    await limpiarFallos(db, "1.1.1.1");
    expect(await todas(db, "SELECT * FROM login_intentos")).toEqual([]);
    expect(await registrarFallo(db, "1.1.1.1", T0 + 5)).toEqual({ fallos: 1, bloqueadoHasta: 0 });
  });
});
