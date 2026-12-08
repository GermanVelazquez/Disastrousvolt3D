/**
 * Repositorio del panel de administración y de los pedidos, sobre `D1Like`.
 * Las escrituras de varias sentencias van en un único `db.batch` (transacción en D1).
 * Los errores esperables se lanzan como `ErrorRepo` (validacion → 400, no-existe → 404, conflicto → 409).
 */
import {
  CLAVES_CONFIG,
  type BannerAdmin, type BannerEntrada, type CategoriaAdmin, type CategoriaEntrada, type ColorAdmin,
  type ColorEntrada, type ConfigAdmin, type CrearPedido, type EntregaEntrada, type EstadoPedido,
  type PedidoAdmin, type PedidoCambio, type PedidoCreado, type PedidoItemAdmin, type ProductoAdmin,
  type ProductoEntrada,
} from "@dv/schema";
import { todas, una, type D1Like } from "./d1";
import { rutaFoto } from "./catalogo";

export class ErrorRepo extends Error {
  constructor(
    public readonly codigo: "validacion" | "no-existe" | "conflicto",
    mensaje: string,
    public readonly detalles?: string[],
  ) {
    super(mensaje);
    this.name = "ErrorRepo";
  }
}

const b = (v: number) => v === 1;
const n = (v: boolean) => (v ? 1 : 0);
/** `datetime('now')` de SQLite (UTC, sin zona) → ISO 8601. */
const iso = (s: string) => `${s.replace(" ", "T")}Z`;
const esLink = (clave: string) => /^https?:\/\//i.test(clave);

// ───────────────────────── productos ─────────────────────────

interface FilaProductoAdmin {
  id: string; categoria_id: string; titulo: string; descripcion_corta: string; descripcion: string;
  precio: number; precio_anterior: number | null; material: "PLA" | "PETG" | "TPU"; personalizable: number;
  retiro_inmediato: number; destacado: number; dimensiones: string; peso_kg: number | null;
  paquete_alto_cm: number | null; paquete_ancho_cm: number | null; paquete_largo_cm: number | null;
  orden: number; activo: number; created_at: string; updated_at: string;
}

const COLUMNAS_PRODUCTO = `id, categoria_id, titulo, descripcion_corta, descripcion, precio, precio_anterior, material,
  personalizable, retiro_inmediato, destacado, dimensiones, peso_kg, paquete_alto_cm, paquete_ancho_cm,
  paquete_largo_cm, orden, activo, created_at, updated_at`;

function armarProducto(f: FilaProductoAdmin, categorias: string[], colores: string[], fotos: string[]): ProductoAdmin {
  const medidas = [f.paquete_alto_cm, f.paquete_ancho_cm, f.paquete_largo_cm];
  return {
    id: f.id,
    categorias: categorias.length ? categorias : [f.categoria_id],
    titulo: f.titulo,
    descripcionCorta: f.descripcion_corta,
    descripcion: f.descripcion,
    precio: f.precio,
    precioAnterior: f.precio_anterior,
    material: f.material,
    colores,
    personalizable: b(f.personalizable),
    retiroInmediato: b(f.retiro_inmediato),
    destacado: b(f.destacado),
    dimensiones: f.dimensiones,
    pesoKg: f.peso_kg,
    paqueteCm: medidas.every((m) => m !== null) ? { alto: medidas[0]!, ancho: medidas[1]!, largo: medidas[2]! } : null,
    fotos,
    orden: f.orden,
    activo: b(f.activo),
    fotosUrl: fotos.map(rutaFoto),
    creado: iso(f.created_at),
    actualizado: iso(f.updated_at),
  };
}

