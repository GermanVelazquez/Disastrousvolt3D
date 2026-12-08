import { CatalogSchema, TEXTOS_PRODUCTO_DEFECTO, botonBeneficio, configPorDefecto, textoOPorDefecto, type Catalog } from "@dv/schema";
import { todas, type D1Like } from "./d1";

interface FilaCategoria {
  id: string; nombre: string; descripcion: string; color_fondo: string; color_acento: string; orden: number;
}
interface FilaColor { producto_id: string; id: string; nombre: string; hex: string }
interface FilaFoto { producto_id: string; clave: string }
interface FilaProducto {
  id: string; categoria_id: string; titulo: string; descripcion_corta: string; descripcion: string;
  precio: number; precio_anterior: number | null; material: "PLA" | "PETG" | "TPU";
  personalizable: number; retiro_inmediato: number; destacado: number; dimensiones: string;
  peso_kg: number | null; paquete_alto_cm: number | null; paquete_ancho_cm: number | null;
  paquete_largo_cm: number | null; orden: number;
}
interface FilaBanner {
  etiqueta: string; titulo: string; texto: string; boton: string; categoria_id: string | null;
  color_fondo: string; color_texto: string; orden: number; imagen: string | null; foco_movil: number;
}
interface FilaCategoriaProducto { producto_id: string; categoria_id: string }
interface FilaEntrega {
  id: string; nombre: string; descripcion: string; costo_texto: string; gratis: number;
  pide_direccion: number; cotizador: string | null; orden: number;
}

