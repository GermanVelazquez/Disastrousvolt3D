/**
 * Autenticación del panel: un solo usuario, contraseña con PBKDF2 y sesión por cookie firmada.
 *
 * Secretos de producción (Cloudflare Pages → secrets): ADMIN_USUARIO, ADMIN_CLAVE_HASH, SESION_SECRETO.
 *
 * Tabla de decisión de `verificarAcceso` (en este orden):
 *  1. ADMIN_LOCAL === "1" Y hostname ∈ {localhost, 127.0.0.1}  → pasa como usuario `local` (sin cookie)
 *  2. falta ADMIN_USUARIO, ADMIN_CLAVE_HASH (con formato válido) o SESION_SECRETO (≥ 32 bytes)
 *                                                               → 503 "panel sin configurar" (cerrado)
 *  3. sin cookie `dv_sesion`, o token mal formado / firma inválida / vencido / de otro usuario → 401 "No autorizado"
 *  4. token válido                                              → pasa con el usuario del token
 * Las mutaciones (POST/PUT/PATCH/DELETE) con `Origin` presente y distinto del origen de la petición → 403
 * (defensa CSRF), también en el bypass local y también en login/logout (que no exigen sesión).
 *
 * Contraseña: `pbkdf2$<iteraciones>$<sal base64>$<hash base64>` (PBKDF2-HMAC-SHA256, WebCrypto).
 *   ITERACIONES_PBKDF2 = 30000. Motivo: el plan gratis de Workers da ~10 ms de CPU por invocación y el login hace
 *   UNA derivación; con ~0,25 ms por cada 1000 iteraciones en el hardware de Cloudflare, 30000 ≈ 7-8 ms. Workers
 *   además rechaza más de 100000 iteraciones (tope que también aplica `verificarClave`). El número viaja dentro del
 *   hash, así que se puede subir sin tocar el código (pnpm admin:clave --iteraciones N) si se pasa al plan pago.
 *   La fuerza real viene de exigir 12+ caracteres y del bloqueo por IP (5 fallos → 15 min).
 *
 * Sesión: `dv_sesion = <usuario base64url>.<vencimiento (s)>.<HMAC-SHA256 base64url>` firmado con SESION_SECRETO.
 *   El usuario va en base64url (puede tener puntos, espacios o acentos sin romper la cookie ni el separador).
 *   La firma se comprueba con `crypto.subtle.verify` (tiempo constante). Dura 12 h. Rotar SESION_SECRETO cierra
 *   todas las sesiones.
 */
import { errorApi } from "./http";
import { aBase64Url, deBase64Url, igualesConstante, leerHash } from "./clave";


export interface EntornoAcceso {
  ADMIN_LOCAL?: string;
  ADMIN_USUARIO?: string;
  ADMIN_CLAVE_HASH?: string;
  SESION_SECRETO?: string;
}

export type ResultadoAcceso = { ok: true; usuario: string } | { ok: false; status: 401 | 503; mensaje: string };

export const USUARIO_LOCAL = "local";
export const NOMBRE_COOKIE = "dv_sesion";
export const DURACION_SESION_S = 12 * 3600;
const HOSTS_LOCALES = new Set(["localhost", "127.0.0.1"]);
const MIN_SECRETO_BYTES = 32;
const enc = new TextEncoder();

// ---- sesión ----

async function claveHmac(secreto: string, usos: KeyUsage[]): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", enc.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, usos);
}

/** Token `usuario.exp.firma`; `ahora` en ms. */
export async function crearToken(usuario: string, secreto: string, ahora: number = Date.now()): Promise<string> {
  const exp = Math.floor(ahora / 1000) + DURACION_SESION_S;
  const cuerpo = `${aBase64Url(enc.encode(usuario))}.${exp}`;
  const firma = await crypto.subtle.sign("HMAC", await claveHmac(secreto, ["sign"]), enc.encode(cuerpo));
  return `${cuerpo}.${aBase64Url(new Uint8Array(firma))}`;
}

/** Devuelve el usuario si el token es auténtico y no venció; si no, null (nunca lanza). */
export async function leerToken(token: string, secreto: string, ahora: number = Date.now()): Promise<string | null> {
  try {
    const p = token.split(".");
    if (p.length !== 3 || !/^\d{1,12}$/.test(p[1])) return null;
    const firma = deBase64Url(p[2]);
    const usuarioBytes = deBase64Url(p[0]);
    if (!firma || firma.length !== 32 || !usuarioBytes) return null;
    const ok = await crypto.subtle.verify("HMAC", await claveHmac(secreto, ["verify"]), firma as BufferSource, enc.encode(`${p[0]}.${p[1]}`));
    if (!ok || Number(p[1]) * 1000 <= ahora) return null;
    return new TextDecoder("utf-8", { fatal: true }).decode(usuarioBytes);
  } catch {
    return null;
  }
}

export function leerCookie(request: Request, nombre: string): string | null {
  for (const parte of (request.headers.get("Cookie") ?? "").split(";")) {
    const i = parte.indexOf("=");
    if (i > 0 && parte.slice(0, i).trim() === nombre) return parte.slice(i + 1).trim();
  }
  return null;
}