/** Todos los productos (pausados incluidos), por `orden`. */
export async function listarProductos(db: D1Like): Promise<ProductoAdmin[]> {
  const [filas, cats, colores, fotos] = await Promise.all([
    todas<FilaProductoAdmin>(db, `SELECT ${COLUMNAS_PRODUCTO} FROM productos ORDER BY orden, rowid`),
    todas<{ producto_id: string; categoria_id: string }>(db, "SELECT producto_id, categoria_id FROM producto_categorias ORDER BY producto_id, orden, categoria_id"),
    todas<{ producto_id: string; color_id: string }>(db, "SELECT producto_id, color_id FROM producto_colores ORDER BY producto_id, orden, color_id"),
    todas<{ producto_id: string; clave: string }>(db, "SELECT producto_id, clave FROM producto_fotos ORDER BY producto_id, orden, id"),
  ]);
  const por = <T extends { producto_id: string }>(xs: T[], v: (x: T) => string) => {
    const m = new Map<string, string[]>();
    for (const x of xs) m.set(x.producto_id, [...(m.get(x.producto_id) ?? []), v(x)]);
    return m;
  };
  const k = por(cats, (x) => x.categoria_id);
  const c = por(colores, (x) => x.color_id);
  const f = por(fotos, (x) => x.clave);
  return filas.map((p) => armarProducto(p, k.get(p.id) ?? [], c.get(p.id) ?? [], f.get(p.id) ?? []));
}

export async function obtenerProducto(db: D1Like, id: string): Promise<ProductoAdmin> {
  const fila = await una<FilaProductoAdmin>(db, `SELECT ${COLUMNAS_PRODUCTO} FROM productos WHERE id = ?`, id);
  if (!fila) throw new ErrorRepo("no-existe", `No existe el producto "${id}"`);
  const [cats, colores, fotos] = await Promise.all([
    todas<{ categoria_id: string }>(db, "SELECT categoria_id FROM producto_categorias WHERE producto_id = ? ORDER BY orden, categoria_id", id),
    todas<{ color_id: string }>(db, "SELECT color_id FROM producto_colores WHERE producto_id = ? ORDER BY orden, color_id", id),
    todas<{ clave: string }>(db, "SELECT clave FROM producto_fotos WHERE producto_id = ? ORDER BY orden, id", id),
  ]);
  return armarProducto(fila, cats.map((x) => x.categoria_id), colores.map((x) => x.color_id), fotos.map((x) => x.clave));
}

/**
 * Crea o reemplaza un producto (con sus categorías, colores y fotos, en el orden dado) en una sola transacción.
 * `categorias[0]` es la principal y se guarda también en `productos.categoria_id`.
 */
export async function guardarProducto(db: D1Like, p: ProductoEntrada): Promise<ProductoAdmin> {
  const errores: string[] = [];
  const categorias = [...new Set(p.categorias)];
  for (const c of categorias) {
    if (!(await una(db, "SELECT id FROM categorias WHERE id = ?", c))) errores.push(`La categoría "${c}" no existe`);
  }
  const paleta = new Set((await todas<{ id: string }>(db, "SELECT id FROM colores")).map((c) => c.id));
  for (const c of p.colores) if (!paleta.has(c)) errores.push(`El color "${c}" no existe`);
  for (const clave of p.fotos) {
    if (!esLink(clave) && !clave.startsWith(`productos/${p.id}/`)) errores.push(`La foto "${clave}" no pertenece a este producto`);
  }
  if (errores.length) throw new ErrorRepo("validacion", "Producto inválido", errores);

  const m = p.paqueteCm;
  const sentencias = [
    db
      .prepare(
        `INSERT INTO productos (id, categoria_id, titulo, descripcion_corta, descripcion, precio, precio_anterior, material,
           personalizable, retiro_inmediato, destacado, dimensiones, peso_kg, paquete_alto_cm, paquete_ancho_cm,
           paquete_largo_cm, orden, activo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
           categoria_id = excluded.categoria_id, titulo = excluded.titulo, descripcion_corta = excluded.descripcion_corta,
           descripcion = excluded.descripcion, precio = excluded.precio, precio_anterior = excluded.precio_anterior,
           material = excluded.material, personalizable = excluded.personalizable,
           retiro_inmediato = excluded.retiro_inmediato, destacado = excluded.destacado,
           dimensiones = excluded.dimensiones, peso_kg = excluded.peso_kg, paquete_alto_cm = excluded.paquete_alto_cm,
           paquete_ancho_cm = excluded.paquete_ancho_cm, paquete_largo_cm = excluded.paquete_largo_cm,
           orden = excluded.orden, activo = excluded.activo, updated_at = datetime('now')`,
      )
      .bind(
        p.id, categorias[0], p.titulo, p.descripcionCorta, p.descripcion, p.precio, p.precioAnterior, p.material,
        n(p.personalizable), n(p.retiroInmediato), n(p.destacado), p.dimensiones, p.pesoKg,
        m?.alto ?? null, m?.ancho ?? null, m?.largo ?? null, p.orden, n(p.activo),
      ),
    db.prepare("DELETE FROM producto_categorias WHERE producto_id = ?").bind(p.id),
    db.prepare("DELETE FROM producto_colores WHERE producto_id = ?").bind(p.id),
    db.prepare("DELETE FROM producto_fotos WHERE producto_id = ?").bind(p.id),
    ...categorias.map((c, i) => db.prepare("INSERT INTO producto_categorias (producto_id, categoria_id, orden) VALUES (?, ?, ?)").bind(p.id, c, i)),
    ...p.colores.map((c, i) => db.prepare("INSERT INTO producto_colores (producto_id, color_id, orden) VALUES (?, ?, ?)").bind(p.id, c, i)),
    ...p.fotos.map((clave, i) => db.prepare("INSERT INTO producto_fotos (producto_id, clave, orden) VALUES (?, ?, ?)").bind(p.id, clave, i)),
  ];
  await db.batch(sentencias);
  return obtenerProducto(db, p.id);
}

