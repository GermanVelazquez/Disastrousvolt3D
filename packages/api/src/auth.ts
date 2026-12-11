/**
 * Autenticación del panel: un solo usuario, contraseña con PBKDF2 y sesión por cookie firmada.
 *
 * Credenciales: la fila única de D1 `admin_cuenta` (usuario + hash + version; ver `cargarCuenta`). Si NO hay fila,
 * respaldo inicial con ADMIN_USUARIO + ADMIN_CLAVE_HASH del entorno (version 0). Secreto de sesión: SESION_SECRETO (32+ bytes).
 * El usuario se compara normalizado (NFC + recorte, distingue mayúsculas) de ambos lados.
 *
 * Tabla de decisión de `verificarAcceso` (en este orden):
 *  1. ADMIN_LOCAL === "1" Y hostname ∈ {localhost, 127.0.0.1}  → pasa como usuario `local` (sin cookie, sin leer la base)
 *  2. SESION_SECRETO ausente o de menos de 32 bytes, o sin credenciales (ni fila ni entorno válido)
 *                                                               → 503 "panel sin configurar" (cerrado)
 *  3. sin cookie `dv_sesion`, o token mal formado / firma inválida / vencido, o su usuario o su version no coinciden
 *     con la cuenta actual                                      → 401 "No autorizado"
 *  4. token válido                                              → pasa con el usuario de la cuenta
 * Un error de la base (distinto de "no such table", migración 0004 sin aplicar) se propaga: falla cerrado, nunca cae al entorno.
 * Las mutaciones (POST/PUT/PATCH/DELETE) con `Origin` presente y distinto del origen de la petición → 403
 * (defensa CSRF), también en el bypass local y también en login/logout (que no exigen sesión).
 *
 * Contraseña: `pbkdf2$<iteraciones>$<sal base64>$<hash base64>` (PBKDF2-HMAC-SHA256, WebCrypto).
 *   ITERACIONES_PBKDF2 = 30000. Motivo: el plan gratis de Workers da ~10 ms de CPU por invocación y el login hace
 *   UNA derivación; con ~0,25 ms por cada 1000 iteraciones en el hardware de Cloudflare, 30000 ≈ 7-8 ms. Workers
 *   además rechaza más de 100000 iteraciones (tope que también aplica `verificarClave`). El número viaja dentro del
 *   hash, así que se puede subir sin tocar el código (`hashearClave` acepta `iteraciones`) si se pasa al plan pago.
 *   La fuerza real viene de exigir 12+ caracteres y del bloqueo por IP (5 fallos → 15 min).
 *
 * Sesión: `dv_sesion = <usuario base64url>.<version>.<vencimiento (s)>.<HMAC-SHA256 base64url>` firmado con SESION_SECRETO.
 *   El usuario va en base64url (puede tener puntos, espacios o acentos sin romper la cookie ni el separador).
 *   La firma se comprueba con `crypto.subtle.verify` (tiempo constante). Dura 12 h. Rotar SESION_SECRETO cierra
 *   todas las sesiones.
 */
import { errorApi } from "./http";
import { leerCuenta, type D1Like } from "@dv/db";
import { aBase64Url, deBase64Url, igualesConstante, leerHash, normalizarUsuario } from "./clave";

