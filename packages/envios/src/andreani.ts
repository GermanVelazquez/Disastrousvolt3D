/**
 * Adaptador de Andreani. TODO lo que depende de la API de Andreani vive en este archivo.
 *
 * Se escribió de memoria a partir de las convenciones públicas de la API de Andreani (v1/v2),
 * SIN cuenta ni credenciales para probarlo contra el servicio real. Antes de activarlo hay que
 * confirmar con la documentación de Andreani (y con una cuenta de prueba) cada valor de `ANDREANI`
 * y la forma de las respuestas que se leen más abajo.
 */
import type { CotizarRespuesta, OpcionEnvio } from "@dv/schema";

/** Parte mínima de `fetch` que usamos (el `fetch` global la cumple). Se inyecta para poder testear. */
export type FetchLike = (
  url: string,
  init?: { method?: string; headers?: Record<string, string> },
) => Promise<{
  ok: boolean;
  status: number;
  headers: { get(nombre: string): string | null };
  json(): Promise<unknown>;
}>;

export interface Credenciales {
  usuario: string;
  clave: string;
  /** Código de cliente de Andreani. */
  cliente: string;
  contratoDomicilio: string;
  /** Opcional: sin contrato de sucursal no se ofrece "retiro en sucursal". */
  contratoSucursal: string | null;
}

export interface Bulto {
  kilos: number;
  volumenCm3: number;
  /** Pesos. */
  valorDeclarado: number;
}

/* ------------------------------------------------------------------------------------------------
 * A CONFIRMAR con la documentación de Andreani: todas las URLs, rutas, nombres de parámetros y
 * de campos de este bloque. Si Andreani usa otros, se corrigen acá y en ningún otro lugar.
 * ---------------------------------------------------------------------------------------------- */
export const ANDREANI = {
  /** A CONFIRMAR: base de producción (para pruebas, Andreani tiene un entorno "beta"). */
  baseUrl: "https://apis.andreani.com",
  /** A CONFIRMAR: login con Basic auth; el token vuelve en un header de la respuesta. */
  rutaLogin: "/login",
  /** A CONFIRMAR: nombre del header con el token (en la respuesta del login y en cada consulta). */
  headerToken: "x-authorization-token",
  /** A CONFIRMAR: cotización por código postal de destino, contrato, cliente y bultos. */
  rutaTarifas: "/v1/tarifas",
  paramCpDestino: "cpDestino",
  /** A CONFIRMAR: si v1 pide código postal u ID de sucursal de origen (acá va el código postal). */
  paramCpOrigen: "cpOrigen",
  paramContrato: "contrato",
  paramCliente: "cliente",
  /** A CONFIRMAR: los bultos se mandan como bultos[0][kilos], bultos[0][volumen], bultos[0][valorDeclarado]. */
  paramBultos: "bultos",
  campoKilos: "kilos",
  campoVolumen: "volumen",
  campoValorDeclarado: "valorDeclarado",
  /** A CONFIRMAR: unidad del volumen (acá cm³) y la respuesta trae `tarifaConIva.total` (puede venir como texto). */
  campoTarifaConIva: "tarifaConIva",
  campoTotal: "total",
  /** A CONFIRMAR: sucursales por código postal. */
  rutaSucursales: "/v2/sucursales",
  paramCodigoPostal: "codigoPostal",
  /** A CONFIRMAR: campos de cada sucursal. */
  campoSucursalNombre: "descripcion",
  campoSucursalDireccion: "direccion",
  /** A CONFIRMAR: estados HTTP con los que la tarifa avisa que no hay cobertura. */
  estadosSinCobertura: [400, 404],
} as const;
/* ---------------------------------------------------------------------------------------------- */

const ERROR: CotizarRespuesta = { estado: "no-disponible", motivo: "error-transportista" };

type Tramo = { r: "ok"; opcion: OpcionEnvio } | { r: "sin-cobertura" } | { r: "error" };

function obj(x: unknown): Record<string, unknown> | null {
  return x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null;
}

async function login(c: Credenciales, fetchFn: FetchLike): Promise<string | null> {
  const r = await fetchFn(`${ANDREANI.baseUrl}${ANDREANI.rutaLogin}`, {
    method: "GET",
    headers: { Authorization: `Basic ${btoa(`${c.usuario}:${c.clave}`)}` },
  });
  if (!r.ok) return null;
  return r.headers.get(ANDREANI.headerToken) || null;
}

function urlTarifa(b: Bulto[], cpOrigen: string, cpDestino: string, contrato: string, cliente: string): string {
  const q = new URLSearchParams();
  q.set(ANDREANI.paramCpDestino, cpDestino);
  q.set(ANDREANI.paramCpOrigen, cpOrigen);
  q.set(ANDREANI.paramContrato, contrato);
  q.set(ANDREANI.paramCliente, cliente);
  b.forEach((x, i) => {
    q.set(`${ANDREANI.paramBultos}[${i}][${ANDREANI.campoValorDeclarado}]`, String(x.valorDeclarado));
    q.set(`${ANDREANI.paramBultos}[${i}][${ANDREANI.campoVolumen}]`, String(x.volumenCm3));
    q.set(`${ANDREANI.paramBultos}[${i}][${ANDREANI.campoKilos}]`, String(x.kilos));
  });
  return `${ANDREANI.baseUrl}${ANDREANI.rutaTarifas}?${q.toString()}`;
}

