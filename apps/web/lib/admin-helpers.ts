import { BannerEntradaSchema, ProductoEntradaSchema, type BannerAdmin, type BannerEntrada, type Material, type ProductoEntrada } from "@dv/schema";

/** "Dragón Articulado" → "dragon-articulado" (máx. 60 caracteres). */
export function slugDesdeTitulo(titulo: string): string {
  const s = titulo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s.slice(0, 60).replace(/-+$/g, "");
}

export const LADO_MAYOR_FOTO = 1600;
/** Las fotos de banner van a todo el ancho del carrusel: se conservan más grandes. */
export const LADO_MAYOR_BANNER = 2000;

/** Tamaño final de una foto: el lado mayor no pasa de `max`, se mantiene la proporción y no se agranda. */
export function tamanoImagen(ancho: number, alto: number, max = LADO_MAYOR_FOTO): { ancho: number; alto: number } {
  const mayor = Math.max(ancho, alto);
  if (mayor <= max) return { ancho, alto };
  const k = max / mayor;
  return { ancho: Math.max(1, Math.round(ancho * k)), alto: Math.max(1, Math.round(alto * k)) };
}

/** Mueve el elemento `i` en `delta` lugares (-1 izquierda, +1 derecha) sin mutar; en los bordes no hace nada. */
export function moverElemento<T>(lista: T[], i: number, delta: number): T[] {
  const j = i + delta;
  if (i < 0 || i >= lista.length || j < 0 || j >= lista.length) return lista;
  const copia = [...lista];
  [copia[i], copia[j]] = [copia[j], copia[i]];
  return copia;
}

/** Texto sin tildes ni mayúsculas, para buscar. */
export const normalizar = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function filtrarProductos<T extends { id: string; titulo: string; categorias: string[] }>(lista: T[], q: string, categoria: string): T[] {
  const n = normalizar(q);
  return lista.filter((p) => (!categoria || p.categorias.includes(categoria)) && (!n || normalizar(p.titulo).includes(n) || p.id.includes(n)));
}

/** Suma la categoría al final (la primera es la principal) o la quita si ya estaba. */
export const alternarCategoria = (lista: string[], id: string): string[] => (lista.includes(id) ? lista.filter((c) => c !== id) : [...lista, id]);

/** Pasa la categoría al primer lugar (principal) sin tocar el orden de las demás. */
export const hacerPrincipal = (lista: string[], id: string): string[] => (lista.includes(id) ? [id, ...lista.filter((c) => c !== id)] : lista);

/** Reemplaza el elemento `i` (misma posición) sin mutar; posición inválida = igual. */
export function reemplazarElemento<T>(lista: T[], i: number, nuevo: T): T[] {
  if (i < 0 || i >= lista.length) return lista;
  const copia = [...lista];
  copia[i] = nuevo;
  return copia;
}

export function urlPedidos(estado: string, q: string): string {
  const p: string[] = [];
  if (estado) p.push(`estado=${encodeURIComponent(estado)}`);
  if (q.trim()) p.push(`q=${encodeURIComponent(q.trim())}`);
  return "/api/admin/pedidos" + (p.length ? "?" + p.join("&") : "");
}

// ---- Formulario de producto (los números viajan como texto mientras se escriben) ----

export type ProductoForm = {
  id: string;
  /** La primera es la principal. */
  categorias: string[];
  titulo: string;
  descripcionCorta: string;
  descripcion: string;
  precio: string;
  precioAnterior: string;
  material: Material;
  colores: string[];
  personalizable: boolean;
  retiroInmediato: boolean;
  destacado: boolean;
  dimensiones: string;
  pesoKg: string;
  paqueteAlto: string;
  paqueteAncho: string;
  paqueteLargo: string;
  fotos: string[];
  orden: string;
  activo: boolean;
};

