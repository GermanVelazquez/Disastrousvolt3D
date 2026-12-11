import { describe, expect, it } from "vitest";
import { onRequestGet } from "../../../functions/fotos/[[path]]";

function ctx(path: string[] | string | undefined, objetos: Record<string, { tipo?: string }> = {}) {
  const pedidas: string[] = [];
  return {
    pedidas,
    c: {
      params: { path },
      env: {
        FOTOS: {
          async get(clave: string) {
            pedidas.push(clave);
            const o = objetos[clave];
            return o ? { body: new Blob(["x"]).stream(), httpEtag: '"e"', httpMetadata: o.tipo ? { contentType: o.tipo } : undefined } : null;
          },
        },
      },
    },
  };
}

describe("GET /fotos/*", () => {
  it("sirve productos/ y banners/ con cache inmutable y nosniff", async () => {
    for (const clave of ["productos/p1/a.webp", "banners/11111111-1111-1111-1111-111111111111.png"]) {
      const { c } = ctx(clave.split("/"), { [clave]: { tipo: clave.endsWith("png") ? "image/png" : "image/webp" } });
      const r = await onRequestGet(c);
      expect(r.status).toBe(200);
      expect(r.headers.get("Content-Type")).toBe(clave.endsWith("png") ? "image/png" : "image/webp");
      expect(r.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
      expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(r.headers.get("ETag")).toBe('"e"');
    }
  });

  it("un banner borrado (no está en R2) responde 404", async () => {
    const { c } = ctx(["banners", "x.webp"]);
    expect((await onRequestGet(c)).status).toBe(404);
  });

  it("deduce el tipo por la extensión si el objeto no lo trae", async () => {
    const { c } = ctx(["banners", "x.jpg"], { "banners/x.jpg": {} });
    expect((await onRequestGet(c)).headers.get("Content-Type")).toBe("image/jpeg");
  });

  it("sigue rechazando otros prefijos, '..', rutas cortas y barras invertidas sin consultar R2", async () => {
    const casos: (string[] | string | undefined)[] = [
      ["otro", "x.webp"], ["config", "secreto.json"], ["banners"], ["banners", ".."], ["banners", "..", "x.webp"],
      ["banners", "a..b.webp"], ["banners", ""], ["banners", "a\\b.webp"], ["productos"], ["Banners", "x.webp"], "banners", undefined, [],
    ];
    for (const p of casos) {
      const { c, pedidas } = ctx(p, { "banners/x.webp": {}, "productos/x/y.webp": {} });
      expect((await onRequestGet(c)).status, JSON.stringify(p)).toBe(404);
      expect(pedidas).toEqual([]);
    }
  });

  it("si R2 falla responde 500", async () => {
    const r = await onRequestGet({ params: { path: ["banners", "x.webp"] }, env: { FOTOS: { get: async () => { throw new Error("caído"); } } } });
    expect(r.status).toBe(500);
  });
});

describe("GET /fotos/borrador/*", () => {
  it("sirve borrador/ con cache inmutable y nosniff", async () => {
    const clave = "borrador/11111111-1111-1111-1111-111111111111.webp";
    const { c, pedidas } = ctx(clave.split("/"), { [clave]: { tipo: "image/webp" } });
    const r = await onRequestGet(c);
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("image/webp");
    expect(r.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(pedidas).toEqual([clave]);
  });
  it("una foto borrada de borrador/ responde 404", async () => {
    expect((await onRequestGet(ctx(["borrador", "x.png"]).c)).status).toBe(404);
  });
});
