import { textoOPorDefecto, TEXTOS_PRODUCTO_DEFECTO, type Beneficio, type Catalog, type Config, type Entrega } from "@dv/schema";

/**
 * Parámetro de relleno: con `output: "export"` Next exige un `generateStaticParams` no vacío. Con 0 categorías o
 * 0 productos se genera esta única página, que responde `notFound()` y no tiene ningún link que la apunte.
 */
export const PARAM_VACIO = "sin-datos";

export const paramsEstaticos = (ids: string[]): { id: string }[] => (ids.length > 0 ? ids.map((id) => ({ id })) : [{ id: PARAM_VACIO }]);

/** Sin productos publicados: la tienda muestra "Estamos preparando la tienda". */
export const tiendaVacia = (c: Pick<Catalog, "productos">): boolean => c.productos.length === 0;

/** `""` = número no configurado: todo lo que abre WhatsApp se oculta o se deshabilita. */
export const hayWhatsApp = (numero: string): boolean => numero !== "";

/** Tarjetas de beneficios con título; `indice` es la posición original (define el ícono y el link). */
export const beneficiosVisibles = (bs: Beneficio[]): (Beneficio & { indice: number })[] =>
  bs.flatMap((b, indice) => (b.titulo.trim() ? [{ ...b, indice }] : []));

/** Chip verde "Envíos a todo el país" de las tarjetas: hay al menos una entrega activa que pide dirección. */
export const hayEnvioPais = (entregas: Pick<Entrega, "pideDireccion">[]): boolean => entregas.some((e) => e.pideDireccion);

export type BloqueEntrega = { clave: "envio" | "retiro"; titulo: string; texto: string };

/** Los dos bloques de entrega de la página del producto (textos editables, con defaults); sin entregas no hay ninguno. */
export function bloquesEntrega(c: Config, entregas: Entrega[]): BloqueEntrega[] {
  if (entregas.length === 0) return [];
  const d = TEXTOS_PRODUCTO_DEFECTO;
  return [
    { clave: "envio", titulo: textoOPorDefecto(c.productoEnvioTitulo, d.envioTitulo), texto: textoOPorDefecto(c.productoEnvioTexto, d.envioTexto) },
    { clave: "retiro", titulo: textoOPorDefecto(c.productoRetiroTitulo, d.retiroTitulo), texto: textoOPorDefecto(c.productoRetiroTexto, d.retiroTexto) },
  ];
}

export const MENSAJE_BLOQUEO_PEDIDO = {
  sinEntregas: "Todavía no podemos tomar pedidos desde la web: no hay formas de entrega cargadas. Volvé a pasar en un rato.",
  sinWhatsapp: "Todavía no podemos tomar pedidos desde la web: falta configurar el WhatsApp de la tienda. Volvé a pasar en un rato.",
} as const;

/** Por qué no se puede enviar el pedido (null = se puede). Sin entregas manda el mensaje de entregas. */
export function bloqueoPedido(numero: string, entregas: Entrega[]): string | null {
  if (entregas.length === 0) return MENSAJE_BLOQUEO_PEDIDO.sinEntregas;
  if (!hayWhatsApp(numero)) return MENSAJE_BLOQUEO_PEDIDO.sinWhatsapp;
  return null;
}
