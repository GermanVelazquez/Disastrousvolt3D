/**
 * API de la extensión de Chrome: /api/ext/* (función de Pages `functions/api/ext/[[ruta]].ts`, FUERA del middleware del panel).
 *
 *   POST /api/ext/login                  ← { usuario, clave } → 200 { token, usuario, vence } (401, 429 mismo bloqueo por IP que el panel, 503)
 *   GET  /api/ext/borrador/existe?link=  → 200 { repetidos: [{ id, titulo, creado, fotoUrl }] } (400 link inválido)
 *   POST /api/ext/borrador               ← multipart: link, titulo, foto? → 201 BorradorItem (400 { error, detalles })
 *
 * Autenticación: `Authorization: Bearer <token>` (token de extensión, 30 días; ver `crearTokenExt`). Las cookies se ignoran, por eso no
 * hay chequeo de Origin/CSRF ni CORS. Mismas credenciales que el panel (`cargarCuenta`): cambiar usuario o contraseña (version) lo invalida.
 * No hay bypass ADMIN_LOCAL. Sin cuenta o sin SESION_SECRET válido → 503 "panel sin configurar" (cerrado).
 */
import { buscarRepetidos, crearBorrador, limpiarFallos, linkClave, type D1Like } from "@dv/db";
import { LoginSchema, type BorradorItem, type ExtLoginRespuesta } from "@dv/schema";
import { borrarFotoBorrador, type R2Like } from "./admin";
import { cargarCuenta, crearTokenExt, leerTokenExt, secretoValido, type EntornoAcceso } from "./auth";
import { igualesConstante, normalizarUsuario, verificarClave } from "./clave";
import { MAX_FOTO, TIPOS_FOTO } from "./fotos";
import { detallesZod, ErrorHttp, errorApi, json, leerBytes, leerJson, respuestaDeError } from "./http";
import { bloqueado, ipDe, reservarIntento } from "./login";

export interface EntornoExt extends EntornoAcceso {
  DB: D1Like;
  FOTOS: R2Like;
}

const enc = new TextEncoder();
const MSJ_SESION = "Sesión vencida: volvé a iniciar sesión en la extensión";
/** Margen del cuerpo multipart sobre la foto máxima (campos y cabeceras). */
const MARGEN_FORM = 128 * 1024;
const MAX_LINK = 2000;
const MAX_TITULO = 200;
const MSJ_LINK = "link: tiene que ser una dirección http o https";

const noPermitido = (metodo: string) => errorApi(405, "Método no permitido", undefined, { Allow: metodo });

export async function manejarExt(request: Request, env: EntornoExt, ahora: number = Date.now()): Promise<Response> {
  try {
    return await enrutar(request, env, ahora);
  } catch (e) {
    return respuestaDeError(e);
  }
}

