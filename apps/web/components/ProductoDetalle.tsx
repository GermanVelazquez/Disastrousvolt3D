"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { MapPin, Store } from "lucide-react";
import type { Categoria, Config, Entrega, Producto } from "@dv/schema";
import { descuento, formatPrecio } from "@/lib/format";
import { bloquesEntrega, hayWhatsApp } from "@/lib/tienda";
import { linkWhatsApp, mensajeProducto } from "@/lib/whatsapp";
import { useCart } from "./cart-context";
import { ProductImage } from "./ProductImage";
import { FotoLightbox } from "./FotoLightbox";

export function ProductoDetalle({ producto: p, categoria, config, entregas }: { producto: Producto; categoria: Categoria; config: Config; entregas: Entrega[] }) {
  const { agregar } = useCart();
  const [colorId, setColorId] = useState(p.colores[0].id);
  const [texto, setTexto] = useState("");
  const [cant, setCant] = useState(1);
  const [foto, setFoto] = useState(0);
  const [ampliada, setAmpliada] = useState(false);
  const fotoBtn = useRef<HTMLButtonElement>(null);
  const cerrarLightbox = useCallback(() => { setAmpliada(false); setTimeout(() => fotoBtn.current?.focus(), 0); }, []);
  const [agregado, setAgregado] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const color = p.colores.find((c) => c.id === colorId) ?? p.colores[0];
  const off = descuento(p);
  const bloques = bloquesEntrega(config, entregas);
  const textoPers = p.personalizable ? texto : "";

  const onAgregar = () => {
    agregar({ productoId: p.id, colorId: color.id, texto: textoPers.trim(), cantidad: cant });
    setAgregado(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setAgregado(false), 1800);
  };

  const imagenPrincipal = (
    <ProductImage
      producto={{ ...p, fotos: p.fotos.length ? [p.fotos[foto] ?? p.fotos[0]] : [] }}
      categoria={categoria}
      className="h-[440px] w-full rounded-xl"
      cubeSize={220}
    />
  );
  const miniaturas = p.fotos.length > 0 ? p.fotos : [""];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-3 self-start rounded-2xl border border-borde bg-superficie p-4">
        {p.fotos.length > 0 ? (
          <button
            ref={fotoBtn}
            type="button"
            aria-label="Ampliar foto"
            onClick={() => setAmpliada(true)}
            className="block w-full cursor-zoom-in rounded-xl border-0 bg-transparent p-0"
          >
            {imagenPrincipal}
          </button>
        ) : (
          imagenPrincipal
        )}
        {ampliada && p.fotos.length > 0 && (
          <FotoLightbox fotos={p.fotos} indice={foto} titulo={p.titulo} onCambiar={setFoto} onCerrar={cerrarLightbox} />
        )}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Fotos del producto">
          {miniaturas.map((f, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Ver foto ${i + 1}`}
              aria-pressed={i === foto}
              onClick={() => setFoto(i)}
              className={"h-[76px] w-[76px] overflow-hidden rounded-[10px] border-2 p-0 " + (i === foto ? "border-texto" : "border-borde")}
              style={{ background: f ? "#fff" : categoria.colorFondo }}
            >
              {f ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={f} alt={p.titulo} className="h-full w-full object-contain" />
              ) : (
                <span className="mx-auto block h-8 w-8 rounded-md" style={{ background: color.hex }} />
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3.5 rounded-2xl border border-borde bg-superficie p-6">
        <span className="text-xs font-extrabold uppercase tracking-[.08em] text-texto-2">DISASTROUSVOLT.3D · {categoria.nombre}</span>
        <h1 className="m-0 font-titulo text-[28px] font-extrabold leading-tight">{p.titulo}</h1>
        {off !== null && p.precioAnterior && (
          <div className="flex items-center gap-2">
            <span className="text-[15px] text-texto-3 line-through">{formatPrecio(p.precioAnterior * cant)}</span>
            <span className="rounded bg-descuento px-1.5 py-0.5 text-xs font-extrabold text-white">{off}% OFF</span>
          </div>
        )}
        <span className="font-titulo text-[32px] font-extrabold" aria-live="polite">{formatPrecio(p.precio * cant)}</span>

        <div>
          <p className="m-0 mb-2 text-sm font-extrabold">Color: <span className="font-semibold text-texto-2">{color.nombre}</span></p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Color">
            {p.colores.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={c.id === color.id}
                aria-label={c.nombre}
                title={c.nombre}
                onClick={() => setColorId(c.id)}
                className={"h-11 w-11 rounded-full border-[3px] " + (c.id === color.id ? "border-texto" : "border-borde-campo")}
                style={{ background: c.hex }}
              />
            ))}
          </div>
        </div>

        {p.personalizable && (
          <label className="flex flex-col gap-1.5 text-sm font-extrabold">
            Texto a personalizar
            <input
              type="text"
              value={texto}
              maxLength={30}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Ej.: Sofía"
              className="h-11 rounded-[10px] border border-borde-campo bg-crema-suave px-3 text-[15px] font-normal"
            />
            <span className="text-xs font-normal text-texto-2">{texto.length}/30 caracteres</span>
          </label>
        )}

        <div className="flex items-center gap-3">
          <span className="text-sm font-extrabold">Cantidad</span>
          <div className="flex items-center rounded-[10px] border border-borde-campo">
            <button type="button" aria-label="Restar" onClick={() => setCant((c) => Math.max(1, c - 1))} className="h-11 w-11 bg-transparent text-lg">−</button>
            <span className="min-w-8 text-center font-extrabold" aria-live="polite">{cant}</span>
            <button type="button" aria-label="Sumar" onClick={() => setCant((c) => c + 1)} className="h-11 w-11 bg-transparent text-lg">+</button>
          </div>
        </div>

        <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm text-texto-2">
          {bloques.map((b) => {
            const Icono = b.clave === "envio" ? MapPin : Store;
            return (
              <li key={b.clave} className="flex items-start gap-2">
                <Icono size={18} className="mt-0.5 flex-none text-dorado-oscuro" aria-hidden="true" />
                <span><b>{b.titulo}</b><br />{b.texto}</span>
              </li>
            );
          })}
        </ul>

        {hayWhatsApp(config.whatsappNumero) ? (
          <a
            href={linkWhatsApp(config.whatsappNumero, mensajeProducto(p, color, textoPers, cant))}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[50px] items-center justify-center rounded-xl bg-dorado px-4 text-base font-extrabold text-texto hover:bg-dorado-hover"
          >
            Pedir por WhatsApp
          </a>
        ) : (
          <p role="note" className="m-0 rounded-[10px] bg-crema-suave-sel p-3 text-sm text-texto-2">
            Todavía no podemos tomar pedidos por WhatsApp. Volvé a pasar en un rato.
          </p>
        )}
        <button
          type="button"
          onClick={onAgregar}
          className={"min-h-[46px] rounded-xl border-0 px-4 text-[15px] font-extrabold text-texto " + (agregado ? "bg-exito-agregado" : "bg-crema-suave-sel hover:bg-borde")}
        >
          {agregado ? "✓ Agregado al carrito" : "Agregar al carrito"}
        </button>
        <span role="status" className="sr-only">{agregado ? "Producto agregado al carrito" : ""}</span>
      </div>
    </div>
  );
}
