import { describe, expect, it } from "vitest";
import { CatalogSchema, type Catalog } from "@dv/schema";
import { CATALOGO_VACIO } from "./fixtures";
import {
  DEFAULT_SITE_ORIGIN, SITE_ORIGIN, absUrl, breadcrumbJsonLd, categoriaTitulo, homeJsonLd, jsonLdScript, pageMetadata,
  productoDescripcion, productoJsonLd, productoTitulo, robotsRules, sitemapEntries, verificationMeta, homeTitulo, HOME_LINEA,
} from "@/lib/seo";

const base = CATALOGO_VACIO;
const prod = (id: string, extra: Record<string, unknown> = {}) => ({
  id, titulo: "Lámpara Luna", categoria: "luminaria", categorias: ["luminaria"], descripcionCorta: "Luz cálida de ambiente", descripcion: "", precio: 12000,
  precioAnterior: null, fotos: ["/fotos/productos/luna.webp"], colores: [{ id: "c", nombre: "Blanco", hex: "#fff" }], material: "PLA", dimensiones: "", personalizable: false, orden: 1, destacado: false, ...extra,
});
const cat = (id: string, nombre: string) => ({ id, nombre, descripcion: "d", orden: 1, colorFondo: "#fff", colorAcento: "#000" });
const catalogo = (over: Record<string, unknown>): Catalog => ({ ...base, ...over }) as unknown as Catalog;
const c = catalogo({ categorias: [cat("luminaria", "Luminaria"), cat("juguetes", "Juguetes")], productos: [prod("lampara-luna"), prod("otro")] });

describe("S1 origen", () => {
  it("por defecto pages.dev y las URLs absolutas derivan de él", () => {
    expect(DEFAULT_SITE_ORIGIN).toBe("https://disastrousvolt3d.pages.dev");
    expect(SITE_ORIGIN).toBe(process.env.NEXT_PUBLIC_SITE_ORIGIN || DEFAULT_SITE_ORIGIN);
    expect(absUrl("/envios", "https://x.com")).toBe("https://x.com/envios");
    expect(absUrl("https://cdn.com/a.jpg", "https://x.com")).toBe("https://cdn.com/a.jpg");
    expect(absUrl("/", "https://x.com/")).toBe("https://x.com/");
  });
});

describe("S3 sitemap", () => {
  const urls = sitemapEntries(c, "https://o.com").map((e) => e.url);
  it("incluye home, categorías, productos, envíos, ofertas y legales", () => {
    for (const u of ["/", "/categoria/luminaria", "/categoria/juguetes", "/producto/lampara-luna", "/producto/otro", "/envios", "/ofertas/menos-de-5000",
      "/legales/como-comprar", "/legales/privacidad", "/legales/terminos", "/legales/arrepentimiento"]) expect(urls).toContain("https://o.com" + u);
    expect(new Set(urls).size).toBe(urls.length);
  });
  it("excluye buscar, carrito, admin, api y sin-datos", () => {
    expect(urls.some((u) => /\/(buscar|carrito|admin|api|sin-datos)/.test(u))).toBe(false);
    const vacio = sitemapEntries(CATALOGO_VACIO, "https://o.com").map((e) => e.url);
    expect(vacio.some((u) => u.includes("sin-datos"))).toBe(false);
  });
});