/** Pausar (`false`) o activar (`true`) un producto. */
export async function cambiarActivo(db: D1Like, id: string, activo: boolean): Promise<ProductoAdmin> {
  await obtenerProducto(db, id);
  await db.prepare("UPDATE productos SET activo = ?, updated_at = datetime('now') WHERE id = ?").bind(n(activo), id).run();
  return obtenerProducto(db, id);
}

/** Borra el producto con sus colores y fotos (los pedidos viejos conservan su snapshot). */
export async function borrarProducto(db: D1Like, id: string): Promise<void> {
  await obtenerProducto(db, id);
  await db.batch([
    db.prepare("DELETE FROM producto_fotos WHERE producto_id = ?").bind(id),
    db.prepare("DELETE FROM producto_colores WHERE producto_id = ?").bind(id),
    db.prepare("DELETE FROM producto_categorias WHERE producto_id = ?").bind(id),
    db.prepare("DELETE FROM productos WHERE id = ?").bind(id),
  ]);
}

// ───────────────────────── categorías ─────────────────────────

interface FilaCategoriaAdmin {
  id: string; nombre: string; descripcion: string; color_fondo: string; color_acento: string; orden: number;
  activa: number; productos: number;
}
const SQL_CATEGORIAS = `SELECT c.id, c.nombre, c.descripcion, c.color_fondo, c.color_acento, c.orden, c.activa,
  (SELECT COUNT(*) FROM producto_categorias pc WHERE pc.categoria_id = c.id) AS productos FROM categorias c`;
const aCategoria = (f: FilaCategoriaAdmin): CategoriaAdmin => ({
  id: f.id, nombre: f.nombre, descripcion: f.descripcion, colorFondo: f.color_fondo, colorAcento: f.color_acento,
  orden: f.orden, activa: b(f.activa), productos: f.productos,
});

export async function listarCategorias(db: D1Like): Promise<CategoriaAdmin[]> {
  return (await todas<FilaCategoriaAdmin>(db, `${SQL_CATEGORIAS} ORDER BY c.orden, c.rowid`)).map(aCategoria);
}

export async function guardarCategoria(db: D1Like, c: CategoriaEntrada): Promise<CategoriaAdmin> {
  await db
    .prepare(
      `INSERT INTO categorias (id, nombre, descripcion, color_fondo, color_acento, orden, activa) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET nombre = excluded.nombre, descripcion = excluded.descripcion,
         color_fondo = excluded.color_fondo, color_acento = excluded.color_acento, orden = excluded.orden,
         activa = excluded.activa, updated_at = datetime('now')`,
    )
    .bind(c.id, c.nombre, c.descripcion, c.colorFondo, c.colorAcento, c.orden, n(c.activa))
    .run();
  return aCategoria((await una<FilaCategoriaAdmin>(db, `${SQL_CATEGORIAS} WHERE c.id = ?`, c.id))!);
}

