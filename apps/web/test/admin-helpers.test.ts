import { describe, expect, it } from "vitest";
import type { ProductoEntrada } from "@dv/schema";
import {
  errorDesdeApi,
  filtrarProductos,
  formAEntidad,
  formAProducto,
  formatFecha,
  entidadAForm,
  type CampoDef,
  moverElemento,
  alternarCategoria,
  hacerPrincipal,
  reemplazarElemento,
  bannerAForm,
  bannerVacio,
  formABanner,
  LADO_MAYOR_BANNER,
  productoAForm,
  productoVacio,
  slugDesdeTitulo,
  tamanoImagen,
  urlPedidos,
} from "@/lib/admin-helpers";

const base: ProductoEntrada = {
  id: "dragon-articulado",
  categorias: ["jugueteria", "luminaria"],
  titulo: "Dragón articulado",
  descripcionCorta: "Se mueve",
  descripcion: "Impreso en PLA",
  precio: 18000,
  precioAnterior: 22000,
  material: "PLA",
  colores: ["rojo", "negro"],
  personalizable: true,
  retiroInmediato: false,
  destacado: true,
  dimensiones: "20 x 10 cm",
  pesoKg: 0.35,
  paqueteCm: { alto: 10, ancho: 20, largo: 30 },
  fotos: ["productos/dragon-articulado/a.webp", "https://ejemplo.com/b.jpg"],
  orden: 3,
  activo: true,
};

describe("slugDesdeTitulo", () => {
  it("saca tildes, pasa a minúsculas y une con guiones", () => {
    expect(slugDesdeTitulo("Dragón Articulado")).toBe("dragon-articulado");
    expect(slugDesdeTitulo("  Lámpara Luna 3D!! (grande) ")).toBe("lampara-luna-3d-grande");
    expect(slugDesdeTitulo("Ñandú — mate")).toBe("nandu-mate");
  });
  it("vacío si no hay letras o números", () => {
    expect(slugDesdeTitulo("¿¿??")).toBe("");
    expect(slugDesdeTitulo("")).toBe("");
  });
  it("corta a 60 caracteres sin dejar guion al final", () => {
    const s = slugDesdeTitulo("palabra ".repeat(20));
    expect(s.length).toBeLessThanOrEqual(60);
    expect(s.endsWith("-")).toBe(false);
  });
});

describe("tamanoImagen", () => {
  it("achica manteniendo la proporción con lado mayor 1600", () => {
    expect(tamanoImagen(4000, 3000)).toEqual({ ancho: 1600, alto: 1200 });
    expect(tamanoImagen(3000, 6000)).toEqual({ ancho: 800, alto: 1600 });
  });
  it("no agranda las que ya son chicas", () => {
    expect(tamanoImagen(800, 600)).toEqual({ ancho: 800, alto: 600 });
    expect(tamanoImagen(1600, 1600)).toEqual({ ancho: 1600, alto: 1600 });
  });
  it("nunca devuelve 0 y acepta otro máximo", () => {
    expect(tamanoImagen(10000, 1)).toEqual({ ancho: 1600, alto: 1 });
    expect(tamanoImagen(400, 200, 100)).toEqual({ ancho: 100, alto: 50 });
  });
});

