"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { MATERIALES, type Categoria, type Material, type Producto } from "@dv/schema";
import { aplicar, escribirFiltros, FILTROS_VACIOS, hayFiltros, leerFiltros, ORDENES, type Filtros, type Orden } from "@/lib/listing";
import { ProductCard } from "./ProductCard";

type Props = {
  titulo: string;
  /** Último tramo de las migas de pan. */
  crumb: string;
  /** Conjunto base (categoría, búsqueda u ofertas) sobre el que se aplican los filtros. */
  productos: Producto[];
  categorias: Categoria[];
  conteoCategorias: Record<string, number>;
  categoriaActiva?: string;
  vacio?: string;
};

const lbl = "m-0 mb-2.5 text-[13px] font-extrabold uppercase tracking-[.06em] text-texto";
const campo = "h-11 w-0 flex-1 rounded-[10px] border border-borde-campo bg-superficie px-2.5 text-sm text-texto";

function CampoPrecio({ etiqueta, placeholder, valor, onCommit }: { etiqueta: string; placeholder: string; valor: number | null; onCommit: (v: number | null) => void }) {
  const [txt, setTxt] = useState(valor === null ? "" : String(valor));
  useEffect(() => setTxt(valor === null ? "" : String(valor)), [valor]);
  const commit = () => {
    const n = Number(txt.replace(/\D/g, ""));
    onCommit(txt.trim() === "" || !Number.isFinite(n) ? null : n);
  };
  return (
    <input
      aria-label={etiqueta}
      placeholder={placeholder}
      inputMode="numeric"
      value={txt}
      onChange={(e) => setTxt(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
      className={campo}
    />
  );
}

export function Listing({ titulo, crumb, productos, categorias, conteoCategorias, categoriaActiva, vacio }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const f = leerFiltros(new URLSearchParams(sp.toString()));
  const [abierto, setAbierto] = useState(false);

  const actualizar = (nuevo: Filtros) => {
    const qs = new URLSearchParams(escribirFiltros(nuevo));
    const q = sp.get("q");
    if (q) qs.set("q", q);
    const s = qs.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };
  const limpiar = () => {
    const q = sp.get("q");
    router.replace(q ? `${pathname}?q=${encodeURIComponent(q)}` : pathname, { scroll: false });
  };

  const resultados = aplicar(productos, f);
  const colores = new Map<string, { nombre: string; hex: string }>();
  productos.forEach((p) => p.colores.forEach((c) => colores.has(c.id) || colores.set(c.id, { nombre: c.nombre, hex: c.hex })));
  const cuentaMat = (m: Material) => productos.filter((p) => p.material === m).length;
  const toggleMat = (m: Material) =>
    actualizar({ ...f, materiales: f.materiales.includes(m) ? f.materiales.filter((x) => x !== m) : [...f.materiales, m] });

  const interruptores: { etiqueta: string; on: boolean; cambiar: () => void }[] = [
    { etiqueta: "Retiro inmediato", on: f.retiro, cambiar: () => actualizar({ ...f, retiro: !f.retiro }) },
    { etiqueta: "Personalizable", on: f.pers, cambiar: () => actualizar({ ...f, pers: !f.pers }) },
  ];

  return (
    <div className="flex flex-col gap-7 md:flex-row md:items-start">
      <aside className="flex flex-col gap-4 md:w-[250px] md:flex-none md:gap-6">
        <div>
          <h1 className="m-0 font-titulo text-2xl font-extrabold leading-[1.2]">{titulo}</h1>
          <p className="m-0 mt-1 text-sm text-texto-2"><strong className="text-texto">{resultados.length}</strong> {resultados.length === 1 ? "resultado" : "resultados"}</p>
        </div>
        <button
          type="button"
          aria-expanded={abierto}
          aria-controls="filtros"
          onClick={() => setAbierto(!abierto)}
          className="flex h-11 items-center justify-center gap-2 rounded-pill border border-dorado bg-superficie text-sm font-bold text-texto md:hidden"
        >
          <SlidersHorizontal size={18} aria-hidden="true" /> {abierto ? "Ocultar filtros" : "Filtros"}
        </button>
        <div id="filtros" className={(abierto ? "flex" : "hidden md:flex") + " flex-col gap-6"}>
          <section aria-label="Categorías">
            <h2 className={lbl}>Categorías</h2>
            <div className="flex flex-col gap-0.5">
              {categorias.map((c) => {
                const activa = c.id === categoriaActiva;
                return (
                  <Link
                    key={c.id}
                    href={`/categoria/${c.id}`}
                    aria-current={activa ? "page" : undefined}
                    className={"flex min-h-toque items-center justify-between rounded-[10px] px-3 text-[15px] text-texto " + (activa ? "bg-crema-sel font-extrabold" : "font-normal")}
                  >
                    <span>{c.nombre}</span>
                    <span className="text-[13px] text-texto-2">{conteoCategorias[c.id] ?? 0}</span>
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="rounded-[14px] border border-borde bg-superficie px-3.5 py-1.5">
            {interruptores.map((t) => (
              <div key={t.etiqueta} className="flex min-h-toque items-center justify-between">
                <span className="text-sm">{t.etiqueta}</span>
                <button type="button" role="switch" aria-checked={t.on} aria-label={t.etiqueta} onClick={t.cambiar} className="flex h-11 w-12 items-center justify-end border-0 bg-transparent p-0">
                  <span className={"flex h-[26px] w-11 rounded-pill p-[3px] " + (t.on ? "justify-end bg-dorado-oscuro" : "justify-start bg-borde-campo")}>
                    <span className="h-5 w-5 rounded-full bg-white shadow" />
                  </span>
                </button>
              </div>
            ))}
          </section>

          <section>
            <h2 className={lbl}>Material</h2>
            {MATERIALES.map((m) => (
              <label key={m} className="flex min-h-toque cursor-pointer items-center gap-2.5 text-sm">
                <input type="checkbox" checked={f.materiales.includes(m)} onChange={() => toggleMat(m)} className="h-[18px] w-[18px] accent-dorado-oscuro" />
                {m} ({cuentaMat(m)})
              </label>
            ))}
          </section>

          <section>
            <h2 className={lbl}>Precio</h2>
            <div className="flex items-center gap-2">
              <CampoPrecio etiqueta="Precio mínimo" placeholder="Mín" valor={f.min} onCommit={(min) => actualizar({ ...f, min })} />
              <span>–</span>
              <CampoPrecio etiqueta="Precio máximo" placeholder="Máx" valor={f.max} onCommit={(max) => actualizar({ ...f, max })} />
            </div>
          </section>

          <section>
            <h2 className={lbl}>Color</h2>
            <div className="flex flex-wrap">
              {[...colores].map(([id, c]) => {
                const sel = f.color === id;
                return (
                  <button key={id} type="button" aria-label={c.nombre} aria-pressed={sel} title={c.nombre} onClick={() => actualizar({ ...f, color: sel ? null : id })} className="flex h-11 w-11 items-center justify-center border-0 bg-transparent p-0">
                    <span className={"h-8 w-8 rounded-full border-2 border-white " + (sel ? "shadow-[0_0_0_2px_#2A2419]" : "shadow-[0_0_0_0_#2A2419]")} style={{ background: c.hex }} />
                  </button>
                );
              })}
            </div>
          </section>

          {hayFiltros(f) && (
            <button type="button" onClick={limpiar} className="h-11 rounded-pill border-[1.5px] border-dorado bg-superficie text-sm font-bold text-texto">Limpiar filtros</button>
          )}
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Migas de pan" className="flex items-center gap-2 text-sm text-texto-2">
            <Link href="/" className="flex min-h-toque items-center font-bold text-link">Inicio</Link>
            <span aria-hidden="true">›</span>
            <span>{crumb}</span>
          </nav>
          <label className="flex items-center gap-2 text-[13px] font-extrabold tracking-[.04em]">
            ORDENAR POR:
            <select
              value={f.orden}
              onChange={(e) => actualizar({ ...f, orden: e.target.value as Orden })}
              className="h-11 rounded-[10px] border border-borde-campo bg-superficie px-2.5 text-sm font-normal text-texto"
            >
              {ORDENES.map((o) => (
                <option key={o.valor} value={o.valor}>{o.etiqueta}</option>
              ))}
            </select>
          </label>
        </div>
        {resultados.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-borde-punteado bg-superficie p-10 text-center text-texto-2">
            {vacio ?? "No hay productos con estos filtros. Probá quitando alguno, o escribinos para un diseño a medida."}
          </div>
        ) : (
          <section className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))" }}>
            {resultados.map((p) => (
              <ProductCard key={p.id} producto={p} categoria={categorias.find((c) => c.id === p.categoria)!} />
            ))}
          </section>
        )}
      </div>
    </div>
  );
}

export { FILTROS_VACIOS };
