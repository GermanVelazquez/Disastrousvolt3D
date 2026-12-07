import { describe, expect, it } from "vitest";
import { cotizarAndreani, ANDREANI, type Credenciales, type FetchLike } from "../src/andreani";
import { CotizarRespuestaSchema } from "@dv/schema";

const CRED: Credenciales = { usuario: "u", clave: "c", cliente: "cli", contratoDomicilio: "dom", contratoSucursal: "suc" };
const BULTOS = [{ kilos: 1.5, volumenCm3: 3000, valorDeclarado: 5000 }];

interface Llamada { url: string; headers: Record<string, string> }
interface Ruta { test: (url: string) => boolean; status?: number; body?: unknown; headers?: Record<string, string>; throws?: boolean }

function fakeFetch(rutas: Ruta[]) {
  const llamadas: Llamada[] = [];
  const f: FetchLike = async (url, init) => {
    llamadas.push({ url, headers: init?.headers ?? {} });
    const r = rutas.find((x) => x.test(url));
    if (!r) return { ok: false, status: 404, headers: { get: () => null }, json: async () => ({}) };
    if (r.throws) throw new Error("red caída con clave c");
    const status = r.status ?? 200;
    const h = r.headers ?? {};
    return { ok: status >= 200 && status < 300, status, headers: { get: (n) => h[n.toLowerCase()] ?? null }, json: async () => r.body };
  };
  return { f, llamadas };
}

const login: Ruta = { test: (u) => u.includes(ANDREANI.rutaLogin), headers: { [ANDREANI.headerToken]: "TOKEN123" } };
const tarifa = (contrato: string, total: string | number, status = 200): Ruta => ({
  test: (u) => u.includes(ANDREANI.rutaTarifas) && u.includes(`${ANDREANI.paramContrato}=${contrato}`),
  status,
  body: { tarifaConIva: { total } },
});
const sucursales = (lista: unknown[], status = 200): Ruta => ({ test: (u) => u.includes(ANDREANI.rutaSucursales), status, body: lista });
const SUC = { descripcion: "Sucursal Villa Mercedes", direccion: { calle: "Mitre", numero: "123", localidad: "Villa Mercedes", provincia: "San Luis" } };

describe("cotizarAndreani", () => {
  it("devuelve domicilio y sucursal con precio entero, la sucursal más cercana y la localidad", async () => {
    const { f, llamadas } = fakeFetch([login, tarifa("dom", "7850.4"), tarifa("suc", "5200.6"), sucursales([SUC, { ...SUC, descripcion: "otra" }])]);
    const r = await cotizarAndreani(BULTOS, "5730", "5730", CRED, f);
    expect(CotizarRespuestaSchema.parse(r)).toEqual(r);
    expect(r).toEqual({
      estado: "ok",
      localidad: "Villa Mercedes",
      opciones: [
        { tipo: "domicilio", precio: 7850, plazo: null, sucursal: null },
        { tipo: "sucursal", precio: 5201, plazo: null, sucursal: { nombre: "Sucursal Villa Mercedes", direccion: "Mitre 123, Villa Mercedes, San Luis" } },
      ],
    });
    // el token del login se manda en las consultas siguientes
    const consultas = llamadas.filter((l) => !l.url.includes(ANDREANI.rutaLogin));
    expect(consultas.length).toBe(3);
    expect(consultas.every((c) => c.headers[ANDREANI.headerToken] === "TOKEN123")).toBe(true);
    // el login usa Basic auth
    expect(llamadas[0].headers.Authorization).toBe(`Basic ${btoa("u:c")}`);
  });

  it("manda kilos, volumen, valor declarado, cliente y códigos postales en la tarifa", async () => {
    const { f, llamadas } = fakeFetch([login, tarifa("dom", "100"), sucursales([])]);
    await cotizarAndreani(BULTOS, "5730", "5000", { ...CRED, contratoSucursal: null }, f);
    const url = decodeURIComponent(llamadas.find((l) => l.url.includes(ANDREANI.rutaTarifas))!.url);
    expect(url).toContain("5000");
    expect(url).toContain("5730");
    expect(url).toContain("1.5");
    expect(url).toContain("3000");
    expect(url).toContain("5000");
    expect(url).toContain(`${ANDREANI.paramCliente}=cli`);
  });

  it("sin contrato de sucursal solo cotiza domicilio", async () => {
    const { f, llamadas } = fakeFetch([login, tarifa("dom", 900), sucursales([SUC])]);
    const r = await cotizarAndreani(BULTOS, "5730", "5730", { ...CRED, contratoSucursal: null }, f);
    expect(r).toMatchObject({ estado: "ok", opciones: [{ tipo: "domicilio", precio: 900 }] });
    expect((r as { opciones: unknown[] }).opciones).toHaveLength(1);
    expect(llamadas.some((l) => l.url.includes("contrato=suc"))).toBe(false);
  });

  it("solo sucursal si el domicilio no tiene cobertura", async () => {
    const { f } = fakeFetch([login, tarifa("dom", "0", 400), tarifa("suc", "4000"), sucursales([SUC])]);
    const r = await cotizarAndreani(BULTOS, "5730", "5730", CRED, f);
    expect(r).toMatchObject({ estado: "ok", opciones: [{ tipo: "sucursal", precio: 4000 }] });
  });

  it("sin-cobertura si ni domicilio ni sucursal llegan", async () => {
    const { f } = fakeFetch([login, tarifa("dom", "0", 400), tarifa("suc", "0", 404), sucursales([])]);
    expect(await cotizarAndreani(BULTOS, "5730", "9999", CRED, f)).toEqual({ estado: "sin-cobertura" });
  });

  it("no-disponible/error-transportista si el login falla", async () => {
    const { f } = fakeFetch([{ ...login, status: 401, headers: {} }]);
    expect(await cotizarAndreani(BULTOS, "5730", "5730", CRED, f)).toEqual({ estado: "no-disponible", motivo: "error-transportista" });
  });

  it("no-disponible/error-transportista si el login no devuelve token", async () => {
    const { f } = fakeFetch([{ ...login, headers: {} }]);
    expect(await cotizarAndreani(BULTOS, "5730", "5730", CRED, f)).toEqual({ estado: "no-disponible", motivo: "error-transportista" });
  });

  it("no-disponible/error-transportista si falla la red o la tarifa responde 500, sin filtrar el error", async () => {
    for (const rutas of [
      [{ ...login, throws: true }],
      [login, tarifa("dom", "1", 500), tarifa("suc", "1", 500), sucursales([])],
      [login, { test: (u: string) => u.includes(ANDREANI.rutaTarifas), body: { raro: true } }, sucursales([])],
    ] as Ruta[][]) {
      const { f } = fakeFetch(rutas);
      const r = await cotizarAndreani(BULTOS, "5730", "5730", CRED, f);
      expect(r).toEqual({ estado: "no-disponible", motivo: "error-transportista" });
      expect(JSON.stringify(r)).not.toContain("clave");
    }
  });

  it("si el domicilio cotiza y la sucursal falla, devuelve solo el domicilio", async () => {
    const { f } = fakeFetch([login, tarifa("dom", "800"), tarifa("suc", "1", 500), sucursales([SUC])]);
    const r = await cotizarAndreani(BULTOS, "5730", "5730", CRED, f);
    expect(r).toMatchObject({ estado: "ok", opciones: [{ tipo: "domicilio", precio: 800 }] });
  });
});
