import type { CuentaCambio, FotoSubida } from "@dv/schema";
import { rutaLogin } from "./admin-login";
import { errorDesdeApi, LADO_MAYOR_FOTO, tamanoImagen, type ErrorPanel } from "./admin-helpers";
import { tamanoExportacion, type Rect } from "./banner-encuadre";

/** Error de la API del panel ya traducido para mostrar. */
export class ApiFallo extends Error {
  constructor(public readonly panel: ErrorPanel) {
    super(panel.mensaje);
  }
}

export const comoPanel = (e: unknown): ErrorPanel => (e instanceof ApiFallo ? e.panel : errorDesdeApi(0, null));

async function pedir(metodo: string, ruta: string, cuerpo?: BodyInit, tipo?: string): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(ruta, { method: metodo, credentials: "same-origin", headers: tipo ? { "content-type": tipo } : undefined, body: cuerpo });
  } catch {
    throw new ApiFallo(errorDesdeApi(0, null));
  }
  if (!r.ok) {
    // Sesión vencida o ausente: al login (el 401 del propio login son credenciales malas y lo maneja la pantalla).
    const login = rutaLogin(r.status, ruta, window.location.pathname);
    if (login) window.location.assign(login);
    let body: unknown = null;
    try {
      body = await r.json();
    } catch {
      /* respuesta sin JSON */
    }
    throw new ApiFallo(errorDesdeApi(r.status, body));
  }
  return r;
}

/** Llama a la API del panel (mismo origen, JSON). 204 → `undefined`. */
export async function api<T>(metodo: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", ruta: string, cuerpo?: unknown): Promise<T> {
  const r = await pedir(metodo, ruta, cuerpo === undefined ? undefined : JSON.stringify(cuerpo), cuerpo === undefined ? undefined : "application/json");
  if (r.status === 204) return undefined as T;
  try {
    return (await r.json()) as T;
  } catch {
    throw new ApiFallo(errorDesdeApi(500, null));
  }
}

/** Sube la foto de un banner (`banners/<uuid>.<ext>`); queda asociada al guardar el banner. */
export async function subirFotoBanner(foto: Blob): Promise<FotoSubida> {
  const r = await pedir("POST", "/api/admin/fotos?banner=1", foto, foto.type);
  return (await r.json()) as FotoSubida;
}

export async function subirFoto(productoId: string, foto: Blob): Promise<FotoSubida> {
  const r = await pedir("POST", `/api/admin/fotos?producto=${encodeURIComponent(productoId)}`, foto, foto.type);
  return (await r.json()) as FotoSubida;
}

const aBlob = (canvas: HTMLCanvasElement, tipo: string, calidad: number) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, tipo, calidad));

/** Achica la foto en el navegador (lado mayor 1600 px por defecto) y la pasa a WebP; si el navegador no sabe, a JPEG. */
export async function prepararFoto(archivo: File, ladoMayor = LADO_MAYOR_FOTO): Promise<Blob> {
  const bmp = await createImageBitmap(archivo);
  const { ancho, alto } = tamanoImagen(bmp.width, bmp.height, ladoMayor);
  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("sin canvas");
  ctx.drawImage(bmp, 0, 0, ancho, alto);
  bmp.close();
  const webp = await aBlob(canvas, "image/webp", 0.85);
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await aBlob(canvas, "image/jpeg", 0.88);
  if (!jpeg) throw new Error("no se pudo convertir la imagen");
  return jpeg;
}

/**
 * Exporta lo que muestra el marco (S19) a WebP (si el navegador no sabe, JPEG): `rect` es la parte de la foto (en píxeles
 * originales) que ocupa el marco y siempre está dentro de la foto. Se dibuja estirada o achicada sobre todo el lienzo (hasta
 * 2400 px de ancho con la proporción del carrusel, sin dar más resolución que la foto); no hay fondo.
 */
export async function recortarFoto(origen: CanvasImageSource, rect: Rect): Promise<Blob> {
  const t = tamanoExportacion(rect);
  const canvas = document.createElement("canvas");
  canvas.width = t.ancho;
  canvas.height = t.alto;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("sin canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(origen, rect.x, rect.y, rect.w, rect.h, 0, 0, t.ancho, t.alto);
  const webp = await aBlob(canvas, "image/webp", 0.88);
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await aBlob(canvas, "image/jpeg", 0.9);
  if (!jpeg) throw new Error("no se pudo convertir la imagen");
  return jpeg;
}

/** Resultado del intento de login: ok, o el estado HTTP (0 = sin conexión) para mostrar el mensaje. */
export async function iniciarSesion(usuario: string, clave: string): Promise<{ ok: true; usuario: string } | { ok: false; status: number; body: unknown }> {
  let r: Response;
  try {
    r = await fetch("/api/admin/login", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ usuario, clave }) });
  } catch {
    return { ok: false, status: 0, body: null };
  }
  const body: unknown = await r.json().catch(() => null);
  if (!r.ok) return { ok: false, status: r.status, body };
  return { ok: true, usuario: (body as { usuario?: string } | null)?.usuario ?? usuario };
}

/**
 * Cambia usuario y/o contraseña (POST /api/admin/cuenta). La respuesta trae la cookie nueva (el navegador la guarda), así que
 * no se cierra la sesión. No usa `pedir`: un 401 acá puede ser "contraseña actual incorrecta" y no debe mandar al login.
 */
export async function cambiarCuenta(cuerpo: CuentaCambio): Promise<{ ok: true; usuario: string } | { ok: false; status: number; body: unknown }> {
  let r: Response;
  try {
    r = await fetch("/api/admin/cuenta", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
  } catch {
    return { ok: false, status: 0, body: null };
  }
  const body: unknown = await r.json().catch(() => null);
  if (!r.ok) return { ok: false, status: r.status, body };
  return { ok: true, usuario: (body as { usuario?: string } | null)?.usuario ?? "" };
}

/** Cierra la sesión (borra la cookie) y manda al login. Si no hay conexión, avisa con false. */
export async function cerrarSesion(): Promise<boolean> {
  try {
    const r = await fetch("/api/admin/logout", { method: "POST", credentials: "same-origin" });
    if (!r.ok) return false;
  } catch {
    return false;
  }
  window.location.assign("/admin/login");
  return true;
}
