import { ConfigAdminSchema, type BannerEntrada, type ProductoEntrada } from "@dv/schema";
import { afterEach, describe, expect, it } from "vitest";
import {
  actualizarPedido, borrarBanner, borrarCategoria, borrarColor, borrarEntrega, borrarProducto, cambiarActivo,
  crearBanner, crearPedido, ErrorRepo, guardarBanner, guardarCategoria, guardarColor, guardarConfig, guardarEntrega,
  guardarProducto, leerCatalogo, leerConfig, listarBanners, listarCategorias, listarColores, listarEntregas,
  listarPedidos, listarProductos, obtenerBanner, obtenerPedido, obtenerProducto, todas, una,
} from "../src/index";
import { dbMigrada, FIXTURE_SQL } from "./helpers";

let db: ReturnType<typeof dbMigrada>;
const preparar = () => {
  db = dbMigrada();
  db.exec(FIXTURE_SQL);
  return db;
};
afterEach(() => db?.close());

const entrada = (o: Partial<ProductoEntrada> = {}): ProductoEntrada => ({
  id: "nuevo", categorias: ["hogar"], titulo: "Nuevo", descripcionCorta: "corta", descripcion: "larga", precio: 1500,
  precioAnterior: null, material: "PLA", colores: ["azul", "rojo"], personalizable: false, retiroInmediato: false,
  destacado: false, dimensiones: "", pesoKg: null, paqueteCm: null, fotos: [], orden: 5, activo: true, ...o,
});

const falla = async (p: Promise<unknown>, codigo: ErrorRepo["codigo"]) => {
  const e = await p.then(() => null, (x) => x);
  expect(e).toBeInstanceOf(ErrorRepo);
  expect((e as ErrorRepo).codigo).toBe(codigo);
  return e as ErrorRepo;
};

