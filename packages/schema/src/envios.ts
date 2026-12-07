/**
 * Contrato de la cotización de envíos en el momento (POST /api/cotizar).
 * El front manda el código postal y el carrito; la función del servidor (Cloudflare Pages Functions)
 * calcula peso y volumen con el catálogo publicado y consulta al transportista.
 */
import { z } from "zod";

export const COTIZADORES = ["andreani"] as const;
export type Cotizador = (typeof COTIZADORES)[number];

export const CotizarPedidoSchema = z.object({
  /** Código postal de 4 dígitos (de un CPA como X5000ABC se usan los dígitos: 5000). */
  cpDestino: z.string().regex(/^\d{4}$/, "código postal de 4 dígitos"),
  items: z
    .array(z.object({ productoId: z.string().regex(/^[a-z0-9-]+$/), cantidad: z.number().int().min(1).max(99) }))
    .min(1)
    .max(50),
});
export type CotizarPedido = z.infer<typeof CotizarPedidoSchema>;

export const OpcionEnvioSchema = z.object({
  tipo: z.enum(["domicilio", "sucursal"]),
  /** Precio final con IVA, en pesos enteros. */
  precio: z.number().int().nonnegative(),
  /** Texto de plazo si el transportista lo informa (ej. "3 a 5 días hábiles"). */
  plazo: z.string().nullable(),
  /** Solo para `sucursal`: la sucursal más cercana al código postal. */
  sucursal: z.object({ nombre: z.string(), direccion: z.string() }).nullable(),
});
export type OpcionEnvio = z.infer<typeof OpcionEnvioSchema>;

export const CotizarRespuestaSchema = z.discriminatedUnion("estado", [
  /** El transportista llega: al menos una opción. */
  z.object({ estado: z.literal("ok"), localidad: z.string().nullable(), opciones: z.array(OpcionEnvioSchema).min(1) }),
  /** El transportista no llega a ese código postal. */
  z.object({ estado: z.literal("sin-cobertura") }),
  /** No se pudo cotizar: el front muestra "A confirmar por WhatsApp". */
  z.object({
    estado: z.literal("no-disponible"),
    motivo: z.enum(["sin-credenciales", "error-transportista", "productos-sin-medidas", "pedido-invalido"]),
  }),
]);
export type CotizarRespuesta = z.infer<typeof CotizarRespuestaSchema>;
