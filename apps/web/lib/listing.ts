import { MATERIALES, type Categoria, type Material, type Producto } from "@dv/schema";
import { descuento } from "./format";

export type Orden = "rel" | "asc" | "desc" | "off";
export const ORDENES: { valor: Orden; etiqueta: string }[] = [
  { valor: "rel", etiqueta: "Más relevantes" },
  { valor: "asc", etiqueta: "Menor precio" },
  { valor: "desc", etiqueta: "Mayor precio" },
  { valor: "off", etiqueta: "Mayor descuento" },
];

export type Filtros = {
  retiro: boolean;
  pers: boolean;
  materiales: Material[];
  min: number | null;
  max: number | null;
  color: string | null;
  orden: Orden;
};

export const FILTROS_VACIOS: Filtros = { retiro: false, pers: false, materiales: [], min: null, max: null, color: null, orden: "rel" };

const num = (v: string | null): number | null => {
  if (v === null || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
};

export function leerFiltros(sp: URLSearchParams): Filtros {
  const orden = sp.get("orden");
  const mats = (sp.get("mat") ?? "").split(",").filter((m): m is Material => (MATERIALES as readonly string[]).includes(m));
  return {
    retiro: sp.get("retiro") === "1",
    pers: sp.get("pers") === "1",
    materiales: mats,
    min: num(sp.get("min")),
    max: num(sp.get("max")),
    color: sp.get("color") || null,
    orden: orden === "asc" || orden === "desc" || orden === "off" ? orden : "rel",
  };
}

/** Devuelve el query string (sin "?"); vacío si no hay filtros. */
export function escribirFiltros(f: Filtros): string {
  const sp = new URLSearchParams();
  if (f.retiro) sp.set("retiro", "1");
  if (f.pers) sp.set("pers", "1");
  if (f.materiales.length) sp.set("mat", f.materiales.join(","));
  if (f.min !== null) sp.set("min", String(f.min));
  if (f.max !== null) sp.set("max", String(f.max));
  if (f.color) sp.set("color", f.color);
  if (f.orden !== "rel") sp.set("orden", f.orden);
  return sp.toString();
}

export function hayFiltros(f: Filtros): boolean {
  return escribirFiltros({ ...f, orden: "rel" }) !== "";
}

export function aplicar(productos: Producto[], f: Filtros): Producto[] {
  const r = productos.filter(
    (p) =>
      (!f.retiro || p.retiroInmediato) &&
      (!f.pers || p.personalizable) &&
      (f.materiales.length === 0 || f.materiales.includes(p.material)) &&
      (f.min === null || p.precio >= f.min) &&
      (f.max === null || p.precio <= f.max) &&
      (!f.color || p.colores.some((c) => c.id === f.color)),
  );
  const cmp: Record<Orden, (a: Producto, b: Producto) => number> = {
    rel: (a, b) => a.orden - b.orden,
    asc: (a, b) => a.precio - b.precio,
    desc: (a, b) => b.precio - a.precio,
    off: (a, b) => (descuento(b) ?? 0) - (descuento(a) ?? 0),
  };
  return [...r].sort(cmp[f.orden]);
}

export function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/** Raíz simple para que plural y singular coincidan: "lamparas" → "lampara", "flores" → "flor". */
function raiz(palabra: string): string {
  if (palabra.length > 4 && /[^aeiou]es$/.test(palabra)) return palabra.slice(0, -2);
  if (palabra.length > 3 && palabra.endsWith("s")) return palabra.slice(0, -1);
  return palabra;
}

/**
 * Búsqueda sin tildes ni mayúsculas, tolerante a plurales. Todas las palabras tienen que aparecer
 * en el título, la descripción, la categoría o el material. Primero van los que coinciden en el título.
 */
export function buscar(productos: Producto[], categorias: Categoria[], q: string): Producto[] {
  const raices = normalizar(q).split(/\s+/).filter(Boolean).map(raiz);
  if (raices.length === 0) return [];
  const puntuados = productos.flatMap((p) => {
    const cat = p.categorias.map((id) => categorias.find((c) => c.id === id)?.nombre ?? "").join(" ");
    const titulo = normalizar(p.titulo);
    const todo = normalizar(`${p.titulo} ${p.descripcionCorta} ${p.descripcion} ${cat} ${p.material}`);
    if (!raices.every((r) => todo.includes(r))) return [];
    const enTitulo = raices.filter((r) => titulo.includes(r)).length;
    return [{ p, enTitulo }];
  });
  return puntuados.sort((a, b) => b.enTitulo - a.enTitulo || a.p.orden - b.p.orden).map((x) => x.p);
}