describe("S4 robots", () => {
  it("permite todo, bloquea rutas privadas y enlaza el sitemap", () => {
    const r = robotsRules("https://o.com");
    expect(r.rules).toEqual({ userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/carrito", "/buscar"] });
    expect(r.sitemap).toBe("https://o.com/sitemap.xml");
  });
});

describe("S6 títulos y descripciones", () => {
  it("home", () => expect(homeTitulo("disastrousvolt.3D")).toBe("Impresiones 3D en Villa Mercedes, San Luis · disastrousvolt.3D"));
  it("categoría: formato único '<Categoría> · impresión 3D' para cualquier nombre (L6)", () => {
    expect(categoriaTitulo("Luminaria")).toBe("Luminaria · impresión 3D");
    expect(categoriaTitulo("Navidad")).toBe("Navidad · impresión 3D");
    expect(categoriaTitulo("Jardinería")).toBe("Jardinería · impresión 3D");
    expect(categoriaTitulo("Accesorios")).toBe("Accesorios · impresión 3D");
    expect(categoriaTitulo("  Día de la Madre ")).toBe("Día de la Madre · impresión 3D");
  });
  it("producto", () => {
    expect(productoTitulo("Lámpara Luna")).toBe("Lámpara Luna impresa en 3D");
    expect(productoTitulo("Maceta Mini")).toBe("Maceta Mini impresa en 3D");
    expect(productoTitulo("Llavero Dragón")).toBe("Llavero Dragón impreso en 3D");
    expect(productoTitulo("Luna")).toBe("Luna impresa en 3D");
    expect(productoTitulo("Kit Pro")).toBe("Kit Pro · impresión 3D");
  });
  it("los títulos no repiten el nombre de la tienda", () => {
    expect(productoTitulo("Lámpara Luna").toLowerCase()).not.toContain("disastrousvolt");
    expect(categoriaTitulo("Luminaria").toLowerCase()).not.toContain("disastrousvolt");
    expect(productoTitulo("Lámpara Luna").toLowerCase()).not.toContain("disastrousvolt");
  });
  it("descripción de producto: a pedido, precio y envíos", () => {
    const d = productoDescripcion(c.productos[0]);
    expect(d).toContain("Luz cálida de ambiente");
    expect(d).toContain("impresión 3D a pedido");
    expect(d).toContain("$ 12.000");
    expect(d).toContain("Envíos a todo el país desde Villa Mercedes");
  });
});

describe("S5/S7 metadata de página", () => {
  const m = pageMetadata({ path: "/producto/lampara-luna", titulo: "Lámpara Luna impresa en 3D", descripcion: "desc", imagen: "/fotos/productos/luna.webp", nombreTienda: "disastrousvolt.3D", origin: "https://o.com", });
  it("canonical absoluto, título, OG y Twitter", () => {
    expect(m.title).toBe("Lámpara Luna impresa en 3D");
    expect(m.alternates?.canonical).toBe("https://o.com/producto/lampara-luna");
    const og = m.openGraph as Record<string, unknown>;
    expect(og.locale).toBe("es_AR");
    expect(og.url).toBe("https://o.com/producto/lampara-luna");
    expect(og.siteName).toBe("disastrousvolt.3D");
    expect(og.title).toBe("Lámpara Luna impresa en 3D · disastrousvolt.3D");
    expect(og.images).toEqual([{ url: "https://o.com/fotos/productos/luna.webp" }]);
    const tw = m.twitter as Record<string, unknown>;
    expect(tw.card).toBe("summary_large_image");
    expect(tw.images).toEqual(["https://o.com/fotos/productos/luna.webp"]);
  });
  it("sin imagen usa el logo", () => {
    const x = pageMetadata({ path: "/envios", titulo: "Envíos", descripcion: "d", nombreTienda: "T", origin: "https://o.com" });
    expect((x.openGraph as { images: unknown }).images).toEqual([{ url: "https://o.com/logo.png" }]);
  });
  it("foto http absoluta se conserva", () => {
    const x = pageMetadata({ path: "/", titulo: "t", descripcion: "d", imagen: "https://cdn.com/a.jpg", nombreTienda: "T", origin: "https://o.com" });
    expect((x.openGraph as { images: { url: string }[] }).images[0].url).toBe("https://cdn.com/a.jpg");
  });
  it("home con título absoluto", () => {
    const x = pageMetadata({ path: "/", titulo: "Home", descripcion: "d", nombreTienda: "T", origin: "https://o.com", tituloAbsoluto: true });
    expect(x.title).toEqual({ absolute: "Home" });
  });
});

describe("S8 JSON-LD", () => {
  const p = c.productos[0];
  const j = productoJsonLd(p, c.categorias[0], "disastrousvolt.3D", "https://o.com") as Record<string, any>;
  it("Product con Offer en ARS", () => {
    expect(j["@type"]).toBe("Product");
    expect(j.name).toBe("Lámpara Luna");
    expect(j.image).toEqual(["https://o.com/fotos/productos/luna.webp"]);
    expect(j.offers).toMatchObject({ "@type": "Offer", price: 12000, priceCurrency: "ARS", availability: "https://schema.org/InStock", url: "https://o.com/producto/lampara-luna" });
  });
  it("sin fotos no emite image vacío", () => {
    const x = productoJsonLd({ ...p, fotos: [] }, c.categorias[0], "T", "https://o.com");
    expect(x).not.toHaveProperty("image");
  });
  it("BreadcrumbList Inicio › Categoría › Producto", () => {
    const b = breadcrumbJsonLd(p, c.categorias[0], "https://o.com") as Record<string, any>;
    expect(b["@type"]).toBe("BreadcrumbList");
    expect(b.itemListElement.map((i: any) => [i.position, i.name, i.item])).toEqual([
      [1, "Inicio", "https://o.com/"], [2, "Luminaria", "https://o.com/categoria/luminaria"], [3, "Lámpara Luna", "https://o.com/producto/lampara-luna"],
    ]);
  });
  it("home: negocio con área de servicio y SIN contacto", () => {
    const h = homeJsonLd("disastrousvolt.3D", "https://o.com") as Record<string, any>;
    expect(h.name).toBe("disastrousvolt.3D");
    expect(h.url).toBe("https://o.com/");
    expect(h.logo).toBe("https://o.com/logo.png");
    const area = JSON.stringify(h.areaServed);
    expect(area).toContain("Villa Mercedes");
    expect(area).toContain("San Luis");
    expect(area).toContain("Argentina");
    for (const k of ["telephone", "sameAs", "address", "email"]) expect(h).not.toHaveProperty(k);
    const s = JSON.stringify([h, j]);
    for (const k of ["telephone", "sameAs", "address", "whatsapp", "instagram"]) expect(s.toLowerCase()).not.toContain(k.toLowerCase());
  });
  it("escapa < para evitar inyección en <script>", () => {
    const s = jsonLdScript({ name: "</script><script>alert(1)</script>" });
    expect(s).not.toContain("<");
    expect(JSON.parse(s).name).toBe("</script><script>alert(1)</script>");
  });
});

describe("S9/S11", () => {
  it("línea visible de la home", () => expect(HOME_LINEA).toBe("Impresiones 3D a pedido en Villa Mercedes, San Luis. Envíos a todo el país."));
  it("verificación solo si hay env", () => {
    expect(verificationMeta("abc123")).toEqual({ google: "abc123" });
    expect(verificationMeta(undefined)).toBeUndefined();
    expect(verificationMeta("")).toBeUndefined();
    expect(verificationMeta("  ")).toBeUndefined();
  });
});
void CatalogSchema;
