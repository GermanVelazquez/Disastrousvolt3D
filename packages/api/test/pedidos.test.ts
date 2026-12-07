import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { una } from "@dv/db";
import { manejarPedidoPublico } from "../src/index";
import { dbConDatos } from "./helpers";

let db: ReturnType<typeof dbConDatos>;
beforeEach(() => {
  db = dbConDatos();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  db.close();
  vi.restoreAllMocks();
});

const valido = (o: object = {}) => ({
  nombre: "Ana", entregaId: "retiro", localidad: "Villa", cp: "5700", consultas: [], consulta: "",
  items: [{ productoId: "p1", colorId: "azul", texto: "", cantidad: 3 }], envio: null, sitio: "", ...o,
});
async function post(cuerpo: unknown, init: { metodo?: string; headers?: Record<string, string>; d?: unknown } = {}) {
  const body = typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo);
  const res = await manejarPedidoPublico(
    new Request("https://tienda.example.com/api/pedidos", { method: init.metodo ?? "POST", headers: { "Content-Type": "application/json", ...init.headers }, body: init.metodo === "GET" ? undefined : body }),
    { DB: (init.d ?? db) as never },
  );
  const texto = await res.text();
  return { status: res.status, headers: res.headers, json: texto ? JSON.parse(texto) : undefined, texto };
}
const cuenta = async () => (await una<{ n: number }>(db, "SELECT COUNT(*) AS n FROM pedidos"))!.n;

describe("POST /api/pedidos", () => {
  it("crea el pedido con precio y total del servidor y devuelve PedidoCreado", async () => {
    const r = await post(valido({ precio: 1, total: 1 }));
    expect(r).toMatchObject({ status: 200, json: { numero: 1, total: 3000 } });
    expect(Object.keys(r.json).sort()).toEqual(["numero", "total"]);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });

  it("honeypot 'sitio' no vacío → 400 sin guardar", async () => {
    const r = await post(valido({ sitio: "http://spam.example" }));
    expect(r.status).toBe(400);
    expect(r.json).toEqual({ error: "Solicitud inválida" });
    expect(await cuenta()).toBe(0);
  });

  it("cuerpo mayor a 32 KB → 413 (declarado y real) sin guardar", async () => {
    const grande = valido({ consulta: "x".repeat(40_000) });
    expect((await post(grande)).status).toBe(413);
    expect((await post(JSON.stringify(grande), { headers: { "Content-Length": "10" } })).status).toBe(413);
    expect(await cuenta()).toBe(0);
  });

  it("JSON inválido, esquema inválido (con detalles) → 400", async () => {
    expect(await post("no json")).toMatchObject({ status: 400, json: { error: expect.any(String) } });
    const r = await post(valido({ items: [] }));
    expect(r.status).toBe(400);
    expect(r.json.detalles.join(" ")).toMatch(/items/);
    expect((await post(valido({ nombre: "" }))).status).toBe(400);
    expect(await cuenta()).toBe(0);
  });

  it("producto pausado, desconocido, color ajeno o entrega inactiva → 400 sin guardar", async () => {
    const items = (productoId: string, colorId: string) => [{ productoId, colorId, texto: "", cantidad: 1 }];
    expect((await post(valido({ items: items("p2", "rojo") }))).status).toBe(400);
    expect((await post(valido({ items: items("zzz", "rojo") }))).status).toBe(400);
    expect((await post(valido({ items: items("p4", "rojo") }))).status).toBe(400);
    expect((await post(valido({ entregaId: "viejo" }))).status).toBe(400);
    expect(await cuenta()).toBe(0);
  });

  it("solo POST: GET → 405 con Allow", async () => {
    const r = await post("", { metodo: "GET" });
    expect(r.status).toBe(405);
    expect(r.headers.get("allow")).toBe("POST");
  });

  it("error interno → 500 genérico sin filtrar SQL", async () => {
    const roto = { prepare: () => { throw new Error("SQLITE_ERROR secreto"); }, batch: async () => [] };
    const r = await post(valido(), { d: roto });
    expect(r.status).toBe(500);
    expect(r.json).toEqual({ error: "Error interno" });
    expect(r.texto).not.toContain("SQLITE");
  });
});