describe("productos", () => {
  it("lista todos incluidos los pausados, con fotos y colores en su orden", async () => {
    const l = await listarProductos(preparar());
    expect(l.map((p) => p.id).sort()).toEqual(["p1", "p2", "p3", "p4"]);
    const p1 = l.find((p) => p.id === "p1")!;
    expect(p1.colores).toEqual(["rojo", "azul", "verde"]);
    expect(p1.fotos).toEqual(["productos/p1/a.webp", "productos/p1/b.webp"]);
    expect(p1.fotosUrl).toEqual(["/fotos/productos/p1/a.webp", "/fotos/productos/p1/b.webp"]);
    expect(p1.paqueteCm).toEqual({ alto: 10, ancho: 15, largo: 20 });
    expect(l.find((p) => p.id === "p2")!.activo).toBe(false);
    expect(p1.creado).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  });

  it("obtiene uno; inexistente → no-existe", async () => {
    preparar();
    expect((await obtenerProducto(db, "p4")).titulo).toBe("Cuatro");
    await falla(obtenerProducto(db, "zzz"), "no-existe");
  });

  it("crea un producto respetando el orden de colores y fotos", async () => {
    preparar();
    const clave1 = "productos/nuevo/b.webp";
    const clave2 = "productos/nuevo/a.webp";
    const p = await guardarProducto(db, entrada({ colores: ["verde", "rojo"], fotos: [clave1, "https://x.com/f.jpg", clave2], paqueteCm: { alto: 1, ancho: 2, largo: 3 }, pesoKg: 0.5 }));
    expect(p.colores).toEqual(["verde", "rojo"]);
    expect(p.fotos).toEqual([clave1, "https://x.com/f.jpg", clave2]);
    expect(p.fotosUrl).toEqual([`/fotos/${clave1}`, "https://x.com/f.jpg", `/fotos/${clave2}`]);
    expect(p.paqueteCm).toEqual({ alto: 1, ancho: 2, largo: 3 });
    expect(p.pesoKg).toBe(0.5);
  });

  it("reemplaza un producto existente (colores, fotos, campos) y conserva la fecha de creación", async () => {
    preparar();
    const antes = await obtenerProducto(db, "p1");
    const p = await guardarProducto(db, entrada({ id: "p1", categorias: ["hogar"], titulo: "Editado", precio: 999, colores: ["azul"], fotos: ["productos/p1/b.webp"], activo: false }));
    expect(p.titulo).toBe("Editado");
    expect(p.colores).toEqual(["azul"]);
    expect(p.fotos).toEqual(["productos/p1/b.webp"]);
    expect(p.activo).toBe(false);
    expect(p.creado).toBe(antes.creado);
    expect(await una(db, "SELECT COUNT(*) AS n FROM producto_fotos WHERE producto_id = 'p1'")).toEqual({ n: 1 });
  });

  it("rechaza categoría o colores inexistentes sin guardar nada", async () => {
    preparar();
    const e1 = await falla(guardarProducto(db, entrada({ categorias: ["hogar", "nada"] })), "validacion");
    expect(e1.detalles?.join(" ")).toContain("nada");
    const e2 = await falla(guardarProducto(db, entrada({ colores: ["rojo", "fucsia"] })), "validacion");
    expect(e2.detalles?.join(" ")).toContain("fucsia");
    expect(await una(db, "SELECT id FROM productos WHERE id = 'nuevo'")).toBeNull();
  });

  it("rechaza claves de R2 de otro producto", async () => {
    preparar();
    await falla(guardarProducto(db, entrada({ fotos: ["productos/p1/a.webp"] })), "validacion");
    expect(await una(db, "SELECT id FROM productos WHERE id = 'nuevo'")).toBeNull();
  });

  it("el guardado es atómico: si falla una sentencia no queda nada a medias", async () => {
    preparar();
    const roto = {
      prepare: db.prepare.bind(db),
      batch: (s: Parameters<typeof db.batch>[0]) => db.batch([...s, db.prepare("INSERT INTO categorias (id) VALUES (NULL)")]),
    };
    await expect(guardarProducto(roto, entrada({ id: "p1", titulo: "Roto", colores: ["azul"], fotos: [] }))).rejects.toThrow();
    const p1 = await obtenerProducto(db, "p1");
    expect(p1.titulo).toBe("Uno");
    expect(p1.colores).toEqual(["rojo", "azul", "verde"]);
    expect(p1.fotos).toHaveLength(2);
  });

  it("guarda varias categorías: la primera es la principal, en orden, y se leen de vuelta", async () => {
    preparar();
    const p = await guardarProducto(db, entrada({ categorias: ["jugueteria", "hogar", "oculta"] }));
    expect(p.categorias).toEqual(["jugueteria", "hogar", "oculta"]);
    expect(await una(db, "SELECT categoria_id FROM productos WHERE id = 'nuevo'")).toEqual({ categoria_id: "jugueteria" });
    expect((await listarProductos(db)).find((x) => x.id === "nuevo")!.categorias).toEqual(["jugueteria", "hogar", "oculta"]);
    expect((await obtenerProducto(db, "p4")).categorias).toEqual(["hogar"]);
    const c = (await leerCatalogo(db)).productos.find((x) => x.id === "nuevo")!;
    expect(c.categorias).toEqual(["jugueteria", "hogar"]);
    expect(c.categoria).toBe("jugueteria");
  });

  it("al reemplazar, cambia la principal y quita las categorías que ya no están", async () => {
    preparar();
    await guardarProducto(db, entrada({ id: "p1", categorias: ["jugueteria", "hogar"], colores: ["rojo"] }));
    const p = await guardarProducto(db, entrada({ id: "p1", categorias: ["hogar"], colores: ["rojo"] }));
    expect(p.categorias).toEqual(["hogar"]);
    expect(await una(db, "SELECT categoria_id FROM productos WHERE id = 'p1'")).toEqual({ categoria_id: "hogar" });
    expect(await todas(db, "SELECT categoria_id FROM producto_categorias WHERE producto_id = 'p1'")).toEqual([{ categoria_id: "hogar" }]);
    const q = await guardarProducto(db, entrada({ id: "p1", categorias: ["hogar", "jugueteria"], colores: ["rojo"] }));
    expect(q.categorias).toEqual(["hogar", "jugueteria"]);
  });

  it("ignora categorías repetidas", async () => {
    preparar();
    const p = await guardarProducto(db, entrada({ categorias: ["hogar", "jugueteria", "hogar"] }));
    expect(p.categorias).toEqual(["hogar", "jugueteria"]);
  });

  it("una categoría inexistente rechaza el guardado sin tocar nada (categorías incluidas)", async () => {
    preparar();
    await falla(guardarProducto(db, entrada({ id: "p1", categorias: ["hogar", "nada"] })), "validacion");
    expect((await obtenerProducto(db, "p1")).categorias).toEqual(["jugueteria"]);
    expect(await una(db, "SELECT COUNT(*) AS n FROM producto_categorias WHERE producto_id = 'nuevo'")).toEqual({ n: 0 });
  });

  it("si el batch falla, las categorías tampoco cambian", async () => {
    preparar();
    const roto = {
      prepare: db.prepare.bind(db),
      batch: (s: Parameters<typeof db.batch>[0]) => db.batch([...s, db.prepare("INSERT INTO categorias (id) VALUES (NULL)")]),
    };
    await expect(guardarProducto(roto, entrada({ id: "p1", categorias: ["hogar"], colores: ["azul"] }))).rejects.toThrow();
    expect((await obtenerProducto(db, "p1")).categorias).toEqual(["jugueteria"]);
    expect(await una(db, "SELECT categoria_id FROM productos WHERE id = 'p1'")).toEqual({ categoria_id: "jugueteria" });
  });

  it("pausa y activa", async () => {
    preparar();
    expect((await cambiarActivo(db, "p1", false)).activo).toBe(false);
    expect((await leerCatalogo(db)).productos.map((p) => p.id)).not.toContain("p1");
    expect((await cambiarActivo(db, "p1", true)).activo).toBe(true);
    expect((await leerCatalogo(db)).productos.map((p) => p.id)).toContain("p1");
    await falla(cambiarActivo(db, "zzz", false), "no-existe");
  });

  it("borra con sus colores y fotos; inexistente → no-existe", async () => {
    preparar();
    await borrarProducto(db, "p1");
    expect(await una(db, "SELECT id FROM productos WHERE id = 'p1'")).toBeNull();
    expect(await todas(db, "SELECT * FROM producto_fotos WHERE producto_id = 'p1'")).toEqual([]);
    expect(await todas(db, "SELECT * FROM producto_colores WHERE producto_id = 'p1'")).toEqual([]);
    expect(await todas(db, "SELECT * FROM producto_categorias WHERE producto_id = 'p1'")).toEqual([]);
    await falla(borrarProducto(db, "p1"), "no-existe");
  });
});

