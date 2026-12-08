import { CatalogSchema, COTIZADORES, MATERIALES, TEXTOS_PRODUCTO_DEFECTO, botonBeneficio, textoOPorDefecto, type Catalog, type Color, type Material } from "@dv/schema";
import type { Row } from "./csv";
import type { Sheets } from "./sources";

export interface BuildResult {
  catalog: Catalog | null;
  errores: string[];
  /**
   * Link http(s) de la imagen de cada banner de `catalog.banners` (mismo orden), o null. El catálogo no lleva
   * el link: `descargarFotos` lo baja a `/fotos/banners/...` y completa `imagen`.
   */
  fuentesBanners?: (string | null)[];
}

interface Fila {
  r: Row;
  i: number;
}

/**
 * Convierte las hojas de la planilla en el catálogo publicado.
 * Junta todos los errores (con hoja, fila y columna) en vez de cortar en el primero.
 */
export function buildCatalog(sheets: Sheets, now: Date): BuildResult {
  const errores: string[] = [];
  // La fila 1 de la hoja son los encabezados: la primera fila de datos es la 2.
  const at = (hoja: string, i: number, col: string) => `${hoja} fila ${i + 2}, ${col}`;

  const siNo = (hoja: string, { r, i }: Fila, col: string): boolean => {
    const v = (r[col] ?? "").toUpperCase();
    if (v === "SI" || v === "SÍ") return true;
    if (v === "NO") return false;
    errores.push(`${at(hoja, i, col)}: tiene que ser SI o NO (vino "${r[col] ?? ""}")`);
    return false;
  };
  const entero = (hoja: string, { r, i }: Fila, col: string, positivo = false): number => {
    const v = r[col] ?? "";
    if (/^\d+$/.test(v) && (!positivo || Number(v) > 0)) return Number(v);
    errores.push(`${at(hoja, i, col)}: tiene que ser un número entero${positivo ? " mayor que 0" : ""}`);
    return 0;
  };
  const filas = (hoja: keyof Sheets): Fila[] => sheets[hoja].map((r, i) => ({ r, i }));
  const activas = (hoja: keyof Sheets, col: string) => filas(hoja).filter((f) => siNo(hoja, f, col));
  const sinRepetir = (hoja: string, fs: Fila[]) => {
    const vistos = new Set<string>();
    for (const { r, i } of fs) {
      if (vistos.has(r.id)) errores.push(`${at(hoja, i, "id")}: "${r.id}" está repetido`);
      vistos.add(r.id);
    }
  };
  // Opcionales: vacío (o columna ausente en una planilla vieja) = null.
  const decimal = (v: string) => (/^\d+([.,]\d+)?$/.test(v) ? Number(v.replace(",", ".")) : NaN);
  const pesoKg = (hoja: string, { r, i }: Fila): number | null => {
    const v = (r.peso_kg ?? "").trim();
    if (!v) return null;
    const n = decimal(v);
    if (n > 0) return n;
    errores.push(`${at(hoja, i, "peso_kg")}: tiene que ser un número mayor que 0, ej. 0,35 (vino "${v}")`);
    return null;
  };
  const paqueteCm = (hoja: string, { r, i }: Fila) => {
    const v = (r.paquete_cm ?? "").trim();
    if (!v) return null;
    const m = v.split(/\s*[xX×]\s*/).map(decimal);
    if (m.length === 3 && m.every((n) => n > 0)) return { alto: m[0], ancho: m[1], largo: m[2] };
    errores.push(`${at(hoja, i, "paquete_cm")}: tiene que ser alto x ancho x largo en cm, ej. 10 x 15 x 20 (vino "${v}")`);
    return null;
  };
  const lista = (v: string | undefined) =>
    (v ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  const porOrden = <T extends { orden: number }>(xs: T[]) => [...xs].sort((a, b) => a.orden - b.orden);

  // Colores
  const colores = new Map<string, Color>();
  sinRepetir("Colores", filas("Colores"));
  for (const { r } of filas("Colores")) colores.set(r.id, { id: r.id, nombre: r.nombre, hex: r.hex });

  // Categorías
  const catFilas = activas("Categorias", "activa");
  sinRepetir("Categorias", catFilas);
  const categorias = catFilas.map((f) => ({
    id: f.r.id,
    nombre: f.r.nombre,
    descripcion: f.r.descripcion ?? "",
    colorFondo: f.r.color_fondo,
    colorAcento: f.r.color_acento,
    orden: entero("Categorias", f, "orden"),
  }));
  const catActivas = new Set(categorias.map((c) => c.id));
  const catTodas = new Set(sheets.Categorias.map((c) => c.id));

  // Productos: los de categorías inactivas se validan pero no se publican.
  const H = "Productos";
  const prodFilas = activas(H, "activo");
  sinRepetir(H, prodFilas);
  const productos = prodFilas.flatMap((f) => {
    const { r, i } = f;
    // `categoria` es una lista separada por comas: la primera es la principal.
    const categoriasDe = [...new Set(lista(r.categoria))];
    if (categoriasDe.length === 0) errores.push(`${at(H, i, "categoria")}: tiene que tener al menos una categoría`);
    for (const c of categoriasDe) {
      if (!catTodas.has(c)) errores.push(`${at(H, i, "categoria")}: la categoría "${c}" no está en la hoja Categorias`);
    }
    // Solo se publican las activas; el producto sale si queda alguna.
    const categoriasActivas = categoriasDe.filter((c) => catActivas.has(c));
    const precio = entero(H, f, "precio", true);
    let precioAnterior: number | null = null;
    if (r.precio_anterior) {
      precioAnterior = entero(H, f, "precio_anterior", true);
      if (precioAnterior && precio && precioAnterior <= precio) {
        errores.push(`${at(H, i, "precio_anterior")}: tiene que ser mayor que precio`);
      }
    }
    const material = (r.material ?? "").toUpperCase();
    if (!(MATERIALES as readonly string[]).includes(material)) {
      errores.push(`${at(H, i, "material")}: tiene que ser ${MATERIALES.join(", ")} (vino "${r.material ?? ""}")`);
    }
    const ids = lista(r.colores);
    if (ids.length === 0) errores.push(`${at(H, i, "colores")}: tiene que tener al menos un color`);
    const cols = ids.flatMap((id) => {
      const c = colores.get(id);
      if (!c) errores.push(`${at(H, i, "colores")}: el color "${id}" no está en la hoja Colores`);
      return c ? [c] : [];
    });
    const producto = {
      id: r.id,
      categoria: categoriasActivas[0] ?? categoriasDe[0] ?? "",
      categorias: categoriasActivas,
      titulo: r.titulo,
      descripcionCorta: r.descripcion_corta ?? "",
      descripcion: r.descripcion ?? "",
      precio,
      precioAnterior,
      material: material as Material,
      colores: cols,
      personalizable: siNo(H, f, "personalizable"),
      retiroInmediato: siNo(H, f, "retiro_inmediato"),
      destacado: siNo(H, f, "destacado"),
      dimensiones: r.dimensiones ?? "",
      pesoKg: pesoKg(H, f),
      paqueteCm: paqueteCm(H, f),
      fotos: lista(r.fotos),
      orden: entero(H, f, "orden"),
    };
    return categoriasActivas.length > 0 ? [producto] : [];
  });

  // Banners: foto (link http(s), opcional) y categoría (opcional). Los de categoría inactiva no se publican.
  const banners = activas("Banners", "activo").flatMap((f) => {
    const { r, i } = f;
    const categoria = (r.categoria ?? "").trim();
    const imagen = (r.imagen ?? "").trim();
    const titulo = r.titulo ?? "";
    const boton = r.boton ?? "";
    const orden = entero("Banners", f, "orden");
    if (categoria && !catTodas.has(categoria)) {
      errores.push(`${at("Banners", i, "categoria")}: la categoría "${categoria}" no está en la hoja Categorias`);
    }
    if (imagen && !/^https?:\/\/\S+$/i.test(imagen)) {
      errores.push(`${at("Banners", i, "imagen")}: tiene que ser un link http(s) o quedar vacía (vino "${imagen}")`);
    }
    if (!imagen && !titulo) errores.push(`${at("Banners", i, "imagen")}: subí una foto (link en imagen) o escribí un título`);
    if (boton && !categoria) errores.push(`${at("Banners", i, "boton")}: un botón necesita una categoría a la que llevar`);
    // foco_movil opcional: vacía o ausente = 50 (centro).
    const focoTexto = (r.foco_movil ?? "").trim();
    let focoMovil = 50;
    if (focoTexto !== "") {
      if (/^\d+$/.test(focoTexto) && Number(focoTexto) <= 100) focoMovil = Number(focoTexto);
      else errores.push(`${at("Banners", i, "foco_movil")}: tiene que ser un número entero de 0 a 100 (vino "${focoTexto}")`);
    }
    if (categoria && !catActivas.has(categoria)) return [];
    return [
      {
        fuente: /^https?:\/\/\S+$/i.test(imagen) ? imagen : null,
        banner: {
          imagen: null,
          etiqueta: r.etiqueta ?? "",
          titulo,
          texto: r.texto ?? "",
          boton,
          categoria: categoria || null,
          colorFondo: r.color_fondo,
          colorTexto: r.color_texto,
          orden,
          focoMovil,
        },
      },
    ];
  });

  // Entregas
  const entFilas = activas("Entregas", "activa");
  sinRepetir("Entregas", entFilas);
  const cotizador = ({ r, i }: Fila) => {
    const v = (r.cotizador ?? "").trim().toLowerCase();
    if (!v) return null;
    if ((COTIZADORES as readonly string[]).includes(v)) return v as (typeof COTIZADORES)[number];
    errores.push(`${at("Entregas", i, "cotizador")}: tiene que estar vacío o ser ${COTIZADORES.join(", ")} (vino "${r.cotizador}")`);
    return null;
  };
  const entregas = entFilas.map((f) => ({
    id: f.r.id,
    nombre: f.r.nombre,
    descripcion: f.r.descripcion ?? "",
    costoTexto: f.r.costo_texto,
    gratis: siNo("Entregas", f, "gratis"),
    pideDireccion: siNo("Entregas", f, "pide_direccion"),
    cotizador: cotizador(f),
    orden: entero("Entregas", f, "orden"),
  }));

  // Config (clave / valor)
  const cfg = new Map(sheets.Config.map((r) => [r.clave, r.valor ?? ""]));
  const requerida = (k: string) => {
    const v = cfg.get(k);
    if (!v) errores.push(`Config, ${k}: falta la clave`);
    return v ?? "";
  };
  const cpOrigen = () => {
    const v = (cfg.get("cp_origen") ?? "").trim();
    if (!v) return null;
    if (/^\d{4}$/.test(v)) return v;
    errores.push(`Config, cp_origen: tiene que ser un código postal de 4 dígitos (vino "${v}")`);
    return null;
  };
  const config = {
    nombreTienda: requerida("nombre_tienda"),
    whatsappNumero: requerida("whatsapp_numero").replace(/[\s+\-()]/g, ""),
    horarioAtencion: cfg.get("horario_atencion") ?? "",
    instagramUrl: cfg.get("instagram_url") || null,
    textoEnvios: cfg.get("texto_envios") ?? "",
    beneficios: [1, 2, 3].map((n) => ({
      titulo: requerida(`beneficio_${n}_titulo`),
      texto: cfg.get(`beneficio_${n}_texto`) ?? "",
      boton: botonBeneficio(n - 1, cfg.get(`beneficio_${n}_boton`)),
    })),
    pedidosUrl: cfg.get("pedidos_url") || null,
    cpOrigen: cpOrigen(),
    productoEnvioTitulo: textoOPorDefecto(cfg.get("producto_envio_titulo"), TEXTOS_PRODUCTO_DEFECTO.envioTitulo),
    productoEnvioTexto: textoOPorDefecto(cfg.get("producto_envio_texto"), TEXTOS_PRODUCTO_DEFECTO.envioTexto),
    productoRetiroTitulo: textoOPorDefecto(cfg.get("producto_retiro_titulo"), TEXTOS_PRODUCTO_DEFECTO.retiroTitulo),
    productoRetiroTexto: textoOPorDefecto(cfg.get("producto_retiro_texto"), TEXTOS_PRODUCTO_DEFECTO.retiroTexto),
  };

  if (errores.length) return { catalog: null, errores };

  const bannersOrdenados = [...banners].sort((a, b) => a.banner.orden - b.banner.orden);
  const candidato = {
    generado: now.toISOString(),
    config,
    categorias: porOrden(categorias),
    productos: porOrden(productos),
    banners: bannersOrdenados.map((x) => x.banner),
    entregas: porOrden(entregas),
  };
  // Red de seguridad para lo que no cubren las reglas de arriba (hex, URLs, ids).
  const parsed = CatalogSchema.safeParse(candidato);
  if (!parsed.success) {
    return {
      catalog: null,
      errores: parsed.error.issues.map((iss) => `${describir(iss.path, candidato)}: ${iss.message}`),
    };
  }
  return { catalog: parsed.data, errores: [], fuentesBanners: bannersOrdenados.map((x) => x.fuente) };
}

const HOJA_DE: Record<string, string> = {
  productos: "Productos",
  categorias: "Categorias",
  banners: "Banners",
  entregas: "Entregas",
};

/** Traduce la ruta de zod a algo que se pueda buscar en la planilla. */
function describir(path: (string | number)[], c: Record<string, unknown>): string {
  const [col, idx, ...resto] = path;
  if (typeof idx === "number" && HOJA_DE[col as string]) {
    const item = (c[col as string] as { id?: string }[])[idx];
    return `${HOJA_DE[col as string]} ${item?.id ? `"${item.id}"` : `#${idx + 1}`}, ${resto.join(".")}`;
  }
  return path.join(".");
}
