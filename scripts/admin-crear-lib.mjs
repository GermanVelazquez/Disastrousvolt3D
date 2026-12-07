// Partes puras de `pnpm admin:crear` (sin entrada/salida): reglas de usuario y contraseña, armado del SQL y mensajes.
// Las reglas son las mismas de packages/schema/src/admin.ts (hay un test de paridad).

export const USUARIO_MIN = 3;
export const USUARIO_MAX = 40;
export const CLAVE_MIN = 12;
export const CLAVE_MAX = 200;
const USUARIO_CARACTERES = /^[\p{L}\p{N}._-]+$/u;
const HASH_FORMATO = /^pbkdf2\$[1-9]\d{0,5}\$[A-Za-z0-9+/]+={0,2}\$[A-Za-z0-9+/]+={0,2}$/;

/** Usuario como se guarda: NFC y sin espacios en los costados (distingue mayúsculas). */
export const normalizarUsuario = (u) => u.normalize("NFC").trim();

/** @returns {{ok: true, usuario: string} | {ok: false, error: string}} */
export function validarUsuario(texto) {
  const usuario = normalizarUsuario(texto);
  const largo = [...usuario].length;
  if (largo < USUARIO_MIN || largo > USUARIO_MAX) return { ok: false, error: `El usuario debe tener entre ${USUARIO_MIN} y ${USUARIO_MAX} caracteres.` };
  if (!USUARIO_CARACTERES.test(usuario)) return { ok: false, error: "El usuario solo puede llevar letras, números y los símbolos . _ - (sin espacios)." };
  return { ok: true, usuario };
}

/** @returns {{ok: true} | {ok: false, error: string}} */
export function validarClave(clave) {
  const largo = [...clave].length;
  if (largo < CLAVE_MIN) return { ok: false, error: `La contraseña debe tener al menos ${CLAVE_MIN} caracteres (tiene ${largo}).` };
  if (largo > CLAVE_MAX) return { ok: false, error: `La contraseña no puede pasar de ${CLAVE_MAX} caracteres.` };
  return { ok: true };
}

const comillas = (s) => `'${s.replaceAll("'", "''")}'`;

/**
 * SQL que crea la cuenta (version 1) o la reemplaza (version + 1). El usuario y el hash se validan de nuevo acá
 * (nunca se arma SQL con texto sin validar) y se escriben entre comillas simples escapadas.
 */
export function sqlCuenta(usuario, claveHash) {
  const u = validarUsuario(usuario);
  if (!u.ok || u.usuario !== usuario) throw new Error("usuario inválido para el SQL");
  if (!HASH_FORMATO.test(claveHash)) throw new Error("hash con formato inválido");
  return (
    "INSERT INTO admin_cuenta (id, usuario, clave_hash, version, actualizado) " +
    `VALUES (1, ${comillas(usuario)}, ${comillas(claveHash)}, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) ` +
    "ON CONFLICT (id) DO UPDATE SET usuario = excluded.usuario, clave_hash = excluded.clave_hash, " +
    "version = admin_cuenta.version + 1, actualizado = excluded.actualizado;"
  );
}

/** Argumentos de `wrangler` (se pasan como lista, sin shell: el `$` del hash no se interpreta). */
export function argumentosWrangler({ local, sql }) {
  return ["d1", "execute", "DB", local ? "--local" : "--remote", "--command", sql];
}

/** Reemplaza cada secreto que aparezca en el texto (el hash, el SQL) para poder mostrar la salida de wrangler sin filtrarlo. */
export function ocultar(texto, secretos) {
  let t = texto;
  for (const s of secretos) if (s) t = t.split(s).join("[oculto]");
  return t;
}

/** Explica en castellano por qué falló wrangler. `secretos` se ocultan de cualquier texto crudo que se muestre. */
export function explicarFalloWrangler(salida, { local = false, secretos = [] } = {}) {
  if (/no such table/i.test(salida)) {
    return `Falta crear las tablas de la base. Corré primero: ${local ? "pnpm db:migrar" : "npx wrangler d1 migrations apply DB --remote"}`;
  }
  if (!local && /not authenticated|wrangler login|CLOUDFLARE_API_TOKEN|authentication error|You are not logged in|code: 10000/i.test(salida)) {
    return [
      "No estás conectado a tu cuenta de Cloudflare.",
      "Corré  npx wrangler login  (se abre el navegador; aceptá el permiso), esperá el mensaje de éxito y volvé a correr  pnpm admin:crear.",
    ].join("\n");
  }
  if (/Couldn't find a D1 DB|no D1 binding|binding.*DB.*not/i.test(salida)) {
    return "Wrangler no encuentra la base 'DB'. Corré el comando desde la carpeta del proyecto (donde está wrangler.toml).";
  }
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|network/i.test(salida)) {
    return "No pudimos conectar con Cloudflare. Revisá tu conexión a internet e intentá de nuevo.";
  }
  const cola = ocultar(salida, secretos).trim().split(/\r?\n/).slice(-12).join("\n");
  return `Wrangler no pudo guardar la cuenta. Detalle:\n${cola || "(sin mensaje)"}`;
}
