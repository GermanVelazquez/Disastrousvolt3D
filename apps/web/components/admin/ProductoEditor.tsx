"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, RefreshCw, Star, Trash2, X } from "lucide-react";
import { MATERIALES, type CategoriaAdmin, type ColorAdmin, type Material, type ProductoAdmin } from "@dv/schema";
import { api, comoPanel, prepararFoto, subirFoto } from "@/lib/admin-api";
import {
  alternarCategoria,
  formAProducto,
  hacerPrincipal,
  moverElemento,
  productoAForm,
  productoVacio,
  reemplazarElemento,
  slugDesdeTitulo,
  type ErrorPanel,
  type ProductoForm,
} from "@/lib/admin-helpers";
import { botonPeligro, botonPrimario, botonSecundario, Campo, CajaError, campoCls, Cargando, Interruptor, tarjeta, Titulo, useCarga } from "./ui";

const MAX_FOTOS = 12;

export function ProductoEditor() {
  const params = useSearchParams();
  const id = params.get("id");
  const nuevo = !id;
  const producto = useCarga<ProductoAdmin>(id ? `/api/admin/productos/${encodeURIComponent(id)}` : null);
  const categorias = useCarga<CategoriaAdmin[]>("/api/admin/categorias");
  const colores = useCarga<ColorAdmin[]>("/api/admin/colores");

  if (producto.cargando || categorias.cargando || colores.cargando) return <Cargando />;
  const err = producto.error ?? categorias.error ?? colores.error;
  if (err) return <CajaError error={err} onReintentar={() => { producto.recargar(); categorias.recargar(); colores.recargar(); }} />;
  return <Formulario key={id ?? "nuevo"} inicial={producto.datos} nuevo={nuevo} categorias={categorias.datos ?? []} colores={colores.datos ?? []} />;
}