export const productoVacio = (categoria = ""): ProductoForm => ({
  id: "",
  categorias: categoria ? [categoria] : [],
  titulo: "",
  descripcionCorta: "",
  descripcion: "",
  precio: "",
  precioAnterior: "",
  material: "PLA",
  colores: [],
  personalizable: false,
  retiroInmediato: false,
  destacado: false,
  dimensiones: "",
  pesoKg: "",
  paqueteAlto: "",
  paqueteAncho: "",
  paqueteLargo: "",
  fotos: [],
  orden: "0",
  activo: true,
});

const aTexto = (n: number | null | undefined): string => (n === null || n === undefined ? "" : String(n));

export function productoAForm(p: ProductoEntrada): ProductoForm {
  return {
    id: p.id,
    categorias: [...p.categorias],
    titulo: p.titulo,
    descripcionCorta: p.descripcionCorta,
    descripcion: p.descripcion,
    precio: aTexto(p.precio),
    precioAnterior: aTexto(p.precioAnterior),
    material: p.material,
    colores: [...p.colores],
    personalizable: p.personalizable,
    retiroInmediato: p.retiroInmediato,
    destacado: p.destacado,
    dimensiones: p.dimensiones,
    pesoKg: aTexto(p.pesoKg),
    paqueteAlto: aTexto(p.paqueteCm?.alto),
    paqueteAncho: aTexto(p.paqueteCm?.ancho),
    paqueteLargo: aTexto(p.paqueteCm?.largo),
    fotos: [...p.fotos],
    orden: p.orden === 0 ? "0" : aTexto(p.orden),
    activo: p.activo,
  };
}

/** "1,5" y "1.5" valen lo mismo; vacío → NaN. */
export const numero = (s: string): number => (s.trim() === "" ? NaN : Number(s.trim().replace(",", ".")));

export const ETIQUETA_CAMPO: Record<string, string> = {
  id: "Identificador",
  categorias: "Categorías",
  titulo: "Título",
  descripcionCorta: "Descripción corta",
  descripcion: "Descripción",
  precio: "Precio",
  precioAnterior: "Precio anterior",
  material: "Material",
  colores: "Colores",
  dimensiones: "Dimensiones",
  pesoKg: "Peso",
  paqueteCm: "Paquete",
  fotos: "Fotos",
  orden: "Orden",
};

export type ResultadoForm = { ok: true; producto: ProductoEntrada } | { ok: false; errores: string[] };

export function formAProducto(f: ProductoForm): ResultadoForm {
  const errores: string[] = [];
  const precio = numero(f.precio);
  if (!Number.isInteger(precio) || precio <= 0) errores.push("Precio: ingresá un número entero mayor que 0.");
  let precioAnterior: number | null = null;
  if (f.precioAnterior.trim() !== "") {
    precioAnterior = numero(f.precioAnterior);
    if (!Number.isInteger(precioAnterior) || precioAnterior <= 0) {
      errores.push("Precio anterior: ingresá un número entero mayor que 0, o dejalo vacío.");
      precioAnterior = null;
    }
  }
  let pesoKg: number | null = null;
  if (f.pesoKg.trim() !== "") {
    pesoKg = numero(f.pesoKg);
    if (!(pesoKg > 0)) {
      errores.push("Peso: ingresá un número mayor que 0 (en kg), o dejalo vacío.");
      pesoKg = null;
    }
  }
  let paqueteCm: ProductoEntrada["paqueteCm"] = null;
  const medidas = [f.paqueteAlto, f.paqueteAncho, f.paqueteLargo];
  const llenas = medidas.filter((m) => m.trim() !== "").length;
  if (llenas === 1 || llenas === 2) errores.push("Paquete: completá alto, ancho y largo, o dejá los tres vacíos.");
  else if (llenas === 3) {
    const [alto, ancho, largo] = medidas.map(numero);
    if (![alto, ancho, largo].every((n) => n > 0)) errores.push("Paquete: las medidas tienen que ser números mayores que 0 (en cm).");
    else paqueteCm = { alto, ancho, largo };
  }
  const orden = f.orden.trim() === "" ? 0 : numero(f.orden);
  if (!Number.isInteger(orden)) errores.push("Orden: ingresá un número entero.");

  const candidato = {
    id: f.id.trim(),
    categorias: f.categorias,
    titulo: f.titulo,
    descripcionCorta: f.descripcionCorta,
    descripcion: f.descripcion,
    precio,
    precioAnterior,
    material: f.material,
    colores: f.colores,
    personalizable: f.personalizable,
    retiroInmediato: f.retiroInmediato,
    destacado: f.destacado,
    dimensiones: f.dimensiones,
    pesoKg,
    paqueteCm,
    fotos: f.fotos,
    orden,
    activo: f.activo,
  };
  if (errores.length > 0) return { ok: false, errores };
  const r = ProductoEntradaSchema.safeParse(candidato);
  if (r.success) return { ok: true, producto: r.data };
  const msgs = r.error.issues.map((i) => {
    const campo = ETIQUETA_CAMPO[String(i.path[0] ?? "")] ?? String(i.path[0] ?? "Producto");
    const vacio = i.path[0] === "titulo" && !f.titulo.trim();
    return `${campo}: ${vacio ? "es obligatorio" : i.message}`;
  });
  return { ok: false, errores: [...new Set(msgs)] };
}

