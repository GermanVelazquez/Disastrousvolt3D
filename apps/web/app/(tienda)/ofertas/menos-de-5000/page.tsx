import type { Metadata } from "next";
import { Suspense } from "react";
import { Listing } from "@/components/Listing";
import { conteoPorCategoria } from "@/lib/categorias";
import { pageMetadata } from "@/lib/seo";
import { categoriasOrdenadas, getCatalog, productosOrdenados } from "@/lib/catalog";

export function generateMetadata(): Metadata {
  return pageMetadata({
    path: "/ofertas/menos-de-5000",
    titulo: "Productos de impresión 3D por menos de $5.000",
    descripcion: "Regalos y detalles impresos en 3D a pedido por menos de $5.000. Envíos a todo el país desde Villa Mercedes, San Luis.",
    nombreTienda: getCatalog().config.nombreTienda,
  });
}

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