export async function borrarCategoria(db: D1Like, id: string): Promise<void> {
  const fila = await una<FilaCategoriaAdmin>(db, `${SQL_CATEGORIAS} WHERE c.id = ?`, id);
  if (!fila) throw new ErrorRepo("no-existe", `No existe la categoría "${id}"`);
  const banners = (await una<{ n: number }>(db, "SELECT COUNT(*) AS n FROM banners WHERE categoria_id = ?", id))!.n;
  if (fila.productos > 0 || banners > 0) {
    throw new ErrorRepo("conflicto", `La categoría "${id}" está en uso: ${fila.productos} producto(s) y ${banners} banner(s)`);
  }
  await db.prepare("DELETE FROM categorias WHERE id = ?").bind(id).run();
}

// ───────────────────────── colores ─────────────────────────

const SQL_COLORES = "SELECT c.id, c.nombre, c.hex, (SELECT COUNT(*) FROM producto_colores pc WHERE pc.color_id = c.id) AS productos FROM colores c";

export async function listarColores(db: D1Like): Promise<ColorAdmin[]> {
  return todas<ColorAdmin>(db, `${SQL_COLORES} ORDER BY c.nombre, c.id`);
}

export async function guardarColor(db: D1Like, c: ColorEntrada): Promise<ColorAdmin> {
  await db
    .prepare("INSERT INTO colores (id, nombre, hex) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET nombre = excluded.nombre, hex = excluded.hex")
    .bind(c.id, c.nombre, c.hex)
    .run();
  return (await una<ColorAdmin>(db, `${SQL_COLORES} WHERE c.id = ?`, c.id))!;
}

export async function borrarColor(db: D1Like, id: string): Promise<void> {
  const fila = await una<ColorAdmin>(db, `${SQL_COLORES} WHERE c.id = ?`, id);
  if (!fila) throw new ErrorRepo("no-existe", `No existe el color "${id}"`);
  if (fila.productos > 0) throw new ErrorRepo("conflicto", `El color "${id}" está en uso en ${fila.productos} producto(s)`);
  await db.prepare("DELETE FROM colores WHERE id = ?").bind(id).run();
}

// ───────────────────────── entregas ─────────────────────────

interface FilaEntregaAdmin {
  id: string; nombre: string; descripcion: string; costo_texto: string; gratis: number; pide_direccion: number;
  cotizador: string | null; orden: number; activa: number;
}
const SQL_ENTREGAS = "SELECT id, nombre, descripcion, costo_texto, gratis, pide_direccion, cotizador, orden, activa FROM entregas";
const aEntrega = (f: FilaEntregaAdmin): EntregaEntrada => ({
  id: f.id, nombre: f.nombre, descripcion: f.descripcion, costoTexto: f.costo_texto, gratis: b(f.gratis),
  pideDireccion: b(f.pide_direccion), cotizador: f.cotizador as EntregaEntrada["cotizador"], orden: f.orden, activa: b(f.activa),
});

export async function listarEntregas(db: D1Like): Promise<EntregaEntrada[]> {
  return (await todas<FilaEntregaAdmin>(db, `${SQL_ENTREGAS} ORDER BY orden, rowid`)).map(aEntrega);
}

/** El catálogo exige al menos una forma de entrega activa. */
async function otrasActivas(db: D1Like, id: string): Promise<number> {
  return (await una<{ n: number }>(db, "SELECT COUNT(*) AS n FROM entregas WHERE activa = 1 AND id <> ?", id))!.n;
}

export async function guardarEntrega(db: D1Like, e: EntregaEntrada): Promise<EntregaEntrada> {
  if (!e.activa && (await otrasActivas(db, e.id)) === 0) {
    throw new ErrorRepo("conflicto", "Tiene que quedar al menos una forma de entrega activa");
  }
  await db
    .prepare(
      `INSERT INTO entregas (id, nombre, descripcion, costo_texto, gratis, pide_direccion, cotizador, orden, activa)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET nombre = excluded.nombre, descripcion = excluded.descripcion,
         costo_texto = excluded.costo_texto, gratis = excluded.gratis, pide_direccion = excluded.pide_direccion,
         cotizador = excluded.cotizador, orden = excluded.orden, activa = excluded.activa`,
    )
    .bind(e.id, e.nombre, e.descripcion, e.costoTexto, n(e.gratis), n(e.pideDireccion), e.cotizador, e.orden, n(e.activa))
    .run();
  return aEntrega((await una<FilaEntregaAdmin>(db, `${SQL_ENTREGAS} WHERE id = ?`, e.id))!);
}

