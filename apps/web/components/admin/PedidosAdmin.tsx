"use client";
import Link from "next/link";
import { useState } from "react";
import { ESTADOS_PEDIDO, ETIQUETA_ESTADO, type PedidoAdmin } from "@dv/schema";
import { formatFecha, urlPedidos } from "@/lib/admin-helpers";
import { formatPrecio } from "@/lib/format";
import { botonSecundario, CajaError, campoCls, Cargando, Chip, tarjeta, Titulo, useCarga, Vacio } from "./ui";

export function PedidosAdmin() {
  const [estado, setEstado] = useState("");
  const [q, setQ] = useState("");
  const [qAplicada, setQAplicada] = useState("");
  const pedidos = useCarga<PedidoAdmin[]>(urlPedidos(estado, qAplicada));

  return (
    <div>
      <Titulo>Pedidos</Titulo>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setQAplicada(q);
        }}
        className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px_auto] sm:items-end"
      >
        <label className="flex flex-col gap-1.5 text-sm font-extrabold">
          Buscar
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o número de pedido" className={campoCls} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-extrabold">
          Estado
          <select value={estado} onChange={(e) => setEstado(e.target.value)} className={campoCls}>
            <option value="">Todos</option>
            {ESTADOS_PEDIDO.map((s) => <option key={s} value={s}>{ETIQUETA_ESTADO[s]}</option>)}
          </select>
        </label>
        <button type="submit" className={botonSecundario}>Buscar</button>
      </form>
      {pedidos.cargando ? <Cargando texto="Cargando pedidos…" /> : null}
      {pedidos.error ? <CajaError error={pedidos.error} onReintentar={pedidos.recargar} /> : null}
      {pedidos.datos && pedidos.datos.length === 0 ? <Vacio>{estado || qAplicada ? "No hay pedidos con ese filtro." : "Todavía no llegaron pedidos."}</Vacio> : null}
      {pedidos.datos && pedidos.datos.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Lista de pedidos">
          {pedidos.datos.map((p) => (
            <li key={p.numero}>
              <Link href={`/admin/pedido?numero=${p.numero}`} className={tarjeta + " flex min-h-toque flex-wrap items-center gap-x-5 gap-y-1 !p-3 hover:border-borde-punteado"}>
                <b className="font-titulo text-lg text-link">#{p.numero}</b>
                <span className="text-[13px] text-texto-2">{formatFecha(p.creado)}</span>
                <span className="min-w-[120px] flex-1 font-extrabold">{p.nombre}</span>
                <span className="font-titulo font-extrabold">{formatPrecio(p.total)}</span>
                <Chip tipo={p.estado}>{ETIQUETA_ESTADO[p.estado]}</Chip>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
