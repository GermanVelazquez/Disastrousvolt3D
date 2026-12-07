import type { Metadata } from "next";
import { Suspense } from "react";
import { BuscarView } from "@/components/BuscarView";
import { categoriasOrdenadas, getCatalog, productosOrdenados } from "@/lib/catalog";

export const metadata: Metadata = { title: "Buscar" };

export default function BuscarPage() {
  const c = getCatalog();
  return (
    <Suspense fallback={<p className="text-texto-2">Buscando…</p>}>
      <BuscarView productos={productosOrdenados(c)} categorias={categoriasOrdenadas(c)} />
    </Suspense>
  );
}
