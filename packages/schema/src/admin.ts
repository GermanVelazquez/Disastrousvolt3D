/**
 * Contrato del panel de administración (/api/admin/*) y del registro de pedidos (/api/pedidos).
 * Lo comparten las funciones de Cloudflare (back) y el panel /admin y el carrito (front).
 *
 * Endpoints (JSON; errores: `ErrorApi` con 400 validación, 401/403 acceso, 404 no existe, 409 conflicto):
 *   POST   /api/admin/login                      ← LoginSchema { usuario, clave } → { usuario } + cookie `dv_sesion` (401, 429 bloqueado, 503 sin configurar)
 *   POST   /api/admin/logout                     → 200, borra la cookie
 *   GET    /api/admin/yo                         → { usuario: string }
 *   POST   /api/admin/cuenta                     ← CuentaCambioSchema { claveActual, usuarioNuevo?, claveNueva? } → { usuario } + cookie `dv_sesion` nueva
 *          (400 validación o nada que cambiar, 401 clave actual incorrecta (cuenta para el bloqueo por IP), 409 la cuenta cambió, 429, 503;
 *           crea la fila `admin_cuenta` si no existe (a partir del respaldo ADMIN_USUARIO/ADMIN_CLAVE_HASH) o la actualiza y sube `version`)
 *   GET    /api/admin/productos                  → ProductoAdmin[]   (incluye pausados)
 *   GET    /api/admin/productos/:id              → ProductoAdmin
 *   PUT    /api/admin/productos/:id              ← ProductoEntrada (crea o reemplaza; id del body = :id) → ProductoAdmin
 *   PATCH  /api/admin/productos/:id              ← { activo: boolean }  (pausar / activar) → ProductoAdmin
 *   DELETE /api/admin/productos/:id              → 204 (borra también sus fotos de R2)
 *   GET    /api/admin/categorias | colores | entregas         → lista
 *   PUT    /api/admin/categorias/:id | colores/:id | entregas/:id  ← *Entrada → objeto guardado
 *   DELETE /api/admin/categorias/:id | colores/:id | entregas/:id  → 204, o 409 si está en uso
 *   GET    /api/admin/banners                    → BannerAdmin[]
 *   POST   /api/admin/banners                    ← BannerEntrada → BannerAdmin
 *   PUT    /api/admin/banners/:id                ← BannerEntrada → BannerAdmin
 *   DELETE /api/admin/banners/:id                → 204
 *   GET    /api/admin/config                     → ConfigAdmin
 *   PUT    /api/admin/config                     ← ConfigAdmin → ConfigAdmin
 *   POST   /api/admin/fotos?producto=:id         ← bytes image/webp|jpeg|png (máx. 5 MB) → FotoSubida
 *   POST   /api/admin/fotos?banner=1             ← ídem, clave `banners/<uuid>.<ext>` → FotoSubida
 *          (la foto del banner se asocia al guardar el banner con esa `imagen`; al cambiarla o borrar el
 *           banner, la foto anterior se borra de R2)
 *          (la foto queda asociada recién cuando se guarda el producto con esa clave en `fotos`;
 *           al guardar un producto, las claves `productos/:id/...` que ya no figuran se borran de R2)
 *   GET    /api/admin/pedidos?estado=&q=         → PedidoAdmin[] (más nuevos primero, máx. 200)
 *   PATCH  /api/admin/pedidos/:numero            ← PedidoCambio → PedidoAdmin
 *   POST   /api/admin/publicar                   → PublicarRespuesta
 *          (antes borra de R2 las fotos de `productos/` y `banners/` que nada usa y tienen más de 24 h:
 *           las subidas en el panel que nunca se guardaron)
 *   GET    /api/admin/borrador                   → BorradorItem[] (más nuevos primero)
 *   DELETE /api/admin/borrador/:id               → 204 (borra también la foto de R2, mejor esfuerzo), 404 si no existe
 *   (/api/ext/*: API de la extensión de Chrome con token Bearer propio; ver `packages/api/src/ext.ts`)
 *   POST   /api/pedidos  (público)               ← CrearPedido → PedidoCreado
 */
import { z } from "zod";
import { CategoriaSchema, ColorSchema, EntregaSchema, MATERIALES } from "./catalogo";
import { OpcionEnvioSchema } from "./envios";