describe("categorías", () => {
  const cat = { id: "nueva", nombre: "Nueva", descripcion: "", colorFondo: "#111111", colorAcento: "#222222", orden: 9, activa: true };
  it("lista con la cantidad de productos (pausados incluidos) y guarda/reemplaza", async () => {
    preparar();
    const l = await listarCategorias(db);
    expect(l.find((c) => c.id === "jugueteria")!.productos).toBe(2);
    expect(l.find((c) => c.id === "oculta")!.activa).toBe(false);
    expect(await guardarCategoria(db, cat)).toEqual({ ...cat, productos: 0 });
    expect((await guardarCategoria(db, { ...cat, nombre: "Otra" })).nombre).toBe("Otra");
    expect((await listarCategorias(db)).filter((c) => c.id === "nueva")).toHaveLength(1);
  });
  it("borra si no está en uso; 409 si tiene productos o banners", async () => {
    preparar();
    await guardarCategoria(db, cat);
    await borrarCategoria(db, "nueva");
    expect((await listarCategorias(db)).map((c) => c.id)).not.toContain("nueva");
    await falla(borrarCategoria(db, "jugueteria"), "conflicto");
    await falla(borrarCategoria(db, "nueva"), "no-existe");
    db.exec("INSERT INTO categorias (id, nombre, color_fondo, color_acento) VALUES ('conbanner','CB','#000000','#000000')");
    db.exec("INSERT INTO banners (titulo, boton, categoria_id, color_fondo, color_texto) VALUES ('t','b','conbanner','#000000','#FFFFFF')");
    await falla(borrarCategoria(db, "conbanner"), "conflicto");
    expect((await listarCategorias(db)).map((c) => c.id)).toContain("conbanner");
  });
  it("cuenta y protege los productos que la tienen como categoría secundaria", async () => {
    preparar();
    await guardarProducto(db, entrada({ categorias: ["hogar", "oculta"] }));
    const l = await listarCategorias(db);
    expect(l.find((c) => c.id === "oculta")!.productos).toBe(2); // p3 (principal) + nuevo (secundaria)
    expect(l.find((c) => c.id === "hogar")!.productos).toBe(2); // p4 + nuevo
    db.exec("DELETE FROM productos WHERE id = 'p3'; DELETE FROM producto_categorias WHERE producto_id = 'p3'");
    const e = await falla(borrarCategoria(db, "oculta"), "conflicto");
    expect(e.message).toContain("1 producto");
  });
});

