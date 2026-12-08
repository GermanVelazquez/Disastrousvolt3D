"use client";
import { useRef, useState } from "react";
import { Crop, ImagePlus, Plus, RefreshCw, Trash2, X } from "lucide-react";
import type { BannerAdmin, CategoriaAdmin } from "@dv/schema";
import { api, comoPanel, subirFotoBanner } from "@/lib/admin-api";
import { bannerAForm, bannerVacio, formABanner, type BannerForm, type ErrorPanel } from "@/lib/admin-helpers";
import { ASPECTO_MOVIL, posicionObjeto } from "@/lib/banner-encuadre";
import { EncuadreBanner } from "./EncuadreBanner";
import { botonPeligro, botonPrimario, botonSecundario, Campo, CajaError, campoCls, Cargando, Interruptor, tarjeta, Titulo, useCarga, Vacio } from "./ui";

/** Proporción del carrusel de la tienda (320 px de alto sobre el ancho del contenido). */
const ASPECTO = "1192 / 320";

export function BannersAdmin() {
  const cats = useCarga<CategoriaAdmin[]>("/api/admin/categorias");
  const lista = useCarga<BannerAdmin[]>("/api/admin/banners");
  // null = sin selección; "nuevo" = creando; número = id del banner editado
  const [sel, setSel] = useState<number | "nuevo" | null>(null);
  const [form, setForm] = useState<BannerForm>(bannerVacio());
  const [error, setError] = useState<ErrorPanel | null>(null);
  const [errores, setErrores] = useState<string[]>([]);
  const [ok, setOk] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [abriendo, setAbriendo] = useState(false);
  const [errorFoto, setErrorFoto] = useState("");
  // Foto que se está encuadrando (solo en memoria, no se guarda hasta confirmar el encuadre).
  const [encuadrando, setEncuadrando] = useState<File | null>(null);
  const input = useRef<HTMLInputElement>(null);

  if (cats.cargando) return <Cargando />;
  if (cats.error) return <CajaError error={cats.error} onReintentar={cats.recargar} />;
  const categorias = cats.datos ?? [];

  const limpiar = () => {
    setError(null);
    setErrores([]);
    setOk("");
    setConfirmar(false);
    setErrorFoto("");
  };
  const editar = (b: BannerAdmin) => {
    limpiar();
    setSel(b.id);
    setForm(bannerAForm(b));
  };
  const crear = () => {
    limpiar();
    setSel("nuevo");
    setForm({ ...bannerVacio(), orden: String((lista.datos?.reduce((m, b) => Math.max(m, b.orden), 0) ?? 0) + 1) });
  };
  const set = <K extends keyof BannerForm>(k: K, v: BannerForm[K]) => setForm((x) => ({ ...x, [k]: v }));

  // Elegir o reemplazar la foto abre el editor de encuadre; recién al confirmarlo se sube.
  const elegir = (archivo: File) => {
    setErrorFoto("");
    if (!archivo.type.startsWith("image/")) return setErrorFoto(`${archivo.name}: no es una imagen.`);
    setEncuadrando(archivo);
  };

  // "Encuadrar foto" de un banner que ya tiene foto: se baja la actual y se vuelve a encuadrar.
  const reencuadrar = async () => {
    if (!form.imagenUrl) return;
    setErrorFoto("");
    setAbriendo(true);
    try {
      const r = await fetch(form.imagenUrl);
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      setEncuadrando(new File([blob], "banner", { type: blob.type || "image/webp" }));
    } catch {
      setErrorFoto("No pudimos abrir la foto actual. Revisá tu conexión o subí otra.");
    } finally {
      setAbriendo(false);
    }
  };

  const usarEncuadre = async (foto: Blob, focoMovil: number, colorFondo: string) => {
    const subida = await subirFotoBanner(foto);
    setForm((x) => ({ ...x, imagen: subida.clave, imagenUrl: subida.url, focoMovil, colorFondo }));
    setEncuadrando(null);
  };

  const guardar = async () => {
    limpiar();
    const r = formABanner(form);
    if (!r.ok) return setErrores(r.errores);
    setGuardando(true);
    try {
      const g = sel === "nuevo" ? await api<BannerAdmin>("POST", "/api/admin/banners", r.banner) : await api<BannerAdmin>("PUT", `/api/admin/banners/${sel}`, r.banner);
      setOk("Guardado. Recordá “Publicar cambios” para verlo en la tienda.");
      setSel(g.id);
      setForm(bannerAForm(g));
      lista.recargar();
    } catch (e) {
      setError(comoPanel(e));
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    limpiar();
    setGuardando(true);
    try {
      await api<void>("DELETE", `/api/admin/banners/${sel}`);
      setSel(null);
      setOk("Se borró el banner.");
      lista.recargar();
    } catch (e) {
      setError(comoPanel(e));
    } finally {
      setGuardando(false);
    }
  };

  const v = formABanner(form);
  const creando = sel === "nuevo";
  const nombreCat = (id: string | null) => categorias.find((c) => c.id === id)?.nombre ?? id ?? "";

  return (
    <div>
      <Titulo acciones={<button type="button" onClick={crear} className={botonPrimario}><Plus size={20} aria-hidden="true" />Nuevo banner</button>}>Carrusel del inicio</Titulo>
      <p className="m-0 mb-4 text-sm text-texto-2">Las fotos que se ven arriba de todo en la página principal.</p>
      <p className="mb-4 mt-0 text-sm text-texto-2">Los banners son fotos que pasan en el carrusel del inicio. Podés agregar texto y un botón encima, o dejar solo la foto.</p>
      {ok && sel === null ? <p role="status" className="mb-3 rounded-[10px] bg-exito-fondo p-3 text-sm text-exito-texto">{ok}</p> : null}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <section aria-label="Lista de banners">
          {lista.cargando ? <Cargando /> : null}
          {lista.error ? <CajaError error={lista.error} onReintentar={lista.recargar} /> : null}
          {lista.datos && lista.datos.length === 0 ? <Vacio>Todavía no hay banners. Tocá “Nuevo banner”.</Vacio> : null}
          {lista.datos && lista.datos.length > 0 ? (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {[...lista.datos].sort((a, b) => a.orden - b.orden).map((b) => {
                const on = sel === b.id;
                return (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => editar(b)}
                      aria-pressed={on}
                      className={"flex min-h-[56px] w-full items-center gap-3 rounded-2xl border p-3 text-left " + (on ? "border-texto bg-crema-suave-sel" : "border-borde bg-superficie")}
                    >
                      <span className="block h-14 w-28 flex-none overflow-hidden rounded-[8px] border border-borde" style={{ background: b.colorFondo }}>
                        {b.imagenUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={b.imagenUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                        ) : null}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-extrabold">{b.titulo || (b.imagen ? "Solo foto" : "Sin título")}</span>
                        <span className="text-[13px] text-texto-2">
                          {b.activo ? "Activo" : "Oculto"} · orden {b.orden} · {b.categoria ? `lleva a ${nombreCat(b.categoria)}` : "sin link"}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </section>

        <section className={tarjeta} aria-label="Formulario">
          {sel === null ? (
            <p className="m-0 text-texto-2">Elegí un banner de la lista para editarlo, o tocá “Nuevo banner”.</p>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); void guardar(); }} className="flex flex-col gap-4">
              <h2 className="m-0 font-titulo text-xl font-extrabold">{creando ? "Nuevo banner" : "Editar banner"}</h2>

              <div>
                <p className="m-0 mb-1.5 text-sm font-extrabold">Así se ve en el inicio</p>
                <Vista form={form} nombreCat={nombreCat} />
                {form.imagenUrl ? (
                  <div className="mt-3">
                    <p className="m-0 mb-1.5 text-sm font-extrabold">Así se ve en el celular</p>
                    <Vista form={form} nombreCat={nombreCat} movil />
                    <Campo etiqueta="Qué parte se ve en el celular" ayuda="0 = izquierda, 50 = centro, 100 = derecha.">
                      <input type="range" min={0} max={100} step={1} value={form.focoMovil} onChange={(e) => set("focoMovil", Number(e.target.value))} aria-valuetext={form.focoMovil === 50 ? "centro" : `${form.focoMovil} de 100`} className="h-11 w-full cursor-pointer accent-dorado" />
                    </Campo>
                  </div>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => input.current?.click()} className={botonSecundario}>
                    {form.imagen ? <RefreshCw size={18} aria-hidden="true" /> : <ImagePlus size={18} aria-hidden="true" />}
                    {form.imagen ? "Reemplazar foto" : "Subir foto"}
                  </button>
                  {form.imagenUrl ? (
                    <button type="button" onClick={() => void reencuadrar()} disabled={abriendo} className={botonSecundario}><Crop size={18} aria-hidden="true" />{abriendo ? "Abriendo…" : "Encuadrar foto"}</button>
                  ) : null}
                  {form.imagen ? (
                    <button type="button" onClick={() => setForm((x) => ({ ...x, imagen: null, imagenUrl: null }))} className={botonPeligro}><X size={18} aria-hidden="true" />Quitar foto</button>
                  ) : null}
                  <input
                    ref={input}
                    type="file"
                    accept="image/*"
                    aria-label="Elegir la foto del banner"
                    className="sr-only"
                    onChange={(e) => { const a = e.target.files?.[0]; if (a) elegir(a); e.target.value = ""; }}
                  />
                </div>
                <p className="m-0 mt-1.5 text-[13px] text-texto-2">Mejor una foto horizontal. Después de elegirla la movés, la acercás y la recortás para que encaje en el carrusel.</p>
                {errorFoto ? <div className="mt-2"><CajaError errores={[errorFoto]} /></div> : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Campo etiqueta="Etiqueta (opcional)" ayuda="Texto chico arriba del título."><input value={form.etiqueta} onChange={(e) => set("etiqueta", e.target.value)} maxLength={40} className={campoCls} /></Campo>
                <Campo etiqueta="Título (opcional con foto)"><input value={form.titulo} onChange={(e) => set("titulo", e.target.value)} maxLength={120} className={campoCls} /></Campo>
                <Campo etiqueta="Texto (opcional)" className="sm:col-span-2"><textarea value={form.texto} onChange={(e) => set("texto", e.target.value)} rows={2} maxLength={300} className={campoCls + " py-2"} /></Campo>
                <Campo etiqueta="Categoría a la que lleva" ayuda="Sin botón, toda la foto es el link.">
                  <select value={form.categoria} onChange={(e) => set("categoria", e.target.value)} className={campoCls}>
                    <option value="">Sin link</option>
                    {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                  </select>
                </Campo>
                <Campo etiqueta="Texto del botón (opcional)" ayuda="Vacío = sin botón."><input value={form.boton} onChange={(e) => set("boton", e.target.value)} maxLength={40} className={campoCls} /></Campo>
                <Campo etiqueta="Orden" ayuda="Más chico aparece primero."><input value={form.orden} onChange={(e) => set("orden", e.target.value)} inputMode="numeric" className={campoCls} /></Campo>
                <div className="flex items-end"><Interruptor etiqueta="Activo" ayuda="Se muestra en el inicio." valor={form.activo} onCambio={(x) => set("activo", x)} /></div>
              </div>

              <details className="rounded-[10px] border border-borde bg-crema-suave px-3 py-1">
                <summary className="flex min-h-toque cursor-pointer items-center text-sm font-extrabold">Sin foto</summary>
                <p className="m-0 mb-3 text-[13px] text-texto-2">Estos colores solo se usan cuando el banner no tiene foto.</p>
                <div className="mb-3 grid gap-4 sm:grid-cols-2">
                  <ColorCampo etiqueta="Color de fondo" valor={form.colorFondo} onCambio={(x) => set("colorFondo", x)} />
                  <ColorCampo etiqueta="Color del texto" valor={form.colorTexto} onCambio={(x) => set("colorTexto", x)} />
                </div>
              </details>

              {!v.ok ? (
                <ul className="m-0 list-disc pl-5 text-[13px] text-texto-2" aria-label="Falta para poder guardar">
                  {v.errores.map((m) => <li key={m}>{m}</li>)}
                </ul>
              ) : null}
              <CajaError error={error} errores={errores} />
              {ok ? <p role="status" className="m-0 rounded-[10px] bg-exito-fondo p-3 text-sm text-exito-texto">{ok}</p> : null}
              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" disabled={guardando} className={botonPrimario}>{guardando ? "Guardando…" : "Guardar"}</button>
                <button type="button" onClick={() => { limpiar(); setSel(null); }} className={botonSecundario}>Cerrar</button>
                {!creando ? (
                  confirmar ? (
                    <span className="ml-auto flex flex-wrap items-center gap-2" role="group" aria-label="Confirmar borrado">
                      <span className="text-sm font-bold">¿Borrar el banner y su foto?</span>
                      <button type="button" onClick={() => void borrar()} disabled={guardando} className={botonPeligro}>Sí, borrar</button>
                      <button type="button" onClick={() => setConfirmar(false)} className={botonSecundario}>No</button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setConfirmar(true)} className={botonPeligro + " ml-auto"}><Trash2 size={18} aria-hidden="true" />Borrar</button>
                  )
                ) : null}
              </div>
            </form>
          )}
        </section>
      </div>
      {encuadrando ? <EncuadreBanner archivo={encuadrando} focoInicial={form.focoMovil} colorInicial={form.colorFondo} onUsar={usarEncuadre} onCancelar={() => setEncuadrando(null)} /> : null}
    </div>
  );
}

function ColorCampo({ etiqueta, valor, onCambio }: { etiqueta: string; valor: string; onCambio: (v: string) => void }) {
  return (
    <Campo etiqueta={etiqueta}>
      <span className="flex items-center gap-2">
        <input type="color" value={/^#[0-9A-Fa-f]{6}$/.test(valor) ? valor : "#000000"} onChange={(e) => onCambio(e.target.value.toUpperCase())} aria-label={`${etiqueta}: elegir color`} className="h-11 w-14 flex-none cursor-pointer rounded-[10px] border border-borde-campo bg-crema-suave p-1" />
        <input value={valor} onChange={(e) => onCambio(e.target.value)} placeholder="#AABBCC" className={campoCls} />
      </span>
    </Campo>
  );
}

/** Vista previa con la proporción del carrusel de la tienda; `movil`: la franja de ≈360×320 que se ve en el celular. */
function Vista({ form, nombreCat, movil = false }: { form: BannerForm; nombreCat: (id: string | null) => string; movil?: boolean }) {
  const hayTexto = Boolean(form.etiqueta || form.titulo || form.texto || form.boton);
  const conFoto = form.imagenUrl !== null;
  const color = conFoto ? "#FFFFFF" : form.colorTexto;
  return (
    <div
      className={"relative w-full overflow-hidden rounded-[20px] border border-borde" + (movil ? " max-w-[360px]" : "")}
      style={{ aspectRatio: movil ? String(ASPECTO_MOVIL) : ASPECTO, background: form.colorFondo }}
      role="img"
      aria-label={movil ? "Vista previa del banner en el celular" : "Vista previa del banner"}
    >
      {conFoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={form.imagenUrl!} alt="" className="absolute inset-0 h-full w-full object-cover" style={movil ? { objectPosition: posicionObjeto(form.focoMovil) } : undefined} />
      ) : null}
      {conFoto && hayTexto ? <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/35 to-transparent" /> : null}
      {!conFoto && !hayTexto ? <p className="absolute inset-0 m-0 flex items-center justify-center text-sm text-texto-2">Subí una foto o escribí un título</p> : null}
      {hayTexto ? (
        <div className="relative flex h-full w-[60%] flex-col items-start justify-center gap-1 px-[5%]">
          {form.etiqueta ? <span className="rounded-pill bg-white px-2 py-0.5 text-[10px] font-bold text-texto">{form.etiqueta}</span> : null}
          {form.titulo ? <span className="font-titulo text-[clamp(14px,3.2vw,28px)] font-extrabold leading-[1.1]" style={{ color }}>{form.titulo}</span> : null}
          {form.texto ? <span className="text-[clamp(10px,1.6vw,14px)]" style={{ color }}>{form.texto}</span> : null}
          {form.boton ? <span className="mt-0.5 rounded-pill bg-dorado px-3 py-1 text-[11px] font-extrabold text-texto" title={form.categoria ? `Lleva a ${nombreCat(form.categoria)}` : "Falta la categoría"}>{form.boton}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