const id = z.string().regex(/^[a-z0-9-]+$/, "solo minúsculas, números y guiones");
const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "color hexadecimal tipo #AABBCC");
const texto = (max: number) => z.string().trim().max(max);

export const LoginSchema = z.object({ usuario: z.string().trim().min(1).max(100), clave: z.string().min(1).max(200) });
export type Login = z.infer<typeof LoginSchema>;

// ---- Cuenta del panel (usuario + contraseña): reglas compartidas por la API, el panel y `pnpm admin:crear` ----

export const USUARIO_MIN = 3;
export const USUARIO_MAX = 40;
export const CLAVE_MIN = 12;
export const CLAVE_MAX = 200;
const USUARIO_CARACTERES = /^[\p{L}\p{N}._-]+$/u;

/** Usuario como se guarda y compara: recortado y en NFC (case-sensitive). */
export const normalizarUsuarioCuenta = (u: string): string => u.normalize("NFC").trim();

/** Mensaje de error del usuario (ya normalizado), o null si es válido. */
export function errorUsuarioNuevo(u: string): string | null {
  const largo = [...u].length;
  if (largo < USUARIO_MIN || largo > USUARIO_MAX) return `El usuario debe tener entre ${USUARIO_MIN} y ${USUARIO_MAX} caracteres.`;
  if (!USUARIO_CARACTERES.test(u)) return "El usuario solo puede llevar letras, números y los símbolos . _ - (sin espacios).";
  return null;
}

/** Mensaje de error de la contraseña nueva (se cuentan caracteres, no bytes), o null si es válida. */
export function errorClaveNueva(c: string): string | null {
  const largo = [...c].length;
  if (largo < CLAVE_MIN) return `La contraseña nueva debe tener al menos ${CLAVE_MIN} caracteres.`;
  if (largo > CLAVE_MAX) return `La contraseña nueva no puede pasar de ${CLAVE_MAX} caracteres.`;
  return null;
}

const UsuarioNuevoSchema = z
  .string()
  .max(200)
  .transform(normalizarUsuarioCuenta)
  .superRefine((u, ctx) => {
    const e = errorUsuarioNuevo(u);
    if (e) ctx.addIssue({ code: z.ZodIssueCode.custom, message: e });
  });
const ClaveNuevaSchema = z.string().superRefine((c, ctx) => {
  const e = errorClaveNueva(c);
  if (e) ctx.addIssue({ code: z.ZodIssueCode.custom, message: e });
});

/** POST /api/admin/cuenta: `claveActual` obligatoria; `usuarioNuevo` y/o `claveNueva` opcionales (al menos uno cambia algo). */
export const CuentaCambioSchema = z.object({
  claveActual: z.string().min(1).max(CLAVE_MAX),
  usuarioNuevo: UsuarioNuevoSchema.optional(),
  claveNueva: ClaveNuevaSchema.optional(),
});
export type CuentaCambio = z.infer<typeof CuentaCambioSchema>;

export const ErrorApiSchema = z.object({ error: z.string(), detalles: z.array(z.string()).optional() });
export type ErrorApi = z.infer<typeof ErrorApiSchema>;

/** Clave de R2 (`productos/<id>/<uuid>.webp`) o link http(s) externo. Orden = orden de la lista. */
export const ClaveFotoSchema = z.string().regex(/^(https?:\/\/\S+|productos\/[a-z0-9-]+\/[\w-]+\.(webp|jpg|jpeg|png))$/);
/** Clave de R2 de la foto de un banner. */
export const ClaveBannerSchema = z.string().regex(/^banners\/[\w-]+\.(webp|jpg|jpeg|png)$/);

