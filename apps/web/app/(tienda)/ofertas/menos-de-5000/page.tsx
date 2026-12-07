import type { Metadata } from "next";
import { Suspense } from "react";
import { Listing } from "@/components/Listing";
import { conteoPorCategoria } from "@/lib/categorias";
import { categoriasOrdenadas, getCatalog, productosOrdenados } from "@/lib/catalog";

export const metadata: Metadata = { title: "Productos por menos de $5.000" };

export default function OfertasPage() {
  const c = getCatalog();
  const base = productosOrdenados(c).filter((p) => p.precio < 5000);
  const conteo = conteoPorCategoria(base);
  return (
    <Suspense fallback={null}>
      <Listing titulo="Productos por menos de $5.000" crumb="Menos de $5.000" productos={base} categorias={categoriasOrdenadas(c)} conteoCategorias={conteo} />
    </Suspense>
  );
}