const esLocal = (request: Request) => HOSTS_LOCALES.has(new URL(request.url).hostname);

/** Cookie `Secure` salvo en http://localhost (si no, el navegador la descarta y no se puede probar en local). */
export function cookieSesion(request: Request, valor: string, maxAge: number): string {
  const u = new URL(request.url);
  const seguro = u.protocol === "https:" || !HOSTS_LOCALES.has(u.hostname);
  return `${NOMBRE_COOKIE}=${valor}; HttpOnly;${seguro ? " Secure;" : ""} SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}

/** ¿Están los tres secretos y son utilizables? */
export function panelConfigurado(env: EntornoAcceso): boolean {
  return !!(env.ADMIN_USUARIO ?? "").length && leerHash(env.ADMIN_CLAVE_HASH) !== null && enc.encode(env.SESION_SECRETO ?? "").length >= MIN_SECRETO_BYTES;
}

export async function verificarAcceso(request: Request, env: EntornoAcceso, ahora: number = Date.now()): Promise<ResultadoAcceso> {
  if (env.ADMIN_LOCAL === "1" && esLocal(request)) return { ok: true, usuario: USUARIO_LOCAL };
  if (!panelConfigurado(env)) return { ok: false, status: 503, mensaje: "panel sin configurar" };
  const token = leerCookie(request, NOMBRE_COOKIE);
  const usuario = token ? await leerToken(token, env.SESION_SECRETO!, ahora) : null;
  if (usuario === null || !igualesConstante(enc.encode(usuario), enc.encode(env.ADMIN_USUARIO!))) return { ok: false, status: 401, mensaje: "No autorizado" };
  return { ok: true, usuario };
}

// ---- API: /api/admin/* ----

/** Segmentos de la ruta bajo /api/admin (decodificados) o null si no se puede interpretar. Lo usan el middleware y el router. */
export function segmentosAdmin(pathname: string): string[] | null {
  try {
    return pathname.replace(/^\/api\/admin\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
}

const MUTACIONES = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function origenAjeno(request: Request): boolean {
  const origin = request.headers.get("Origin");
  return MUTACIONES.has(request.method.toUpperCase()) && origin !== null && origin !== new URL(request.url).origin;
}

/** Acceso + defensa CSRF. Devuelve el usuario, o la respuesta de error lista para enviar. */
export async function protegerAdmin(
  request: Request,
  env: EntornoAcceso,
  ahora: number = Date.now(),
): Promise<{ ok: true; usuario?: string } | { ok: false; respuesta: Response }> {
  const seg = segmentosAdmin(new URL(request.url).pathname);
  // login y logout no exigen sesión (el handler decide 503/401/429), pero sí el chequeo de Origin.
  if (seg && seg.length === 1 && (seg[0] === "login" || seg[0] === "logout")) {
    return origenAjeno(request) ? { ok: false, respuesta: errorApi(403, "Origen no permitido") } : { ok: true };
  }
  const acceso = await verificarAcceso(request, env, ahora);
  if (!acceso.ok) return { ok: false, respuesta: errorApi(acceso.status, acceso.mensaje) };
  if (origenAjeno(request)) return { ok: false, respuesta: errorApi(403, "Origen no permitido") };
  return { ok: true, usuario: acceso.usuario };
}

// ---- Pantallas: /admin, /admin/*, payloads .txt de Next ----

const PAGINAS_PUBLICAS = new Set(["/admin/login", "/admin/login.html", "/admin/login.txt"]);

/**
 * Guardia de las pantallas del panel en el borde. `null` = dejar pasar al archivo estático.
 * Sin sesión: HTML → 302 a /admin/login; payloads de Next (`*.txt`) → 401 (503 si el panel no está configurado).
 */
export async function protegerPaginaAdmin(request: Request, env: EntornoAcceso, ahora: number = Date.now()): Promise<Response | null> {
  const { pathname } = new URL(request.url);
  if (PAGINAS_PUBLICAS.has(pathname)) return null;
  const acceso = await verificarAcceso(request, env, ahora);
  if (acceso.ok) return null;
  if (pathname.endsWith(".txt")) return errorApi(acceso.status, acceso.mensaje);
  return new Response(null, { status: 302, headers: { Location: "/admin/login", "Cache-Control": "no-store" } });
}

/** Middleware de pantallas: aplica la guardia y, si pasa, entrega el estático sin cache compartida (salvo el login público). */
export async function guardarPaginaAdmin(request: Request, env: EntornoAcceso, next: () => Promise<Response>, ahora: number = Date.now()): Promise<Response> {
  const bloqueo = await protegerPaginaAdmin(request, env, ahora);
  if (bloqueo) return bloqueo;
  const res = await next();
  if (PAGINAS_PUBLICAS.has(new URL(request.url).pathname)) return res;
  const copia = new Response(res.body, res);
  copia.headers.set("Cache-Control", "private, no-store");
  return copia;
}