export const ProductoEntradaSchema = z.object({
  id,
  /** Categorías del producto, la principal primero (mínimo una). Aparece en el listado de cada una. */
  categorias: z.array(id).min(1, "elegí al menos una categoría").max(10),
  titulo: texto(120).min(1),
  descripcionCorta: texto(200),
  descripcion: texto(4000),
  precio: z.number().int().positive(),
  precioAnterior: z.number().int().positive().nullable(),
  material: z.enum(MATERIALES),
  colores: z.array(id).min(1, "elegí al menos un color"),
  personalizable: z.boolean(),
  retiroInmediato: z.boolean(),
  destacado: z.boolean(),
  dimensiones: texto(120),
  pesoKg: z.number().positive().nullable(),
  paqueteCm: z.object({ alto: z.number().positive(), ancho: z.number().positive(), largo: z.number().positive() }).nullable(),
  fotos: z.array(ClaveFotoSchema).max(12),
  orden: z.number().int(),
  /** false = pausado: no se muestra en la tienda después de publicar. */
  activo: z.boolean(),
}).refine((p) => p.precioAnterior === null || p.precioAnterior > p.precio, {
  message: "el precio anterior tiene que ser mayor que el precio",
  path: ["precioAnterior"],
});
export type ProductoEntrada = z.infer<typeof ProductoEntradaSchema>;

export type ProductoAdmin = ProductoEntrada & {
  /** URLs listas para <img>, en el mismo orden que `fotos`. */
  fotosUrl: string[];
  creado: string;
  actualizado: string;
};

export const CategoriaEntradaSchema = CategoriaSchema.extend({ activa: z.boolean() });
export type CategoriaEntrada = z.infer<typeof CategoriaEntradaSchema>;
export type CategoriaAdmin = CategoriaEntrada & { productos: number };

export const ColorEntradaSchema = ColorSchema;
export type ColorEntrada = z.infer<typeof ColorEntradaSchema>;
export type ColorAdmin = ColorEntrada & { productos: number };

export const EntregaEntradaSchema = EntregaSchema.extend({ activa: z.boolean() });
export type EntregaEntrada = z.infer<typeof EntregaEntradaSchema>;

/** Un banner es una foto (lo normal) con texto y botón opcionales; sin foto necesita título. */
export const BannerEntradaSchema = z
  .object({
    imagen: ClaveBannerSchema.nullable(),
    etiqueta: texto(40),
    titulo: texto(120),
    texto: texto(300),
    boton: texto(40),
    /** Categoría a la que lleva; null = sin link. */
    categoria: id.nullable(),
    colorFondo: hex,
    colorTexto: hex,
    orden: z.number().int(),
    activo: z.boolean(),
    /** Punto de foco horizontal para el celular, de 0 a 100 (50 = centro). */
    focoMovil: z.number().int().min(0).max(100),
  })
  .refine((b) => b.imagen !== null || b.titulo.length > 0, { message: "subí una foto o escribí un título", path: ["imagen"] })
  .refine((b) => b.boton.length === 0 || b.categoria !== null, { message: "un botón necesita una categoría a la que llevar", path: ["categoria"] });
export type BannerEntrada = z.infer<typeof BannerEntradaSchema>;
export type BannerAdmin = BannerEntrada & { id: number; imagenUrl: string | null };

