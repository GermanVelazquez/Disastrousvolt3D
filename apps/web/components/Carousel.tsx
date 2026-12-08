"use client";
import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Slide } from "@/lib/banners";
import { posicionObjeto } from "@/lib/banner-encuadre";
import { CubePlaceholder } from "./CubePlaceholder";

export type { Slide };

export function Carousel({ slides }: { slides: Slide[] }) {
  const [i, setI] = useState(0);
  const n = slides.length;
  useEffect(() => {
    if (n < 2) return;
    const t = setTimeout(() => setI((x) => (x + 1) % n), 6000);
    return () => clearTimeout(t);
  }, [i, n]);
  if (n === 0) return null;
  const s = slides[Math.min(i, n - 1)];
  const flecha = "absolute top-1/2 z-10 -mt-[22px] flex h-11 w-11 items-center justify-center rounded-full border-0 bg-white/90 text-texto";
  const conFoto = s.imagen !== null;
  const color = conFoto ? "#FFFFFF" : s.colorTexto;
  const boton = s.boton && s.href ? (
    <Link href={s.href} className="relative z-[2] mt-1.5 flex h-[46px] items-center rounded-pill bg-dorado px-6 text-[15px] font-extrabold text-texto hover:bg-dorado-hover">{s.boton}</Link>
  ) : null;
  const textos = (
    <div className="flex flex-[1_1_55%] flex-col items-start gap-3.5 px-14 py-10 max-md:px-16 max-md:py-6">
      {s.etiqueta && <span className="rounded-pill bg-white px-3 py-1 text-[13px] font-bold text-texto">{s.etiqueta}</span>}
      {s.titulo && <h1 className="m-0 font-titulo text-[26px] font-extrabold leading-[1.1] md:text-[40px]" style={{ color }}>{s.titulo}</h1>}
      {s.texto && <p className="m-0 max-w-[460px] text-[15px] md:text-[17px]" style={{ color }}>{s.texto}</p>}
      {boton}
    </div>
  );
  return (
    <section
      aria-label="Promociones"
      aria-roledescription="carrusel"
      // Solo foto: el banner se achica en la proporción del carrusel (1192:320), así la foto encuadrada en el
      // panel se ve igual y sin recortes en cualquier ancho. Con texto o sin foto: alto fijo de 320 px.
      className={
        "relative flex items-center overflow-hidden rounded-[20px] " +
        (conFoto && !s.hayTexto ? "aspect-[1192/320] w-full" : "h-[320px]")
      }
      style={{ background: s.colorFondo }}
    >
      {conFoto ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={s.imagen}
            src={s.imagen!}
            alt={s.alt}
            // El celular muestra una franja de la foto: el foco elige cuál (desde md se centra).
            className="absolute inset-0 h-full w-full object-cover [object-position:var(--foco)] md:[object-position:50%_50%]"
            style={{ "--foco": posicionObjeto(s.focoMovil) } as CSSProperties}
          />
          {s.hayTexto && (
            <>
              <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/35 to-transparent max-md:from-black/60 max-md:via-black/45" />
              <div className="relative">{textos}</div>
            </>
          )}
        </>
      ) : (
        <>
          {textos}
          <div className="hidden flex-[1_1_45%] items-center justify-center md:flex">
            {s.foto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.foto} alt={s.alt} className="h-[240px] w-[240px] rounded-2xl object-cover" />
            ) : (
              <CubePlaceholder color={s.colorCubo} size={220} />
            )}
          </div>
        </>
      )}
      {s.enlazaTodo && s.href && <Link href={s.href} aria-label={s.alt} className="absolute inset-0 z-[1]" />}
      {n > 1 && (
        <>
          <button type="button" aria-label="Anterior" onClick={() => setI((i - 1 + n) % n)} className={flecha + " left-3.5"}><ChevronLeft size={24} aria-hidden="true" /></button>
          <button type="button" aria-label="Siguiente" onClick={() => setI((i + 1) % n)} className={flecha + " right-3.5"}><ChevronRight size={24} aria-hidden="true" /></button>
          <div className="absolute inset-x-0 bottom-1 z-10 flex justify-center">
            {slides.map((_, k) => (
              <button key={k} type="button" aria-label={`Ir a la promoción ${k + 1}`} aria-current={k === i} onClick={() => setI(k)} className="flex h-11 w-6 items-center justify-center border-0 bg-transparent p-0">
                <span className={"h-2.5 rounded-pill " + (k === i ? (conFoto ? "w-6 bg-white" : "w-6 bg-texto") : conFoto ? "w-2.5 bg-white/50" : "w-2.5 bg-texto/40")} />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
