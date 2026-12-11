import type { Metadata, MetadataRoute } from "next";
import type { Catalog, Categoria, Producto } from "@dv/schema";
import { formatPrecio } from "./format";
import { LEGALES } from "./legales";
import { PARAM_VACIO } from "./tienda";

/** Origen público del sitio: ÚNICO lugar donde vive. Con dominio propio: `NEXT_PUBLIC_SITE_ORIGIN` en el build (o cambiar el default). */
export const DEFAULT_SITE_ORIGIN = "https://disastrousvolt3d.pages.dev";
export const SITE_ORIGIN: string = (process.env.NEXT_PUBLIC_SITE_ORIGIN || DEFAULT_SITE_ORIGIN).replace(/\/+$/, "");

export const LOGO_PATH = "/logo.png";
export const HOME_LINEA = "Impresiones 3D a pedido en Villa Mercedes, San Luis. Envíos a todo el país.";
const ENVIOS_FRASE = "Envíos a todo el país desde Villa Mercedes, San Luis.";

/** Rutas que los buscadores no deben rastrear (robots.txt). */
export const RUTAS_PRIVADAS = ["/admin", "/api", "/carrito", "/buscar"];

/** URL absoluta a partir de una ruta del sitio; las URLs `http(s)://` se dejan tal cual. */
export function absUrl(ruta: string, origin: string = SITE_ORIGIN): string {
  if (/^https?:\/\//i.test(ruta)) return ruta;
  return origin.replace(/\/+$/, "") + (ruta.startsWith("/") ? ruta : "/" + ruta);
}

/* ───────── sitemap / robots ───────── */

export function sitemapEntries(c: Pick<Catalog, "categorias" | "productos">, origin: string = SITE_ORIGIN): MetadataRoute.Sitemap {
  const rutas = [
    "/",
    ...c.categorias.map((x) => `/categoria/${x.id}`),
    ...c.productos.map((p) => `/producto/${p.id}`),
    "/envios",
    "/ofertas/menos-de-5000",
    ...LEGALES.map((l) => `/legales/${l.slug}`),
  ].filter((r) => !r.endsWith("/" + PARAM_VACIO));
  return [...new Set(rutas)].map((r) => ({ url: absUrl(r, origin) }));
}

export function robotsRules(origin: string = SITE_ORIGIN): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: RUTAS_PRIVADAS }, sitemap: absUrl("/sitemap.xml", origin) };
}

/* ───────── títulos y descripciones ───────── */

const NO_FEMENINAS = new Set(["porta", "mapa", "planeta", "sistema", "problema", "tema", "programa", "día", "dia", "sofá"]);

/** "impresa" / "impreso" / plurales según la primera palabra; `null` si no se puede saber el género. */
function participio(nombre: string): string | null {
  const w = nombre.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  if (NO_FEMENINAS.has(w)) return null;
  if (/(as)$/.test(w)) return "impresas";
  if (/(os)$/.test(w)) return "impresos";
  if (/(a|ía|ión|dad)$/.test(w)) return "impresa";
  if (/o$/.test(w)) return "impreso";
  return null;
}

function conImpresion(nombre: string): string {
  const n = nombre.trim();
  const p = participio(n);
  return p ? `${n} ${p} en 3D` : `${n} · impresión 3D`;
}

/** Formato único: las categorías cambian seguido y el nombre puede ser cualquier cosa ("Navidad", "Día del Niño"). */
export const categoriaTitulo = (nombre: string): string => `${nombre.trim()} · impresión 3D`;
export const productoTitulo = conImpresion;
export const homeTitulo = (nombreTienda: string): string => `Impresiones 3D en Villa Mercedes, San Luis · ${nombreTienda}`;

export const homeDescripcion = (): string =>
  "Impresión 3D a pedido en Villa Mercedes, San Luis: juguetería, luminaria, organizadores y más. Envíos a todo el país. Pedí por WhatsApp.";

export function categoriaDescripcion(cat: Pick<Categoria, "nombre" | "descripcion">): string {
  const d = cat.descripcion.trim();
  const fin = /[.!?]$/.test(d) ? d : d + ".";
  return `${d ? fin + " " : ""}${cat.nombre} con impresión 3D a pedido. ${ENVIOS_FRASE}`;
}

