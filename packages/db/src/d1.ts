/**
 * Subconjunto mínimo de la API de D1 que usa el código. Lo cumple `D1Database` de Cloudflare
 * y el adaptador de `node:sqlite` de los tests.
 */
export interface D1ResultLike {
  success?: boolean;
  results?: unknown[];
  meta?: { last_row_id?: number; changes?: number; [k: string]: unknown };
}

export interface D1PreparedLike {
  bind(...valores: unknown[]): D1PreparedLike;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<{ results: T[] }>;
  run(): Promise<D1ResultLike>;
}

export interface D1Like {
  prepare(sql: string): D1PreparedLike;
  batch(sentencias: D1PreparedLike[]): Promise<D1ResultLike[]>;
}

/** Devuelve todas las filas de una consulta. */
export async function todas<T>(db: D1Like, sql: string, ...params: unknown[]): Promise<T[]> {
  const { results } = await db.prepare(sql).bind(...params).all<T>();
  return results;
}

/** Devuelve la primera fila (o null). */
export async function una<T>(db: D1Like, sql: string, ...params: unknown[]): Promise<T | null> {
  return db.prepare(sql).bind(...params).first<T>();
}