// ---- Formulario de banner ----

export type BannerForm = {
  /** Clave de R2 de la foto (`banners/<uuid>.webp`) o null. */
  imagen: string | null;
  /** URL para mostrar la foto (solo vista previa). */
  imagenUrl: string | null;
  etiqueta: string;
  titulo: string;
  texto: string;
  boton: string;
  /** "" = sin link. */
  categoria: string;
  colorFondo: string;
  colorTexto: string;
  orden: string;
  activo: boolean;
  /** Punto de foco para el celular (0–100). */
  focoMovil: number;
};

export const bannerVacio = (): BannerForm => ({
  imagen: null,
  imagenUrl: null,
  etiqueta: "",
  titulo: "",
  texto: "",
  boton: "",
  categoria: "",
  colorFondo: "#F6EBCB",
  colorTexto: "#2A2419",
  orden: "0",
  activo: true,
  focoMovil: 50,
});

export const bannerAForm = (b: BannerAdmin): BannerForm => ({
  imagen: b.imagen,
  imagenUrl: b.imagenUrl,
  etiqueta: b.etiqueta,
  titulo: b.titulo,
  texto: b.texto,
  boton: b.boton,
  categoria: b.categoria ?? "",
  colorFondo: b.colorFondo,
  colorTexto: b.colorTexto,
  orden: String(b.orden),
  activo: b.activo,
  focoMovil: b.focoMovil,
});

const ETIQUETA_CAMPO_BANNER: Record<string, string> = {
  imagen: "Foto",
  etiqueta: "Etiqueta",
  titulo: "Título",
  texto: "Texto",
  boton: "Botón",
  categoria: "Categoría",
  colorFondo: "Color de fondo",
  colorTexto: "Color del texto",
  orden: "Orden",
  focoMovil: "Foco del celular",
};

export type ResultadoBanner = { ok: true; banner: BannerEntrada } | { ok: false; errores: string[] };

export function formABanner(f: BannerForm): ResultadoBanner {
  const orden = f.orden.trim() === "" ? 0 : numero(f.orden);
  if (!Number.isInteger(orden)) return { ok: false, errores: ["Orden: ingresá un número entero."] };
  const r = BannerEntradaSchema.safeParse({
    imagen: f.imagen,
    etiqueta: f.etiqueta,
    titulo: f.titulo,
    texto: f.texto,
    boton: f.boton,
    categoria: f.categoria === "" ? null : f.categoria,
    colorFondo: f.colorFondo,
    colorTexto: f.colorTexto,
    orden,
    activo: f.activo,
    focoMovil: f.focoMovil,
  });
  if (r.success) return { ok: true, banner: r.data };
  const msgs = r.error.issues.map((i) => {
    const k = String(i.path[0] ?? "");
    return `${ETIQUETA_CAMPO_BANNER[k] ?? (k || "Banner")}: ${i.message}`;
  });
  return { ok: false, errores: [...new Set(msgs)] };
}