export async function borrarEntrega(db: D1Like, id: string): Promise<void> {
  const fila = await una<FilaEntregaAdmin>(db, `${SQL_ENTREGAS} WHERE id = ?`, id);
  if (!fila) throw new ErrorRepo("no-existe", `No existe la entrega "${id}"`);
  if (fila.activa === 1 && (await otrasActivas(db, id)) === 0) {
    throw new ErrorRepo("conflicto", "Tiene que quedar al menos una forma de entrega activa");
  }
  await db.prepare("DELETE FROM entregas WHERE id = ?").bind(id).run();
}

// ───────────────────────── banners ─────────────────────────

interface FilaBannerAdmin {
  id: number; etiqueta: string; titulo: string; texto: string; boton: string; categoria_id: string | null;
  color_fondo: string; color_texto: string; orden: number; activo: number; imagen: string | null; foco_movil: number;
}
const SQL_BANNERS = "SELECT id, etiqueta, titulo, texto, boton, categoria_id, color_fondo, color_texto, orden, activo, imagen, foco_movil FROM banners";
const aBanner = (f: FilaBannerAdmin): BannerAdmin => ({
  id: f.id, imagen: f.imagen, imagenUrl: f.imagen ? rutaFoto(f.imagen) : null, etiqueta: f.etiqueta, titulo: f.titulo,
  texto: f.texto, boton: f.boton, categoria: f.categoria_id, colorFondo: f.color_fondo, colorTexto: f.color_texto,
  orden: f.orden, activo: b(f.activo), focoMovil: f.foco_movil,
});

export async function listarBanners(db: D1Like): Promise<BannerAdmin[]> {
  return (await todas<FilaBannerAdmin>(db, `${SQL_BANNERS} ORDER BY orden, id`)).map(aBanner);
}

export async function obtenerBanner(db: D1Like, id: number): Promise<BannerAdmin> {
  const fila = await una<FilaBannerAdmin>(db, `${SQL_BANNERS} WHERE id = ?`, id);
  if (!fila) throw new ErrorRepo("no-existe", `No existe el banner ${id}`);
  return aBanner(fila);
}

async function revisarBanner(db: D1Like, x: BannerEntrada) {
  const errores: string[] = [];
  if (x.categoria !== null && !(await una(db, "SELECT id FROM categorias WHERE id = ?", x.categoria))) {
    errores.push(`La categoría "${x.categoria}" no existe`);
  }
  if (x.imagen !== null && !/^banners\/[\w-]+\.(webp|jpg|jpeg|png)$/.test(x.imagen)) {
    errores.push(`La imagen "${x.imagen}" no es una foto de banner (banners/...)`);
  }
  if (errores.length) throw new ErrorRepo("validacion", "Banner inválido", errores);
}