/** Ruta pública de una foto: las claves de R2 salen por `/fotos/`; los links http(s) se dejan igual. */
export const rutaFoto = (clave: string) => (/^https?:\/\//i.test(clave) ? clave : `/fotos/${clave}`);

/**
 * Arma el `Catalog` publicable desde D1: solo productos activos de categorías activas,
 * colores y fotos en su orden, fotos como `/fotos/<clave R2>`. Lanza si no valida con `CatalogSchema`.
 * Un producto sin colores no se puede vender y se omite.
 * Con las tablas vacías devuelve el catálogo por defecto (`catalogoVacio`); las claves de config que faltan toman su valor por defecto.
 */
export async function leerCatalogo(db: D1Like, now: Date = new Date()): Promise<Catalog> {
  const [cats, prods, prodCats, colores, fotos, banners, entregas, cfgRows] = await Promise.all([
    todas<FilaCategoria>(
      db,
      "SELECT id, nombre, descripcion, color_fondo, color_acento, orden FROM categorias WHERE activa = 1 ORDER BY orden, rowid",
    ),
    todas<FilaProducto>(
      db,
      `SELECT p.id, p.categoria_id, p.titulo, p.descripcion_corta, p.descripcion, p.precio, p.precio_anterior,
              p.material, p.personalizable, p.retiro_inmediato, p.destacado, p.dimensiones, p.peso_kg,
              p.paquete_alto_cm, p.paquete_ancho_cm, p.paquete_largo_cm, p.orden
         FROM productos p
        WHERE p.activo = 1
          AND EXISTS (SELECT 1 FROM producto_categorias pc JOIN categorias c ON c.id = pc.categoria_id
                       WHERE pc.producto_id = p.id AND c.activa = 1)
        ORDER BY p.orden, p.rowid`,
    ),
    todas<FilaCategoriaProducto>(
      db,
      `SELECT pc.producto_id, pc.categoria_id
         FROM producto_categorias pc JOIN categorias c ON c.id = pc.categoria_id
        WHERE c.activa = 1 ORDER BY pc.producto_id, pc.orden, c.orden, pc.categoria_id`,
    ),
    todas<FilaColor>(
      db,
      `SELECT pc.producto_id, c.id, c.nombre, c.hex
         FROM producto_colores pc JOIN colores c ON c.id = pc.color_id ORDER BY pc.producto_id, pc.orden, c.id`,
    ),
    todas<FilaFoto>(db, "SELECT producto_id, clave FROM producto_fotos ORDER BY producto_id, orden, id"),
    todas<FilaBanner>(
      db,
      `SELECT b.etiqueta, b.titulo, b.texto, b.boton, b.categoria_id, b.color_fondo, b.color_texto, b.orden, b.imagen, b.foco_movil
         FROM banners b LEFT JOIN categorias c ON c.id = b.categoria_id
        WHERE b.activo = 1 AND (b.categoria_id IS NULL OR c.activa = 1) ORDER BY b.orden, b.id`,
    ),
    todas<FilaEntrega>(
      db,
      `SELECT id, nombre, descripcion, costo_texto, gratis, pide_direccion, cotizador, orden
         FROM entregas WHERE activa = 1 ORDER BY orden, rowid`,
    ),
    todas<{ clave: string; valor: string }>(db, "SELECT clave, valor FROM config"),
  ]);

  const agrupar = <T extends { producto_id: string }>(filas: T[]) => {
    const m = new Map<string, T[]>();
    for (const f of filas) m.set(f.producto_id, [...(m.get(f.producto_id) ?? []), f]);
    return m;
  };
  const coloresDe = agrupar(colores);
  const fotosDe = agrupar(fotos);
  const categoriasDe = new Map<string, string[]>();
  for (const f of prodCats) categoriasDe.set(f.producto_id, [...(categoriasDe.get(f.producto_id) ?? []), f.categoria_id]);

  const cfg = new Map(cfgRows.map((r) => [r.clave, r.valor]));
  const def = configPorDefecto();
  const g = (k: string) => cfg.get(k) ?? "";
  const config = {
    nombreTienda: g("nombre_tienda").trim() || def.nombreTienda,
    whatsappNumero: g("whatsapp_numero").replace(/[\s+\-()]/g, ""),
    horarioAtencion: g("horario_atencion"),
    instagramUrl: g("instagram_url") || null,
    textoEnvios: g("texto_envios"),
    beneficios: [1, 2, 3].map((n) => ({ titulo: g(`beneficio_${n}_titulo`), texto: g(`beneficio_${n}_texto`), boton: botonBeneficio(n - 1, g(`beneficio_${n}_boton`)) })),
    pedidosUrl: g("pedidos_url") || null,
    cpOrigen: g("cp_origen").trim() || null,
    productoEnvioTitulo: textoOPorDefecto(g("producto_envio_titulo"), TEXTOS_PRODUCTO_DEFECTO.envioTitulo),
    productoEnvioTexto: textoOPorDefecto(g("producto_envio_texto"), TEXTOS_PRODUCTO_DEFECTO.envioTexto),
    productoRetiroTitulo: textoOPorDefecto(g("producto_retiro_titulo"), TEXTOS_PRODUCTO_DEFECTO.retiroTitulo),
    productoRetiroTexto: textoOPorDefecto(g("producto_retiro_texto"), TEXTOS_PRODUCTO_DEFECTO.retiroTexto),
  };

  const productos = prods.flatMap((p) => {
    const cols = (coloresDe.get(p.id) ?? []).map(({ id, nombre, hex }) => ({ id, nombre, hex }));
    if (cols.length === 0) return [];
    const categorias = categoriasDe.get(p.id) ?? [];
    if (categorias.length === 0) return [];
    const medidas = [p.paquete_alto_cm, p.paquete_ancho_cm, p.paquete_largo_cm];
    return [
      {
        id: p.id,
        categoria: categorias[0]!,
        categorias,
        titulo: p.titulo,
        descripcionCorta: p.descripcion_corta,
        descripcion: p.descripcion,
        precio: p.precio,
        precioAnterior: p.precio_anterior,
        material: p.material,
        colores: cols,
        personalizable: p.personalizable === 1,
        retiroInmediato: p.retiro_inmediato === 1,
        destacado: p.destacado === 1,
        dimensiones: p.dimensiones,
        pesoKg: p.peso_kg,
        paqueteCm: medidas.every((m) => m !== null)
          ? { alto: medidas[0]!, ancho: medidas[1]!, largo: medidas[2]! }
          : null,
        fotos: (fotosDe.get(p.id) ?? []).map((f) => rutaFoto(f.clave)),
        orden: p.orden,
      },
    ];
  });

  return CatalogSchema.parse({
    generado: now.toISOString(),
    config,
    categorias: cats.map((c) => ({
      id: c.id, nombre: c.nombre, descripcion: c.descripcion,
      colorFondo: c.color_fondo, colorAcento: c.color_acento, orden: c.orden,
    })),
    productos,
    banners: banners.map((b) => ({
      imagen: b.imagen ? rutaFoto(b.imagen) : null,
      etiqueta: b.etiqueta, titulo: b.titulo, texto: b.texto, boton: b.boton, categoria: b.categoria_id,
      colorFondo: b.color_fondo, colorTexto: b.color_texto, orden: b.orden, focoMovil: b.foco_movil,
    })),
    entregas: entregas.map((e) => ({
      id: e.id, nombre: e.nombre, descripcion: e.descripcion, costoTexto: e.costo_texto,
      gratis: e.gratis === 1, pideDireccion: e.pide_direccion === 1, cotizador: e.cotizador, orden: e.orden,
    })),
  });
}