describe("colores", () => {
  it("lista con uso, guarda y borra; 409 si algún producto lo usa", async () => {
    preparar();
    expect((await listarColores(db)).find((c) => c.id === "rojo")!.productos).toBe(3);
    expect(await guardarColor(db, { id: "negro", nombre: "Negro", hex: "#000000" })).toEqual({ id: "negro", nombre: "Negro", hex: "#000000", productos: 0 });
    expect((await guardarColor(db, { id: "negro", nombre: "Negro 2", hex: "#010101" })).nombre).toBe("Negro 2");
    await borrarColor(db, "negro");
    await falla(borrarColor(db, "negro"), "no-existe");
    await falla(borrarColor(db, "rojo"), "conflicto");
    expect((await listarColores(db)).map((c) => c.id)).toContain("rojo");
  });
});

describe("entregas", () => {
  const e = { id: "moto", nombre: "Moto", descripcion: "", costoTexto: "$1", gratis: false, pideDireccion: true, cotizador: null, orden: 4, activa: true };
  it("lista (incluye inactivas), guarda y reemplaza", async () => {
    preparar();
    expect((await listarEntregas(db)).map((x) => x.id)).toContain("viejo");
    expect(await guardarEntrega(db, e)).toEqual(e);
    expect((await guardarEntrega(db, { ...e, cotizador: "andreani" })).cotizador).toBe("andreani");
  });
  it("no deja sin entregas activas: borrar o desactivar la última activa → 409", async () => {
    preparar();
    await borrarEntrega(db, "viejo");
    await borrarEntrega(db, "correo");
    await falla(borrarEntrega(db, "retiro"), "conflicto");
    const retiro = (await listarEntregas(db)).find((x) => x.id === "retiro")!;
    await falla(guardarEntrega(db, { ...retiro, activa: false }), "conflicto");
    expect((await listarEntregas(db)).find((x) => x.id === "retiro")!.activa).toBe(true);
    await falla(borrarEntrega(db, "nada"), "no-existe");
  });
});

describe("banners", () => {
  const b: BannerEntrada = { imagen: null, etiqueta: "", titulo: "Nuevo", texto: "", boton: "Ver", categoria: "hogar", colorFondo: "#000000", colorTexto: "#FFFFFF", orden: 3, activo: true, focoMovil: 50 };
  it("crea, lista (incluye inactivos), actualiza y borra", async () => {
    preparar();
    expect(await listarBanners(db)).toHaveLength(2);
    const nuevo = await crearBanner(db, b);
    expect(nuevo).toEqual({ ...b, id: nuevo.id, imagenUrl: null });
    expect((await guardarBanner(db, nuevo.id, { ...b, titulo: "Cambiado" })).titulo).toBe("Cambiado");
    await borrarBanner(db, nuevo.id);
    expect(await listarBanners(db)).toHaveLength(2);
    await falla(borrarBanner(db, nuevo.id), "no-existe");
    await falla(guardarBanner(db, 9999, b), "no-existe");
  });
  it("rechaza categoría inexistente", async () => {
    preparar();
    await falla(crearBanner(db, { ...b, categoria: "nada" }), "validacion");
    expect(await listarBanners(db)).toHaveLength(2);
  });
  it("guarda la imagen y devuelve imagenUrl; sin categoría ni botón es válido", async () => {
    preparar();
    const foto: BannerEntrada = { ...b, imagen: "banners/aaa.webp", titulo: "", boton: "", categoria: null };
    const nuevo = await crearBanner(db, foto);
    expect(nuevo).toEqual({ ...foto, id: nuevo.id, imagenUrl: "/fotos/banners/aaa.webp" });
    expect((await listarBanners(db)).find((x) => x.id === nuevo.id)).toEqual(nuevo);
    const otra = await guardarBanner(db, nuevo.id, { ...foto, imagen: "banners/bbb.png", categoria: "hogar" });
    expect(otra).toMatchObject({ imagen: "banners/bbb.png", imagenUrl: "/fotos/banners/bbb.png", categoria: "hogar" });
    expect(await guardarBanner(db, nuevo.id, { ...foto, imagen: null, titulo: "Solo texto" })).toMatchObject({ imagen: null, imagenUrl: null });
  });
  it("focoMovil: se crea, se lee, se actualiza y por defecto es 50 (S17)", async () => {
    preparar();
    const nuevo = await crearBanner(db, { ...b, focoMovil: 20 });
    expect(nuevo.focoMovil).toBe(20);
    expect((await obtenerBanner(db, nuevo.id)).focoMovil).toBe(20);
    expect((await guardarBanner(db, nuevo.id, { ...b, focoMovil: 85 })).focoMovil).toBe(85);
    const lista = await listarBanners(db);
    expect(lista.find((x) => x.id === nuevo.id)!.focoMovil).toBe(85);
    expect(lista.filter((x) => x.id !== nuevo.id).map((x) => x.focoMovil)).toEqual([50, 50]);
  });
  it("la base rechaza un foco_movil fuera de 0-100", () => {
    preparar();
    expect(() => db.exec("UPDATE banners SET foco_movil = 101 WHERE id = 1")).toThrow();
    expect(() => db.exec("UPDATE banners SET foco_movil = -1 WHERE id = 1")).toThrow();
  });
  it("obtenerBanner devuelve uno o no-existe", async () => {
    preparar();
    const nuevo = await crearBanner(db, { ...b, imagen: "banners/aaa.webp" });
    expect(await obtenerBanner(db, nuevo.id)).toEqual(nuevo);
    await falla(obtenerBanner(db, 9999), "no-existe");
  });
  it("solo admite claves de R2 bajo banners/ (y no guarda nada si no)", async () => {
    preparar();
    for (const imagen of ["productos/p1/a.webp", "https://x.test/a.jpg", "banners/../x.png"]) {
      await falla(crearBanner(db, { ...b, imagen }), "validacion");
    }
    await falla(guardarBanner(db, 1, { ...b, imagen: "productos/p1/a.webp" }), "validacion");
    expect(await listarBanners(db)).toHaveLength(2);
    expect((await listarBanners(db)).every((x) => x.imagen === null)).toBe(true);
  });
});

