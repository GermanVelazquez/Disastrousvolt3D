import type { Metadata } from "next";
import { CarritoView } from "@/components/CarritoView";
import { pageMetadata } from "@/lib/seo";
import { categoriasOrdenadas, getCatalog } from "@/lib/catalog";

export function generateMetadata(): Metadata {
  return pageMetadata({ path: "/carrito", titulo: "Carrito", descripcion: "Tu pedido de impresión 3D a pedido.", nombreTienda: getCatalog().config.nombreTienda });
}

export default function CarritoPage() {
  const c = getCatalog();
  return <CarritoView productos={c.productos} categorias={categoriasOrdenadas(c)} entregas={[...c.entregas].sort((a, b) => a.orden - b.orden)} config={c.config} />;
}
