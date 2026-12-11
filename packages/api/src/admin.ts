/**
 * Router del panel: /api/admin/* → repositorio (`@dv/db`) + fotos en R2 + publicar.
 * Lo llama la función de Pages (`functions/api/admin/[[ruta]].ts`) una vez que el middleware verificó el acceso.
 */
import {
  actualizarPedido, borrarBanner, borrarBorrador, borrarCategoria, borrarColor, borrarEntrega, borrarProducto, cambiarActivo,
  crearBanner, guardarBanner, guardarCategoria, guardarColor, guardarConfig, guardarEntrega, guardarProducto,
  leerConfig, listarBanners, listarBorrador, listarCategorias, listarColores, listarEntregas, listarPedidos, listarProductos,
  obtenerBanner, obtenerBorrador, obtenerProducto, todas, type D1Like,
} from "@dv/db";
import {
  BannerEntradaSchema, CategoriaEntradaSchema, ColorEntradaSchema, ConfigAdminSchema, ESTADOS_PEDIDO,
  EntregaEntradaSchema, PedidoCambioSchema, ProductoEntradaSchema, type EstadoPedido, type FotoSubida,
  type PublicarRespuesta,
} from "@dv/schema";
import { z } from "zod";
import { segmentosAdmin, type EntornoAcceso } from "./auth";
import { manejarCuenta } from "./cuenta";
import { MAX_FOTO, TIPOS_FOTO } from "./fotos";
import { manejarLogin, manejarLogout } from "./login";
import { detallesZod, ErrorHttp, errorApi, json, leerBytes, leerJson, respuestaDeError, sinContenido } from "./http";