function Formulario({ inicial, nuevo, categorias, colores }: { inicial: ProductoAdmin | null; nuevo: boolean; categorias: CategoriaAdmin[]; colores: ColorAdmin[] }) {
  const router = useRouter();
  const [creando, setCreando] = useState(nuevo);
  const [f, setF] = useState<ProductoForm>(() => (inicial ? productoAForm(inicial) : productoVacio(categorias[0]?.id ?? "")));
  // clave → URL para mostrar (las fotos recién subidas y las que ya tenía el producto)
  const [urls, setUrls] = useState<Record<string, string>>(() => Object.fromEntries((inicial?.fotos ?? []).map((c, i) => [c, inicial!.fotosUrl[i]])));
  const [idTocado, setIdTocado] = useState(false);
  const [error, setError] = useState<ErrorPanel | null>(null);
  const [errores, setErrores] = useState<string[]>([]);
  const [ok, setOk] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const [subiendo, setSubiendo] = useState<string>("");
  const [erroresFotos, setErroresFotos] = useState<string[]>([]);
  const [arrastrando, setArrastrando] = useState(false);
  const inputFotos = useRef<HTMLInputElement>(null);
  const [avisoFoto, setAvisoFoto] = useState("");
  const inputReemplazo = useRef<HTMLInputElement>(null);
  // clave de la foto que se está reemplazando (el selector de archivo es uno solo)
  const reemplazando = useRef<string | null>(null);

  const set = <K extends keyof ProductoForm>(k: K, v: ProductoForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const urlDe = (clave: string) => urls[clave] ?? (/^https?:/.test(clave) ? clave : `/fotos/${clave}`);

  // Para un producto nuevo, el identificador se sugiere desde el título hasta que se edita a mano.
  useEffect(() => {
    if (creando && !idTocado) setF((x) => ({ ...x, id: slugDesdeTitulo(x.titulo) }));
  }, [creando, idTocado, f.titulo]);

  const alternarColor = (cid: string) => set("colores", f.colores.includes(cid) ? f.colores.filter((c) => c !== cid) : [...f.colores, cid]);

  const agregarFotos = async (archivos: FileList | File[]) => {
    const lista = Array.from(archivos);
    setErroresFotos([]);
    if (!f.id) return setErroresFotos(["Escribí primero el título (o el identificador) para poder subir fotos."]);
    const fallos: string[] = [];
    let actuales = f.fotos;
    for (let n = 0; n < lista.length; n++) {
      const a = lista[n];
      if (!a.type.startsWith("image/")) {
        fallos.push(`${a.name}: no es una imagen.`);
        continue;
      }
      if (actuales.length >= MAX_FOTOS) {
        fallos.push(`Máximo ${MAX_FOTOS} fotos: sobraron ${lista.length - n}.`);
        break;
      }
      setSubiendo(`Subiendo foto ${n + 1} de ${lista.length}…`);
      try {
        const blob = await prepararFoto(a);
        const subida = await subirFoto(f.id, blob);
        actuales = [...actuales, subida.clave];
        setUrls((u) => ({ ...u, [subida.clave]: subida.url }));
        setF((x) => ({ ...x, fotos: [...x.fotos, subida.clave] }));
      } catch (e) {
        const p = comoPanel(e);
        fallos.push(`${a.name}: ${p.mensaje}${p.detalles.length ? " (" + p.detalles.join("; ") + ")" : ""}`);
      }
    }
    setSubiendo("");
    setErroresFotos(fallos);
    if (actuales.length > 0) setOk("");
  };

  const reemplazarFoto = async (claveVieja: string, archivo: File) => {
    setErroresFotos([]);
    if (!archivo.type.startsWith("image/")) return setErroresFotos([`${archivo.name}: no es una imagen.`]);
    setSubiendo("Reemplazando foto…");
    try {
      const blob = await prepararFoto(archivo);
      const subida = await subirFoto(f.id, blob);
      setUrls((u) => ({ ...u, [subida.clave]: subida.url }));
      // la nueva clave ocupa la misma posición; la vieja sale de la lista (al guardar, el servidor la borra de R2)
      setF((x) => ({ ...x, fotos: reemplazarElemento(x.fotos, x.fotos.indexOf(claveVieja), subida.clave) }));
      setAvisoFoto("Foto reemplazada. Guardá el producto para confirmar el cambio.");
      setOk("");
    } catch (e) {
      const p = comoPanel(e);
      setErroresFotos([`${archivo.name}: ${p.mensaje}${p.detalles.length ? " (" + p.detalles.join("; ") + ")" : ""}`]);
    } finally {
      setSubiendo("");
    }
  };

  const alSoltar = (e: DragEvent) => {
    e.preventDefault();
    setArrastrando(false);
    if (e.dataTransfer.files.length) void agregarFotos(e.dataTransfer.files);
  };

  const mover = (i: number, d: number) => {
    set("fotos", moverElemento(f.fotos, i, d));
    setAvisoFoto(`Foto ${i + 1} movida a la posición ${i + 1 + d}.`);
  };

  const guardar = async () => {
    setError(null);
    setErrores([]);
    setOk("");
    const r = formAProducto(f);
    if (!r.ok) return setErrores(r.errores);
    setGuardando(true);
    try {
      const g = await api<ProductoAdmin>("PUT", `/api/admin/productos/${encodeURIComponent(r.producto.id)}`, r.producto);
      setF(productoAForm(g));
      setUrls(Object.fromEntries(g.fotos.map((c, i) => [c, g.fotosUrl[i]])));
      setOk("Guardado. Recordá “Publicar cambios” para verlo en la tienda.");
      if (creando) {
        setCreando(false);
        router.replace(`/admin/producto?id=${encodeURIComponent(g.id)}`);
      }
    } catch (e) {
      setError(comoPanel(e));
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    setError(null);
    setGuardando(true);
    try {
      await api<void>("DELETE", `/api/admin/productos/${encodeURIComponent(f.id)}`);
      router.push("/admin");
    } catch (e) {
      setError(comoPanel(e));
      setConfirmarBorrar(false);
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); void guardar(); }} className="flex flex-col gap-5">
      <p className="m-0"><Link href="/admin" className="inline-flex min-h-toque items-center font-bold text-link">← Volver a productos</Link></p>
      <Titulo>{creando ? "Nuevo producto" : f.titulo || "Editar producto"}</Titulo>

      <section className={tarjeta + " grid gap-4 sm:grid-cols-2"} aria-label="Datos básicos">
        <Campo etiqueta="Título" className="sm:col-span-2">
          <input value={f.titulo} onChange={(e) => set("titulo", e.target.value)} maxLength={120} required className={campoCls} />
        </Campo>
        <Campo etiqueta="Identificador" ayuda={creando ? (f.fotos.length ? "No se puede cambiar después de subir fotos." : "Va en la dirección del producto. Se arma solo con el título; podés cambiarlo ahora.") : "El identificador no se puede cambiar."}>
          <input
            value={f.id}
            onChange={(e) => { setIdTocado(true); set("id", e.target.value); }}
            readOnly={!creando || f.fotos.length > 0}
            className={campoCls + (!creando || f.fotos.length > 0 ? " opacity-70" : "")}
          />
        </Campo>
        <CategoriasProducto categorias={categorias} elegidas={f.categorias} onCambio={(v) => set("categorias", v)} className="sm:col-span-2" />
        <Campo etiqueta="Descripción corta" ayuda="Se ve en las tarjetas (hasta 200 letras)." className="sm:col-span-2">
          <input value={f.descripcionCorta} onChange={(e) => set("descripcionCorta", e.target.value)} maxLength={200} className={campoCls} />
        </Campo>
        <Campo etiqueta="Descripción" className="sm:col-span-2">
          <textarea value={f.descripcion} onChange={(e) => set("descripcion", e.target.value)} rows={5} maxLength={4000} className={campoCls + " py-2"} />
        </Campo>
        <Campo etiqueta="Material">
          <select value={f.material} onChange={(e) => set("material", e.target.value as Material)} className={campoCls}>
            {MATERIALES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Dimensiones" ayuda="Texto libre. Ej.: 20 × 10 × 8 cm.">
          <input value={f.dimensiones} onChange={(e) => set("dimensiones", e.target.value)} maxLength={120} className={campoCls} />
        </Campo>
      </section>

      <section className={tarjeta + " grid gap-4 sm:grid-cols-3"} aria-label="Precio">
        <Campo etiqueta="Precio ($)">
          <input value={f.precio} onChange={(e) => set("precio", e.target.value)} inputMode="numeric" required className={campoCls} />
        </Campo>
        <Campo etiqueta="Precio anterior ($)" ayuda="Opcional. Si lo completás se muestra tachado con el % de descuento.">
          <input value={f.precioAnterior} onChange={(e) => set("precioAnterior", e.target.value)} inputMode="numeric" className={campoCls} />
        </Campo>
        <Campo etiqueta="Orden" ayuda="Más chico aparece primero.">
          <input value={f.orden} onChange={(e) => set("orden", e.target.value)} inputMode="numeric" className={campoCls} />
        </Campo>
      </section>

      <section className={tarjeta} aria-labelledby="colores">
        <h2 id="colores" className="m-0 mb-1 font-titulo text-xl font-extrabold">Colores disponibles</h2>
        <p className="m-0 mb-3 text-[13px] text-texto-2">Elegí al menos uno. Los colores se cargan en “Colores”.</p>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="colores">
          {colores.map((c) => {
            const on = f.colores.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => alternarColor(c.id)}
                className={"flex min-h-toque items-center gap-2 rounded-pill border px-3 text-sm font-bold " + (on ? "border-texto bg-crema-suave-sel text-texto" : "border-borde-campo bg-superficie text-texto-2")}
              >
                <span aria-hidden="true" className="h-5 w-5 rounded-full border border-borde-campo" style={{ background: c.hex }} />
                {c.nombre}
                {on ? <span aria-hidden="true">✓</span> : null}
              </button>
            );
          })}
        </div>
      </section>

      <section className={tarjeta + " grid gap-1 sm:grid-cols-2"} aria-label="Opciones">
        <Interruptor etiqueta="Activo" ayuda="Apagado = pausado: no se muestra en la tienda." valor={f.activo} onCambio={(v) => set("activo", v)} />
        <Interruptor etiqueta="Destacado" ayuda="Sale en “Los más pedidos”." valor={f.destacado} onCambio={(v) => set("destacado", v)} />
        <Interruptor etiqueta="Personalizable" ayuda="El cliente puede pedir un texto." valor={f.personalizable} onCambio={(v) => set("personalizable", v)} />
        <Interruptor etiqueta="Retiro inmediato" ayuda="Lo tenés listo para retirar." valor={f.retiroInmediato} onCambio={(v) => set("retiroInmediato", v)} />
      </section>

      <section className={tarjeta} aria-labelledby="paquete">
        <h2 id="paquete" className="m-0 mb-1 font-titulo text-xl font-extrabold">Paquete para el envío</h2>
        <p className="m-0 mb-3 text-[13px] text-texto-2">Medidas y peso del paquete ya embalado. Sin esto no se cotiza el envío en el momento. Dejá vacío si no lo sabés.</p>
        <div className="grid gap-4 sm:grid-cols-4">
          <Campo etiqueta="Alto (cm)"><input value={f.paqueteAlto} onChange={(e) => set("paqueteAlto", e.target.value)} inputMode="decimal" className={campoCls} /></Campo>
          <Campo etiqueta="Ancho (cm)"><input value={f.paqueteAncho} onChange={(e) => set("paqueteAncho", e.target.value)} inputMode="decimal" className={campoCls} /></Campo>
          <Campo etiqueta="Largo (cm)"><input value={f.paqueteLargo} onChange={(e) => set("paqueteLargo", e.target.value)} inputMode="decimal" className={campoCls} /></Campo>
          <Campo etiqueta="Peso (kg)" ayuda="Ej.: 0,35"><input value={f.pesoKg} onChange={(e) => set("pesoKg", e.target.value)} inputMode="decimal" className={campoCls} /></Campo>
        </div>
      </section>

      <section className={tarjeta} aria-labelledby="fotos">
        <h2 id="fotos" className="m-0 mb-1 font-titulo text-xl font-extrabold">Fotos</h2>
        <p className="m-0 mb-3 text-[13px] text-texto-2">La primera es la principal. Las achicamos y convertimos solas antes de subirlas (hasta {MAX_FOTOS}).</p>
        <div
          onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={alSoltar}
          className={"flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center " + (arrastrando ? "border-dorado bg-crema-suave-sel" : "border-borde-punteado bg-crema-suave")}
        >
          <ImagePlus size={32} className="text-dorado-oscuro" aria-hidden="true" />
          <p className="m-0 text-sm text-texto-2">Arrastrá las fotos hasta acá</p>
          <button type="button" onClick={() => inputFotos.current?.click()} disabled={!!subiendo} className={botonSecundario}>Elegir fotos</button>
          <input
            ref={inputFotos}
            type="file"
            accept="image/*"
            multiple
            aria-label="Elegir fotos del producto"
            className="sr-only"
            onChange={(e) => { if (e.target.files) void agregarFotos(e.target.files); e.target.value = ""; }}
          />
          {subiendo ? <p role="status" className="m-0 text-sm font-bold">{subiendo}</p> : null}
        </div>
        {erroresFotos.length > 0 ? <div className="mt-3"><CajaError errores={erroresFotos} /></div> : null}
        <input
          ref={inputReemplazo}
          type="file"
          accept="image/*"
          aria-label="Elegir la foto de reemplazo"
          className="sr-only"
          onChange={(e) => {
            const a = e.target.files?.[0];
            const vieja = reemplazando.current;
            if (a && vieja) void reemplazarFoto(vieja, a);
            e.target.value = "";
          }}
        />
        <p role="status" className="sr-only">{avisoFoto}</p>
        {f.fotos.length === 0 ? <p className="mb-0 mt-3 text-sm text-texto-2">Todavía no hay fotos.</p> : (
          <ul className="m-0 mt-4 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-4">
            {f.fotos.map((c, i) => (
              <li key={c} className="flex flex-col gap-2 rounded-2xl border border-borde bg-superficie p-2">
                <div className="relative aspect-square overflow-hidden rounded-[10px] bg-crema-suave">
                  <img src={urlDe(c)} alt={`Foto ${i + 1} de ${f.fotos.length}`} className="h-full w-full object-cover" />
                  {i === 0 ? <span className="absolute left-1.5 top-1.5 rounded-pill bg-texto px-2 py-0.5 text-xs font-bold text-dorado-claro">Principal</span> : null}
                </div>
                <button type="button" onClick={() => { reemplazando.current = c; inputReemplazo.current?.click(); }} disabled={!!subiendo} aria-label={`Reemplazar la foto ${i + 1}`} className={botonSecundario + " !min-h-toque"}><RefreshCw size={18} aria-hidden="true" />Reemplazar</button>
                <div className="flex items-center justify-between gap-1">
                  <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} aria-label={`Mover la foto ${i + 1} a la izquierda`} className={botonSecundario + " !min-w-toque !px-0"}><ArrowLeft size={20} aria-hidden="true" /></button>
                  <button type="button" onClick={() => mover(i, 1)} disabled={i === f.fotos.length - 1} aria-label={`Mover la foto ${i + 1} a la derecha`} className={botonSecundario + " !min-w-toque !px-0"}><ArrowRight size={20} aria-hidden="true" /></button>
                  <button type="button" onClick={() => set("fotos", f.fotos.filter((_, j) => j !== i))} aria-label={`Quitar la foto ${i + 1}`} className={botonPeligro + " !min-w-toque !px-0"}><X size={20} aria-hidden="true" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className={tarjeta + " sticky bottom-3 z-10 flex flex-col gap-3 shadow-tarjeta"}>
        <CajaError error={error} errores={errores} />
        {ok ? <p role="status" className="m-0 rounded-[10px] bg-exito-fondo p-3 text-sm text-exito-texto">{ok}</p> : null}
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={guardando || !!subiendo} className={botonPrimario}>{guardando ? "Guardando…" : "Guardar producto"}</button>
          <Link href="/admin" className={botonSecundario}>Cancelar</Link>
          {!creando ? (
            confirmarBorrar ? (
              <span className="ml-auto flex flex-wrap items-center gap-2" role="group" aria-label="Confirmar borrado">
                <span className="text-sm font-bold">¿Borrar el producto y todas sus fotos?</span>
                <button type="button" onClick={() => void borrar()} disabled={guardando} className={botonPeligro}>Sí, borrar</button>
                <button type="button" onClick={() => setConfirmarBorrar(false)} className={botonSecundario}>No</button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmarBorrar(true)} className={botonPeligro + " ml-auto"}><Trash2 size={18} aria-hidden="true" />Borrar producto</button>
            )
          ) : null}
        </div>
      </div>
    </form>
  );
}

/** Selector múltiple de categorías: la primera elegida es la principal y se puede cambiar. */
function CategoriasProducto({ categorias, elegidas, onCambio, className = "" }: { categorias: CategoriaAdmin[]; elegidas: string[]; onCambio: (v: string[]) => void; className?: string }) {
  const nombre = (id: string) => categorias.find((c) => c.id === id)?.nombre ?? id;
  return (
    <fieldset className={"m-0 min-w-0 rounded-[10px] border-0 p-0 " + className}>
      <legend className="mb-1.5 p-0 text-sm font-extrabold">Categorías</legend>
      <p className="m-0 mb-2 text-[13px] text-texto-2">Elegí una o más. El producto aparece en el listado de cada una; la principal se usa en la foto y las migas de pan.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Categorías disponibles">
        {categorias.map((c) => {
          const on = elegidas.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() => onCambio(alternarCategoria(elegidas, c.id))}
              className={"flex min-h-toque items-center gap-2 rounded-pill border px-3 text-sm font-bold " + (on ? "border-texto bg-crema-suave-sel text-texto" : "border-borde-campo bg-superficie text-texto-2")}
            >
              {c.nombre}
              {on ? <span aria-hidden="true">✓</span> : null}
            </button>
          );
        })}
        {elegidas.filter((id) => !categorias.some((c) => c.id === id)).map((id) => (
          <button key={id} type="button" role="checkbox" aria-checked onClick={() => onCambio(alternarCategoria(elegidas, id))} className="flex min-h-toque items-center gap-2 rounded-pill border border-texto bg-crema-suave-sel px-3 text-sm font-bold">{id} ✓</button>
        ))}
      </div>
      {elegidas.length > 0 ? (
        <ul className="m-0 mt-3 flex list-none flex-wrap gap-2 p-0" aria-label="Categorías elegidas">
          {elegidas.map((id, k) => (
            <li key={id} className="flex items-center gap-2 rounded-pill border border-borde bg-superficie py-1 pl-3 pr-1 text-sm">
              <span className="font-bold">{nombre(id)}</span>
              {k === 0 ? (
                <span className="inline-flex items-center gap-1 rounded-pill bg-texto px-2 py-0.5 text-xs font-bold text-dorado-claro"><Star size={12} aria-hidden="true" />Principal</span>
              ) : (
                <button type="button" onClick={() => onCambio(hacerPrincipal(elegidas, id))} aria-label={`Hacer principal a ${nombre(id)}`} className="min-h-toque rounded-pill border border-borde-campo bg-superficie px-3 text-xs font-bold text-link">Hacer principal</button>
              )}
              <button type="button" onClick={() => onCambio(alternarCategoria(elegidas, id))} aria-label={`Quitar ${nombre(id)}`} className="flex h-11 w-11 items-center justify-center rounded-full border-0 bg-transparent text-error"><X size={16} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="m-0 mt-2 text-sm font-bold text-error">Elegí al menos una categoría.</p>
      )}
    </fieldset>
  );
}
