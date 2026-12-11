import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Listing } from "@/components/Listing";
import { categoriasOrdenadas, conteoPorCategoria, getCatalog, productosOrdenados } from "@/lib/catalog";
import { productosDeCategoria } from "@/lib/categorias";
import { categoriaDescripcion, categoriaTitulo, pageMetadata } from "@/lib/seo";
import { paramsEstaticos } from "@/lib/tienda";

type Params = { id: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  // Sin categorías: un parámetro de relleno (Next exige uno con `output: "export"`); la página responde 404.
  return paramsEstaticos(getCatalog().categorias.map((c) => c.id));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { id } = await params;
  const cat = getCatalog().categorias.find((c) => c.id === id);
  const { nombreTienda } = getCatalog().config;
  if (!cat) return { title: "Categoría" };
  return pageMetadata({ path: `/categoria/${cat.id}`, titulo: categoriaTitulo(cat.nombre), descripcion: categoriaDescripcion(cat), nombreTienda });
}

export default async function CategoriaPage({ params }: { params: Promise<Params> }) {
  const { id } = await params;
  const c = getCatalog();
  const cat = c.categorias.find((x) => x.id === id);
  if (!cat) notFound();
  return (
    <Suspense fallback={null}>
      <Listing
        titulo={cat.nombre}
        crumb={cat.nombre}
        productos={productosDeCategoria(productosOrdenados(c), id)}
        categorias={categoriasOrdenadas(c)}
        conteoCategorias={conteoPorCategoria(c)}
        categoriaActiva={id}
      />
    </Suspense>
  );
}
