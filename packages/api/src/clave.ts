/**
 * Hash de contraseña PBKDF2-SHA256 (WebCrypto). Sin dependencias: lo usa también `scripts/admin-clave.mjs`.
 * Formato: `pbkdf2$<iteraciones>$<sal base64>$<hash base64>`. Ver la justificación de las iteraciones en `auth.ts`.
 */
export const ITERACIONES_PBKDF2 = 30000;
/** Tope de iteraciones que acepta WebCrypto en Cloudflare Workers. */
export const MAX_ITERACIONES_PBKDF2 = 100000;
const enc = new TextEncoder();

export function aBase64(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
}
/** Decodifica base64 estándar; null si no es canónico (no acepta basura ni bits sobrantes). */
export function deBase64(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return null;
  try {
    const bin = atob(s);
    const out = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return aBase64(out) === s ? out : null;
  } catch {
    return null;
  }
}
export const aBase64Url = (b: Uint8Array) => aBase64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export function deBase64Url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  const est = s.replace(/-/g, "+").replace(/_/g, "/");
  return deBase64(est + "=".repeat((4 - (est.length % 4)) % 4));
}

/** Comparación en tiempo constante (no corta en el primer byte distinto). */
export function igualesConstante(a: Uint8Array, b: Uint8Array): boolean {
  let d = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) d |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return d === 0;
}

/** Usuario como se guarda y compara: NFC (`ñ` igual en cualquier teclado) y sin espacios en los costados; distingue mayúsculas. */
export const normalizarUsuario = (u: string): string => u.normalize("NFC").trim();

// ---- contraseña ----

export interface HashClave {
  iteraciones: number;
  sal: Uint8Array;
  hash: Uint8Array;
}

export function leerHash(almacenado: string | undefined): HashClave | null {
  const p = (almacenado ?? "").split("$");
  if (p.length !== 4 || p[0] !== "pbkdf2" || !/^[1-9]\d{0,5}$/.test(p[1])) return null;
  const iteraciones = Number(p[1]);
  if (iteraciones > MAX_ITERACIONES_PBKDF2) return null;
  const sal = deBase64(p[2]);
  const hash = deBase64(p[3]);
  if (!sal || !hash || sal.length < 8 || hash.length < 16 || hash.length > 64) return null;
  return { iteraciones, sal, hash };
}

async function derivar(clave: string, sal: Uint8Array, iteraciones: number, bytes: number): Promise<Uint8Array> {
  const base = await crypto.subtle.importKey("raw", enc.encode(clave), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal as BufferSource, iterations: iteraciones }, base, bytes * 8);
  return new Uint8Array(bits);
}

/** Genera `pbkdf2$<iteraciones>$<sal>$<hash>` con sal aleatoria de 16 bytes. */
export async function hashearClave(clave: string, opciones: { iteraciones?: number } = {}): Promise<string> {
  const iteraciones = opciones.iteraciones ?? ITERACIONES_PBKDF2;
  if (!Number.isInteger(iteraciones) || iteraciones < 1 || iteraciones > MAX_ITERACIONES_PBKDF2) throw new Error("iteraciones fuera de rango");
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivar(clave, sal, iteraciones, 32);
  return `pbkdf2$${iteraciones}$${aBase64(sal)}$${aBase64(hash)}`;
}

/** true si la clave coincide. Hash mal formado → false (nunca lanza). Comparación en tiempo constante. */
export async function verificarClave(clave: string, almacenado: string): Promise<boolean> {
  const h = leerHash(almacenado);
  if (!h) return false;
  try {
    return igualesConstante(await derivar(clave, h.sal, h.iteraciones, h.hash.length), h.hash);
  } catch {
    return false;
  }
}