describe("moverElemento", () => {
  it("mueve y no muta", () => {
    const a = ["a", "b", "c"];
    expect(moverElemento(a, 1, -1)).toEqual(["b", "a", "c"]);
    expect(moverElemento(a, 1, 1)).toEqual(["a", "c", "b"]);
    expect(a).toEqual(["a", "b", "c"]);
  });
  it("en los bordes deja igual", () => {
    expect(moverElemento(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moverElemento(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
});

describe("producto ↔ formulario", () => {
  it("ida y vuelta sin pérdida", () => {
    const r = formAProducto(productoAForm(base));
    expect(r).toEqual({ ok: true, producto: base });
  });
  it("el formulario guarda texto en los números", () => {
    const f = productoAForm(base);
    expect(f.precio).toBe("18000");
    expect(f.paqueteAlto).toBe("10");
    expect(productoAForm({ ...base, precioAnterior: null, pesoKg: null, paqueteCm: null })).toMatchObject({ precioAnterior: "", pesoKg: "", paqueteAlto: "", paqueteAncho: "", paqueteLargo: "" });
  });
  it("opcionales vacíos van como null y acepta coma decimal", () => {
    const f = { ...productoAForm(base), precioAnterior: "", pesoKg: "1,5", paqueteAlto: "", paqueteAncho: "", paqueteLargo: "" };
    const r = formAProducto(f);
    expect(r.ok && r.producto).toMatchObject({ precioAnterior: null, pesoKg: 1.5, paqueteCm: null });
  });
  it("paquete incompleto es un error claro", () => {
    const r = formAProducto({ ...productoAForm(base), paqueteLargo: "" });
    expect(r).toEqual({ ok: false, errores: ["Paquete: completá alto, ancho y largo, o dejá los tres vacíos."] });
  });
  it("precio que no es número", () => {
    const r = formAProducto({ ...productoAForm(base), precio: "abc" });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errores).toContain("Precio: ingresá un número entero mayor que 0.");
  });
  it("traduce los errores del esquema con el nombre del campo", () => {
    const r = formAProducto({ ...productoAForm(base), colores: [], titulo: "" });
    expect(r.ok).toBe(false);
    const e = !r.ok ? r.errores : [];
    expect(e.some((x) => x.startsWith("Colores: "))).toBe(true);
    expect(e.some((x) => x.startsWith("Título: "))).toBe(true);
  });
  it("precio anterior menor al precio se rechaza", () => {
    const r = formAProducto({ ...productoAForm(base), precioAnterior: "100" });
    expect(!r.ok && r.errores).toEqual(["Precio anterior: el precio anterior tiene que ser mayor que el precio"]);
  });
  it("productoVacio arranca activo, sin colores y con orden", () => {
    const v = productoVacio();
    expect(v).toMatchObject({ id: "", titulo: "", colores: [], fotos: [], activo: true, material: "PLA" });
  });
});

describe("categorías del producto (multi-select)", () => {
  it("agregar suma al final (la primera es la principal); quitar saca", () => {
    expect(alternarCategoria(["a"], "b")).toEqual(["a", "b"]);
    expect(alternarCategoria(["a", "b"], "a")).toEqual(["b"]);
    expect(alternarCategoria([], "a")).toEqual(["a"]);
  });
  it("hacer principal mueve la elegida al primer lugar sin tocar el resto del orden", () => {
    const l = ["a", "b", "c"];
    expect(hacerPrincipal(l, "c")).toEqual(["c", "a", "b"]);
    expect(hacerPrincipal(l, "a")).toEqual(["a", "b", "c"]);
    expect(hacerPrincipal(l, "z")).toEqual(["a", "b", "c"]);
    expect(l).toEqual(["a", "b", "c"]);
  });
  it("el formulario guarda las categorías con la principal primero y vuelve igual", () => {
    const f = productoAForm(base);
    expect(f.categorias).toEqual(["jugueteria", "luminaria"]);
    const r = formAProducto({ ...f, categorias: hacerPrincipal(f.categorias, "luminaria") });
    expect(r.ok && r.producto.categorias).toEqual(["luminaria", "jugueteria"]);
  });
  it("sin categorías: 'elegí al menos una categoría'", () => {
    const r = formAProducto({ ...productoAForm(base), categorias: [] });
    expect(r).toEqual({ ok: false, errores: ["Categorías: elegí al menos una categoría"] });
  });
  it("productoVacio arranca con la categoría dada como principal, o sin ninguna", () => {
    expect(productoVacio("hogar").categorias).toEqual(["hogar"]);
    expect(productoVacio().categorias).toEqual([]);
  });
});

describe("reemplazarElemento (reemplazar foto)", () => {
  it("la nueva clave ocupa la MISMA posición y la vieja desaparece", () => {
    const l = ["a", "b", "c"];
    expect(reemplazarElemento(l, 1, "x")).toEqual(["a", "x", "c"]);
    expect(l).toEqual(["a", "b", "c"]);
  });
  it("posición inválida deja igual", () => {
    expect(reemplazarElemento(["a"], 3, "x")).toEqual(["a"]);
    expect(reemplazarElemento(["a"], -1, "x")).toEqual(["a"]);
  });
});

describe("banner ↔ formulario (S7)", () => {
  it("focoMovil: por defecto 50, viaja del formulario al banner y vuelve (S17)", () => {
    expect(bannerVacio().focoMovil).toBe(50);
    const r = formABanner({ ...bannerVacio(), imagen: "banners/a.webp", focoMovil: 30 });
    expect(r.ok && r.banner.focoMovil).toBe(30);
    const f = bannerAForm({ imagen: "banners/a.webp", etiqueta: "", titulo: "T", texto: "", boton: "", categoria: null, colorFondo: "#112233", colorTexto: "#FFFFFF", orden: 4, activo: true, focoMovil: 70, id: 3, imagenUrl: "/fotos/banners/a.webp" });
    expect(f.focoMovil).toBe(70);
    expect(formABanner({ ...f, focoMovil: 101 }).ok).toBe(false);
  });
  it("la foto del banner se achica a 2000 px de lado mayor", () => {
    expect(LADO_MAYOR_BANNER).toBe(2000);
    expect(tamanoImagen(4000, 1000, LADO_MAYOR_BANNER)).toEqual({ ancho: 2000, alto: 500 });
  });
  const form = { ...bannerVacio(), imagen: "banners/a.webp", categoria: "hogar" };
  it("arranca activo, sin foto, sin link y con colores del diseño", () => {
    expect(bannerVacio()).toMatchObject({ imagen: null, categoria: "", boton: "", activo: true, colorFondo: "#F6EBCB", colorTexto: "#2A2419" });
  });
  it("ida y vuelta: categoría vacía = null", () => {
    const r = formABanner({ ...form, categoria: "" });
    expect(r.ok && r.banner).toMatchObject({ imagen: "banners/a.webp", categoria: null, activo: true });
    const f = bannerAForm({ imagen: "banners/a.webp", etiqueta: "", titulo: "T", texto: "", boton: "Ver", categoria: "hogar", colorFondo: "#112233", colorTexto: "#FFFFFF", orden: 4, activo: false, focoMovil: 50, id: 3, imagenUrl: "/fotos/banners/a.webp" });
    expect(f).toMatchObject({ categoria: "hogar", orden: "4", activo: false, imagen: "banners/a.webp" });
    expect(formABanner(f)).toMatchObject({ ok: true, banner: { orden: 4, categoria: "hogar", boton: "Ver" } });
  });
  it("sin foto ni título: 'subí una foto o escribí un título'", () => {
    expect(formABanner({ ...bannerVacio() })).toEqual({ ok: false, errores: ["Foto: subí una foto o escribí un título"] });
  });
  it("botón sin categoría: 'un botón necesita una categoría a la que llevar'", () => {
    expect(formABanner({ ...form, categoria: "", boton: "Ver" })).toEqual({ ok: false, errores: ["Categoría: un botón necesita una categoría a la que llevar"] });
  });
  it("orden que no es entero es un error claro", () => {
    expect(formABanner({ ...form, orden: "x" })).toEqual({ ok: false, errores: ["Orden: ingresá un número entero."] });
  });
});

describe("errorDesdeApi", () => {
  it("401 y 403: acceso", () => {
    expect(errorDesdeApi(401, { error: "no autorizado" })).toMatchObject({ tipo: "acceso", detalles: [] });
    expect(errorDesdeApi(403, null).tipo).toBe("acceso");
  });
  it("503: panel sin configurar", () => {
    const e = errorDesdeApi(503, { error: "ADMIN_LOCAL" });
    expect(e.tipo).toBe("no-configurado");
    expect(e.mensaje).toContain("ADMIN_LOCAL");
  });
  it("400 conserva los detalles", () => {
    expect(errorDesdeApi(400, { error: "datos inválidos", detalles: ["precio: requerido"] })).toEqual({
      tipo: "validacion",
      status: 400,
      mensaje: "datos inválidos",
      detalles: ["precio: requerido"],
    });
  });
  it("409: en uso", () => {
    const e = errorDesdeApi(409, { error: "La categoría tiene 3 productos" });
    expect(e.tipo).toBe("conflicto");
    expect(e.mensaje).toBe("La categoría tiene 3 productos");
  });
  it("404, red y cuerpo ilegible", () => {
    expect(errorDesdeApi(404, { error: "no existe" }).tipo).toBe("no-existe");
    expect(errorDesdeApi(0, null)).toMatchObject({ tipo: "red", mensaje: "No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo." });
    expect(errorDesdeApi(500, "<html>").mensaje).toBe("Algo salió mal (error 500). Intentá de nuevo.");
  });
});

describe("filtrarProductos / urlPedidos", () => {
  const lista = [
    { id: "a", titulo: "Dragón", categorias: ["jugueteria"] },
    { id: "b", titulo: "Lámpara luna", categorias: ["luminaria", "jugueteria"] },
  ];
  it("busca sin importar tildes ni mayúsculas y filtra por categoría", () => {
    expect(filtrarProductos(lista, "dragon", "").map((p) => p.id)).toEqual(["a"]);
    expect(filtrarProductos(lista, "LAMPARA", "").map((p) => p.id)).toEqual(["b"]);
    expect(filtrarProductos(lista, "", "luminaria").map((p) => p.id)).toEqual(["b"]);
    expect(filtrarProductos(lista, "", "jugueteria").map((p) => p.id)).toEqual(["a", "b"]); // cualquiera de sus categorías
    expect(filtrarProductos(lista, "", "").length).toBe(2);
    expect(filtrarProductos(lista, "dragon", "luminaria")).toEqual([]);
  });
  it("arma la URL de pedidos", () => {
    expect(urlPedidos("", "")).toBe("/api/admin/pedidos");
    expect(urlPedidos("nuevo", " Ana López ")).toBe("/api/admin/pedidos?estado=nuevo&q=Ana%20L%C3%B3pez");
  });
});

describe("formatFecha", () => {
  it("lee las fechas de SQLite (UTC, sin zona) y las de ISO", () => {
    expect(formatFecha("2025-03-04 15:30:00", "UTC")).toBe("04/03/2025 15:30");
    expect(formatFecha("2025-03-04T15:30:00.000Z", "UTC")).toBe("04/03/2025 15:30");
    expect(formatFecha("2025-03-04 15:30:00", "America/Argentina/Buenos_Aires")).toBe("04/03/2025 12:30");
  });
  it("si no es una fecha devuelve el texto tal cual", () => {
    expect(formatFecha("ayer")).toBe("ayer");
  });
});

describe("entidades simples (categorías, colores, entregas, banners)", () => {
  const campos: CampoDef[] = [
    { clave: "id", etiqueta: "Identificador", tipo: "texto" },
    { clave: "nombre", etiqueta: "Nombre", tipo: "texto" },
    { clave: "orden", etiqueta: "Orden", tipo: "numero", entero: true },
    { clave: "activa", etiqueta: "Activa", tipo: "check" },
    { clave: "cotizador", etiqueta: "Cotizador", tipo: "select", anulable: true, opciones: [{ valor: "andreani", etiqueta: "Andreani" }] },
  ];
  const item = { id: "juguetes", nombre: "Juguetes", orden: 2, activa: true, cotizador: null, productos: 5 };
  it("pasa de objeto a formulario (texto) y vuelve igual, sin campos ajenos", () => {
    const f = entidadAForm(campos, item);
    expect(f).toEqual({ id: "juguetes", nombre: "Juguetes", orden: "2", activa: true, cotizador: "" });
    expect(formAEntidad(campos, f)).toEqual({ ok: true, valor: { id: "juguetes", nombre: "Juguetes", orden: 2, activa: true, cotizador: null } });
  });
  it("número inválido o no entero da un error con el nombre del campo", () => {
    const f = { ...entidadAForm(campos, item), orden: "1,5" };
    expect(formAEntidad(campos, f)).toEqual({ ok: false, errores: ["Orden: ingresá un número entero."] });
    expect(formAEntidad(campos, { ...f, orden: "x" })).toEqual({ ok: false, errores: ["Orden: ingresá un número entero."] });
  });
  it("select con valor va como texto", () => {
    const f = { ...entidadAForm(campos, item), cotizador: "andreani" };
    expect(formAEntidad(campos, f)).toMatchObject({ ok: true, valor: { cotizador: "andreani" } });
  });
});
