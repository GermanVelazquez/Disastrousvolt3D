"use client";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Crosshair, Maximize2, Minimize2, X } from "lucide-react";
import { colorPromedioFoto, comoPanel, recortarFoto } from "@/lib/admin-api";
import {
  ASPECTO_BANNER, ASPECTO_MOVIL, centrar, centrarEn, estiloImagenEnCaja, fotoEntera, moverPorPantalla, rectMovil, rectRecorte, tamanoExportacion,
  zoomar, zoomMinimo, zoomPellizco, zoomRueda, ZOOM_MAX, type Encuadre,
} from "@/lib/banner-encuadre";

/** Colores rápidos: los de la tienda (fondo, superficie, texto, dorado). "Color de la foto" se calcula de la foto. */
const MUESTRAS = [
  { nombre: "Fondo", color: "#FBF8F2" },
  { nombre: "Blanco", color: "#FFFFFF" },
  { nombre: "Texto", color: "#2A2419" },
  { nombre: "Dorado", color: "#D4A72C" },
];
const esHex = (c: string) => /^#[0-9A-Fa-f]{6}$/.test(c);
import { botonPrimario, botonSecundario, CajaError } from "./ui";

const pct = (n: number) => `${n}%`;

/** Foto entera dentro de una caja de overflow oculto, posicionada para que `rect` llene la caja. */
function FotoEnCaja({ url, rect, ancho, alto }: { url: string; rect: { x: number; y: number; w: number; h: number }; ancho: number; alto: number }) {
  const e = estiloImagenEnCaja(rect, ancho, alto);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" draggable={false} className="pointer-events-none absolute max-w-none select-none" style={{ left: pct(e.left), top: pct(e.top), width: pct(e.width), height: pct(e.height) }} />
  );
}

/**
 * Editor de encuadre (S17): mueve, acerca y recorta la foto con la proporción del carrusel de la compu, con vista previa
 * de compu y celular y el foco del celular. La foto original vive solo en memoria mientras se edita.
 */
