"use client";
import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { ShoppingCart, Truck } from "lucide-react";
import type { Categoria, Producto } from "@dv/schema";
import { Logo } from "./Logo";
import { SearchBox, SearchBoxFallback } from "./SearchBox";
import { useCart } from "./cart-context";

export function Header({ categorias, productos }: { categorias: Categoria[]; productos: Producto[] }) {
  const pathname = usePathname() ?? "/";
  const { cantidad } = useCart();
  return (
    <header className="bg-superficie">
      <div className="mx-auto flex max-w-contenido flex-wrap items-center gap-x-6 gap-y-3 px-6 py-3.5">
        <Logo />
        <Suspense fallback={<SearchBoxFallback />}>
          <SearchBox productos={productos} categorias={categorias} />
        </Suspense>
        <nav className="flex items-center gap-2" aria-label="Principal">
          <Link href="/envios" className="flex h-11 items-center gap-2 rounded-pill border border-dorado bg-superficie px-4 text-sm font-bold text-texto">
            <Truck size={20} className="text-dorado-oscuro" aria-hidden="true" />
            Envíos
          </Link>
          <Link href="/carrito" className="flex h-11 items-center gap-2 rounded-pill bg-texto px-4 text-sm font-bold text-white">
            <ShoppingCart size={20} className="text-dorado-claro" aria-hidden="true" />
            Carrito
            <span className="rounded-pill bg-dorado px-2 py-px text-[13px] text-texto" aria-label={`${cantidad} productos en el carrito`}>{cantidad}</span>
          </Link>
        </nav>
      </div>
      {categorias.length > 0 ? (
      <div className="border-b-[3px] border-dorado bg-texto">
        {/* Se desliza de costado si hay muchas categorías, sin scroll vertical ni barra visible. */}
        <nav aria-label="Categorías" className="mx-auto flex max-w-contenido gap-1 overflow-x-auto overflow-y-hidden px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {categorias.map((c) => {
            const activa = pathname === `/categoria/${c.id}` || pathname.startsWith(`/categoria/${c.id}/`);
            return (
              <Link
                key={c.id}
                href={`/categoria/${c.id}`}
                aria-current={activa ? "page" : undefined}
                className={
                  "-mb-[3px] flex min-h-toque flex-none items-center border-b-[3px] px-3 text-sm font-bold " +
                  (activa ? "border-dorado-claro text-dorado-claro" : "border-transparent text-white")
                }
              >
                {c.nombre}
              </Link>
            );
          })}
        </nav>
      </div>
      ) : (
        <div className="border-b-[3px] border-dorado" aria-hidden="true" />
      )}
    </header>
  );
}
