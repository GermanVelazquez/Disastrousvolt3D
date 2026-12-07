"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ESTADOS_PEDIDO, ETIQUETA_ESTADO, type EstadoPedido, type PedidoAdmin } from "@dv/schema";
import { api, comoPanel } from "@/lib/admin-api";
import { formatFecha, type ErrorPanel } from "@/lib/admin-helpers";
import { resumenEnvio } from "@/lib/envio";
import { formatPrecio } from "@/lib/format";
import { botonPrimario, botonSecundario, Campo, CajaError, campoCls, Cargando, Chip, tarjeta, Titulo } from "./ui";

/** La API no tiene "un pedido": se lo busca en la lista (primero por número, y si no, en los últimos 200). */
async function buscarPedido(numero: number): Promise<PedidoAdmin | null> {
  for (const ruta of [`/api/admin/pedidos?q=${numero}`, "/api/admin/pedidos"]) {
    const lista = await api<PedidoAdmin[]>("GET", ruta);
    const p = lista.find((x) => x.numero === numero);
    if (p) return p;
  }
  return null;
}

export function PedidoDetalle() {
  const numero = Number(useSearchParams().get("numero"));
  const [pedido, setPedido] = useState<PedidoAdmin | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<ErrorPanel | null>(null);

  useEffect(() => {
    if (!Number.isInteger(numero) || numero <= 0) {
      setCargando(false);
      return;
    }
    let vivo = true;
    setCargando(true);
    buscarPedido(numero).then(
      (p) => vivo && (setPedido(p), setCargando(false)),
      (e) => vivo && (setError(comoPanel(e)), setCargando(false)),
    );
    return () => {
      vivo = false;
    };
  }, [numero]);

  return (
    <div>
      <p className="mt-0"><Link href="/admin/pedidos" className="inline-flex min-h-toque items-center font-bold text-link">← Volver a pedidos</Link></p>
      {cargando ? <Cargando texto="Cargando pedido…" /> : null}
      {error ? <CajaError error={error} /> : null}
      {!cargando && !error && !pedido ? <p role="alert" className="text-texto-2">No encontramos ese pedido.</p> : null}
      {pedido ? <Detalle key={pedido.numero} pedido={pedido} onCambio={setPedido} /> : null}
    </div>
  );
}

function Detalle({ pedido, onCambio }: { pedido: PedidoAdmin; onCambio: (p: PedidoAdmin) => void }) {
  const [estado, setEstado] = useState<EstadoPedido>(pedido.estado);
  const [nota, setNota] = useState(pedido.notaInterna);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<ErrorPanel | null>(null);
  const [ok, setOk] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    setOk(false);
    try {
      const nuevo = await api<PedidoAdmin>("PATCH", `/api/admin/pedidos/${pedido.numero}`, { estado, notaInterna: nota });
      onCambio(nuevo);
      setOk(true);
    } catch (e) {
      setError(comoPanel(e));
    } finally {
      setGuardando(false);
    }
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(`Pedido #${pedido.numero}`);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <Titulo acciones={<Chip tipo={pedido.estado}>{ETIQUETA_ESTADO[pedido.estado]}</Chip>}>Pedido #{pedido.numero}</Titulo>
      <section className={tarjeta + " grid gap-x-8 gap-y-2 text-[15px] sm:grid-cols-2"} aria-label="Datos del pedido">
        <p className="m-0"><b>Fecha:</b> {formatFecha(pedido.creado)}</p>
        <p className="m-0"><b>Nombre:</b> {pedido.nombre}</p>
        <p className="m-0"><b>Entrega:</b> {pedido.entrega}</p>
        {pedido.localidad || pedido.cp ? <p className="m-0"><b>Localidad:</b> {pedido.localidad} {pedido.cp ? `(CP ${pedido.cp})` : ""}</p> : null}
        <p className="m-0 sm:col-span-2"><b>Envío:</b> {pedido.envio ? resumenEnvio(pedido.envio) : "A confirmar por WhatsApp"}</p>
      </section>

      <section className={tarjeta} aria-labelledby="items">
        <h2 id="items" className="m-0 mb-3 font-titulo text-xl font-extrabold">Productos</h2>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {pedido.items.map((i, n) => (
            <li key={n} className="flex flex-wrap justify-between gap-2 border-b border-borde-suave pb-2 last:border-0">
              <span>
                <b>{i.cantidad} × {i.titulo}</b>
                <span className="block text-[13px] text-texto-2">{i.color}{i.texto ? ` · texto: “${i.texto}”` : ""} · {formatPrecio(i.precioUnitario)} c/u</span>
              </span>
              <b>{formatPrecio(i.subtotal)}</b>
            </li>
          ))}
        </ul>
        <p className="m-0 mt-3 flex justify-between font-titulo text-lg font-extrabold"><span>Total</span><span>{formatPrecio(pedido.total)}</span></p>
      </section>

      {pedido.consultas.length > 0 || pedido.consulta ? (
        <section className={tarjeta} aria-labelledby="consultas">
          <h2 id="consultas" className="m-0 mb-2 font-titulo text-xl font-extrabold">Consultas del cliente</h2>
          <ul className="m-0 pl-5">
            {pedido.consultas.map((c) => <li key={c}>{c}</li>)}
            {pedido.consulta ? <li>{pedido.consulta}</li> : null}
          </ul>
        </section>
      ) : null}

      <form onSubmit={(e) => { e.preventDefault(); void guardar(); }} className={tarjeta + " flex flex-col gap-4"} aria-label="Gestión del pedido">
        <h2 className="m-0 font-titulo text-xl font-extrabold">Gestión</h2>
        <Campo etiqueta="Estado">
          <select value={estado} onChange={(e) => setEstado(e.target.value as EstadoPedido)} className={campoCls + " sm:max-w-xs"}>
            {ESTADOS_PEDIDO.map((s) => <option key={s} value={s}>{ETIQUETA_ESTADO[s]}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Nota interna" ayuda="Solo la ves vos; el cliente no.">
          <textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={3} maxLength={2000} className={campoCls + " py-2"} />
        </Campo>
        <CajaError error={error} />
        {ok ? <p role="status" className="m-0 rounded-[10px] bg-exito-fondo p-3 text-sm text-exito-texto">Guardado.</p> : null}
        <div><button type="submit" disabled={guardando} className={botonPrimario}>{guardando ? "Guardando…" : "Guardar cambios"}</button></div>
      </form>

      <section className={tarjeta + " flex flex-wrap items-center gap-3 text-sm text-texto-2"} aria-label="Contacto">
        <p className="m-0 flex-1">El teléfono del cliente no se guarda: el cliente te escribe por WhatsApp con este mensaje que empieza con <b>Pedido #{pedido.numero}</b>. Buscá ese número en tus chats.</p>
        <button type="button" onClick={() => void copiar()} className={botonSecundario}>{copiado ? "Copiado" : `Copiar “Pedido #${pedido.numero}”`}</button>
      </section>
    </div>
  );
}
