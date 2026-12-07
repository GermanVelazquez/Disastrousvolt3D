/** POST /api/pedidos (público): registra el pedido del carrito; los precios los pone el servidor. */
import { crearPedido, type D1Like } from "@dv/db";
import { CrearPedidoSchema, type PedidoCreado } from "@dv/schema";
import { detallesZod, ErrorHttp, errorApi, json, leerJson, respuestaDeError } from "./http";

const MAX_PEDIDO = 32 * 1024;

export async function manejarPedidoPublico(request: Request, env: { DB: D1Like }): Promise<Response> {
  if (request.method.toUpperCase() !== "POST") return errorApi(405, "Método no permitido", undefined, { Allow: "POST" });
  try {
    const cuerpo = await leerJson(request, MAX_PEDIDO);
    // Trampa para bots: respuesta genérica, sin decir qué campo falló.
    const sitio = (cuerpo as { sitio?: unknown } | null)?.sitio;
    if (sitio !== undefined && sitio !== "") return errorApi(400, "Solicitud inválida");
    const r = CrearPedidoSchema.safeParse(cuerpo);
    if (!r.success) throw new ErrorHttp(400, "Datos inválidos", detallesZod(r.error));
    const creado: PedidoCreado = await crearPedido(env.DB, r.data);
    return json(creado);
  } catch (e) {
    return respuestaDeError(e);
  }
}
