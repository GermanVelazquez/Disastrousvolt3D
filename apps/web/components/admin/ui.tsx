"use client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { ErrorPanel } from "@/lib/admin-helpers";
import { api, comoPanel } from "@/lib/admin-api";

export const campoCls = "min-h-toque w-full rounded-[10px] border border-borde-campo bg-crema-suave px-3 text-[15px] font-normal text-texto";
export const botonPrimario = "inline-flex min-h-toque items-center justify-center gap-2 rounded-pill border-0 bg-dorado px-5 text-[15px] font-extrabold text-texto hover:bg-dorado-hover disabled:cursor-not-allowed disabled:opacity-60";
export const botonSecundario = "inline-flex min-h-toque items-center justify-center gap-2 rounded-pill border border-borde-campo bg-superficie px-4 text-[15px] font-bold text-texto hover:bg-crema-suave disabled:cursor-not-allowed disabled:opacity-60";
export const botonPeligro = "inline-flex min-h-toque items-center justify-center gap-2 rounded-pill border border-error bg-superficie px-4 text-[15px] font-bold text-error hover:bg-[#FBEAE8] disabled:cursor-not-allowed disabled:opacity-60";
export const tarjeta = "rounded-2xl border border-borde bg-superficie p-5";

/** Carga un GET de la API del panel con estados de carga y error. `ruta = null` no hace nada. */
export function useCarga<T>(ruta: string | null) {
  const [estado, setEstado] = useState<{ cargando: boolean; datos: T | null; error: ErrorPanel | null }>({ cargando: ruta !== null, datos: null, error: null });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (ruta === null) return;
    let vivo = true;
    setEstado((s) => ({ ...s, cargando: true, error: null }));
    api<T>("GET", ruta).then(
      (datos) => vivo && setEstado({ cargando: false, datos, error: null }),
      (e) => vivo && setEstado({ cargando: false, datos: null, error: comoPanel(e) }),
    );
    return () => {
      vivo = false;
    };
  }, [ruta, n]);
  const recargar = useCallback(() => setN((x) => x + 1), []);
  const poner = useCallback((f: (d: T) => T) => setEstado((s) => (s.datos === null ? s : { ...s, datos: f(s.datos) })), []);
  return { ...estado, recargar, poner };
}

export function Titulo({ children, acciones }: { children: ReactNode; acciones?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="m-0 font-titulo text-[28px] font-extrabold">{children}</h1>
      {acciones ? <div className="flex flex-wrap items-center gap-2">{acciones}</div> : null}
    </div>
  );
}

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return <p role="status" className="py-10 text-center text-texto-2">{texto}</p>;
}

export function Vacio({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-borde-punteado bg-superficie p-8 text-center text-texto-2">{children}</p>;
}

/** Error de la API: mensaje + `detalles` (cada uno en su línea). */
export function CajaError({ error, errores, onReintentar }: { error?: ErrorPanel | null; errores?: string[]; onReintentar?: () => void }) {
  const lista = [...(error?.detalles ?? []), ...(errores ?? [])];
  if (!error && lista.length === 0) return null;
  return (
    <div role="alert" className="rounded-[10px] bg-[#FBEAE8] p-3 text-sm text-error">
      {error ? <b className="block">{error.tipo === "conflicto" ? "No se puede: " : ""}{error.mensaje}</b> : <b className="block">Revisá estos datos:</b>}
      {lista.length > 0 ? <ul className="m-0 mt-1 pl-5">{lista.map((d) => <li key={d}>{d}</li>)}</ul> : null}
      {onReintentar ? (
        <button type="button" onClick={onReintentar} className={botonSecundario + " mt-2"}>Reintentar</button>
      ) : null}
    </div>
  );
}

export function Campo({ etiqueta, ayuda, children, className = "" }: { etiqueta: string; ayuda?: string; children: ReactNode; className?: string }) {
  return (
    <label className={"flex flex-col gap-1.5 text-sm font-extrabold " + className}>
      {etiqueta}
      {children}
      {ayuda ? <span className="text-[13px] font-normal text-texto-2">{ayuda}</span> : null}
    </label>
  );
}

export function Interruptor({ etiqueta, ayuda, valor, onCambio }: { etiqueta: string; ayuda?: string; valor: boolean; onCambio: (v: boolean) => void }) {
  return (
    <label className="flex min-h-toque cursor-pointer items-center gap-3 text-sm font-bold">
      <input type="checkbox" checked={valor} onChange={(e) => onCambio(e.target.checked)} className="h-6 w-6 flex-none accent-dorado-oscuro" />
      <span>
        {etiqueta}
        {ayuda ? <span className="block text-[13px] font-normal text-texto-2">{ayuda}</span> : null}
      </span>
    </label>
  );
}

const CHIPS: Record<string, string> = {
  activo: "bg-exito-fondo text-exito-texto",
  pausado: "bg-borde text-texto-2",
  nuevo: "bg-dorado-claro text-texto",
  pagado: "bg-exito-fondo text-exito-texto",
  "en-impresion": "bg-crema-suave-sel text-link",
  enviado: "bg-exito-agregado text-exito-texto",
  entregado: "bg-exito-fondo text-exito-texto",
  cancelado: "bg-[#FBEAE8] text-error",
};
export function Chip({ tipo, children }: { tipo: string; children: ReactNode }) {
  return <span className={"inline-flex items-center rounded-pill px-3 py-1 text-[13px] font-extrabold " + (CHIPS[tipo] ?? "bg-borde text-texto")}>{children}</span>;
}
