import { CotizarPedidoSchema, type Catalog, type CotizarRespuesta } from "@dv/schema";
import { cotizarAndreani, type Credenciales, type FetchLike } from "./andreani";
import { prepararCotizacion } from "./bultos";

/** Variables de entorno de Cloudflare Pages (como secretos). */
export type EnvEnvios = Partial<
  Record<
    | "ANDREANI_USUARIO"
    | "ANDREANI_CLAVE"
    | "ANDREANI_CLIENTE"
    | "ANDREANI_CONTRATO_DOMICILIO"
    | "ANDREANI_CONTRATO_SUCURSAL",
    string
  >
>;

const no = (motivo: Extract<CotizarRespuesta, { estado: "no-disponible" }>["motivo"]): CotizarRespuesta => ({
  estado: "no-disponible",
  motivo,
});

function credenciales(env: EnvEnvios | undefined): Credenciales | null {
  const e = env ?? {};
  const usuario = e.ANDREANI_USUARIO?.trim();
  const clave = e.ANDREANI_CLAVE?.trim();
  const cliente = e.ANDREANI_CLIENTE?.trim();
  const contratoDomicilio = e.ANDREANI_CONTRATO_DOMICILIO?.trim();
  if (!usuario || !clave || !cliente || !contratoDomicilio) return null;
  return { usuario, clave, cliente, contratoDomicilio, contratoSucursal: e.ANDREANI_CONTRATO_SUCURSAL?.trim() || null };
}

/**
 * Punto de entrada de POST /api/cotizar. Nunca tira ni devuelve credenciales ni errores crudos del transportista.
 * `request` es el JSON ya leído del cuerpo (sin validar).
 */
export async function cotizar(
  request: unknown,
  env: EnvEnvios | undefined,
  catalog: Catalog,
  fetchFn: FetchLike,
): Promise<CotizarRespuesta> {
  try {
    const parsed = CotizarPedidoSchema.safeParse(request);
    if (!parsed.success) return no("pedido-invalido");
    const cred = credenciales(env);
    const cpOrigen = catalog.config.cpOrigen;
    if (!cred || !cpOrigen) return no("sin-credenciales");
    const prep = prepararCotizacion(catalog, parsed.data);
    if (!prep.ok) return no(prep.motivo);
    return await cotizarAndreani(prep.bultos, cpOrigen, parsed.data.cpDestino, cred, fetchFn);
  } catch {
    return no("error-transportista");
  }
}
