import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Listing } from "@/components/Listing";
import { categoriasOrdenadas, conteoPorCategoria, getCatalog, productosOrdenados } from "@/lib/catalog";
import { productosDeCategoria } from "@/lib/categorias";

type Params = { id: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return getCatalog().categorias.map((c) => ({ id: c.id }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { id } = await params;
  const cat = getCatalog().categorias.find((c) => c.id === id);
  return { title: cat?.nombre ?? "Categoría", description: cat?.descripcion };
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
