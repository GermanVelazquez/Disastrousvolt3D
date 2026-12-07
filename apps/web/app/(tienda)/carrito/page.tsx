import type { Metadata } from "next";
import { CarritoView } from "@/components/CarritoView";
import { categoriasOrdenadas, getCatalog } from "@/lib/catalog";

export const metadata: Metadata = { title: "Carrito" };

export default function CarritoPage() {
  const c = getCatalog();
  return <CarritoView productos={c.productos} categorias={categoriasOrdenadas(c)} entregas={[...c.entregas].sort((a, b) => a.orden - b.orden)} config={c.config} />;
}