export function EncuadreBanner({ archivo, focoInicial, colorInicial, onUsar, onCancelar }: {
  archivo: File;
  focoInicial: number;
  /** Color de fondo con el que arranca el editor (el `colorFondo` del banner). */
  colorInicial: string;
  /** Sube la foto encuadrada y guarda el foco y el color de fondo; si falla, lanza el error y el editor lo muestra sin cerrarse. */
  onUsar: (foto: Blob, focoMovil: number, colorFondo: string) => Promise<void>;
  onCancelar: () => void;
}) {
  const url = useMemo(() => URL.createObjectURL(archivo), [archivo]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const img = useRef<HTMLImageElement>(null);
  const marco = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState<{ ancho: number; alto: number } | null>(null);
  const [enc, setEnc] = useState<Encuadre>({ zoom: 1, cx: 0, cy: 0 });
  const [foco, setFoco] = useState(focoInicial);
  const [fondo, setFondo] = useState(esHex(colorInicial) ? colorInicial.toUpperCase() : "#FBF8F2");
  const [colorFoto, setColorFoto] = useState<string | null>(null);
  const [falloCarga, setFalloCarga] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [errores, setErrores] = useState<string[]>([]);
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const pellizco = useRef<{ dist: number; zoom: number } | null>(null);

  // Carga de la foto: sus medidas fijan el encuadre inicial (centrado, cubriendo el marco).
  const alCargar = () => {
    const el = img.current;
    if (!el || !el.naturalWidth) return setFalloCarga(true);
    setDim({ ancho: el.naturalWidth, alto: el.naturalHeight });
    setEnc(centrar(el.naturalWidth, el.naturalHeight));
    try {
      setColorFoto(colorPromedioFoto(el, el.naturalWidth, el.naturalHeight));
    } catch {
      setColorFoto(null);
    }
    marco.current?.focus();
  };

  // La rueda tiene que poder frenar el scroll de la página: listener no pasivo.
  useEffect(() => {
    const el = marco.current;
    if (!el || !dim) return;
    const rueda = (ev: WheelEvent) => {
      ev.preventDefault();
      setEnc((e) => zoomar(e, zoomRueda(e.zoom, ev.deltaY, dim.ancho, dim.alto), dim.ancho, dim.alto));
    };
    el.addEventListener("wheel", rueda, { passive: false });
    return () => el.removeEventListener("wheel", rueda);
  }, [dim]);

  const anchoMarco = () => marco.current?.getBoundingClientRect().width ?? 0;
  const distancia = () => {
    const [a, b] = [...punteros.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const abajo = (ev: PointerEvent<HTMLDivElement>) => {
    if (!dim) return;
    ev.currentTarget.setPointerCapture(ev.pointerId);
    punteros.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    pellizco.current = punteros.current.size === 2 ? { dist: distancia(), zoom: enc.zoom } : null;
  };
  const mover = (ev: PointerEvent<HTMLDivElement>) => {
    const antes = punteros.current.get(ev.pointerId);
    if (!antes || !dim) return;
    punteros.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (punteros.current.size === 2 && pellizco.current) {
      const p = pellizco.current;
      const z = zoomPellizco(p.zoom, p.dist, distancia(), dim.ancho, dim.alto);
      setEnc((e) => zoomar(e, z, dim.ancho, dim.alto));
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
      setEnc((e) => zoomar(e, e.zoom + (ev.key === "-" ? -0.1 : 0.1), dim.ancho, dim.alto));
    }
  };

  const usar = async () => {
    const el = img.current;
    if (!el || !dim) return;
    setErrores([]);
    setTrabajando(true);
    try {
      const foto = await recortarFoto(el, rectRecorte(dim.ancho, dim.alto, enc), dim.ancho, dim.alto, fondo);
      await onUsar(foto, foco, fondo);
    } catch (e) {
      const p = comoPanel(e);
      setErrores([p.mensaje + (p.detalles.length ? " (" + p.detalles.join("; ") + ")" : "")]);
      setTrabajando(false);
    }
  };

  const zmin = dim ? zoomMinimo(dim.ancho, dim.alto) : 0.5;
  const rect = dim ? rectRecorte(dim.ancho, dim.alto, enc) : null;
  const rm = rect ? rectMovil(rect, foco) : null;
  const final = rect ? tamanoExportacion(rect.w) : null;
  const rango = "h-11 w-full cursor-pointer accent-dorado";

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-3 sm:p-6" onKeyDown={(e) => { if (e.key === "Escape" && !trabajando) onCancelar(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="encuadre-titulo" className="w-full max-w-[900px] rounded-2xl bg-superficie p-4 sm:p-5">
        <div className="mb-1 flex items-start justify-between gap-3">
          <h2 id="encuadre-titulo" className="m-0 font-titulo text-xl font-extrabold">Encuadrar la foto</h2>
          <button type="button" onClick={onCancelar} disabled={trabajando} aria-label="Cerrar sin guardar el encuadre" className="flex h-11 w-11 flex-none items-center justify-center rounded-full border-0 bg-transparent text-texto hover:bg-crema-suave"><X size={22} aria-hidden="true" /></button>
        </div>
        <p className="m-0 mb-3 text-sm text-texto-2">Arrastrá la foto para moverla y usá la barra (o la rueda del mouse, o dos dedos) para agrandarla o achicarla, incluso hasta que entre entera. Lo que queda dentro del marco es lo que se ve en la compu; si sobra lugar, se pinta con el color de fondo.</p>

        {falloCarga ? <CajaError errores={["No se pudo abrir esa foto. Probá con otra (JPG, PNG o WebP)."]} /> : null}

        {/* Marco: proporción del carrusel de la compu */}
        <div
          ref={marco}
          role="group"
          tabIndex={0}
          aria-label="Marco de la foto del banner. Arrastrala para moverla, o usá las flechas del teclado. Más y menos acercan o alejan."
          onPointerDown={abajo}
          onPointerMove={mover}
          onPointerUp={arriba}
          onPointerCancel={arriba}
          onKeyDown={teclado}
          className="relative w-full cursor-grab touch-none select-none overflow-hidden rounded-[20px] border-2 border-dorado outline-none focus-visible:ring-4 focus-visible:ring-dorado/50 active:cursor-grabbing"
          style={{ aspectRatio: String(ASPECTO_BANNER), background: fondo }}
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
          <label htmlFor="encuadre-zoom" className="text-sm font-extrabold">Tamaño de la foto</label>
          <input id="encuadre-zoom" type="range" min={zmin} max={ZOOM_MAX} step={0.01} value={enc.zoom} disabled={!dim} onChange={(e) => dim && setEnc((x) => zoomar(x, Number(e.target.value), dim.ancho, dim.alto))} aria-valuetext={`${enc.zoom.toFixed(1)} veces`} className={rango} />
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={() => dim && setEnc(fotoEntera(dim.ancho, dim.alto))} disabled={!dim} className={botonSecundario}><Minimize2 size={18} aria-hidden="true" />Foto entera</button>
          <button type="button" onClick={() => dim && setEnc(centrar(dim.ancho, dim.alto))} disabled={!dim} className={botonSecundario}><Maximize2 size={18} aria-hidden="true" />Llenar el marco</button>
          <button type="button" onClick={() => dim && setEnc((e) => centrarEn(e, dim.ancho, dim.alto))} disabled={!dim} className={botonSecundario}><Crosshair size={18} aria-hidden="true" />Centrar</button>
        </div>

        <div className="mt-3" role="group" aria-label="Color de fondo">
          <p className="m-0 mb-1 text-sm font-extrabold">Color de fondo</p>
          <div className="flex flex-wrap items-center gap-2">
            <input type="color" value={fondo} onChange={(e) => setFondo(e.target.value.toUpperCase())} aria-label="Color de fondo: elegir color" className="h-11 w-14 flex-none cursor-pointer rounded-[10px] border border-borde-campo bg-crema-suave p-1" />
            {MUESTRAS.map((m) => (
              <button key={m.color} type="button" onClick={() => setFondo(m.color)} aria-pressed={fondo === m.color} className={botonSecundario + (fondo === m.color ? " border-texto" : "")}>
                <span aria-hidden="true" className="h-5 w-5 flex-none rounded-full border border-borde-campo" style={{ background: m.color }} />{m.nombre}
              </button>
            ))}
            {colorFoto ? (
              <button type="button" onClick={() => setFondo(colorFoto)} aria-pressed={fondo === colorFoto} className={botonSecundario + (fondo === colorFoto ? " border-texto" : "")}>
                <span aria-hidden="true" className="h-5 w-5 flex-none rounded-full border border-borde-campo" style={{ background: colorFoto }} />Color de la foto
              </button>
            ) : null}
          </div>
          <p className="m-0 mt-1 text-[13px] text-texto-2">Se ve donde la foto no llega a cubrir el marco. También queda como fondo del banner en la tienda.</p>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
          <div>
            <p className="m-0 mb-1.5 text-sm font-extrabold">En la compu</p>
            <div role="img" aria-label="Vista previa en la compu" className="relative w-full overflow-hidden rounded-[20px] border border-borde " style={{ aspectRatio: String(ASPECTO_BANNER), background: fondo }}>
              {dim && rect ? <FotoEnCaja url={url} rect={rect} ancho={dim.ancho} alto={dim.alto} /> : null}
            </div>
          </div>
          <div className="w-full md:w-[240px]">
            <p className="m-0 mb-1.5 text-sm font-extrabold">En el celular</p>
            <div role="img" aria-label="Vista previa en el celular" className="relative w-full max-w-[360px] overflow-hidden rounded-[20px] border border-borde " style={{ aspectRatio: String(ASPECTO_MOVIL), background: fondo }}>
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
