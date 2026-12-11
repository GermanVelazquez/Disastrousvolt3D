/**
 * Borrador (migración 0006): modelos que la extensión de Chrome guarda desde sitios de terceros (link, título y una foto
 * de referencia en R2, `borrador/<uuid>.<ext>`). Cada guardado es una fila nueva; los repetidos se avisan, no se impiden.
 */
import type { BorradorItem, BorradorRepetido } from "@dv/schema";
import type { D1Like } from "./d1";
import { todas, una } from "./d1";
import { ErrorRepo } from "./admin";

const LOCALE = /^\/[a-z]{2}(?:-[a-z]{2})?(?=\/|$)/i;

/**
 * Link normalizado para detectar repetidos (solo servidor): host en minúsculas sin `www.`, ruta sin query, hash ni barra final
 * y sin el primer segmento de idioma (`/es`, `/en`, `/pt-br`, cualquier `/xx` o `/xx-yy`). Casos especiales:
 * makerworld.com `/models/<n>…`, printables.com `/model/<n>…` y thingiverse.com `/thing:<n>…` se reducen al id.
 * Devuelve null si no es una URL http(s).
 */
export function linkClave(link: string): string | null {
  let u: URL;
  try {
    u = new URL(link.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  const host = u.host.toLowerCase().replace(/^www\./, "");
  let ruta = u.pathname.replace(LOCALE, "").replace(/\/+$/, "");
  const especial =
    host === "makerworld.com" ? /^\/models\/(\d+)/.exec(ruta)
    : host === "printables.com" ? /^\/model\/(\d+)/.exec(ruta)
    : host === "thingiverse.com" ? /^\/thing:(\d+)/.exec(ruta)
    : null;
  if (especial) ruta = ruta.slice(0, especial[0].length);
  return host + ruta;
}

interface Fila {
  id: number;
  link: string;
  titulo: string;
  foto: string | null;
  creado: string;
  repetido?: number;
}

const COLUMNAS = `b.id, b.link, b.titulo, b.foto, b.creado,
  EXISTS (SELECT 1 FROM borrador o WHERE o.link_clave = b.link_clave AND o.id <> b.id) AS repetido`;

const fotoUrl = (foto: string | null) => (foto ? `/fotos/${foto}` : null);
const deFila = (f: Fila): BorradorItem => ({ id: f.id, link: f.link, titulo: f.titulo, fotoUrl: fotoUrl(f.foto), creado: f.creado, repetido: f.repetido === 1 });

/** Todos, más nuevos primero. */
export async function listarBorrador(db: D1Like): Promise<BorradorItem[]> {
  return (await todas<Fila>(db, `SELECT ${COLUMNAS} FROM borrador b ORDER BY b.id DESC`)).map(deFila);
}

export async function obtenerBorrador(db: D1Like, id: number): Promise<BorradorItem & { foto: string | null }> {
  const f = await una<Fila>(db, `SELECT ${COLUMNAS} FROM borrador b WHERE b.id = ?`, id);
  if (!f) throw new ErrorRepo("no-existe", "No existe");
  return { ...deFila(f), foto: f.foto };
}

/** Siempre inserta una fila nueva (nunca pisa otra). `link` tiene que ser http(s) (el llamador ya lo validó). */
export async function crearBorrador(db: D1Like, datos: { link: string; titulo: string; foto: string | null }): Promise<BorradorItem> {
  const clave = linkClave(datos.link);
  if (clave === null) throw new ErrorRepo("validacion", "Datos inválidos", ["link: tiene que ser una dirección http o https"]);
  const r = await db.prepare("INSERT INTO borrador (link, link_clave, titulo, foto) VALUES (?, ?, ?, ?)").bind(datos.link, clave, datos.titulo, datos.foto).run();
  const { foto: _foto, ...item } = await obtenerBorrador(db, Number(r.meta?.last_row_id));
  return item;
}

/** Guardados con el mismo link normalizado, más nuevo primero (lista vacía si el link no es válido). */
export async function buscarRepetidos(db: D1Like, link: string): Promise<BorradorRepetido[]> {
  const clave = linkClave(link);
  if (clave === null) return [];
  const filas = await todas<Fila>(db, "SELECT id, link, titulo, foto, creado FROM borrador WHERE link_clave = ? ORDER BY id DESC", clave);
  return filas.map((f) => ({ id: f.id, titulo: f.titulo, creado: f.creado, fotoUrl: fotoUrl(f.foto) }));
}

/** Borra la fila; la foto de R2 la borra el llamador (mejor esfuerzo). No existe → ErrorRepo no-existe. */
export async function borrarBorrador(db: D1Like, id: number): Promise<void> {
  await obtenerBorrador(db, id);
  await db.prepare("DELETE FROM borrador WHERE id = ?").bind(id).run();
}