export async function crearBanner(db: D1Like, x: BannerEntrada): Promise<BannerAdmin> {
  await revisarBanner(db, x);
  const r = await db
    .prepare("INSERT INTO banners (etiqueta, titulo, texto, boton, categoria_id, color_fondo, color_texto, orden, activo, imagen, foco_movil) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(x.etiqueta, x.titulo, x.texto, x.boton, x.categoria, x.colorFondo, x.colorTexto, x.orden, n(x.activo), x.imagen, x.focoMovil)
    .run();
  return obtenerBanner(db, r.meta!.last_row_id!);
}

export async function guardarBanner(db: D1Like, id: number, x: BannerEntrada): Promise<BannerAdmin> {
  await obtenerBanner(db, id);
  await revisarBanner(db, x);
  await db
    .prepare("UPDATE banners SET etiqueta = ?, titulo = ?, texto = ?, boton = ?, categoria_id = ?, color_fondo = ?, color_texto = ?, orden = ?, activo = ?, imagen = ?, foco_movil = ? WHERE id = ?")
    .bind(x.etiqueta, x.titulo, x.texto, x.boton, x.categoria, x.colorFondo, x.colorTexto, x.orden, n(x.activo), x.imagen, x.focoMovil, id)
    .run();
  return obtenerBanner(db, id);
}

export async function borrarBanner(db: D1Like, id: number): Promise<void> {
  await obtenerBanner(db, id);
  await db.prepare("DELETE FROM banners WHERE id = ?").bind(id).run();
}

// ───────────────────────── config ─────────────────────────

export async function leerConfig(db: D1Like): Promise<ConfigAdmin> {
  const filas = new Map((await todas<{ clave: string; valor: string }>(db, "SELECT clave, valor FROM config")).map((r) => [r.clave, r.valor]));
  return Object.fromEntries(CLAVES_CONFIG.map((k) => [k, filas.get(k) ?? ""])) as ConfigAdmin;
}

/** Guarda las claves del contrato en una transacción; las demás claves de la tabla no se tocan. */
export async function guardarConfig(db: D1Like, c: ConfigAdmin): Promise<ConfigAdmin> {
  await db.batch(
    CLAVES_CONFIG.map((k) =>
      db.prepare("INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor").bind(k, c[k]),
    ),
  );
  return leerConfig(db);
}

// ───────────────────────── pedidos ─────────────────────────

interface FilaPedido {
  id: number; created_at: string; updated_at: string; nombre: string; entrega: string; localidad: string; cp: string;
  consultas: string; consulta: string; total: number; envio: string | null; estado: EstadoPedido; nota_interna: string;
}
interface FilaItem {
  pedido_id: number; producto_id: string; titulo: string; color: string; texto: string; cantidad: number;
  precio_unitario: number; subtotal: number;
}
const COLUMNAS_PEDIDO = "id, created_at, updated_at, nombre, entrega, localidad, cp, consultas, consulta, total, envio, estado, nota_interna";

function jsonSeguro<T>(s: string | null, defecto: T): T {
  try {
    return s ? (JSON.parse(s) as T) : defecto;
  } catch {
    return defecto;
  }
}

async function armarPedidos(db: D1Like, filas: FilaPedido[]): Promise<PedidoAdmin[]> {
  const items = new Map<number, PedidoItemAdmin[]>();
  // D1 admite pocos parámetros por consulta: de a 50 pedidos.
  for (let i = 0; i < filas.length; i += 50) {
    const ids = filas.slice(i, i + 50).map((f) => f.id);
    const rows = await todas<FilaItem>(
      db,
      `SELECT pedido_id, producto_id, titulo, color, texto, cantidad, precio_unitario, subtotal FROM pedido_items
        WHERE pedido_id IN (${ids.map(() => "?").join(",")}) ORDER BY pedido_id, id`,
      ...ids,
    );
    for (const r of rows) {
      const item: PedidoItemAdmin = {
        productoId: r.producto_id, titulo: r.titulo, color: r.color, texto: r.texto, cantidad: r.cantidad,
        precioUnitario: r.precio_unitario, subtotal: r.subtotal,
      };
      items.set(r.pedido_id, [...(items.get(r.pedido_id) ?? []), item]);
    }
  }
  return filas.map((f) => ({
    numero: f.id,
    creado: iso(f.created_at),
    actualizado: iso(f.updated_at),
    nombre: f.nombre,
    entrega: f.entrega,
    localidad: f.localidad,
    cp: f.cp,
    consultas: jsonSeguro<string[]>(f.consultas, []),
    consulta: f.consulta,
    total: f.total,
    envio: jsonSeguro<PedidoAdmin["envio"]>(f.envio, null),
    estado: f.estado,
    notaInterna: f.nota_interna,
    items: items.get(f.id) ?? [],
  }));
}

/** Pedidos más nuevos primero (máx. 200); `q` busca por número, nombre o localidad. */
export async function listarPedidos(db: D1Like, filtro: { estado?: EstadoPedido; q?: string }): Promise<PedidoAdmin[]> {
  const donde: string[] = [];
  const params: unknown[] = [];
  if (filtro.estado) {
    donde.push("estado = ?");
    params.push(filtro.estado);
  }
  const q = filtro.q?.trim();
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
    if (/^\d+$/.test(q)) {
      donde.push("(id = ? OR nombre LIKE ? ESCAPE '\\' OR localidad LIKE ? ESCAPE '\\')");
      params.push(Number(q), like, like);
    } else {
      donde.push("(nombre LIKE ? ESCAPE '\\' OR localidad LIKE ? ESCAPE '\\')");
      params.push(like, like);
    }
  }
  const filas = await todas<FilaPedido>(
    db,
    `SELECT ${COLUMNAS_PEDIDO} FROM pedidos ${donde.length ? `WHERE ${donde.join(" AND ")}` : ""} ORDER BY id DESC LIMIT 200`,
    ...params,
  );
  return armarPedidos(db, filas);
}