/** Precio final con IVA en pesos enteros, `null` = sin cobertura, `"error"` = no se pudo. */
async function tarifa(url: string, token: string, fetchFn: FetchLike): Promise<number | null | "error"> {
  const r = await fetchFn(url, { method: "GET", headers: { [ANDREANI.headerToken]: token } });
  if ((ANDREANI.estadosSinCobertura as readonly number[]).includes(r.status)) return null;
  if (!r.ok) return "error";
  const total = Number(obj(obj(await r.json())?.[ANDREANI.campoTarifaConIva])?.[ANDREANI.campoTotal]);
  return Number.isFinite(total) && total >= 0 ? Math.round(total) : "error";
}

interface Sucursal {
  nombre: string;
  direccion: string;
  localidad: string | null;
}

/** La más cercana al código postal: la primera que devuelve Andreani. `"error"` = no se pudo. */
async function primeraSucursal(cp: string, token: string, fetchFn: FetchLike): Promise<Sucursal | null | "error"> {
  const url = `${ANDREANI.baseUrl}${ANDREANI.rutaSucursales}?${ANDREANI.paramCodigoPostal}=${encodeURIComponent(cp)}`;
  const r = await fetchFn(url, { method: "GET", headers: { [ANDREANI.headerToken]: token } });
  if ((ANDREANI.estadosSinCobertura as readonly number[]).includes(r.status)) return null;
  if (!r.ok) return "error";
  const lista = await r.json();
  if (!Array.isArray(lista)) return "error";
  const s = obj(lista[0]);
  if (!s) return null;
  const d = obj(s[ANDREANI.campoSucursalDireccion]);
  const texto = (x: unknown) => (typeof x === "string" || typeof x === "number" ? String(x).trim() : "");
  const calle = [texto(d?.calle), texto(d?.numero)].filter(Boolean).join(" ");
  const localidad = texto(d?.localidad);
  const direccion = [calle, localidad, texto(d?.provincia)].filter(Boolean).join(", ");
  return { nombre: texto(s[ANDREANI.campoSucursalNombre]) || "Sucursal Andreani", direccion, localidad: localidad || null };
}

/**
 * Cotiza con Andreani el envío a domicilio y/o a sucursal. Nunca tira: cualquier falla
 * (red, login, respuesta rara) es `no-disponible / error-transportista`, sin detalles.
 */
export async function cotizarAndreani(
  bultos: Bulto[],
  cpOrigen: string,
  cpDestino: string,
  credenciales: Credenciales,
  fetchFn: FetchLike,
): Promise<CotizarRespuesta> {
  try {
    const token = await login(credenciales, fetchFn);
    if (!token) return ERROR;

    const domicilio = async (): Promise<Tramo> => {
      const t = await tarifa(urlTarifa(bultos, cpOrigen, cpDestino, credenciales.contratoDomicilio, credenciales.cliente), token, fetchFn);
      if (t === "error") return { r: "error" };
      if (t === null) return { r: "sin-cobertura" };
      return { r: "ok", opcion: { tipo: "domicilio", precio: t, plazo: null, sucursal: null } };
    };
    const sucursal = async (): Promise<{ tramo: Tramo; localidad: string | null }> => {
      if (!credenciales.contratoSucursal) return { tramo: { r: "sin-cobertura" }, localidad: null };
      const [t, s] = await Promise.all([
        tarifa(urlTarifa(bultos, cpOrigen, cpDestino, credenciales.contratoSucursal, credenciales.cliente), token, fetchFn),
        primeraSucursal(cpDestino, token, fetchFn),
      ]);
      if (t === "error" || s === "error") return { tramo: { r: "error" }, localidad: null };
      if (t === null || s === null) return { tramo: { r: "sin-cobertura" }, localidad: null };
      return {
        tramo: { r: "ok", opcion: { tipo: "sucursal", precio: t, plazo: null, sucursal: { nombre: s.nombre, direccion: s.direccion } } },
        localidad: s.localidad,
      };
    };

    const [dom, suc] = await Promise.all([domicilio(), sucursal()]);
    const opciones = [dom, suc.tramo].flatMap((t) => (t.r === "ok" ? [t.opcion] : []));
    if (opciones.length) return { estado: "ok", localidad: suc.localidad, opciones };
    if (dom.r === "error" || suc.tramo.r === "error") return ERROR;
    return { estado: "sin-cobertura" };
  } catch {
    return ERROR;
  }
}
