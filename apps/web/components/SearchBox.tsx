"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import type { Categoria, Producto } from "@dv/schema";
import { buscar } from "@/lib/listing";
import { formatPrecio } from "@/lib/format";
import { ProductImage } from "./ProductImage";

const MAX_SUGERENCIAS = 6;

type Props = { productos: Producto[]; categorias: Categoria[] };

/**
 * Buscador del encabezado. Muestra resultados mientras escribís (búsqueda en el navegador sobre el catálogo);
 * Enter lleva a /buscar con todos los resultados. Sin JavaScript sigue funcionando como formulario GET.
 */
export function SearchBox({ productos, categorias }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const qUrl = useSearchParams().get("q") ?? "";
  const [q, setQ] = useState(pathname === "/buscar" ? qUrl : "");
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(-1);
  const caja = useRef<HTMLFormElement>(null);
  const listaId = useId();

  // Al navegar: en /buscar el campo muestra lo buscado; en otras páginas se limpia.
  useEffect(() => {
    setQ(pathname === "/buscar" ? qUrl : "");
    setAbierto(false);
  }, [pathname, qUrl]);

  // Cerrar al hacer clic afuera.
  useEffect(() => {
    const fuera = (e: MouseEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, []);

  const resultados = useMemo(() => buscar(productos, categorias, q), [productos, categorias, q]);
  const sugerencias = resultados.slice(0, MAX_SUGERENCIAS);
  const hayTexto = q.trim().length > 0;
  const mostrar = abierto && hayTexto;
  // Opciones navegables: las sugerencias y, al final, "Ver todos los resultados".
  const total = sugerencias.length + 1;

  const irABuscar = () => {
    setAbierto(false);
    router.push(`/buscar?q=${encodeURIComponent(q.trim())}`);
  };
  const irAProducto = (p: Producto) => {
    setAbierto(false);
    router.push(`/producto/${p.id}`);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && hayTexto) {
      e.preventDefault();
      setAbierto(true);
      setActivo((i) => (i + 1) % total);
    } else if (e.key === "ArrowUp" && hayTexto) {
      e.preventDefault();
      setAbierto(true);
      setActivo((i) => (i <= 0 ? total - 1 : i - 1));
    } else if (e.key === "Escape") {
      setAbierto(false);
      setActivo(-1);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hayTexto) return;
    if (mostrar && activo >= 0 && activo < sugerencias.length) irAProducto(sugerencias[activo]);
    else irABuscar();
  };

  const opcionId = (i: number) => `${listaId}-op-${i}`;

  return (
    <form
      ref={caja}
      action="/buscar"
      method="get"
      role="search"
      onSubmit={onSubmit}
      className="relative flex h-[46px] min-w-[240px] flex-[1_1_360px] items-center rounded-pill border border-borde-campo bg-crema-suave pl-[18px] pr-2"
    >
      <Search size={18} className="flex-none text-texto-3" aria-hidden="true" />
      <input
        type="search"
        name="q"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setAbierto(true);
          setActivo(-1);
        }}
        onFocus={() => setAbierto(true)}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-expanded={mostrar}
        aria-controls={listaId}
        aria-autocomplete="list"
        aria-activedescendant={mostrar && activo >= 0 ? opcionId(activo) : undefined}
        aria-label="Buscar productos"
        placeholder="Buscar lámparas, macetas, juguetes…"
        autoComplete="off"
        className="h-11 min-w-0 flex-1 border-0 bg-transparent px-3 text-[15px] text-texto outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {hayTexto ? (
        <button
          type="button"
          aria-label="Borrar búsqueda"
          onClick={() => {
            setQ("");
            setActivo(-1);
          }}
          className="flex h-11 w-11 flex-none items-center justify-center rounded-pill bg-transparent text-texto-2 hover:text-texto"
        >
          <X size={18} aria-hidden="true" />
        </button>
      ) : null}

      {mostrar ? (
        <div
          id={listaId}
          role="listbox"
          aria-label="Resultados de la búsqueda"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-2xl border border-borde bg-superficie shadow-tarjeta"
        >
          {sugerencias.length === 0 ? (
            <p className="m-0 px-4 py-3 text-sm text-texto-2">No encontramos productos para “{q.trim()}”.</p>
          ) : (
            sugerencias.map((p, i) => {
              const cat = categorias.find((c) => c.id === p.categoria)!;
              return (
                <div
                  key={p.id}
                  id={opcionId(i)}
                  role="option"
                  aria-selected={activo === i}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => irAProducto(p)}
                  onMouseEnter={() => setActivo(i)}
                  className={"flex min-h-[56px] cursor-pointer items-center gap-3 px-3 py-2 " + (activo === i ? "bg-crema-suave-sel" : "")}
                >
                  <ProductImage producto={p} categoria={cat} className="h-11 w-11 flex-none rounded-lg" cubeSize={28} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[15px] font-bold text-texto">{p.titulo}</span>
                    <span className="text-[13px] text-texto-2">{cat.nombre}</span>
                  </span>
                  <span className="font-titulo text-[15px] font-extrabold">{formatPrecio(p.precio)}</span>
                </div>
              );
            })
          )}
          <div
            id={opcionId(sugerencias.length)}
            role="option"
            aria-selected={activo === sugerencias.length}
            onMouseDown={(e) => e.preventDefault()}
            onClick={irABuscar}
            onMouseEnter={() => setActivo(sugerencias.length)}
            className={
              "flex min-h-[44px] cursor-pointer items-center border-t border-borde-suave px-4 text-sm font-extrabold text-link " +
              (activo === sugerencias.length ? "bg-crema-suave-sel" : "")
            }
          >
            {resultados.length > 0 ? `Ver los ${resultados.length} resultados para “${q.trim()}” →` : `Buscar “${q.trim()}” →`}
          </div>
        </div>
      ) : null}
    </form>
  );
}

/** Versión sin JavaScript para el primer render (mientras carga `useSearchParams`). */
export function SearchBoxFallback() {
  return (
    <form action="/buscar" method="get" role="search" className="flex h-[46px] min-w-[240px] flex-[1_1_360px] items-center rounded-pill border border-borde-campo bg-crema-suave pl-[18px] pr-2">
      <Search size={18} className="flex-none text-texto-3" aria-hidden="true" />
      <input type="search" name="q" aria-label="Buscar productos" placeholder="Buscar lámparas, macetas, juguetes…" className="h-11 flex-1 border-0 bg-transparent px-3 text-[15px] text-texto outline-none" />
    </form>
  );
}
