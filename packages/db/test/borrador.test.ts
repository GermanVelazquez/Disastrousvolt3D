import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { borrarBorrador, buscarRepetidos, crearBorrador, ErrorRepo, linkClave, listarBorrador, obtenerBorrador } from "../src/index";
import { dbMigrada } from "./helpers";

describe("linkClave", () => {
  const casos: [string, string][] = [
    ["https://makerworld.com/es/models/123-x#profileId-9", "makerworld.com/models/123"],
    ["https://makerworld.com/en/models/123-algo-largo?from=search", "makerworld.com/models/123"],
    ["https://www.makerworld.com/models/123", "makerworld.com/models/123"],
    ["https://makerworld.com/pt-br/models/123/", "makerworld.com/models/123"],
    ["https://www.printables.com/model/456-cosa/files", "printables.com/model/456"],
    ["https://www.printables.com/es/model/456-cosa#comments", "printables.com/model/456"],
    ["https://www.thingiverse.com/thing:789/files", "thingiverse.com/thing:789"],
    ["https://thingiverse.com/thing:789?x=1", "thingiverse.com/thing:789"],
    ["HTTPS://WWW.Ejemplo.COM/Algo/Bien/?q=1#h", "ejemplo.com/Algo/Bien"],
    ["https://ejemplo.com/es/modelo/5/", "ejemplo.com/modelo/5"],
    ["https://ejemplo.com/pt-BR/modelo", "ejemplo.com/modelo"],
    ["https://ejemplo.com/", "ejemplo.com"],
    ["https://ejemplo.com/en", "ejemplo.com"],
    ["http://ejemplo.com/esp/algo", "ejemplo.com/esp/algo"],
    ["https://ejemplo.com/model/12", "ejemplo.com/model/12"],
  ];
  it.each(casos)("%s → %s", (entrada, esperado) => {
    expect(linkClave(entrada)).toBe(esperado);
  });
  it("http y https dan la misma clave", () => {
    expect(linkClave("http://www.a.com/x")).toBe(linkClave("https://a.com/x/"));
  });
  it("devuelve null si no es una URL http(s)", () => {
    for (const x of ["", "no es url", "ftp://a.com/x", "javascript:alert(1)", "mailto:a@b.c"]) expect(linkClave(x)).toBeNull();
  });
});

describe("repositorio del borrador", () => {
  let db: ReturnType<typeof dbMigrada>;
  beforeEach(() => {
    db = dbMigrada();
  });
  afterEach(() => db.close());

  it("crea una fila nueva por guardado (nunca pisa) con link_clave calculada", async () => {
    const a = await crearBorrador(db, { link: "https://makerworld.com/es/models/1-a", titulo: "A", foto: "borrador/u1.webp" });
    const b = await crearBorrador(db, { link: "https://makerworld.com/en/models/1-b#x", titulo: "B", foto: null });
    expect(b.id).toBeGreaterThan(a.id);
    const filas = await db.prepare("SELECT link, link_clave, titulo, foto FROM borrador ORDER BY id").all();
    expect(filas.results).toEqual([
      { link: "https://makerworld.com/es/models/1-a", link_clave: "makerworld.com/models/1", titulo: "A", foto: "borrador/u1.webp" },
      { link: "https://makerworld.com/en/models/1-b#x", link_clave: "makerworld.com/models/1", titulo: "B", foto: null },
    ]);
  });

  it("repetido: true para todas las que comparten link_clave; false para las únicas", async () => {
    const a = await crearBorrador(db, { link: "https://a.com/x", titulo: "A", foto: null });
    expect(a.repetido).toBe(false);
    const b = await crearBorrador(db, { link: "https://www.a.com/x/", titulo: "B", foto: "borrador/u.png" });
    expect(b).toMatchObject({ repetido: true, fotoUrl: "/fotos/borrador/u.png", titulo: "B" });
    await crearBorrador(db, { link: "https://a.com/otro", titulo: "C", foto: null });
    const lista = await listarBorrador(db);
    expect(lista.map((i) => [i.titulo, i.repetido])).toEqual([["C", false], ["B", true], ["A", true]]);
    expect(lista[2]!.fotoUrl).toBeNull();
    expect(Object.keys(lista[0]!).sort()).toEqual(["creado", "fotoUrl", "id", "link", "repetido", "titulo"]);
    expect(lista[0]!.creado).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  });

  it("buscarRepetidos devuelve id, titulo, creado y fotoUrl de las filas con la misma clave (más nueva primero)", async () => {
    const a = await crearBorrador(db, { link: "https://a.com/x", titulo: "A", foto: "borrador/u.webp" });
    const b = await crearBorrador(db, { link: "https://a.com/x?y=1", titulo: "B", foto: null });
    await crearBorrador(db, { link: "https://a.com/z", titulo: "Z", foto: null });
    const r = await buscarRepetidos(db, "https://www.a.com/x/#h");
    expect(r).toEqual([
      { id: b.id, titulo: "B", creado: b.creado, fotoUrl: null },
      { id: a.id, titulo: "A", creado: a.creado, fotoUrl: "/fotos/borrador/u.webp" },
    ]);
    expect(await buscarRepetidos(db, "https://a.com/nada")).toEqual([]);
  });

  it("obtener inexistente → ErrorRepo no-existe; borrar quita solo esa fila", async () => {
    const a = await crearBorrador(db, { link: "https://a.com/x", titulo: "A", foto: null });
    const b = await crearBorrador(db, { link: "https://a.com/x", titulo: "B", foto: null });
    await expect(obtenerBorrador(db, 999)).rejects.toMatchObject({ codigo: "no-existe" });
    await expect(borrarBorrador(db, 999)).rejects.toBeInstanceOf(ErrorRepo);
    await borrarBorrador(db, a.id);
    const lista = await listarBorrador(db);
    expect(lista.map((i) => i.id)).toEqual([b.id]);
    expect(lista[0]!.repetido).toBe(false);
  });
});
