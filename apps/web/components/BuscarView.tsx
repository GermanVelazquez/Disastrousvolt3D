"use client";
import { useSearchParams } from "next/navigation";
import type { Categoria, Producto } from "@dv/schema";
import { conteoPorCategoria } from "@/lib/categorias";
import { buscar } from "@/lib/listing";
import { Listing } from "./Listing";

/** Búsqueda en el navegador sobre el catálogo (el sitio es estático). */
export function BuscarView({ productos, categorias }: { productos: Producto[]; categorias: Categoria[] }) {
  const q = (useSearchParams().get("q") ?? "").trim();
  const base = buscar(productos, categorias, q);
  const conteo = conteoPorCategoria(base);
  return (
    <Listing
      titulo={q ? `Resultados para “${q}”` : "Buscar"}
      crumb={q ? "Búsqueda" : "Buscar"}
      productos={base}
      categorias={categorias}
      conteoCategorias={conteo}
      vacio={q ? `No encontramos productos para “${q}”. Probá con otra palabra, o escribinos para un diseño a medida.` : "Escribí en el buscador lo que necesitás."}
    />
  );
}
