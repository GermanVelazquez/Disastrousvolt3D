// Lógica pura de la extensión (sin acceso a chrome.* ni al DOM), testeada con vitest.

export const TIENDA_POR_DEFECTO = "https://disastrousvolt3d.pages.dev";
export const ANCHO_MAXIMO = 1200;
const LADO_MINIMO = 80; // descarta íconos, píxeles de seguimiento, etc.

/** Resuelve una URL de imagen; solo http/https. Devuelve null si no sirve. */
function resolverImagen(valor, base) {
  if (typeof valor !== "string" || !valor.trim()) return null;
  try {
    const u = new URL(valor.trim(), base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

/**
 * Orden de candidatas: elegida (menú contextual) > og:image > twitter:image >
 * imágenes visibles de mayor a menor área. Sin duplicados.
 */
export function ordenarCandidatas({ base, elegida, ogImage, twitterImage, imagenes = [] } = {}) {
  const grandes = imagenes
    .filter((i) => i && i.ancho >= LADO_MINIMO && i.alto >= LADO_MINIMO)
    .map((i, orden) => ({ src: i.src, area: i.ancho * i.alto, orden }))
    .sort((a, b) => b.area - a.area || a.orden - b.orden)
    .map((i) => i.src);
  const vistas = new Set();
  const salida = [];
  for (const crudo of [elegida, ogImage, twitterImage, ...grandes]) {
    const url = resolverImagen(crudo, base);
    if (url && !vistas.has(url)) {
      vistas.add(url);
      salida.push(url);
    }
  }
  return salida;
}

/** ISO (UTC) → dd/mm/aaaa en hora de Argentina. "" si no es una fecha. */
export function formatearFecha(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(d);
  const p = (t) => partes.find((x) => x.type === t).value;
  return `${p("day")}/${p("month")}/${p("year")}`;
}

/** Valida y normaliza la URL de la tienda (solo el origen, sin barra final). */
export function normalizarUrlTienda(valor) {
  const texto = typeof valor === "string" ? valor.trim() : "";
  if (!texto) return { ok: false, error: "Escribí la dirección de la tienda." };
  let u;
  try {
    u = new URL(texto);
  } catch {
    return { ok: false, error: "La dirección no es válida. Ejemplo: https://disastrousvolt3d.pages.dev" };
  }
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if (u.protocol === "https:" || (u.protocol === "http:" && local)) return { ok: true, url: u.origin };
  if (u.protocol === "http:") return { ok: false, error: "Solo se permite http en localhost. Usá https://." };
  return { ok: false, error: "La dirección tiene que empezar con https://." };
}

/** Respuesta HTTP + cuerpo JSON → { tipo: "ok" | "sesion" | "error", mensaje }. */
export function mensajeDeRespuesta(status, cuerpo, { login = false } = {}) {
  const delServidor = cuerpo && typeof cuerpo.error === "string" && cuerpo.error ? cuerpo.error : null;
  if (status >= 200 && status < 300) return { tipo: "ok", mensaje: "Guardado en el borrador ✓" };
  if (status === 401) {
    if (login) return { tipo: "error", mensaje: delServidor ?? "Usuario o contraseña incorrectos" };
    return {
      tipo: "sesion",
      mensaje: delServidor ?? "Sesión vencida: volvé a iniciar sesión en la extensión",
    };
  }
  if (status === 429) {
    return { tipo: "error", mensaje: delServidor ?? "Demasiados intentos. Esperá unos minutos y probá de nuevo." };
  }
  if (status >= 500) {
    return { tipo: "error", mensaje: delServidor ?? "El servidor tuvo un problema. Probá de nuevo en un rato." };
  }
  return { tipo: "error", mensaje: delServidor ?? "No se pudo completar la acción. Probá de nuevo." };
}

/** Aviso de duplicado con el más reciente (el primero de la lista) o null. */
export function textoRepetido(repetidos) {
  if (!Array.isArray(repetidos) || repetidos.length === 0) return null;
  const r = repetidos[0];
  const fecha = formatearFecha(r.creado);
  return `Ya está en el borrador: ${r.titulo}${fecha ? ` (guardado el ${fecha})` : ""}`;
}

/** multipart del POST /api/ext/borrador. */
export function construirFormulario({ link, titulo, foto, nombreFoto }) {
  const f = new FormData();
  f.append("link", link);
  f.append("titulo", String(titulo ?? "").trim());
  if (foto) f.append("foto", foto, nombreFoto ?? "foto");
  return f;
}

/** Extensión para un content-type que el servidor acepta, o null. */
export function tipoFotoPermitido(contentType) {
  const t = String(contentType ?? "").split(";")[0].trim().toLowerCase();
  if (t === "image/webp") return "webp";
  if (t === "image/jpeg") return "jpg";
  if (t === "image/png") return "png";
  return null;
}

/** Achica para que el lado mayor no pase de `maximo`, sin agrandar. */
export function dimensionesMaximas(ancho, alto, maximo = ANCHO_MAXIMO) {
  const mayor = Math.max(ancho, alto);
  if (mayor <= maximo) return { ancho, alto };
  const k = maximo / mayor;
  return { ancho: Math.round(ancho * k), alto: Math.round(alto * k) };
}
