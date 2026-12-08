"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Categoria, Producto } from "@dv/schema";
import { descuento, formatPrecio } from "@/lib/format";
import { useCart } from "./cart-context";
import { ProductImage } from "./ProductImage";

export function ProductCard({ producto: p, categoria }: { producto: Producto; categoria: Categoria }) {
  const { agregar, enviosPais } = useCart();
  const [cant, setCant] = useState(1);
  const [agregado, setAgregado] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const off = descuento(p);

  const onAgregar = () => {
    agregar({ productoId: p.id, colorId: p.colores[0].id, texto: "", cantidad: cant });
    setAgregado(true);
    setCant(1);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setAgregado(false), 1800);
  };

  return (
    <article className="flex h-[480px] flex-col gap-2 rounded-[14px] border border-borde bg-superficie p-3 transition hover:-translate-y-0.5 hover:shadow-tarjeta">
      <Link href={`/producto/${p.id}`} className="flex flex-col gap-1.5 text-texto">
        <ProductImage producto={p} categoria={categoria}>
          {off !== null && (
            <span className="absolute left-2 top-2 rounded-[5px] bg-oferta px-2 py-[3px] text-xs font-extrabold text-white">{off}% OFF</span>
          )}
          {p.personalizable && (
            <span className="absolute bottom-2 right-2 rounded-[5px] bg-texto px-2 py-[3px] text-[11px] font-extrabold text-dorado-claro">PERSONALIZABLE</span>
          )}
        </ProductImage>
        <span className="mt-0.5 text-[15px] font-extrabold leading-[1.3]">{p.titulo}</span>
        <span className="line-clamp-2 h-[35px] overflow-hidden text-[13px] leading-[1.35] text-texto-2">{p.descripcionCorta}</span>
        <div className="min-h-[19px]">
          {off !== null && p.precioAnterior && (
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] text-texto-3 line-through">{formatPrecio(p.precioAnterior)}</span>
              <span className="rounded bg-descuento px-[5px] py-px text-[11px] font-extrabold text-white">{off}% OFF</span>
            </div>
          )}
        </div>
        <span className="font-titulo text-[21px] font-extrabold">{formatPrecio(p.precio)}</span>
        <div className="flex flex-wrap gap-1.5">
          {p.retiroInmediato && <span className="rounded bg-exito-fondo px-1.5 py-0.5 text-xs font-bold text-exito-texto">¡Retiralo YA!</span>}
          {enviosPais && <span className="rounded bg-exito-fondo px-1.5 py-0.5 text-xs font-bold text-exito-texto">Envíos a todo el país</span>}
        </div>
      </Link>
      <div className="mt-auto flex items-center gap-2">
        <div className="flex flex-none items-center rounded-[10px] border border-borde-campo">
          <button type="button" aria-label="Restar" onClick={() => setCant((c) => Math.max(1, c - 1))} className="h-11 w-[34px] border-0 bg-transparent text-lg text-texto">−</button>
          <span className="min-w-5 text-center font-extrabold" aria-live="polite">{cant}</span>
          <button type="button" aria-label="Sumar" onClick={() => setCant((c) => c + 1)} className="h-11 w-[34px] border-0 bg-transparent text-lg text-texto">+</button>
        </div>
        <button
          type="button"
          onClick={onAgregar}
          className={"h-11 flex-1 rounded-[10px] border-0 text-sm font-extrabold text-texto " + (agregado ? "bg-exito-agregado" : "bg-dorado hover:bg-dorado-hover")}
        >
          {agregado ? "✓ Agregado" : "Agregar al carrito"}
        </button>
      </div>
    </article>
  );
}
