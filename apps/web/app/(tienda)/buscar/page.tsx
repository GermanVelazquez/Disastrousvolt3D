import type { Metadata } from "next";
import { Suspense } from "react";
import { BuscarView } from "@/components/BuscarView";
import { pageMetadata } from "@/lib/seo";
import { categoriasOrdenadas, getCatalog, productosOrdenados } from "@/lib/catalog";

export function generateMetadata(): Metadata {
  return pageMetadata({ path: "/buscar", titulo: "Buscar", descripcion: "Buscá productos impresos en 3D.", nombreTienda: getCatalog().config.nombreTienda });
}

export default function BuscarPage() {
  const c = getCatalog();
  return (
    <Suspense fallback={<p className="text-texto-2">Buscando…</p>}>
      <BuscarView productos={productosOrdenados(c)} categorias={categoriasOrdenadas(c)} />
    </Suspense>
  );
}