describe("config", () => {
  it("lee las claves del contrato y guarda sin perder las demás", async () => {
    preparar();
    const c = await leerConfig(db);
    expect(ConfigAdminSchema.safeParse(c).success).toBe(true);
    expect(c.nombre_tienda).toBe("Tienda");
    const g = await guardarConfig(db, { ...c, nombre_tienda: "Otra", horario_atencion: "" });
    expect(g.nombre_tienda).toBe("Otra");
    expect(g.horario_atencion).toBe("");
    expect(await una(db, "SELECT valor FROM config WHERE clave = 'pedidos_url'")).toEqual({ valor: "" });
  });
});

describe("pedidos", () => {
  const base = (o: object = {}) => ({
    nombre: "Ana", entregaId: "retiro", localidad: "Villa", cp: "5700", consultas: ["¿Envío?"], consulta: "hola",
    items: [{ productoId: "p1", colorId: "azul", texto: "Ana", cantidad: 2 }, { productoId: "p4", colorId: "azul", texto: "", cantidad: 1 }],
    envio: null, sitio: "", ...o,
  });

  it("recalcula precios y total desde la base y guarda el snapshot", async () => {
    preparar();
    const r = await crearPedido(db, base());
    expect(r).toEqual({ numero: 1, total: 2 * 1000 + 4000 });
    const p = await obtenerPedido(db, r.numero);
    expect(p).toMatchObject({ numero: 1, nombre: "Ana", entrega: "Retiro", localidad: "Villa", cp: "5700", consultas: ["¿Envío?"], consulta: "hola", total: 6000, estado: "nuevo", notaInterna: "", envio: null });
    expect(p.items).toEqual([
      { productoId: "p1", titulo: "Uno", color: "Azul", texto: "Ana", cantidad: 2, precioUnitario: 1000, subtotal: 2000 },
      { productoId: "p4", titulo: "Cuatro", color: "Azul", texto: "", cantidad: 1, precioUnitario: 4000, subtotal: 4000 },
    ]);
  });

  it("acepta un producto cuya categoría principal está oculta si otra de sus categorías está activa", async () => {
    preparar();
    await guardarProducto(db, entrada({ id: "p3", categorias: ["oculta", "hogar"], colores: ["rojo"] }));
    const r = await crearPedido(db, base({ items: [{ productoId: "p3", colorId: "rojo", texto: "", cantidad: 1 }] }));
    expect(r.total).toBe(1500);
  });

  it("guarda la opción de envío elegida sin sumarla al total", async () => {
    preparar();
    const envio = { tipo: "domicilio" as const, precio: 5000, plazo: "3 días", sucursal: null };
    const r = await crearPedido(db, base({ envio }));
    expect(r.total).toBe(6000);
    expect((await obtenerPedido(db, r.numero)).envio).toEqual(envio);
  });

  it("el snapshot sobrevive a cambios y borrado del producto", async () => {
    preparar();
    const r = await crearPedido(db, base());
    await guardarProducto(db, entrada({ id: "p1", titulo: "Otro", precio: 1, colores: ["azul"] }));
    await borrarProducto(db, "p4");
    const p = await obtenerPedido(db, r.numero);
    expect(p.items.map((i) => [i.titulo, i.precioUnitario])).toEqual([["Uno", 1000], ["Cuatro", 4000]]);
  });

  it("rechaza pausados, de categoría inactiva, desconocidos, color ajeno y entrega inactiva o inexistente, sin guardar nada", async () => {
    preparar();
    const casos: [object, string][] = [
      [{ items: [{ productoId: "p2", colorId: "rojo", texto: "", cantidad: 1 }] }, "p2"],
      [{ items: [{ productoId: "p3", colorId: "rojo", texto: "", cantidad: 1 }] }, "p3"],
      [{ items: [{ productoId: "zzz", colorId: "rojo", texto: "", cantidad: 1 }] }, "zzz"],
      [{ items: [{ productoId: "p4", colorId: "rojo", texto: "", cantidad: 1 }] }, "rojo"],
      [{ items: [{ productoId: "p4", colorId: "inventado", texto: "", cantidad: 1 }] }, "inventado"],
      [{ entregaId: "viejo" }, "viejo"],
      [{ entregaId: "nada" }, "nada"],
    ];
    for (const [o, texto] of casos) {
      const e = await falla(crearPedido(db, base(o)), "validacion");
      expect(`${e.message} ${e.detalles?.join(" ")}`).toContain(texto);
    }
    // Un ítem válido y otro inválido: no se guarda ni el pedido ni el ítem válido.
    await falla(crearPedido(db, base({ items: [{ productoId: "p1", colorId: "azul", texto: "", cantidad: 1 }, { productoId: "p2", colorId: "rojo", texto: "", cantidad: 1 }] })), "validacion");
    expect(await una(db, "SELECT COUNT(*) AS n FROM pedidos")).toEqual({ n: 0 });
    expect(await una(db, "SELECT COUNT(*) AS n FROM pedido_items")).toEqual({ n: 0 });
  });

  it("numera de a uno y lista los más nuevos primero con filtro por estado y búsqueda", async () => {
    preparar();
    const a = await crearPedido(db, base({ nombre: "Ana López" }));
    const b = await crearPedido(db, base({ nombre: "Beto" }));
    expect([a.numero, b.numero]).toEqual([1, 2]);
    await actualizarPedido(db, 1, { estado: "pagado" });
    expect((await listarPedidos(db, {})).map((p) => p.numero)).toEqual([2, 1]);
    expect((await listarPedidos(db, { estado: "pagado" })).map((p) => p.numero)).toEqual([1]);
    expect((await listarPedidos(db, { q: "lópez" })).map((p) => p.numero)).toEqual([1]);
    expect((await listarPedidos(db, { q: "2" })).map((p) => p.numero)).toEqual([2]);
    expect((await listarPedidos(db, { q: "%" })).map((p) => p.numero)).toEqual([]);
    expect((await listarPedidos(db, {}))[0]!.items).toHaveLength(2);
  });

  it("limita la lista a 200", async () => {
    preparar();
    db.exec("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 230) INSERT INTO pedidos (nombre) SELECT 'x' FROM n");
    const l = await listarPedidos(db, {});
    expect(l).toHaveLength(200);
    expect(l[0]!.numero).toBe(230);
  });

  it("actualiza estado y/o nota; inexistente → no-existe", async () => {
    preparar();
    const { numero } = await crearPedido(db, base());
    expect((await actualizarPedido(db, numero, { estado: "en-impresion" })).estado).toBe("en-impresion");
    const p = await actualizarPedido(db, numero, { notaInterna: "llamar" });
    expect(p.notaInterna).toBe("llamar");
    expect(p.estado).toBe("en-impresion");
    await falla(actualizarPedido(db, 99, { estado: "pagado" }), "no-existe");
  });
});
