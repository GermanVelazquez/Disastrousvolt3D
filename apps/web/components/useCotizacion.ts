"use client";
import { useEffect, useState } from "react";
import type { CotizarRespuesta } from "@dv/schema";
import { cotizarEnvio } from "@/lib/envio";

export type EstadoCotizacion = { cargando: boolean; respuesta: CotizarRespuesta | null };

/**
 * Cotiza al cambiar el CP o el carrito (`clave`), con espera de `demoraMs` y cancelando lo que quedó viejo.
 * `pedido` null = no cotizar.
 */
export function useCotizacion(cpDestino: string | null, items: { productoId: string; cantidad: number }[], demoraMs = 500): EstadoCotizacion {
  const [estado, setEstado] = useState<EstadoCotizacion>({ cargando: false, respuesta: null });
  const clave = cpDestino ? JSON.stringify([cpDestino, items]) : null;

  useEffect(() => {
    if (!clave) {
      setEstado({ cargando: false, respuesta: null });
      return;
    }
    const [cp, its] = JSON.parse(clave) as [string, typeof items];
    const ctl = new AbortController();
    setEstado({ cargando: true, respuesta: null });
    const t = setTimeout(() => {
      void cotizarEnvio({ cpDestino: cp, items: its }, undefined, ctl.signal).then((respuesta) => {
        if (!ctl.signal.aborted) setEstado({ cargando: false, respuesta });
      });
    }, demoraMs);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [clave, demoraMs]);

  return estado;
}
