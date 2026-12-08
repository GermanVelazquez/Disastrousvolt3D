"use client";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Crosshair, Maximize2, Minimize2, X } from "lucide-react";
import { comoPanel, recortarFoto } from "@/lib/admin-api";
import {
  ASPECTO_BANNER, ASPECTO_MOVIL, avisoDeformacion, ajustarUniforme, centrarEn, encajarJusto, escalaMaxima, escalarEje, escalarJunto, estiloImagenEnCaja,
  llenarSinDeformar, moverPorPantalla, multiplicadorPellizco, multiplicadorRueda, rectMovil, rectRecorte, tamanoExportacion, type Encuadre,
} from "@/lib/banner-encuadre";
import { botonPrimario, botonSecundario, CajaError } from "./ui";

const pct = (n: number) => `${n}%`;

/** Foto entera dentro de una caja de overflow oculto, posicionada para que `rect` llene la caja (estirada si hace falta). */
function FotoEnCaja({ url, rect, ancho, alto }: { url: string; rect: { x: number; y: number; w: number; h: number }; ancho: number; alto: number }) {
  const e = estiloImagenEnCaja(rect, ancho, alto);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" draggable={false} className="pointer-events-none absolute max-w-none select-none" style={{ left: pct(e.left), top: pct(e.top), width: pct(e.width), height: pct(e.height) }} />
  );
}

/**
 * Editor de encuadre (S17, S19): estira o achica la foto (ancho y alto por separado) para que entre en la proporción del carrusel
 * de la compu, sin fondo: la foto nunca es más chica que el marco. Vista previa de compu y celular y foco del celular. La foto
 * original vive solo en memoria mientras se edita.
 */