/** Claves de la tabla config (mismas que la hoja Config). Vacío = sin valor. */
export const CLAVES_CONFIG = [
  "nombre_tienda",
  "whatsapp_numero",
  "horario_atencion",
  "instagram_url",
  "texto_envios",
  "beneficio_1_titulo",
  "beneficio_1_texto",
  "beneficio_2_titulo",
  "beneficio_2_texto",
  "beneficio_3_titulo",
  "beneficio_3_texto",
  "cp_origen",
  "beneficio_1_boton",
  "beneficio_2_boton",
  "beneficio_3_boton",
  "producto_envio_titulo",
  "producto_envio_texto",
  "producto_retiro_titulo",
  "producto_retiro_texto",
] as const;
/** Claves de texto opcionales (vacío = el texto por defecto de `catalogo.ts`); un cliente viejo puede omitirlas. */
const CLAVES_CONFIG_OPCIONALES = [
  "beneficio_1_boton",
  "beneficio_2_boton",
  "beneficio_3_boton",
  "producto_envio_titulo",
  "producto_envio_texto",
  "producto_retiro_titulo",
  "producto_retiro_texto",
] as const;
export const ConfigAdminSchema = z
  .object(
    Object.fromEntries(
      CLAVES_CONFIG.map((k) => [k, (CLAVES_CONFIG_OPCIONALES as readonly string[]).includes(k) ? texto(2000).default("") : texto(2000)]),
    ) as Record<Exclude<(typeof CLAVES_CONFIG)[number], (typeof CLAVES_CONFIG_OPCIONALES)[number]>, z.ZodString> &
      Record<(typeof CLAVES_CONFIG_OPCIONALES)[number], z.ZodDefault<z.ZodString>>,
  )
  .superRefine((c, ctx) => {
    if (!/^\d{8,15}$/.test(c.whatsapp_numero)) ctx.addIssue({ code: "custom", path: ["whatsapp_numero"], message: "solo dígitos con código de país, ej. 5492657706208" });
    if (!c.nombre_tienda) ctx.addIssue({ code: "custom", path: ["nombre_tienda"], message: "obligatorio" });
    if (c.cp_origen && !/^\d{4}$/.test(c.cp_origen)) ctx.addIssue({ code: "custom", path: ["cp_origen"], message: "código postal de 4 dígitos" });
    if (c.instagram_url && !/^https?:\/\//.test(c.instagram_url)) ctx.addIssue({ code: "custom", path: ["instagram_url"], message: "tiene que empezar con https://" });
  });
export type ConfigAdmin = z.infer<typeof ConfigAdminSchema>;

export type FotoSubida = { clave: string; url: string };

export const ESTADOS_PEDIDO = ["nuevo", "pagado", "en-impresion", "enviado", "entregado", "cancelado"] as const;
export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];
export const ETIQUETA_ESTADO: Record<EstadoPedido, string> = {
  nuevo: "Nuevo",
  pagado: "Pagado",
  "en-impresion": "En impresión",
  enviado: "Enviado",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

export const PedidoCambioSchema = z
  .object({ estado: z.enum(ESTADOS_PEDIDO).optional(), notaInterna: texto(2000).optional() })
  .refine((c) => c.estado !== undefined || c.notaInterna !== undefined, "nada para cambiar");
export type PedidoCambio = z.infer<typeof PedidoCambioSchema>;

export type PedidoItemAdmin = {
  productoId: string;
  titulo: string;
  color: string;
  texto: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
};
export type PedidoAdmin = {
  numero: number;
  creado: string;
  actualizado: string;
  nombre: string;
  entrega: string;
  localidad: string;
  cp: string;
  consultas: string[];
  consulta: string;
  total: number;
  envio: z.infer<typeof OpcionEnvioSchema> | null;
  estado: EstadoPedido;
  notaInterna: string;
  items: PedidoItemAdmin[];
};

/** Pedido que manda el carrito. Los precios NO viajan: el servidor los toma de la base. */
export const CrearPedidoSchema = z.object({
  nombre: texto(80).min(1),
  entregaId: id,
  localidad: texto(80).default(""),
  cp: texto(10).default(""),
  /** Preguntas tildadas, ya en texto. */
  consultas: z.array(texto(200)).max(10).default([]),
  consulta: texto(1000).default(""),
  items: z
    .array(z.object({ productoId: id, colorId: id, texto: texto(30).default(""), cantidad: z.number().int().min(1).max(99) }))
    .min(1)
    .max(50),
  envio: OpcionEnvioSchema.nullable().default(null),
  /** Trampa para bots: tiene que llegar vacío. */
  sitio: z.string().max(0).default(""),
});
export type CrearPedido = z.infer<typeof CrearPedidoSchema>;
export type PedidoCreado = { numero: number; total: number };

export type PublicarRespuesta =
  | { estado: "publicando"; mensaje: string }
  | { estado: "local"; mensaje: string };

// ---- Borrador (extensión de Chrome) ----

/** Un modelo guardado en el borrador. `fotoUrl` = `/fotos/borrador/<uuid>.<ext>` o null; `repetido` = otra fila comparte el link normalizado. */
export interface BorradorItem {
  id: number;
  link: string;
  titulo: string;
  fotoUrl: string | null;
  creado: string;
  repetido: boolean;
}

/** Un guardado previo con el mismo link (respuesta de `GET /api/ext/borrador/existe`). */
export type BorradorRepetido = Pick<BorradorItem, "id" | "titulo" | "creado" | "fotoUrl">;

/** `POST /api/ext/login` → 200. `vence` = instante de vencimiento en ISO 8601. */
export interface ExtLoginRespuesta {
  token: string;
  usuario: string;
  vence: string;
}
