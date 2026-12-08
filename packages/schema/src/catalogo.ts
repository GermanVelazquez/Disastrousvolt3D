/**
 * Contrato del catálogo publicado (`data/catalog.json`).
 * El back (`apps/sync`) lo produce a partir de la planilla; el front (`apps/web`) lo consume.
 * Esquema provisorio: se ajusta cuando exista `docs/spec/MVP por WhatsApp.md`.
 */
import { z } from "zod";
import { COTIZADORES } from "./envios";


const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "color hexadecimal tipo #AABBCC");
const id = z.string().regex(/^[a-z0-9-]+$/, "solo minúsculas, números y guiones");

export const MATERIALES = ["PLA", "PETG", "TPU"] as const;

export const ColorSchema = z.object({ id, nombre: z.string().min(1), hex });

export const CategoriaSchema = z.object({
  id,
  nombre: z.string().min(1),
  descripcion: z.string(),
  colorFondo: hex,
  colorAcento: hex,
  orden: z.number().int(),
});

export const ProductoSchema = z.object({
  id,
  /** Categoría principal (migas de pan, color de fondo de la foto). Siempre es `categorias[0]`. */
  categoria: id,
  /** Todas las categorías activas del producto, la principal primero. El producto aparece en el listado de cada una. */
  categorias: z.array(id).min(1),
  titulo: z.string().min(1),
  descripcionCorta: z.string(),
  descripcion: z.string(),
  precio: z.number().int().positive(),
  precioAnterior: z.number().int().positive().nullable(),
  material: z.enum(MATERIALES),
  colores: z.array(ColorSchema).min(1),
  personalizable: z.boolean(),
  retiroInmediato: z.boolean(),
  destacado: z.boolean(),
  dimensiones: z.string(),
  /** Peso del paquete listo para enviar (kg). Sin peso o medidas no se cotiza el envío en el momento. */
  pesoKg: z.number().positive().nullable().default(null),
  /** Medidas del paquete (cm). */
  paqueteCm: z
    .object({ alto: z.number().positive(), ancho: z.number().positive(), largo: z.number().positive() })
    .nullable()
    .default(null),
  /** En la planilla: links (Drive u otro). Publicado: rutas `/fotos/...` servidas por el propio sitio. */
  fotos: z.array(z.string().regex(/^(https?:\/\/\S+|\/fotos\/(?!.*\.\.)[\w./-]+)$/, "link http(s) o ruta /fotos/...")),
  orden: z.number().int(),
});

export const BannerSchema = z.object({
  /** Foto del banner (`/fotos/banners/...`). Sin foto, el banner se dibuja con `colorFondo` y el texto. */
  imagen: z.string().regex(/^\/fotos\/banners\/[\w.-]+$/).nullable().default(null),
  etiqueta: z.string(),
  /** Puede quedar vacío si la foto ya lo dice todo. */
  titulo: z.string(),
  texto: z.string(),
  /** Texto del botón; vacío = sin botón (si hay categoría, toda la foto es el link). */
  boton: z.string(),
  /** Categoría a la que lleva el banner; null = sin link. */
  categoria: id.nullable(),
  colorFondo: hex,
  colorTexto: hex,
  orden: z.number().int(),
  /** Punto de foco horizontal en pantallas chicas (0 = izquierda, 100 = derecha); un catálogo viejo sin él vale 50. */
  focoMovil: z.number().int().min(0).max(100).default(50),
});

export const EntregaSchema = z.object({
  id,
  nombre: z.string().min(1),
  descripcion: z.string(),
  costoTexto: z.string().min(1),
  gratis: z.boolean(),
  pideDireccion: z.boolean(),
  /** Transportista que cotiza esta entrega en el momento (null = costo a confirmar por WhatsApp). */
  cotizador: z.enum(COTIZADORES).nullable().default(null),
  orden: z.number().int(),
});

/** Botón de cada tarjeta de beneficios del inicio (vacío en la config = este texto). */
export const BOTONES_BENEFICIO_DEFECTO = ["Ver productos", "Consultá 24 h", "Seguir mis envíos"] as const;

/** Textos de entrega de la página del producto (vacío en la config = estos). */
export const TEXTOS_PRODUCTO_DEFECTO = {
  envioTitulo: "Envíos a todo el país",
  envioTexto: "Con reparto propio en nuestras zonas. Correo a todo el país según tu código postal.",
  retiroTitulo: "Listo para retirar en 2 días hábiles",
  retiroTexto: "Retiro gratis en el taller",
} as const;