// ---- Errores de la API ----

export type TipoError = "acceso" | "no-configurado" | "conflicto" | "no-existe" | "validacion" | "red" | "otro";
export type ErrorPanel = { tipo: TipoError; status: number; mensaje: string; detalles: string[] };

/** Convierte una respuesta de error de la API (`ErrorApi`) en algo para mostrar. `status` 0 = sin conexión. */
export function errorDesdeApi(status: number, body: unknown): ErrorPanel {
  const o = body && typeof body === "object" ? (body as { error?: unknown; detalles?: unknown }) : {};
  const texto = typeof o.error === "string" && o.error.trim() ? o.error : "";
  const detalles = Array.isArray(o.detalles) ? o.detalles.filter((d): d is string => typeof d === "string") : [];
  const hacer = (tipo: TipoError, mensaje: string): ErrorPanel => ({ tipo, status, mensaje, detalles });
  if (status === 0) return hacer("red", "No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.");
  if (status === 401 || status === 403) return hacer("acceso", texto || "No tenés permiso para entrar al panel.");
  if (status === 503) return hacer("no-configurado", texto || "El panel no está configurado. En local hace falta ADMIN_LOCAL=1.");
  if (status === 409) return hacer("conflicto", texto || "No se puede por un conflicto: el elemento está en uso.");
  if (status === 404) return hacer("no-existe", texto || "No encontramos lo que buscabas.");
  if (status === 400) return hacer("validacion", texto || "Hay datos que no son válidos.");
  return hacer("otro", texto || `Algo salió mal (error ${status}). Intentá de nuevo.`);
}

// ---- Fechas ----

/** "04/03/2025 15:30". Acepta ISO y el formato de SQLite ("2025-03-04 15:30:00", que está en UTC). */
export function formatFecha(s: string, timeZone?: string): string {
  const t = /^\d{4}-\d\d-\d\d \d\d:\d\d(:\d\d)?$/.test(s) ? s.replace(" ", "T") + "Z" : s;
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return s;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("es-AR", { timeZone, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

// ---- Entidades simples: categorías, colores, entregas y banners comparten el mismo editor ----

export type CampoDef = {
  clave: string;
  etiqueta: string;
  tipo: "texto" | "area" | "numero" | "color" | "check" | "select";
  ayuda?: string;
  opciones?: { valor: string; etiqueta: string }[];
  /** Solo se puede escribir al crear (el identificador). */
  soloAlCrear?: boolean;
  /** Select: el valor vacío se guarda como null. */
  anulable?: boolean;
  entero?: boolean;
};
export type ValorForm = string | boolean;
export type EntidadForm = Record<string, ValorForm>;

export function entidadAForm(campos: CampoDef[], item: Record<string, unknown>): EntidadForm {
  const f: EntidadForm = {};
  for (const c of campos) {
    const v = item[c.clave];
    f[c.clave] = c.tipo === "check" ? v === true : v === null || v === undefined ? "" : String(v);
  }
  return f;
}

export type ResultadoEntidad = { ok: true; valor: Record<string, unknown> } | { ok: false; errores: string[] };

export function formAEntidad(campos: CampoDef[], f: EntidadForm): ResultadoEntidad {
  const valor: Record<string, unknown> = {};
  const errores: string[] = [];
  for (const c of campos) {
    const v = f[c.clave];
    if (c.tipo === "check") valor[c.clave] = v === true;
    else if (c.tipo === "numero") {
      const n = numero(String(v ?? ""));
      if (!Number.isFinite(n) || (c.entero && !Number.isInteger(n))) errores.push(`${c.etiqueta}: ingresá un número${c.entero ? " entero" : ""}.`);
      else valor[c.clave] = n;
    } else if (c.tipo === "select" && c.anulable) valor[c.clave] = String(v ?? "") === "" ? null : String(v);
    else valor[c.clave] = String(v ?? "");
  }
  return errores.length ? { ok: false, errores } : { ok: true, valor };
}