export interface EntornoAcceso {
  /** Base D1: de ahí sale la cuenta. Sin base (o sin la tabla) rige el respaldo de entorno. */
  DB?: D1Like;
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

/** Token `usuario.version.exp.firma` (`version` = la de la cuenta; 0 = respaldo de entorno); `ahora` en ms. */
export async function crearToken(usuario: string, secreto: string, ahora: number = Date.now(), version = 0): Promise<string> {
  const exp = Math.floor(ahora / 1000) + DURACION_SESION_S;
  const cuerpo = `${aBase64Url(enc.encode(usuario))}.${version}.${exp}`;
  const firma = await crypto.subtle.sign("HMAC", await claveHmac(secreto, ["sign"]), enc.encode(cuerpo));
  return `${cuerpo}.${aBase64Url(new Uint8Array(firma))}`;
}

/** Devuelve usuario y version si el token es auténtico y no venció; si no, null (nunca lanza). */
export async function leerToken(token: string, secreto: string, ahora: number = Date.now()): Promise<{ usuario: string; version: number } | null> {
  try {
    const p = token.split(".");
    if (p.length !== 4 || !/^\d{1,9}$/.test(p[1]) || !/^\d{1,12}$/.test(p[2])) return null;
    const firma = deBase64Url(p[3]);
    const usuarioBytes = deBase64Url(p[0]);
    if (!firma || firma.length !== 32 || !usuarioBytes) return null;
    const ok = await crypto.subtle.verify("HMAC", await claveHmac(secreto, ["verify"]), firma as BufferSource, enc.encode(`${p[0]}.${p[1]}.${p[2]}`));
    if (!ok || Number(p[2]) * 1000 <= ahora) return null;
    return { usuario: new TextDecoder("utf-8", { fatal: true }).decode(usuarioBytes), version: Number(p[1]) };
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

/** ¿Hay un secreto de sesión utilizable (32+ bytes)? */
export function secretoValido(env: EntornoAcceso): boolean {
  return enc.encode(env.SESION_SECRETO ?? "").length >= MIN_SECRETO_BYTES;
}

export interface CuentaActiva {
  usuario: string;
  claveHash: string;
  /** 0 = respaldo de entorno; si no, la `version` de la fila. */
  version: number;
  origen: "base" | "entorno";
}

/**
 * Credenciales vigentes: la fila de D1 si existe; si no, el respaldo ADMIN_USUARIO + ADMIN_CLAVE_HASH (hash con formato válido);
 * si no hay ninguna, null. Usuario normalizado. Sin la tabla (migración sin aplicar) rige el entorno; otros errores de la base se propagan.
 */
export async function cargarCuenta(env: EntornoAcceso): Promise<CuentaActiva | null> {
  if (env.DB) {
    let fila = null;
    try {
      fila = await leerCuenta(env.DB);
    } catch (e) {
      if (!/no such table/i.test(e instanceof Error ? e.message : String(e))) throw e;
    }
    if (fila) return { usuario: normalizarUsuario(fila.usuario), claveHash: fila.claveHash, version: fila.version, origen: "base" };
  }
  const usuario = normalizarUsuario(env.ADMIN_USUARIO ?? "");
  if (!usuario || leerHash(env.ADMIN_CLAVE_HASH) === null) return null;
  return { usuario, claveHash: env.ADMIN_CLAVE_HASH!, version: 0, origen: "entorno" };
}

export async function verificarAcceso(request: Request, env: EntornoAcceso, ahora: number = Date.now()): Promise<ResultadoAcceso> {
  if (env.ADMIN_LOCAL === "1" && esLocal(request)) return { ok: true, usuario: USUARIO_LOCAL };
  const cuenta = secretoValido(env) ? await cargarCuenta(env) : null;
  if (!cuenta) return { ok: false, status: 503, mensaje: "panel sin configurar" };
  const token = leerCookie(request, NOMBRE_COOKIE);
  const t = token ? await leerToken(token, env.SESION_SECRETO!, ahora) : null;
  if (!t || t.version !== cuenta.version || !igualesConstante(enc.encode(normalizarUsuario(t.usuario)), enc.encode(cuenta.usuario))) {
    return { ok: false, status: 401, mensaje: "No autorizado" };
  }
  return { ok: true, usuario: cuenta.usuario };
}

// ---- Token de la extensión de Chrome (Bearer, /api/ext/*) ----

/** 30 días. */
export const DURACION_EXT_S = 30 * 24 * 3600;
const MARCA_EXT = "ext";

/**
 * Token `ext.usuario.version.exp.firma` firmado con SESION_SECRETO. Es otro formato que la cookie del panel (5 partes, la
 * firma cubre la marca `ext`): `leerToken` lo rechaza (exige 4 partes) y `leerTokenExt` rechaza el de la cookie. `ahora` en ms.
 */
export async function crearTokenExt(usuario: string, secreto: string, ahora: number = Date.now(), version = 0): Promise<{ token: string; exp: number }> {
  const exp = Math.floor(ahora / 1000) + DURACION_EXT_S;
  const cuerpo = `${MARCA_EXT}.${aBase64Url(enc.encode(usuario))}.${version}.${exp}`;
  const firma = await crypto.subtle.sign("HMAC", await claveHmac(secreto, ["sign"]), enc.encode(cuerpo));
  return { token: `${cuerpo}.${aBase64Url(new Uint8Array(firma))}`, exp };
}

/** Usuario y version si es un token de extensión auténtico y vigente; si no, null (nunca lanza). */
export async function leerTokenExt(token: string, secreto: string, ahora: number = Date.now()): Promise<{ usuario: string; version: number } | null> {
  try {
    const p = token.split(".");
    if (p.length !== 5 || p[0] !== MARCA_EXT || !/^\d{1,9}$/.test(p[2]) || !/^\d{1,12}$/.test(p[3])) return null;
    const firma = deBase64Url(p[4]);
    const usuarioBytes = deBase64Url(p[1]);
    if (!firma || firma.length !== 32 || !usuarioBytes) return null;
    const ok = await crypto.subtle.verify("HMAC", await claveHmac(secreto, ["verify"]), firma as BufferSource, enc.encode(p.slice(0, 4).join(".")));
    if (!ok || Number(p[3]) * 1000 <= ahora) return null;
    return { usuario: new TextDecoder("utf-8", { fatal: true }).decode(usuarioBytes), version: Number(p[2]) };
  } catch {
    return null;
  }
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
