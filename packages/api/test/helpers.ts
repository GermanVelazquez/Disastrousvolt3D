import type { R2Like } from "../src/index";
import { dbMigrada, FIXTURE_SQL } from "../../db/test/helpers";

export { FIXTURE_SQL };

export function dbConDatos() {
  const db = dbMigrada();
  db.exec(FIXTURE_SQL);
  return db;
}

/** R2 falso en memoria; `list` pagina de a 2 para ejercitar el cursor. */
export function r2Falso() {
  const objetos = new Map<string, { bytes: Uint8Array; tipo?: string; subido?: Date }>();
  const r2: R2Like & { objetos: typeof objetos; fallar?: boolean } = {
    objetos,
    async put(clave, valor, opciones) {
      objetos.set(clave, { bytes: new Uint8Array(await new Response(valor as BodyInit).arrayBuffer()), tipo: opciones?.httpMetadata?.contentType, subido: new Date() });
      return null;
    },
    async get(clave) {
      return objetos.has(clave) ? { key: clave } : null;
    },
    async delete(claves) {
      if (r2.fallar) throw new Error("R2 caído");
      for (const k of Array.isArray(claves) ? claves : [claves]) objetos.delete(k);
    },
    async list(opciones) {
      const todas = [...objetos.keys()].filter((k) => k.startsWith(opciones?.prefix ?? "")).sort();
      const desde = opciones?.cursor ? Number(opciones.cursor) : 0;
      const pagina = todas.slice(desde, desde + 2);
      const truncated = desde + 2 < todas.length;
      return { objects: pagina.map((key) => ({ key, uploaded: objetos.get(key)!.subido })), truncated, cursor: truncated ? String(desde + 2) : undefined };
    },
  };
  return r2;
}

export const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
export const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
export const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 9, 9]);
