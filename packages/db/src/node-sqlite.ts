/**
 * Adaptador de `node:sqlite` (Node 24) que implementa `D1Like`. Solo para tests y herramientas locales.
 * Se carga con `createRequire` para que el empaquetador de vitest no toque el módulo experimental.
 */
import { createRequire } from "node:module";
import type { D1Like, D1PreparedLike, D1ResultLike } from "./d1";

interface Stmt {
  get(...p: unknown[]): unknown;
  all(...p: unknown[]): unknown[];
  run(...p: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
}
interface SqliteDb {
  exec(sql: string): void;
  prepare(sql: string): Stmt;
  close(): void;
}

export interface D1NodeSqlite extends D1Like {
  /** Ejecuta SQL crudo (varias sentencias): migraciones y seed. */
  exec(sql: string): void;
  close(): void;
}

export function crearDbEnMemoria(): D1NodeSqlite {
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as {
    DatabaseSync: new (path: string) => SqliteDb;
  };
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON");

  const preparar = (sql: string, valores: unknown[] = []): D1PreparedLike => ({
    bind: (...v) => preparar(sql, v),
    first: async <T>() => (raw.prepare(sql).get(...valores) as T | undefined) ?? null,
    all: async <T>() => ({ results: raw.prepare(sql).all(...valores) as T[] }),
    run: async (): Promise<D1ResultLike> => {
      const r = raw.prepare(sql).run(...valores);
      return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
    },
  });

  return {
    prepare: (sql) => preparar(sql),
    batch: async (sentencias) => {
      raw.exec("BEGIN");
      try {
        const out: D1ResultLike[] = [];
        for (const s of sentencias) out.push(await s.run());
        raw.exec("COMMIT");
        return out;
      } catch (e) {
        raw.exec("ROLLBACK");
        throw e;
      }
    },
    exec: (sql) => raw.exec(sql),
    close: () => raw.close(),
  };
}