export function productoDescripcion(p: Pick<Producto, "titulo" | "descripcionCorta" | "precio">): string {
  const d = p.descripcionCorta.trim();
  const fin = /[.!?]$/.test(d) ? d : d + ".";
  return `${d ? fin + " " : ""}Producto de impresión 3D a pedido, ${formatPrecio(p.precio)}. ${ENVIOS_FRASE}`;
}

/* ───────── metadata ───────── */

export type PageMeta = {
  path: string;
  titulo: string;
  descripcion: string;
  nombreTienda: string;
  /** Foto del producto (ruta o URL); sin ella se usa el logo. */
  imagen?: string;
  origin?: string;
  /** Título completo (sin sumarle la plantilla del layout). */
  tituloAbsoluto?: boolean;
  verification?: string;
};

export function pageMetadata(m: PageMeta): Metadata {
  const origin = m.origin ?? SITE_ORIGIN;
  const url = absUrl(m.path, origin);
  const img = absUrl(m.imagen || LOGO_PATH, origin);
  const titulo = m.tituloAbsoluto ? m.titulo : `${m.titulo} · ${m.nombreTienda}`;
  const verification = verificationMeta(m.verification);
  return {
    title: m.tituloAbsoluto ? { absolute: m.titulo } : m.titulo,
    description: m.descripcion,
    alternates: { canonical: url },
    openGraph: { url, siteName: m.nombreTienda, locale: "es_AR", title: titulo, description: m.descripcion, images: [{ url: img }] },
    twitter: { card: "summary_large_image", title: titulo, description: m.descripcion, images: [img] },
    ...(verification ? { verification } : {}),
  };
}

/** Meta `google-site-verification`: solo si la variable de build tiene valor. */
export function verificationMeta(valor: string | undefined): { google: string } | undefined {
  const v = valor?.trim();
  return v ? { google: v } : undefined;
}

/* ───────── JSON-LD ───────── */

export function productoJsonLd(p: Producto, cat: Pick<Categoria, "nombre">, nombreTienda: string, origin: string = SITE_ORIGIN): object {
  const url = absUrl(`/producto/${p.id}`, origin);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.titulo,
    description: productoDescripcion(p),
    category: cat.nombre,
    ...(p.fotos.length > 0 ? { image: p.fotos.map((f) => absUrl(f, origin)) } : {}),
    url,
    brand: { "@type": "Brand", name: nombreTienda },
    offers: { "@type": "Offer", price: p.precio, priceCurrency: "ARS", availability: "https://schema.org/InStock", url },
  };
}

export function breadcrumbJsonLd(p: Pick<Producto, "id" | "titulo">, cat: Pick<Categoria, "id" | "nombre">, origin: string = SITE_ORIGIN): object {
  const items = [
    { name: "Inicio", item: absUrl("/", origin) },
    { name: cat.nombre, item: absUrl(`/categoria/${cat.id}`, origin) },
    { name: p.titulo, item: absUrl(`/producto/${p.id}`, origin) },
  ];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((x, i) => ({ "@type": "ListItem", position: i + 1, ...x })),
  };
}

/** Negocio local. Sin teléfono, WhatsApp, redes ni dirección por ahora (se agregan cuando haya datos de contacto). */
export function homeJsonLd(nombreTienda: string, origin: string = SITE_ORIGIN): object {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: nombreTienda,
    url: absUrl("/", origin),
    logo: absUrl(LOGO_PATH, origin),
    image: absUrl(LOGO_PATH, origin),
    description: "Impresión 3D a pedido en Villa Mercedes, San Luis. Envíos a todo el país.",
    areaServed: [
      { "@type": "City", name: "Villa Mercedes", containedInPlace: { "@type": "AdministrativeArea", name: "San Luis" } },
      { "@type": "Country", name: "Argentina" },
    ],
  };
}

/** JSON para `<script type="application/ld+json">`: `<` escapado para que ningún texto cierre el script. */
export const jsonLdScript = (data: object): string => JSON.stringify(data).replace(/</g, String.raw`\u003c`);
