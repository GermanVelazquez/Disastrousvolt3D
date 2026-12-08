import type { Color, Entrega, OpcionEnvio, Producto } from "@dv/schema";
import { formatPrecio } from "./format";
import { resumenEnvio } from "./envio";
import type { LineaResuelta } from "./cart-core";

/** Preguntas típicas que el cliente puede tildar en el carrito; se suman al mensaje de WhatsApp. */
export const CONSULTAS = [
  { id: "envio", etiqueta: "Costo de envío", pregunta: "¿Cuánto sale el envío?" },
  { id: "plazo", etiqueta: "Plazo de entrega", pregunta: "¿En cuánto tiempo estaría listo?" },
  { id: "pago", etiqueta: "Formas de pago", pregunta: "¿Cómo puedo pagar?" },
  { id: "variantes", etiqueta: "Otros colores o medidas", pregunta: "¿Se puede hacer en otro color o medida?" },
  { id: "factura", etiqueta: "Factura", pregunta: "¿Hacen factura?" },
] as const;
export type ConsultaId = (typeof CONSULTAS)[number]["id"];

export type DatosPedido = {
  nombre: string;
  entrega: Entrega;
  localidad?: string;
  cp?: string;
  /** Preguntas tildadas. */
  consultas?: ConsultaId[];
  /** Consulta libre escrita por el cliente. */
  consulta?: string;
  /** Envío ya cotizado y elegido por el cliente (Andreani). */
  envio?: OpcionEnvio | null;
  /** Número de pedido registrado en el panel; si está, va como primera línea del mensaje. */
  numero?: number;
};

/** Preguntas tildadas, en texto (sin la del envío si la entrega es gratis o ya hay envío cotizado). */
export function preguntasTildadas(d: DatosPedido): string[] {
  return CONSULTAS.filter((c) => d.consultas?.includes(c.id) && !(c.id === "envio" && (d.entrega.gratis || d.envio))).map((c) => c.pregunta);
}

/** Preguntas finales del mensaje: las tildadas y la libre. */
export function preguntas(d: DatosPedido): string[] {
  const libre = d.consulta?.trim();
  return [...preguntasTildadas(d), ...(libre ? [libre] : [])];
}

const detalle = (color: Color, texto: string) => (texto.trim() ? `${color.nombre}, texto: "${texto.trim()}"` : color.nombre);
const linea = (cant: number, p: Producto, color: Color, texto: string, subtotal: number) =>
  `• ${cant} × ${p.titulo} (${detalle(color, texto)}) — ${formatPrecio(subtotal)}`;

export function mensajePedido(items: LineaResuelta[], d: DatosPedido): string {
  const total = items.reduce((n, i) => n + i.subtotal, 0);
  const out = [
    ...(d.numero !== undefined ? [`Pedido #${d.numero}`] : []),
    "¡Hola! Quiero hacer este pedido:",
    "",
    ...items.map((i) => linea(i.cantidad, i.producto, i.color, i.texto, i.subtotal)),
    "",
    `Total de productos: ${formatPrecio(total)}`,
    ...(d.envio ? [`Total con envío: ${formatPrecio(total + d.envio.precio)}`] : []),
    d.envio ? `Entrega: ${d.entrega.nombre} — ${resumenEnvio(d.envio)}` : `Entrega: ${d.entrega.nombre} (${d.entrega.costoTexto})`,
    `Nombre: ${d.nombre.trim()}`,
  ];
  if (d.entrega.pideDireccion) out.push(`Localidad: ${(d.localidad ?? "").trim()} (CP ${(d.cp ?? "").trim()})`);
  const qs = preguntas(d);
  if (qs.length) out.push("", "Quiero consultar:", ...qs.map((q) => `• ${q}`));
  out.push("", "¡Gracias!");
  return out.join("\n");
}

export function mensajeProducto(p: Producto, color: Color, texto: string, cantidad: number): string {
  return `¡Hola! Quiero pedir:\n\n${linea(cantidad, p, color, texto, p.precio * cantidad)}\n\n¿Me pasan el costo de envío y la forma de pago?`;
}

export const CP_VALIDO = /^[A-Za-z]?\d{4}([A-Za-z]{3})?$/;

export function validarDatos(d: DatosPedido): string[] {
  const e: string[] = [];
  if (!d.nombre.trim()) e.push("Ingresá tu nombre.");
  if (d.entrega.pideDireccion) {
    if (!(d.localidad ?? "").trim()) e.push("Ingresá tu localidad.");
    if (!CP_VALIDO.test((d.cp ?? "").trim())) e.push("Ingresá un código postal válido (por ejemplo 5000 o X5000ABC).");
  }
  return e;
}

export const linkWhatsApp = (numero: string, texto: string): string => `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;

/** "Seguir mis envíos" (inicio): abre WhatsApp con la consulta del estado del envío ya escrita. */
export const MENSAJE_SEGUIMIENTO = "¡Hola! Quiero saber el estado de mi envío. Mi número de pedido es: ";

export const linkSeguimiento = (numero: string): string => linkWhatsApp(numero, MENSAJE_SEGUIMIENTO);

/** Botón de arrepentimiento (Res. 424/2020): abre WhatsApp directo con la solicitud ya escrita, sin formulario. */
export const MENSAJE_ARREPENTIMIENTO =
  "¡Hola! Quiero arrepentirme de mi compra (botón de arrepentimiento).\n\nMi nombre: \nNúmero de pedido: ";

export const linkArrepentimiento = (numero: string): string => linkWhatsApp(numero, MENSAJE_ARREPENTIMIENTO);

/** Cuerpo JSON que se envía (opcional, en paralelo) al Apps Script que registra el pedido. */
export function payloadPedido(items: LineaResuelta[], d: DatosPedido) {
  return {
    fecha: new Date().toISOString(),
    nombre: d.nombre.trim(),
    entrega: d.entrega.nombre,
    localidad: (d.localidad ?? "").trim(),
    cp: (d.cp ?? "").trim(),
    consultas: preguntas(d),
    envio: d.envio ?? null,
    total: items.reduce((n, i) => n + i.subtotal, 0),
    items: items.map((i) => ({ id: i.producto.id, titulo: i.producto.titulo, color: i.color.nombre, texto: i.texto.trim(), cantidad: i.cantidad, subtotal: i.subtotal })),
  };
}
