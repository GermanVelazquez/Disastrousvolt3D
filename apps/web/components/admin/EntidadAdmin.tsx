"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api, comoPanel } from "@/lib/admin-api";
import { entidadAForm, formAEntidad, slugDesdeTitulo, type CampoDef, type EntidadForm, type ErrorPanel } from "@/lib/admin-helpers";
import { botonPeligro, botonPrimario, botonSecundario, Campo, CajaError, campoCls, Cargando, Interruptor, tarjeta, Titulo, useCarga, Vacio } from "./ui";

type Item = Record<string, unknown>;

type Props = {
  titulo: string;
  /** "categorias", "colores", "entregas" o "banners". */
  ruta: string;
  singular: string;
  /** Artículo y adjetivo para los mensajes: "nueva" / "nuevo". */
  nuevo: string;
  campos: CampoDef[];
  vacio: Item;
  /** Identificador: texto en el cuerpo (categorías, colores, entregas) o número que pone el servidor (banners). */
  idTexto: boolean;
  tituloDe: (i: Item) => string;
  detalleDe?: (i: Item) => string;
  muestraDe?: (i: Item) => ReactNode;
  /** El `id` se sugiere a partir de este campo mientras se crea. */
  sugerirIdDe?: string;
  ayuda?: ReactNode;
};