/** Valor editado, o el de por defecto si está vacío o en blanco. */
export const textoOPorDefecto = (valor: string | null | undefined, defecto: string): string => (valor ?? "").trim() || defecto;

/** Texto del botón de la tarjeta `indice` (0-2). */
export const botonBeneficio = (indice: number, valor: string | null | undefined): string =>
  textoOPorDefecto(valor, BOTONES_BENEFICIO_DEFECTO[indice] ?? "");

/** El título puede ir vacío (base recién creada): la tienda no muestra esa tarjeta. `boton` vacío = el de por defecto de su posición. */
export const BeneficioSchema = z.object({ titulo: z.string(), texto: z.string(), boton: z.string().default("") });

export const ConfigSchema = z.object({
  nombreTienda: z.string().min(1),
  /** Solo dígitos, con código de país (formato de wa.me). `""` = todavía no configurado (la tienda oculta lo que depende de WhatsApp). */
  whatsappNumero: z.union([z.literal(""), z.string().regex(/^\d{8,15}$/, "solo dígitos con código de país, ej. 5491122334455")]),
  horarioAtencion: z.string(),
  instagramUrl: z.string().url().nullable(),
  textoEnvios: z.string(),
  beneficios: z.array(BeneficioSchema).length(3),
  /** Web App de Apps Script que registra el pedido en la hoja Pedidos (opcional). */
  pedidosUrl: z.string().url().nullable(),
  /** Código postal desde donde se despacha (4 dígitos). Necesario para cotizar envíos. */
  cpOrigen: z.string().regex(/^\d{4}$/).nullable().default(null),
  /** Bloques de entrega y retiro de la página del producto. */
  productoEnvioTitulo: z.string().default(TEXTOS_PRODUCTO_DEFECTO.envioTitulo),
  productoEnvioTexto: z.string().default(TEXTOS_PRODUCTO_DEFECTO.envioTexto),
  productoRetiroTitulo: z.string().default(TEXTOS_PRODUCTO_DEFECTO.retiroTitulo),
  productoRetiroTexto: z.string().default(TEXTOS_PRODUCTO_DEFECTO.retiroTexto),
});

export const CatalogSchema = z.object({
  generado: z.string(),
  config: ConfigSchema,
  categorias: z.array(CategoriaSchema),
  productos: z.array(ProductoSchema),
  banners: z.array(BannerSchema),
  /** Puede estar vacía (base recién creada): el carrito no deja enviar pedidos hasta cargar una. */
  entregas: z.array(EntregaSchema),
});

/** Configuración de una base sin nada cargado. Única fuente: la comparten `packages/db` y `apps/sync`. */
export const configPorDefecto = (): Config => ({
  nombreTienda: "disastrousvolt.3D",
  whatsappNumero: "",
  horarioAtencion: "",
  instagramUrl: null,
  textoEnvios: "",
  beneficios: [
    { titulo: "", texto: "", boton: BOTONES_BENEFICIO_DEFECTO[0] },
    { titulo: "", texto: "", boton: BOTONES_BENEFICIO_DEFECTO[1] },
    { titulo: "", texto: "", boton: BOTONES_BENEFICIO_DEFECTO[2] },
  ],
  pedidosUrl: null,
  cpOrigen: null,
  productoEnvioTitulo: TEXTOS_PRODUCTO_DEFECTO.envioTitulo,
  productoEnvioTexto: TEXTOS_PRODUCTO_DEFECTO.envioTexto,
  productoRetiroTitulo: TEXTOS_PRODUCTO_DEFECTO.retiroTitulo,
  productoRetiroTexto: TEXTOS_PRODUCTO_DEFECTO.retiroTexto,
});

/** Catálogo vacío válido: lo que se publica con la base de producción sin datos. */
export const catalogoVacio = (now: Date = new Date()): Catalog => ({
  generado: now.toISOString(),
  config: configPorDefecto(),
  categorias: [],
  productos: [],
  banners: [],
  entregas: [],
});

export type Color = z.infer<typeof ColorSchema>;
export type Categoria = z.infer<typeof CategoriaSchema>;
export type Producto = z.infer<typeof ProductoSchema>;
export type Banner = z.infer<typeof BannerSchema>;
export type Entrega = z.infer<typeof EntregaSchema>;
export type Beneficio = z.infer<typeof BeneficioSchema>;
export type Config = z.infer<typeof ConfigSchema>;
export type Catalog = z.infer<typeof CatalogSchema>;
export type Material = (typeof MATERIALES)[number];

