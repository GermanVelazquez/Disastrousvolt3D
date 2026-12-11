"use client";
import { useState } from "react";
import { Download, ExternalLink, Trash2 } from "lucide-react";
import type { BorradorItem } from "@dv/schema";
import { api, comoPanel } from "@/lib/admin-api";
import type { ErrorPanel } from "@/lib/admin-helpers";
import { fechaBorrador, PASOS_INSTALACION, RUTA_BORRADOR, URL_ZIP_EXTENSION } from "@/lib/admin-borrador";
import { botonPeligro, botonPrimario, botonSecundario, CajaError, Cargando, tarjeta, Titulo, useCarga, Vacio } from "./ui";

export function BorradorAdmin() {
  const lista = useCarga<BorradorItem[]>(RUTA_BORRADOR);
  // Quitar en dos pasos: el primer toque pide confirmar (solo una tarjeta a la vez).
  const [confirmando, setConfirmando] = useState<number | null>(null);
  const [quitando, setQuitando] = useState<number | null>(null);
  const [error, setError] = useState<ErrorPanel | null>(null);

  const quitar = async (item: BorradorItem) => {
    setError(null);
    setQuitando(item.id);
    try {
      await api("DELETE", `${RUTA_BORRADOR}/${item.id}`);
      setConfirmando(null);
      lista.recargar(); // recarga para que el aviso "Repetido" de las demás tarjetas quede al día
    } catch (e) {
      setError(comoPanel(e));
    } finally {
      setQuitando(null);
    }
  };

  const items = lista.datos ?? [];
  return (
    <>
      <Titulo
        acciones={
          <a href={URL_ZIP_EXTENSION} download className={botonPrimario}>
            <Download size={20} aria-hidden="true" />
            Descargar extensión
          </a>
        }
      >
        Borrador
      </Titulo>
      <p className="mt-0 text-texto-2">
        Modelos guardados con la extensión de Chrome: sirven para acordarte de qué producto era sin abrir cada link. La foto es solo de referencia.
      </p>

      <details className={tarjeta + " mb-5"}>
        <summary className="cursor-pointer font-extrabold">Cómo instalar la extensión</summary>
        <ol className="mb-0 mt-3 flex flex-col gap-1.5 pl-5 text-[15px]">
          {PASOS_INSTALACION.map((p) => <li key={p}>{p}</li>)}
        </ol>
      </details>

      {error ? <div className="mb-4"><CajaError error={error} /></div> : null}
      {lista.cargando ? <Cargando /> : null}
      {lista.error ? <CajaError error={lista.error} onReintentar={lista.recargar} /> : null}
      {lista.datos && items.length === 0 ? <Vacio>Todavía no hay nada en el borrador. Guardá modelos con la extensión de Chrome y aparecen acá.</Vacio> : null}

      {items.length > 0 ? (
        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((it) => (
            <li key={it.id} className={tarjeta + " flex flex-col gap-3 !p-4"}>
              <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[10px] bg-crema-suave text-sm text-texto-2">
                {it.fotoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.fotoUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  "Sin foto"
                )}
              </div>
              <div className="flex flex-wrap items-start gap-2">
                <h2 className="m-0 min-w-0 flex-1 break-words font-titulo text-lg font-extrabold">{it.titulo}</h2>
                {it.repetido ? <span className="rounded-pill bg-dorado px-2.5 py-0.5 text-xs font-extrabold text-texto" title="Hay otro guardado con el mismo link">Repetido</span> : null}
              </div>
              <a href={it.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-toque items-center gap-1.5 break-all text-sm font-bold text-dorado-oscuro">
                <ExternalLink size={16} className="flex-none" aria-hidden="true" />
                Abrir el link
              </a>
              <p className="m-0 text-[13px] text-texto-2">Guardado el {fechaBorrador(it.creado)}</p>
              {confirmando === it.id ? (
                <div className="flex flex-wrap gap-2" role="group" aria-label={`Confirmar quitar ${it.titulo}`}>
                  <button type="button" onClick={() => void quitar(it)} disabled={quitando === it.id} className={botonPeligro}>
                    <Trash2 size={18} aria-hidden="true" />
                    {quitando === it.id ? "Quitando…" : "Sí, quitar"}
                  </button>
                  <button type="button" onClick={() => setConfirmando(null)} disabled={quitando === it.id} className={botonSecundario}>Cancelar</button>
                </div>
              ) : (
                <button type="button" onClick={() => { setError(null); setConfirmando(it.id); }} className={botonSecundario + " self-start"}>
                  <Trash2 size={18} aria-hidden="true" />
                  Quitar
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
