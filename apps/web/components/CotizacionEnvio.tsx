"use client";
import type { OpcionEnvio } from "@dv/schema";
import { formatPrecio } from "@/lib/format";
import { textoCotizacion } from "@/lib/envio";
import type { EstadoCotizacion } from "./useCotizacion";

type Props = {
  estado: EstadoCotizacion;
  cp: string;
  tipo: OpcionEnvio["tipo"] | null;
  onTipo: (t: OpcionEnvio["tipo"]) => void;
};

/** Resultado de la cotización: texto accesible y, si hay dos opciones, tarjetas para elegir. */
export function CotizacionEnvio({ estado, cp, tipo, onTipo }: Props) {
  const { cargando, respuesta } = estado;
  const ok = respuesta?.estado === "ok" ? respuesta : null;
  const elegida = ok ? (ok.opciones.find((o) => o.tipo === tipo) ?? ok.opciones[0]) : null;
  const tono = respuesta?.estado === "sin-cobertura" ? "text-error" : "text-texto-2";

  return (
    <div className="flex flex-col gap-3">
      <p aria-live="polite" aria-busy={cargando} className={"m-0 text-sm font-bold " + (cargando ? "text-texto-2" : tono)}>
        {cargando ? "Calculando el envío con Andreani…" : respuesta ? textoCotizacion(respuesta, cp, elegida) : ""}
      </p>
      {ok && ok.opciones.length > 1 ? (
        <div role="radiogroup" aria-label="Cómo querés recibirlo con Andreani" className="grid gap-3 sm:grid-cols-2">
          {ok.opciones.map((o) => {
            const sel = o.tipo === elegida?.tipo;
            return (
              <button
                key={o.tipo}
                type="button"
                role="radio"
                aria-checked={sel}
                onClick={() => onTipo(o.tipo)}
                className={"flex min-h-[44px] flex-col gap-1 rounded-2xl border-2 p-3 text-left text-texto " + (sel ? "border-texto bg-crema-suave-sel" : "border-borde bg-superficie")}
              >
                <span className="font-extrabold">{o.tipo === "domicilio" ? "A domicilio" : "A sucursal"}</span>
                <span className="text-[13px] text-texto-2">
                  {o.tipo === "sucursal" && o.sucursal ? `${o.sucursal.nombre}, ${o.sucursal.direccion}` : o.plazo ?? "Te lo llevan a tu casa"}
                </span>
                <span className="text-sm font-extrabold text-link">{formatPrecio(o.precio)}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
