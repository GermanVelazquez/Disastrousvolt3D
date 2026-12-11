// Acceso a la sesión guardada y a la API /api/ext/* de la tienda.
import { TIENDA_POR_DEFECTO, mensajeDeRespuesta, normalizarUrlTienda } from "./logica.js";

export async function leerConfig() {
  const { token, usuario, tienda } = await chrome.storage.local.get(["token", "usuario", "tienda"]);
  const normal = normalizarUrlTienda(tienda ?? TIENDA_POR_DEFECTO);
  return { token: token ?? null, usuario: usuario ?? null, tienda: normal.ok ? normal.url : TIENDA_POR_DEFECTO };
}

export async function guardarTienda(url) {
  await chrome.storage.local.set({ tienda: url });
}

export async function cerrarSesion() {
  await chrome.storage.local.remove(["token", "usuario", "vence"]);
}

async function leerJson(resp) {
  try {
    return await resp.json();
  } catch {
    return null;
  }
}

/** Devuelve { ok, ...mensaje } sin lanzar; los fallos de red también son mensajes. */
async function pedir(url, opciones, extra) {
  let resp;
  try {
    resp = await fetch(url, opciones);
  } catch {
    return {
      ok: false,
      tipo: "error",
      mensaje: "No se pudo conectar con la tienda. Revisá tu internet o la dirección en Opciones.",
    };
  }
  const cuerpo = await leerJson(resp);
  return { ok: resp.ok, status: resp.status, cuerpo, ...mensajeDeRespuesta(resp.status, cuerpo, extra) };
}

export async function iniciarSesion(tienda, usuario, clave) {
  const r = await pedir(
    `${tienda}/api/ext/login`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ usuario, clave }),
    },
    { login: true },
  );
  if (r.ok && r.cuerpo?.token) {
    await chrome.storage.local.set({ token: r.cuerpo.token, usuario: r.cuerpo.usuario ?? usuario, vence: r.cuerpo.vence ?? null });
  }
  return r;
}

export function consultarExiste(tienda, token, link) {
  return pedir(`${tienda}/api/ext/borrador/existe?link=${encodeURIComponent(link)}`, {
    headers: { authorization: `Bearer ${token}` },
  });
}

export function guardarBorrador(tienda, token, formulario) {
  return pedir(`${tienda}/api/ext/borrador`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: formulario,
  });
}
