import type { Metadata } from "next";
import Link from "next/link";
import { productosDeCategoria } from "@/lib/categorias";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/ProductCard";
import { ProductoDetalle } from "@/components/ProductoDetalle";
import { getCatalog, productosOrdenados } from "@/lib/catalog";
import { breadcrumbJsonLd, jsonLdScript, productoDescripcion, productoJsonLd, productoTitulo, pageMetadata } from "@/lib/seo";
import { paramsEstaticos } from "@/lib/tienda";

type Params = { id: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  // Sin productos: un parámetro de relleno (Next exige uno con `output: "export"`); la página responde 404.
  return paramsEstaticos(getCatalog().productos.map((p) => p.id));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { id } = await params;
  const p = getCatalog().productos.find((x) => x.id === id);
  if (!p) return { title: "Producto" };
  const { nombreTienda } = getCatalog().config;
  return pageMetadata({ path: `/producto/${p.id}`, titulo: productoTitulo(p.titulo), descripcion: productoDescripcion(p), imagen: p.fotos[0], nombreTienda });
}

export default async function ProductoPage({ params }: { params: Promise<Params> }) {
  const { id } = await params;
  const c = getCatalog();
  const p = c.productos.find((x) => x.id === id);
  const cat = p && c.categorias.find((x) => x.id === p.categoria);
  if (!p || !cat) notFound();
  const entregas = [...c.entregas].sort((a, b) => a.orden - b.orden);
  const mas = productosDeCategoria(productosOrdenados(c), p.categoria).filter((x) => x.id !== p.id).slice(0, 4);
  const fila = "flex justify-between gap-4 border-b border-borde-suave py-2.5 text-[15px]";
  return (
    <div className="flex flex-col gap-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(productoJsonLd(p, cat, c.config.nombreTienda)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbJsonLd(p, cat)) }} />
      <nav aria-label="Migas de pan" className="flex flex-wrap items-center gap-2 text-sm text-texto-2">
        <Link href="/" className="flex min-h-toque items-center font-bold text-link">Inicio</Link>
        <span aria-hidden="true">›</span>
        <Link href={`/categoria/${cat.id}`} className="flex min-h-toque items-center font-bold text-link">{cat.nombre}</Link>
        <span aria-hidden="true">›</span>
        <span>{p.titulo}</span>
      </nav>
      <ProductoDetalle producto={p} categoria={cat} config={c.config} entregas={entregas} />
      <section aria-labelledby="tec" className="rounded-2xl border border-borde bg-superficie p-6">
        <h2 id="tec" className="m-0 mb-2 font-titulo text-[22px] font-extrabold">Características técnicas</h2>
        <dl className="m-0">
          <div className={fila}><dt className="font-extrabold">Dimensiones</dt><dd className="m-0 text-right">{p.dimensiones || "A consultar"}</dd></div>
          <div className={fila}><dt className="font-extrabold">Material</dt><dd className="m-0 text-right">{p.material}</dd></div>
          <div className={fila}><dt className="font-extrabold">Colores</dt><dd className="m-0 text-right">{p.colores.map((x) => x.nombre).join(", ")}</dd></div>
          <div className={fila}><dt className="font-extrabold">Personalizable</dt><dd className="m-0 text-right">{p.personalizable ? "Sí" : "No"}</dd></div>
        </dl>
      </section>
      <section aria-labelledby="desc" className="rounded-2xl border border-borde bg-superficie p-6">
        <h2 id="desc" className="m-0 mb-2 font-titulo text-[22px] font-extrabold">Descripción del producto</h2>
        <p className="m-0 whitespace-pre-line leading-relaxed text-texto-2">{p.descripcion || p.descripcionCorta}</p>
      </section>
      {mas.length > 0 && (
        <section aria-labelledby="mas">
          <h2 id="mas" className="m-0 mb-4 font-titulo text-[22px] font-extrabold">Más de {cat.nombre}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {mas.map((x) => <ProductCard key={x.id} producto={x} categoria={c.categorias.find((y) => y.id === x.categoria) ?? cat} />)}
          </div>
        </section>
      )}
    </div>
  );
}
