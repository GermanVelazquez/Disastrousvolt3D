"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { ZOOM_ESCALA, indiceAnterior, indiceSiguiente, limitarPan, origenZoom } from "@/lib/zoom";

export function FotoLightbox({
  fotos,
  indice,
  titulo,
  onCambiar,
  onCerrar,
}: {
  fotos: string[];
  indice: number;
  titulo: string;
  onCambiar: (i: number) => void;
  onCerrar: () => void;
}) {
  const [zoom, setZoom] = useState(false);
  const [origen, setOrigen] = useState({ x: 50, y: 50 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const marco = useRef<HTMLDivElement>(null);
  const cerrarRef = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; y: number; px: number; py: number; movido: boolean } | null>(null);
  const tipo = useRef<string>("mouse");
  const total = fotos.length;

  const reset = useCallback(() => {
    setZoom(false);
    setOrigen({ x: 50, y: 50 });
    setPan({ x: 0, y: 0 });
  }, []);

  const ir = useCallback((i: number) => { reset(); onCambiar(i); }, [reset, onCambiar]);

  useEffect(() => {
    const previo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cerrarRef.current?.focus();
    return () => { document.body.style.overflow = previo; };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar();
      else if (e.key === "ArrowRight" && total > 1) ir(indiceSiguiente(indice, total));
      else if (e.key === "ArrowLeft" && total > 1) ir(indiceAnterior(indice, total));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [indice, total, ir, onCerrar]);

  const onClickFoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (drag.current?.movido) { drag.current = null; return; }
    if (zoom) { reset(); return; }
    const r = marco.current?.getBoundingClientRect();
    if (r && tipo.current === "mouse") setOrigen(origenZoom(e.clientX, e.clientY, r));
    setPan({ x: 0, y: 0 });
    setZoom(true);
  };

  const onMove = (e: ReactPointerEvent) => {
    if (!zoom) return;
    const r = marco.current?.getBoundingClientRect();
    if (!r) return;
    if (e.pointerType === "mouse") {
      setOrigen(origenZoom(e.clientX, e.clientY, r));
    } else if (drag.current) {
      const d = drag.current;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) d.movido = true;
      setPan(limitarPan({ x: d.px + dx, y: d.py + dy }, r.width, r.height, ZOOM_ESCALA));
    }
  };

  const onDown = (e: ReactPointerEvent) => {
    tipo.current = e.pointerType;
    if (e.pointerType === "mouse") return;
    drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y, movido: false };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const onUp = () => {
    // Si hubo arrastre, el click siguiente se ignora (y limpia el estado).
    if (drag.current && !drag.current.movido) drag.current = null;
  };

  const transform = zoom
    ? `translate(${pan.x}px, ${pan.y}px) scale(${ZOOM_ESCALA})`
    : "none";

  const flecha = "absolute top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border-0 bg-white/15 text-white hover:bg-white/30";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90"
      onClick={onCerrar}
    >
      <button ref={cerrarRef} type="button" aria-label="Cerrar" onClick={(e) => { e.stopPropagation(); onCerrar(); }} className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full border-0 bg-white/15 text-white hover:bg-white/30">
        <X size={22} aria-hidden="true" />
      </button>
      {total > 1 && (
        <>
          <button type="button" aria-label="Foto anterior" onClick={(e) => { e.stopPropagation(); ir(indiceAnterior(indice, total)); }} className={flecha + " left-3"}>
            <ChevronLeft size={26} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Foto siguiente" onClick={(e) => { e.stopPropagation(); ir(indiceSiguiente(indice, total)); }} className={flecha + " right-3"}>
            <ChevronRight size={26} aria-hidden="true" />
          </button>
          <span className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-sm font-bold text-white" aria-live="polite">
            {indice + 1} / {total}
          </span>
        </>
      )}
      <div ref={marco} className="max-h-[90vh] max-w-[95vw] overflow-hidden" onClick={onClickFoto}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={fotos[indice]}
          alt={titulo}
          draggable={false}
          onPointerMove={onMove}
          onPointerDown={onDown}
          onPointerUp={onUp}
          className="block max-h-[90vh] max-w-[95vw] select-none bg-white object-contain"
          style={{
            transform,
            transformOrigin: `${origen.x}% ${origen.y}%`,
            cursor: zoom ? "zoom-out" : "zoom-in",
            touchAction: zoom ? "none" : "auto",
          }}
        />
      </div>
    </div>
  );
}