export function EncuadreBanner({ archivo, focoInicial, onUsar, onCancelar }: {
  archivo: File;
  focoInicial: number;
  /** Sube la foto encuadrada y guarda el foco; si falla, lanza el error y el editor lo muestra sin cerrarse. */
  onUsar: (foto: Blob, focoMovil: number) => Promise<void>;
  onCancelar: () => void;
}) {
  const url = useMemo(() => URL.createObjectURL(archivo), [archivo]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const img = useRef<HTMLImageElement>(null);
  const marco = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState<{ ancho: number; alto: number } | null>(null);
  const [enc, setEnc] = useState<Encuadre>({ fx: 1, fy: 1, cx: 0, cy: 0 });
  const [mantener, setMantener] = useState(false);
  const [foco, setFoco] = useState(focoInicial);
  const [falloCarga, setFalloCarga] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [errores, setErrores] = useState<string[]>([]);
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const pellizco = useRef<{ dist: number; enc: Encuadre } | null>(null);

  // Carga de la foto: sus medidas fijan el encuadre inicial ("Encajar justo": la foto entera estirada al marco).
  const alCargar = () => {
    const el = img.current;
    if (!el || !el.naturalWidth) return setFalloCarga(true);
    setDim({ ancho: el.naturalWidth, alto: el.naturalHeight });
    setEnc(encajarJusto(el.naturalWidth, el.naturalHeight));
    marco.current?.focus();
  };

  // La rueda tiene que poder frenar el scroll de la página: listener no pasivo.
  useEffect(() => {
    const el = marco.current;
    if (!el || !dim) return;
    const rueda = (ev: WheelEvent) => {
      ev.preventDefault();
      setEnc((e) => escalarJunto(e, multiplicadorRueda(ev.deltaY), mantener, dim.ancho, dim.alto));
    };
    el.addEventListener("wheel", rueda, { passive: false });
    return () => el.removeEventListener("wheel", rueda);
  }, [dim, mantener]);

  const anchoMarco = () => marco.current?.getBoundingClientRect().width ?? 0;
  const distancia = () => {
    const [a, b] = [...punteros.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const abajo = (ev: PointerEvent<HTMLDivElement>) => {
    if (!dim) return;
    ev.currentTarget.setPointerCapture(ev.pointerId);
    punteros.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    pellizco.current = punteros.current.size === 2 ? { dist: distancia(), enc } : null;
  };
  const mover = (ev: PointerEvent<HTMLDivElement>) => {
    const antes = punteros.current.get(ev.pointerId);
    if (!antes || !dim) return;
    punteros.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (punteros.current.size === 2 && pellizco.current) {
      const p = pellizco.current;
      setEnc(escalarJunto(p.enc, multiplicadorPellizco(p.dist, distancia()), mantener, dim.ancho, dim.alto));
    } else if (punteros.current.size === 1) {
      const dx = ev.clientX - antes.x;
      const dy = ev.clientY - antes.y;
      const w = anchoMarco();
      setEnc((e) => moverPorPantalla(e, dx, dy, w, dim.ancho, dim.alto));
    }
  };
  const arriba = (ev: PointerEvent<HTMLDivElement>) => {
    punteros.current.delete(ev.pointerId);
    pellizco.current = null;
  };

  const teclado = (ev: KeyboardEvent<HTMLDivElement>) => {
    if (!dim) return;
    const paso = anchoMarco() * (ev.shiftKey ? 0.2 : 0.05);
    const flechas: Record<string, [number, number]> = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] };
    const f = flechas[ev.key];
    if (f) {
      ev.preventDefault();
      setEnc((e) => moverPorPantalla(e, f[0], f[1], anchoMarco(), dim.ancho, dim.alto));
    } else if (ev.key === "+" || ev.key === "=" || ev.key === "-") {
      ev.preventDefault();
      setEnc((e) => escalarJunto(e, ev.key === "-" ? 1 / 1.1 : 1.1, mantener, dim.ancho, dim.alto));
    }
  };

  const alternarProporcion = (activo: boolean) => {
    setMantener(activo);
    if (activo && dim) setEnc((e) => ajustarUniforme(e, dim.ancho, dim.alto));
  };

  const usar = async () => {
    const el = img.current;
    if (!el || !dim) return;
    setErrores([]);
    setTrabajando(true);
    try {
      const foto = await recortarFoto(el, rectRecorte(dim.ancho, dim.alto, enc));
      await onUsar(foto, foco);
    } catch (e) {
      const p = comoPanel(e);
      setErrores([p.mensaje + (p.detalles.length ? " (" + p.detalles.join("; ") + ")" : "")]);
      setTrabajando(false);
    }
  };

  const max = dim ? escalaMaxima(dim.ancho, dim.alto) : { fx: 4, fy: 4 };
  const rect = dim ? rectRecorte(dim.ancho, dim.alto, enc) : null;
  const rm = rect ? rectMovil(rect, foco) : null;
  const final = rect ? tamanoExportacion(rect) : null;
  const aviso = dim ? avisoDeformacion(enc, dim.ancho, dim.alto) : null;
  const rango = "h-11 w-full cursor-pointer accent-dorado";
  const veces = (n: number) => `${Math.round(n * 100)} % del marco`;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-3 sm:p-6" onKeyDown={(e) => { if (e.key === "Escape" && !trabajando) onCancelar(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="encuadre-titulo" className="w-full max-w-[900px] rounded-2xl bg-superficie p-4 sm:p-5">
        <div className="mb-1 flex items-start justify-between gap-3">
          <h2 id="encuadre-titulo" className="m-0 font-titulo text-xl font-extrabold">Encuadrar la foto</h2>
          <button type="button" onClick={onCancelar} disabled={trabajando} aria-label="Cerrar sin guardar el encuadre" className="flex h-11 w-11 flex-none items-center justify-center rounded-full border-0 bg-transparent text-texto hover:bg-crema-suave"><X size={22} aria-hidden="true" /></button>
        </div>
        <p className="m-0 mb-3 text-sm text-texto-2">La foto entra entera en el marco, estirada o achicada para que se vea completa (sin fondo). Usá las barras Ancho y Alto para agrandarla; después arrastrala para elegir qué parte se ve.</p>

        {falloCarga ? <CajaError errores={["No se pudo abrir esa foto. Probá con otra (JPG, PNG o WebP)."]} /> : null}

        {/* Marco: proporción del carrusel de la compu */}
        <div
          ref={marco}
          role="group"
          tabIndex={0}
          aria-label="Marco de la foto del banner. Arrastrala para moverla, o usá las flechas del teclado. Más y menos agrandan o achican."
          onPointerDown={abajo}
          onPointerMove={mover}
          onPointerUp={arriba}
          onPointerCancel={arriba}
          onKeyDown={teclado}
          className="relative w-full cursor-grab touch-none select-none overflow-hidden rounded-[20px] border-2 border-dorado outline-none focus-visible:ring-4 focus-visible:ring-dorado/50 active:cursor-grabbing"
          style={{ aspectRatio: String(ASPECTO_BANNER) }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={img} src={url} alt="" onLoad={alCargar} onError={() => setFalloCarga(true)} draggable={false} className={dim ? "hidden" : "absolute left-0 top-0 h-px w-px opacity-0"} />
          {dim && rect ? <FotoEnCaja url={url} rect={rect} ancho={dim.ancho} alto={dim.alto} /> : null}
          {rect && rm ? (
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 border-x-2 border-dashed border-white/90 bg-white/5" style={{ left: pct(((rm.x - rect.x) / rect.w) * 100), width: pct((rm.w / rect.w) * 100) }} />
          ) : null}
          {!dim && !falloCarga ? <p className="absolute inset-0 m-0 flex items-center justify-center text-sm text-white">Abriendo la foto…</p> : null}
        </div>
        <p className="m-0 mt-1 text-[13px] text-texto-2">La franja con líneas punteadas es lo que se ve en el celular.</p>

        <div className="mt-3 grid items-center gap-x-4 gap-y-1 sm:grid-cols-[auto_minmax(0,1fr)]">
          <label htmlFor="encuadre-ancho" className="text-sm font-extrabold">Ancho</label>
          <input id="encuadre-ancho" type="range" min={1} max={max.fx} step={0.01} value={enc.fx} disabled={!dim} onChange={(e) => dim && setEnc((x) => escalarEje(x, "x", Number(e.target.value), mantener, dim.ancho, dim.alto))} aria-valuetext={veces(enc.fx)} className={rango} />
          <label htmlFor="encuadre-alto" className="text-sm font-extrabold">Alto</label>
          <input id="encuadre-alto" type="range" min={1} max={max.fy} step={0.01} value={enc.fy} disabled={!dim} onChange={(e) => dim && setEnc((x) => escalarEje(x, "y", Number(e.target.value), mantener, dim.ancho, dim.alto))} aria-valuetext={veces(enc.fy)} className={rango} />
        </div>
        <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-2 text-sm font-extrabold">
          <input type="checkbox" checked={mantener} disabled={!dim} onChange={(e) => alternarProporcion(e.target.checked)} className="h-5 w-5 accent-dorado" />
          Mantener proporción
        </label>
        <p role="status" className="m-0 min-h-5 text-[13px] font-semibold text-texto-2">{aviso}</p>
        <div className="mt-1 flex flex-wrap gap-2">
          <button type="button" onClick={() => { if (dim) { setMantener(false); setEnc(encajarJusto(dim.ancho, dim.alto)); } }} disabled={!dim} className={botonSecundario}><Minimize2 size={18} aria-hidden="true" />Encajar justo</button>
          <button type="button" onClick={() => { if (dim) { setMantener(true); setEnc(llenarSinDeformar(dim.ancho, dim.alto)); } }} disabled={!dim} className={botonSecundario}><Maximize2 size={18} aria-hidden="true" />Llenar sin deformar</button>
          <button type="button" onClick={() => dim && setEnc((e) => centrarEn(e, dim.ancho, dim.alto))} disabled={!dim} className={botonSecundario}><Crosshair size={18} aria-hidden="true" />Centrar</button>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
          <div>
            <p className="m-0 mb-1.5 text-sm font-extrabold">En la compu</p>
            <div role="img" aria-label="Vista previa en la compu" className="relative w-full overflow-hidden rounded-[20px] border border-borde" style={{ aspectRatio: String(ASPECTO_BANNER) }}>
              {dim && rect ? <FotoEnCaja url={url} rect={rect} ancho={dim.ancho} alto={dim.alto} /> : null}
            </div>
          </div>
          <div className="w-full md:w-[240px]">
            <p className="m-0 mb-1.5 text-sm font-extrabold">En el celular</p>
            <div role="img" aria-label="Vista previa en el celular" className="relative w-full max-w-[360px] overflow-hidden rounded-[20px] border border-borde" style={{ aspectRatio: String(ASPECTO_MOVIL) }}>
              {dim && rm ? <FotoEnCaja url={url} rect={rm} ancho={dim.ancho} alto={dim.alto} /> : null}
            </div>
          </div>
        </div>

        <div className="mt-3">
          <label htmlFor="encuadre-foco" className="text-sm font-extrabold">Qué parte se ve en el celular</label>
          <input id="encuadre-foco" type="range" min={0} max={100} step={1} value={foco} onChange={(e) => setFoco(Number(e.target.value))} aria-valuetext={foco === 50 ? "centro" : `${foco} de 100`} className={rango} />
          <div className="flex justify-between text-[13px] text-texto-2" aria-hidden="true"><span>Izquierda</span><span>Centro</span><span>Derecha</span></div>
        </div>

        {final ? <p className="m-0 mt-2 text-[13px] text-texto-2">Se guarda en {final.ancho} × {final.alto} px.</p> : null}
        {errores.length ? <div className="mt-2"><CajaError errores={errores} /></div> : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => void usar()} disabled={!dim || trabajando} className={botonPrimario}>{trabajando ? "Subiendo…" : "Usar este encuadre"}</button>
          <button type="button" onClick={onCancelar} disabled={trabajando} className={botonSecundario}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
