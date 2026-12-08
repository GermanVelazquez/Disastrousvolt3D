import type { Catalog, Color } from "@dv/schema";

const q = (v: string | number | boolean | null): string => {
  if (v === null) return "NULL";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "1" : "0";
  return `'${v.replace(/'/g, "''")}'`;
};
const fila = (vals: (string | number | boolean | null)[]) => `(${vals.map(q).join(", ")})`;
const insertar = (tabla: string, cols: string[], filas: (string | number | boolean | null)[][]) =>
  filas.length ? [`INSERT INTO ${tabla} (${cols.join(", ")}) VALUES\n  ${filas.map(fila).join(",\n  ")};`] : [];

/**
 * SQL (idempotente) que carga un catálogo en la base: borra el catálogo actual (no los pedidos)
 * y lo vuelve a insertar. Sin BEGIN/COMMIT: D1 no los admite en archivos de `execute`.
 */
export function generarSeed(c: Catalog, todosLosColores: Color[] = []): string {
  // Los colores de la paleta que ningún producto usa también se cargan.
  const colores = new Map([...todosLosColores, ...c.productos.flatMap((p) => p.colores)].map((x) => [x.id, x]));
  const cfg: [string, string][] = [
    ["nombre_tienda", c.config.nombreTienda],
    ["whatsapp_numero", c.config.whatsappNumero],
    ["horario_atencion", c.config.horarioAtencion],
    ["instagram_url", c.config.instagramUrl ?? ""],
    ["texto_envios", c.config.textoEnvios],
    ...c.config.beneficios.flatMap((b, i): [string, string][] => [
      [`beneficio_${i + 1}_titulo`, b.titulo],
      [`beneficio_${i + 1}_texto`, b.texto],
      [`beneficio_${i + 1}_boton`, b.boton],
    ]),
    ["pedidos_url", c.config.pedidosUrl ?? ""],
    ["cp_origen", c.config.cpOrigen ?? ""],
    ["producto_envio_titulo", c.config.productoEnvioTitulo],
    ["producto_envio_texto", c.config.productoEnvioTexto],
    ["producto_retiro_titulo", c.config.productoRetiroTitulo],
    ["producto_retiro_texto", c.config.productoRetiroTexto],
  ];
  const partes = [
    "-- Generado por `pnpm db:seed` desde sheet/. No editar a mano.",
    ...["producto_fotos", "producto_colores", "producto_categorias", "productos", "banners", "entregas", "colores", "categorias", "config"].map(
      (t) => `DELETE FROM ${t};`,
    ),
    ...insertar("config", ["clave", "valor"], cfg),
    ...insertar(
      "categorias",
      ["id", "nombre", "descripcion", "color_fondo", "color_acento", "orden", "activa"],
      c.categorias.map((x) => [x.id, x.nombre, x.descripcion, x.colorFondo, x.colorAcento, x.orden, true]),
    ),
    ...insertar("colores", ["id", "nombre", "hex"], [...colores.values()].map((x) => [x.id, x.nombre, x.hex])),
    ...insertar(
      "productos",
      [
        "id", "categoria_id", "titulo", "descripcion_corta", "descripcion", "precio", "precio_anterior", "material",
        "personalizable", "retiro_inmediato", "destacado", "dimensiones", "peso_kg",
        "paquete_alto_cm", "paquete_ancho_cm", "paquete_largo_cm", "orden", "activo",
      ],
      c.productos.map((p) => [
        p.id, p.categoria, p.titulo, p.descripcionCorta, p.descripcion, p.precio, p.precioAnterior, p.material,
        p.personalizable, p.retiroInmediato, p.destacado, p.dimensiones, p.pesoKg,
        p.paqueteCm?.alto ?? null, p.paqueteCm?.ancho ?? null, p.paqueteCm?.largo ?? null, p.orden, true,
      ]),
    ),
    ...insertar(
      "producto_categorias",
      ["producto_id", "categoria_id", "orden"],
      c.productos.flatMap((p) => p.categorias.map((x, i) => [p.id, x, i])),
    ),
    ...insertar(
      "producto_colores",
      ["producto_id", "color_id", "orden"],
      c.productos.flatMap((p) => p.colores.map((x, i) => [p.id, x.id, i])),
    ),
    ...insertar(
      "producto_fotos",
      ["producto_id", "clave", "orden"],
      // Las rutas /fotos/<clave> vuelven a su clave de R2; los links http(s) se guardan tal cual.
      c.productos.flatMap((p) => p.fotos.map((f, i) => [p.id, f.replace(/^\/fotos\//, ""), i])),
    ),
    ...insertar(
      "banners",
      ["etiqueta", "titulo", "texto", "boton", "categoria_id", "color_fondo", "color_texto", "orden", "activo", "imagen", "foco_movil"],
      c.banners.map((b) => [
        b.etiqueta, b.titulo, b.texto, b.boton, b.categoria, b.colorFondo, b.colorTexto, b.orden, true,
        b.imagen ? b.imagen.replace(/^\/fotos\//, "") : null, b.focoMovil,
      ]),
    ),
    ...insertar(
      "entregas",
      ["id", "nombre", "descripcion", "costo_texto", "gratis", "pide_direccion", "cotizador", "orden", "activa"],
      c.entregas.map((e) => [e.id, e.nombre, e.descripcion, e.costoTexto, e.gratis, e.pideDireccion, e.cotizador, e.orden, true]),
    ),
  ];
  return partes.join("\n") + "\n";
}
