/** POST /api/pedidos — registra el pedido del carrito (público). La lógica vive en `packages/api`. */
import { manejarPedidoPublico } from "../../packages/api/src/index";
import type { D1Like } from "../../packages/db/src/index";

interface Contexto {
  request: Request;
  env: { DB: D1Like };
}

export const onRequest = (context: Contexto): Promise<Response> => manejarPedidoPublico(context.request, context.env);