export async function obtenerPedido(db: D1Like, numero: number): Promise<PedidoAdmin> {
  const fila = await una<FilaPedido>(db, `SELECT ${COLUMNAS_PEDIDO} FROM pedidos WHERE id = ?`, numero);
  if (!fila) throw new ErrorRepo("no-existe", `No existe el pedido ${numero}`);
  return (await armarPedidos(db, [fila]))[0]!;
}

export async function actualizarPedido(db: D1Like, numero: number, cambio: PedidoCambio): Promise<PedidoAdmin> {
  await obtenerPedido(db, numero);
  await db
    .prepare("UPDATE pedidos SET estado = COALESCE(?, estado), nota_interna = COALESCE(?, nota_interna), updated_at = datetime('now') WHERE id = ?")
    .bind(cambio.estado ?? null, cambio.notaInterna ?? null, numero)
    .run();
  return obtenerPedido(db, numero);
}

/**
 * Registra un pedido del carrito. Los precios y el total salen SIEMPRE de la base (el cliente no manda
 * precios). El total es la suma de los ítems; la opción de envío se guarda tal cual, sin sumarla.
 * Rechaza productos pausados/desconocidos (o de categoría inactiva), colores que el producto no tiene y
 * entregas inactivas. Pedido e ítems se guardan en una transacción.
 */
export async function crearPedido(db: D1Like, p: CrearPedido): Promise<PedidoCreado> {
  const errores: string[] = [];
  const entrega = await una<{ nombre: string }>(db, "SELECT nombre FROM entregas WHERE id = ? AND activa = 1", p.entregaId);
  if (!entrega) errores.push(`La forma de entrega "${p.entregaId}" no está disponible`);

  const lineas: { productoId: string; titulo: string; color: string; texto: string; cantidad: number; precio: number }[] = [];
  for (const it of p.items) {
    const prod = await una<{ titulo: string; precio: number }>(
      db,
      `SELECT p.titulo, p.precio FROM productos p
        WHERE p.id = ? AND p.activo = 1
          AND EXISTS (SELECT 1 FROM producto_categorias pc JOIN categorias c ON c.id = pc.categoria_id WHERE pc.producto_id = p.id AND c.activa = 1)`,
      it.productoId,
    );
    if (!prod) {
      errores.push(`El producto "${it.productoId}" no está disponible`);
      continue;
    }
    const color = await una<{ nombre: string }>(
      db,
      "SELECT c.nombre FROM producto_colores pc JOIN colores c ON c.id = pc.color_id WHERE pc.producto_id = ? AND pc.color_id = ?",
      it.productoId,
      it.colorId,
    );
    if (!color) {
      errores.push(`El producto "${it.productoId}" no viene en el color "${it.colorId}"`);
      continue;
    }
    lineas.push({ productoId: it.productoId, titulo: prod.titulo, color: color.nombre, texto: it.texto, cantidad: it.cantidad, precio: prod.precio });
  }
  if (errores.length || !entrega) throw new ErrorRepo("validacion", "Pedido inválido", errores);

  const total = lineas.reduce((s, l) => s + l.precio * l.cantidad, 0);
  const resultados = await db.batch([
    db
      .prepare("INSERT INTO pedidos (nombre, entrega, localidad, cp, consultas, consulta, total, envio) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(p.nombre, entrega.nombre, p.localidad, p.cp, JSON.stringify(p.consultas), p.consulta, total, p.envio ? JSON.stringify(p.envio) : null),
    // El pedido recién insertado es el de mayor id: D1 serializa el batch como una transacción.
    ...lineas.map((l) =>
      db
        .prepare(
          "INSERT INTO pedido_items (pedido_id, producto_id, titulo, color, texto, cantidad, precio_unitario, subtotal) VALUES ((SELECT MAX(id) FROM pedidos), ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(l.productoId, l.titulo, l.color, l.texto, l.cantidad, l.precio, l.precio * l.cantidad),
    ),
  ]);
  return { numero: resultados[0]!.meta!.last_row_id!, total };
}