function segmentos(pathname: string): string[] | null {
  try {
    return pathname.replace(/^\/api\/ext\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
}

async function enrutar(request: Request, env: EntornoExt, ahora: number): Promise<Response> {
  const metodo = request.method.toUpperCase();
  const seg = segmentos(new URL(request.url).pathname);
  if (seg && seg.length === 1 && seg[0] === "login") return login(request, env, ahora);

  const denegado = await autenticar(request, env, ahora);
  if (denegado) return denegado;
  if (!seg) return errorApi(404, "No existe");

  if (seg.length === 2 && seg[0] === "borrador" && seg[1] === "existe") return metodo === "GET" ? existe(request, env) : noPermitido("GET");
  if (seg.length === 1 && seg[0] === "borrador") return metodo === "POST" ? guardar(request, env) : noPermitido("POST");
  return errorApi(404, "No existe");
}

/** null = autenticado; si no, la respuesta de error. */
async function autenticar(request: Request, env: EntornoExt, ahora: number): Promise<Response | null> {
  const token = /^Bearer +(\S+)$/i.exec((request.headers.get("Authorization") ?? "").trim())?.[1];
  if (!token) return errorApi(401, MSJ_SESION);
  const cuenta = secretoValido(env) ? await cargarCuenta(env) : null;
  if (!cuenta) return errorApi(503, "panel sin configurar");
  const t = await leerTokenExt(token, env.SESION_SECRETO!, ahora);
  if (!t || t.version !== cuenta.version || !igualesConstante(enc.encode(normalizarUsuario(t.usuario)), enc.encode(cuenta.usuario))) {
    return errorApi(401, MSJ_SESION);
  }
  return null;
}

async function login(request: Request, env: EntornoExt, ahora: number): Promise<Response> {
  if (request.method.toUpperCase() !== "POST") return noPermitido("POST");
  const cuenta = secretoValido(env) ? await cargarCuenta(env) : null;
  if (!cuenta) return errorApi(503, "panel sin configurar");

  const r = LoginSchema.safeParse(await leerJson(request, 4096));
  if (!r.success) return errorApi(400, "Datos inválidos", detallesZod(r.error));
  const datos = r.data;

  const ip = ipDe(request);
  const intento = await reservarIntento(env.DB, ip, ahora);
  if ("respuesta" in intento) return intento.respuesta;
  const { reserva } = intento;

  // Igual que el login del panel: PBKDF2 y ambas comparaciones siempre, para que no se distinga qué falló.
  const claveOk = await verificarClave(datos.clave, cuenta.claveHash);
  const usuarioOk = igualesConstante(enc.encode(normalizarUsuario(datos.usuario)), enc.encode(cuenta.usuario));
  if (!(claveOk && usuarioOk)) {
    return reserva.bloqueadoHasta ? bloqueado(reserva.bloqueadoHasta, ahora) : errorApi(401, "Usuario o contraseña incorrectos");
  }

  await limpiarFallos(env.DB, ip);
  const { token, exp } = await crearTokenExt(cuenta.usuario, env.SESION_SECRETO!, ahora, cuenta.version);
  const cuerpo: ExtLoginRespuesta = { token, usuario: cuenta.usuario, vence: new Date(exp * 1000).toISOString() };
  return json(cuerpo);
}

async function existe(request: Request, env: EntornoExt): Promise<Response> {
  const link = (new URL(request.url).searchParams.get("link") ?? "").trim();
  if (!link || link.length > MAX_LINK || linkClave(link) === null) throw new ErrorHttp(400, "Datos inválidos", [MSJ_LINK]);
  return json({ repetidos: await buscarRepetidos(env.DB, link) });
}

async function guardar(request: Request, env: EntornoExt): Promise<Response> {
  const tipoCuerpo = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\s*;/i.test(tipoCuerpo)) throw new ErrorHttp(400, "Se esperaba un formulario multipart/form-data");
  const bytesForm = await leerBytes(request, MAX_FOTO + MARGEN_FORM);
  let formulario: FormData;
  try {
    formulario = await new Response(bytesForm as BodyInit, { headers: { "content-type": tipoCuerpo } }).formData();
  } catch {
    throw new ErrorHttp(400, "El formulario no es válido");
  }

  const errores: string[] = [];
  const campoLink = formulario.get("link");
  const link = typeof campoLink === "string" ? campoLink.trim() : "";
  if (link.length > MAX_LINK) errores.push(`link: máximo ${MAX_LINK} caracteres`);
  else if (!link || linkClave(link) === null) errores.push(MSJ_LINK);

  const campoTitulo = formulario.get("titulo");
  const titulo = typeof campoTitulo === "string" ? campoTitulo.trim() : "";
  if (titulo.length < 1 || titulo.length > MAX_TITULO) errores.push(`titulo: es obligatorio (1 a ${MAX_TITULO} caracteres)`);

  let foto: { bytes: Uint8Array; tipo: string; ext: string } | null = null;
  const campoFoto = formulario.get("foto");
  if (typeof campoFoto === "string") {
    if (campoFoto !== "") errores.push("foto: tiene que ser un archivo");
  } else if (campoFoto) {
    const tipo = campoFoto.type.split(";")[0]!.trim().toLowerCase();
    const formato = TIPOS_FOTO[tipo];
    if (!formato) errores.push("foto: solo se aceptan imágenes WebP, JPEG o PNG");
    else if (campoFoto.size === 0) errores.push("foto: la imagen está vacía");
    else if (campoFoto.size > MAX_FOTO) errores.push("foto: la imagen supera los 5 MB");
    else {
      const bytes = new Uint8Array(await campoFoto.arrayBuffer());
      if (!formato.firma(bytes)) errores.push("foto: el archivo no es una imagen del tipo indicado");
      else foto = { bytes, tipo, ext: formato.ext };
    }
  }
  if (errores.length > 0) throw new ErrorHttp(400, "Datos inválidos", errores);

  const clave = foto ? `borrador/${crypto.randomUUID()}.${foto.ext}` : null;
  if (foto && clave) await env.FOTOS.put(clave, foto.bytes, { httpMetadata: { contentType: foto.tipo } });
  let item: BorradorItem;
  try {
    item = await crearBorrador(env.DB, { link, titulo, foto: clave });
  } catch (e) {
    await borrarFotoBorrador(env.FOTOS, clave);
    throw e;
  }
  return json(item, 201);
}