export interface R2Like {
  put(clave: string, valor: ArrayBuffer | ArrayBufferView | ReadableStream | string, opciones?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(clave: string): Promise<unknown>;
  delete(claves: string | string[]): Promise<unknown>;
  list(opciones?: { prefix?: string; cursor?: string }): Promise<{ objects: { key: string; uploaded?: Date }[]; truncated: boolean; cursor?: string }>;
}

export interface EntornoAdmin extends EntornoAcceso {
  DB: D1Like;
  FOTOS: R2Like;
  DEPLOY_HOOK_URL?: string;
}

export interface ContextoAdmin {
  env: EntornoAdmin;
  /** Usuario de la sesión, ya verificado por el middleware (ausente en login/logout). */
  usuario?: string;
  fetch?: typeof fetch;
}

const MAX_JSON = 256 * 1024;
const ID = /^[a-z0-9-]+$/;
const MSJ_LOCAL = "En local: corré pnpm build para ver los cambios en la tienda.";
const MSJ_PUBLICANDO = "Publicando los cambios: la tienda se actualiza en unos minutos.";

const noPermitido = (...metodos: string[]) => errorApi(405, "Método no permitido", undefined, { Allow: metodos.join(", ") });
const noExiste = () => errorApi(404, "No existe");

function idValido(v: string | undefined): string {
  if (!v || !ID.test(v)) throw new ErrorHttp(400, "Identificador inválido", ["solo minúsculas, números y guiones"]);
  return v;
}
function numeroValido(v: string | undefined): number {
  if (!v || !/^\d{1,9}$/.test(v)) throw new ErrorHttp(400, "Número inválido");
  return Number(v);
}
function validar<T extends z.ZodTypeAny>(esquema: T, valor: unknown): z.infer<T> {
  const r = esquema.safeParse(valor);
  if (!r.success) throw new ErrorHttp(400, "Datos inválidos", detallesZod(r.error));
  return r.data;
}
function mismoId(idRuta: string, idCuerpo: string) {
  if (idRuta !== idCuerpo) throw new ErrorHttp(400, "Datos inválidos", ["el id del cuerpo tiene que coincidir con el de la ruta"]);
}

/** Todos los objetos de R2 bajo un prefijo (paginado). */
async function objetosBajo(r2: R2Like, prefijo: string): Promise<{ key: string; uploaded?: Date }[]> {
  const objetos: { key: string; uploaded?: Date }[] = [];
  let cursor: string | undefined;
  do {
    const pagina = await r2.list({ prefix: prefijo, cursor });
    objetos.push(...pagina.objects);
    cursor = pagina.truncated ? pagina.cursor : undefined;
  } while (cursor);
  return objetos;
}
const clavesBajo = async (r2: R2Like, prefijo: string) => (await objetosBajo(r2, prefijo)).map((o) => o.key);

/** Una foto subida y nunca guardada se borra recién después de este tiempo (puede ser una edición en curso). */
const GRACIA_HUERFANAS_MS = 24 * 3600_000;

/**
 * Borra de R2 las fotos de `productos/`, `banners/` y `borrador/` que ninguna fila de la base usa y que tienen más de 24 h
 * (fotos subidas en el panel y nunca guardadas). Sin fecha de subida no se borra. Mejor esfuerzo.
 */
async function barrerHuerfanas(env: EntornoAdmin): Promise<void> {
  try {
    const usadas = new Set(
      (await todas<{ k: string }>(env.DB, "SELECT clave AS k FROM producto_fotos UNION SELECT imagen FROM banners WHERE imagen IS NOT NULL UNION SELECT foto FROM borrador WHERE foto IS NOT NULL")).map((f) => f.k),
    );
    const limite = Date.now() - GRACIA_HUERFANAS_MS;
    const sobran: string[] = [];
    for (const prefijo of ["productos/", "banners/", "borrador/"]) {
      for (const o of await objetosBajo(env.FOTOS, prefijo)) {
        if (!usadas.has(o.key) && o.uploaded && o.uploaded.getTime() < limite) sobran.push(o.key);
      }
    }
    for (let i = 0; i < sobran.length; i += 1000) await env.FOTOS.delete(sobran.slice(i, i + 1000));
  } catch (e) {
    console.error("[api] no se pudieron borrar las fotos huérfanas de R2:", e);
  }
}

/** Borra una foto de banner de R2. Mejor esfuerzo: la base ya quedó bien. */
async function borrarFotoBanner(r2: R2Like, clave: string | null): Promise<void> {
  if (!clave || !clave.startsWith("banners/")) return;
  try {
    await r2.delete(clave);
  } catch (e) {
    console.error("[api] no se pudo borrar la foto del banner de R2:", e);
  }
}

/** Borra una foto del borrador de R2. Mejor esfuerzo: la base ya quedó bien. */
export async function borrarFotoBorrador(r2: R2Like, clave: string | null): Promise<void> {
  if (!clave || !clave.startsWith("borrador/")) return;
  try {
    await r2.delete(clave);
  } catch (e) {
    console.error("[api] no se pudo borrar la foto del borrador de R2:", e);
  }
}

/** Borra de R2 las fotos de `productos/<id>/` que no están en `conservar`. Mejor esfuerzo: la base ya quedó bien. */
async function limpiarFotos(r2: R2Like, productoId: string, conservar: string[]): Promise<void> {
  try {
    const sobran = (await clavesBajo(r2, `productos/${productoId}/`)).filter((k) => !conservar.includes(k));
    for (let i = 0; i < sobran.length; i += 1000) await r2.delete(sobran.slice(i, i + 1000));
  } catch (e) {
    console.error("[api] no se pudieron limpiar las fotos de R2:", e);
  }
}

export async function manejarAdmin(request: Request, ctx: ContextoAdmin): Promise<Response> {
  try {
    return await enrutar(request, ctx);
  } catch (e) {
    return respuestaDeError(e);
  }
}

async function enrutar(request: Request, ctx: ContextoAdmin): Promise<Response> {
  const { env } = ctx;
  const url = new URL(request.url);
  const metodo = request.method.toUpperCase();
  const segmentos = segmentosAdmin(url.pathname);
  if (!segmentos) return noExiste();
  const [recurso, id, ...resto] = segmentos;
  if (resto.length > 0 || !recurso) return noExiste();

  // Login y logout no tienen sesión todavía; todo lo demás exige el usuario que fijó el middleware.
  if (recurso === "login" && !id) return manejarLogin(request, env);
  if (recurso === "logout" && !id) return manejarLogout(request);
  if (!ctx.usuario) return errorApi(401, "No autorizado");

  switch (recurso) {
    case "cuenta":
      if (id) return noExiste();
      return manejarCuenta(request, env, ctx.usuario);

    case "yo":
      if (id) return noExiste();
      return metodo === "GET" ? json({ usuario: ctx.usuario }) : noPermitido("GET");

    case "productos": {
      if (!id) return metodo === "GET" ? json(await listarProductos(env.DB)) : noPermitido("GET");
      switch (metodo) {
        case "GET":
          return json(await obtenerProducto(env.DB, id));
        case "PUT": {
          idValido(id);
          const p = validar(ProductoEntradaSchema, await leerJson(request, MAX_JSON));
          mismoId(id, p.id);
          const guardado = await guardarProducto(env.DB, p);
          await limpiarFotos(env.FOTOS, p.id, p.fotos);
          return json(guardado);
        }
        case "PATCH": {
          const { activo } = validar(z.object({ activo: z.boolean() }), await leerJson(request, MAX_JSON));
          return json(await cambiarActivo(env.DB, id, activo));
        }
        case "DELETE": {
          await borrarProducto(env.DB, id);
          await limpiarFotos(env.FOTOS, id, []);
          return sinContenido();
        }
        default:
          return noPermitido("GET", "PUT", "PATCH", "DELETE");
      }
    }

    case "categorias":
      return crud(request, id, { listar: listarCategorias, guardar: guardarCategoria, borrar: borrarCategoria, esquema: CategoriaEntradaSchema }, env.DB);
    case "colores":
      return crud(request, id, { listar: listarColores, guardar: guardarColor, borrar: borrarColor, esquema: ColorEntradaSchema }, env.DB);
    case "entregas":
      return crud(request, id, { listar: listarEntregas, guardar: guardarEntrega, borrar: borrarEntrega, esquema: EntregaEntradaSchema }, env.DB);

    case "banners": {
      if (!id) {
        if (metodo === "GET") return json(await listarBanners(env.DB));
        if (metodo === "POST") return json(await crearBanner(env.DB, validar(BannerEntradaSchema, await leerJson(request, MAX_JSON))));
        return noPermitido("GET", "POST");
      }
      if (metodo === "PUT") {
        const n = numeroValido(id);
        const entrada = validar(BannerEntradaSchema, await leerJson(request, MAX_JSON));
        const anterior = await obtenerBanner(env.DB, n);
        const guardado = await guardarBanner(env.DB, n, entrada);
        if (anterior.imagen !== guardado.imagen) await borrarFotoBanner(env.FOTOS, anterior.imagen);
        return json(guardado);
      }
      if (metodo === "DELETE") {
        const n = numeroValido(id);
        const anterior = await obtenerBanner(env.DB, n);
        await borrarBanner(env.DB, n);
        await borrarFotoBanner(env.FOTOS, anterior.imagen);
        return sinContenido();
      }
      return noPermitido("PUT", "DELETE");
    }

    case "borrador": {
      if (!id) return metodo === "GET" ? json(await listarBorrador(env.DB)) : noPermitido("GET");
      if (metodo !== "DELETE") return noPermitido("DELETE");
      const n = numeroValido(id);
      const anterior = await obtenerBorrador(env.DB, n);
      await borrarBorrador(env.DB, n);
      await borrarFotoBorrador(env.FOTOS, anterior.foto);
      return sinContenido();
    }

    case "config":
      if (id) return noExiste();
      if (metodo === "GET") return json(await leerConfig(env.DB));
      if (metodo === "PUT") return json(await guardarConfig(env.DB, validar(ConfigAdminSchema, await leerJson(request, MAX_JSON))));
      return noPermitido("GET", "PUT");

    case "fotos":
      if (id) return noExiste();
      return metodo === "POST" ? subirFoto(request, env.FOTOS, url) : noPermitido("POST");

    case "pedidos": {
      if (!id) {
        if (metodo !== "GET") return noPermitido("GET");
        const estado = url.searchParams.get("estado") || undefined;
        if (estado && !(ESTADOS_PEDIDO as readonly string[]).includes(estado)) throw new ErrorHttp(400, "Estado inválido");
        return json(await listarPedidos(env.DB, { estado: estado as EstadoPedido | undefined, q: url.searchParams.get("q") ?? undefined }));
      }
      if (metodo !== "PATCH") return noPermitido("PATCH");
      const numero = numeroValido(id);
      return json(await actualizarPedido(env.DB, numero, validar(PedidoCambioSchema, await leerJson(request, MAX_JSON))));
    }

    case "publicar":
      if (id) return noExiste();
      return metodo === "POST" ? publicar(env, ctx.fetch ?? fetch) : noPermitido("POST");

    default:
      return noExiste();
  }
}

/** GET lista / PUT :id / DELETE :id para categorías, colores y entregas. */
async function crud<E extends { id: string }>(
  request: Request,
  id: string | undefined,
  ops: {
    listar(db: D1Like): Promise<unknown[]>;
    guardar(db: D1Like, e: E): Promise<unknown>;
    borrar(db: D1Like, id: string): Promise<void>;
    esquema: z.ZodType<E, z.ZodTypeDef, unknown>;
  },
  db: D1Like,
): Promise<Response> {
  const metodo = request.method.toUpperCase();
  if (!id) return metodo === "GET" ? json(await ops.listar(db)) : noPermitido("GET");
  if (metodo === "PUT") {
    idValido(id);
    const e = validar(ops.esquema, await leerJson(request, MAX_JSON));
    mismoId(id, e.id);
    return json(await ops.guardar(db, e));
  }
  if (metodo === "DELETE") {
    await ops.borrar(db, id);
    return sinContenido();
  }
  return noPermitido("PUT", "DELETE");
}

async function subirFoto(request: Request, r2: R2Like, url: URL): Promise<Response> {
  // Exactamente uno: ?producto=<id> (foto de producto) o ?banner=1 (foto de banner).
  const banner = url.searchParams.get("banner");
  const paramProducto = url.searchParams.get("producto");
  if (banner !== null && paramProducto !== null) throw new ErrorHttp(400, "Indicá ?producto= o ?banner=1, no los dos");
  if (banner !== null && banner !== "1") throw new ErrorHttp(400, "?banner tiene que ser 1");
  const carpeta = banner !== null ? "banners" : `productos/${idValido(paramProducto ?? undefined)}`;
  const tipo = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  const formato = TIPOS_FOTO[tipo];
  if (!formato) throw new ErrorHttp(400, "Solo se aceptan imágenes WebP, JPEG o PNG");
  const bytes = await leerBytes(request, MAX_FOTO);
  if (bytes.byteLength === 0) throw new ErrorHttp(400, "La imagen está vacía");
  if (!formato.firma(bytes)) throw new ErrorHttp(400, "El archivo no es una imagen del tipo indicado");
  const clave = `${carpeta}/${crypto.randomUUID()}.${formato.ext}`;
  await r2.put(clave, bytes, { httpMetadata: { contentType: tipo } });
  const respuesta: FotoSubida = { clave, url: `/fotos/${clave}` };
  return json(respuesta);
}

async function publicar(env: EntornoAdmin, enviar: typeof fetch): Promise<Response> {
  await barrerHuerfanas(env);
  const hook = (env.DEPLOY_HOOK_URL ?? "").trim();
  if (!hook) {
    const r: PublicarRespuesta = { estado: "local", mensaje: MSJ_LOCAL };
    return json(r);
  }
  try {
    const res = await enviar(hook, { method: "POST", signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (e) {
    console.error("[api] falló el deploy hook:", e instanceof Error ? e.name : "error");
    return errorApi(502, "No se pudo iniciar la publicación. Probá de nuevo en un rato.");
  }
  const r: PublicarRespuesta = { estado: "publicando", mensaje: MSJ_PUBLICANDO };
  return json(r);
}
