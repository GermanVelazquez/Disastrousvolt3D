"use client";
import Link from "next/link";
import { useState } from "react";
import { Pause, Play, Plus } from "lucide-react";
import type { CategoriaAdmin, ProductoAdmin } from "@dv/schema";
import { api, comoPanel } from "@/lib/admin-api";
import { filtrarProductos, type ErrorPanel } from "@/lib/admin-helpers";
import { formatPrecio } from "@/lib/format";
import { botonPrimario, botonSecundario, CajaError, campoCls, Cargando, Chip, tarjeta, Titulo, useCarga, Vacio } from "./ui";

export function ProductosAdmin() {
  const productos = useCarga<ProductoAdmin[]>("/api/admin/productos");
  const categorias = useCarga<CategoriaAdmin[]>("/api/admin/categorias");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [errorFila, setErrorFila] = useState<ErrorPanel | null>(null);

  const nombreCat = (id: string) => categorias.datos?.find((c) => c.id === id)?.nombre ?? id;

  const alternar = async (p: ProductoAdmin) => {
    setOcupado(p.id);
    setErrorFila(null);
    try {
      const nuevo = await api<ProductoAdmin>("PATCH", `/api/admin/productos/${p.id}`, { activo: !p.activo });
      productos.poner((lista) => lista.map((x) => (x.id === p.id ? { ...x, activo: nuevo.activo } : x)));
    } catch (e) {
      setErrorFila(comoPanel(e));
    } finally {
      setOcupado(null);
    }
  };

  const lista = productos.datos ? filtrarProductos(productos.datos, q, cat) : [];

  return (
    <div>
      <Titulo acciones={<Link href="/admin/producto?nuevo=1" className={botonPrimario}><Plus size={20} aria-hidden="true" />Nuevo producto</Link>}>Productos</Titulo>
      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
        <label className="flex flex-col gap-1.5 text-sm font-extrabold">
          Buscar
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre del producto" className={campoCls} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-extrabold">
          Categoría
          <select value={cat} onChange={(e) => setCat(e.target.value)} className={campoCls}>
            <option value="">Todas</option>
            {categorias.datos?.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </label>
      </div>
      <CajaError error={errorFila} />
      {productos.cargando ? <Cargando texto="Cargando productos…" /> : null}
      {productos.error ? <CajaError error={productos.error} onReintentar={productos.recargar} /> : null}
      {productos.datos && lista.length === 0 ? (
        <Vacio>{productos.datos.length === 0 ? "Todavía no cargaste productos. Tocá “Nuevo producto” para empezar." : "No hay productos que coincidan con la búsqueda."}</Vacio>
      ) : null}
      {lista.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Lista de productos">
          {lista.map((p) => (
            <li key={p.id} className={tarjeta + " flex flex-wrap items-center gap-4 !p-3"}>
              <div className="h-16 w-16 flex-none overflow-hidden rounded-[10px] bg-crema-suave">
                {p.fotosUrl[0] ? <img src={p.fotosUrl[0]} alt="" className="h-full w-full object-cover" loading="lazy" /> : null}
              </div>
              <div className="flex min-w-[180px] flex-1 flex-col gap-0.5">
                <Link href={`/admin/producto?id=${encodeURIComponent(p.id)}`} className="flex font-extrabold text-link hover:underline max-md:min-h-[44px] max-md:items-center">{p.titulo}</Link>
                <span className="text-[13px] text-texto-2">{p.categorias.map(nombreCat).join(" · ")}</span>
              </div>
              <span className="font-titulo text-lg font-extrabold">{formatPrecio(p.precio)}</span>
              <Chip tipo={p.activo ? "activo" : "pausado"}>{p.activo ? "Activo" : "Pausado"}</Chip>
              <button
                type="button"
                onClick={() => void alternar(p)}
                disabled={ocupado === p.id}
                aria-label={`${p.activo ? "Pausar" : "Activar"} ${p.titulo}`}
                className={botonSecundario}
              >
                {p.activo ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
                {p.activo ? "Pausar" : "Activar"}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-4 text-[13px] text-texto-2">Los cambios se ven en la tienda después de tocar “Publicar cambios”.</p>
    </div>
  );
}