export function EntidadAdmin(p: Props) {
  const lista = useCarga<Item[]>(`/api/admin/${p.ruta}`);
  // null = sin selección; "nuevo" = creando; otro = id del elemento editado
  const [sel, setSel] = useState<string | null>(null);
  const [form, setForm] = useState<EntidadForm>(entidadAForm(p.campos, p.vacio));
  const [idTocado, setIdTocado] = useState(false);
  const [error, setError] = useState<ErrorPanel | null>(null);
  const [errores, setErrores] = useState<string[]>([]);
  const [ok, setOk] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  const idDe = (i: Item) => String(i.id);
  const limpiar = () => {
    setError(null);
    setErrores([]);
    setOk("");
    setConfirmar(false);
  };
  const editar = (i: Item) => {
    limpiar();
    setSel(idDe(i));
    setForm(entidadAForm(p.campos, i));
  };
  const crear = () => {
    limpiar();
    setSel("nuevo");
    setIdTocado(false);
    setForm(entidadAForm(p.campos, p.vacio));
  };
  useEffect(() => {
    if (sel !== "nuevo" || idTocado || !p.sugerirIdDe || !p.idTexto) return;
    setForm((f) => ({ ...f, id: slugDesdeTitulo(String(f[p.sugerirIdDe!] ?? "")) }));
  }, [sel, idTocado, p.sugerirIdDe, p.idTexto, form[p.sugerirIdDe ?? ""]]);

  const guardar = async () => {
    limpiar();
    const r = formAEntidad(p.campos, form);
    if (!r.ok) return setErrores(r.errores);
    setGuardando(true);
    try {
      const creando = sel === "nuevo";
      let guardado: Item;
      if (p.idTexto) guardado = await api<Item>("PUT", `/api/admin/${p.ruta}/${encodeURIComponent(String(r.valor.id))}`, r.valor);
      else if (creando) guardado = await api<Item>("POST", `/api/admin/${p.ruta}`, r.valor);
      else guardado = await api<Item>("PUT", `/api/admin/${p.ruta}/${sel}`, r.valor);
      setOk(`Guardado. Recordá “Publicar cambios” para verlo en la tienda.`);
      setSel(idDe(guardado));
      setForm(entidadAForm(p.campos, guardado));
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
      await api<void>("DELETE", `/api/admin/${p.ruta}/${encodeURIComponent(sel ?? "")}`);
      setSel(null);
      setOk(`Se borró ${p.singular}.`);
      lista.recargar();
    } catch (e) {
      setError(comoPanel(e));
    } finally {
      setGuardando(false);
    }
  };

  const set = (clave: string, v: string | boolean) => setForm((f) => ({ ...f, [clave]: v }));
  const creando = sel === "nuevo";

  return (
    <div>
      <Titulo acciones={<button type="button" onClick={crear} className={botonPrimario}><Plus size={20} aria-hidden="true" />{p.nuevo}</button>}>{p.titulo}</Titulo>
      {p.ayuda ? <p className="mb-4 mt-0 text-sm text-texto-2">{p.ayuda}</p> : null}
      {ok && sel === null ? <p role="status" className="mb-3 rounded-[10px] bg-exito-fondo p-3 text-sm text-exito-texto">{ok}</p> : null}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section aria-label={`Lista de ${p.titulo.toLowerCase()}`}>
          {lista.cargando ? <Cargando /> : null}
          {lista.error ? <CajaError error={lista.error} onReintentar={lista.recargar} /> : null}
          {lista.datos && lista.datos.length === 0 ? <Vacio>Todavía no hay nada acá. Tocá “{p.nuevo}”.</Vacio> : null}
          {lista.datos && lista.datos.length > 0 ? (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {lista.datos.map((i) => {
                const on = sel === idDe(i);
                return (
                  <li key={idDe(i)}>
                    <button
                      type="button"
                      onClick={() => editar(i)}
                      aria-pressed={on}
                      className={"flex min-h-[56px] w-full items-center gap-3 rounded-2xl border p-3 text-left " + (on ? "border-texto bg-crema-suave-sel" : "border-borde bg-superficie")}
                    >
                      {p.muestraDe ? <span className="flex-none">{p.muestraDe(i)}</span> : null}
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="font-extrabold">{p.tituloDe(i)}</span>
                        {p.detalleDe ? <span className="text-[13px] text-texto-2">{p.detalleDe(i)}</span> : null}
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
            <p className="m-0 text-texto-2">Elegí uno de la lista para editarlo, o tocá “{p.nuevo}”.</p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void guardar();
              }}
              className="flex flex-col gap-4"
            >
              <h2 className="m-0 font-titulo text-xl font-extrabold">{creando ? p.nuevo : `Editar ${p.singular}`}</h2>
              {p.campos.map((c) => {
                const v = form[c.clave];
                if (c.tipo === "check") return <Interruptor key={c.clave} etiqueta={c.etiqueta} ayuda={c.ayuda} valor={v === true} onCambio={(x) => set(c.clave, x)} />;
                const bloqueado = c.soloAlCrear && !creando;
                const alCambiar = (x: string) => {
                  if (c.clave === "id") setIdTocado(true);
                  set(c.clave, x);
                };
                return (
                  <Campo key={c.clave} etiqueta={c.etiqueta} ayuda={bloqueado ? "El identificador no se puede cambiar." : c.ayuda}>
                    {c.tipo === "area" ? (
                      <textarea value={String(v)} onChange={(e) => alCambiar(e.target.value)} rows={3} className={campoCls + " py-2"} />
                    ) : c.tipo === "select" ? (
                      <select value={String(v)} onChange={(e) => alCambiar(e.target.value)} className={campoCls}>
                        {c.anulable ? <option value="">Ninguno</option> : null}
                        {c.opciones?.map((o) => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
                      </select>
                    ) : c.tipo === "color" ? (
                      <span className="flex items-center gap-2">
                        <input type="color" value={/^#[0-9A-Fa-f]{6}$/.test(String(v)) ? String(v) : "#000000"} onChange={(e) => alCambiar(e.target.value.toUpperCase())} aria-label={`${c.etiqueta}: elegir color`} className="h-11 w-14 flex-none cursor-pointer rounded-[10px] border border-borde-campo bg-crema-suave p-1" />
                        <input value={String(v)} onChange={(e) => alCambiar(e.target.value)} placeholder="#AABBCC" className={campoCls} />
                      </span>
                    ) : (
                      <input
                        value={String(v)}
                        onChange={(e) => alCambiar(e.target.value)}
                        inputMode={c.tipo === "numero" ? "numeric" : undefined}
                        readOnly={bloqueado}
                        className={campoCls + (bloqueado ? " opacity-70" : "")}
                      />
                    )}
                  </Campo>
                );
              })}
              <CajaError error={error} errores={errores} />
              {ok ? <p role="status" className="m-0 rounded-[10px] bg-exito-fondo p-3 text-sm text-exito-texto">{ok}</p> : null}
              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" disabled={guardando} className={botonPrimario}>{guardando ? "Guardando…" : "Guardar"}</button>
                <button type="button" onClick={() => { limpiar(); setSel(null); }} className={botonSecundario}>Cerrar</button>
                {!creando ? (
                  confirmar ? (
                    <span className="ml-auto flex flex-wrap items-center gap-2" role="group" aria-label="Confirmar borrado">
                      <span className="text-sm font-bold">¿Borrar {p.singular}?</span>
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
    </div>
  );
}
