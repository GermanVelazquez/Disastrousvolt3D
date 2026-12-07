"use client";
import { useEffect, useState } from "react";
import { CLAVES_CONFIG, ConfigAdminSchema, type ConfigAdmin } from "@dv/schema";
import { api, comoPanel } from "@/lib/admin-api";
import type { ErrorPanel } from "@/lib/admin-helpers";
import { botonPrimario, Campo, CajaError, campoCls, Cargando, tarjeta, Titulo, useCarga } from "./ui";

type Clave = (typeof CLAVES_CONFIG)[number];
const CAMPOS: Record<Clave, { etiqueta: string; ayuda: string; area?: boolean }> = {
  nombre_tienda: { etiqueta: "Nombre de la tienda", ayuda: "Aparece en el pie y en el título de la página." },
  whatsapp_numero: { etiqueta: "Número de WhatsApp", ayuda: "Solo dígitos, con código de país y sin + ni espacios. Ej.: 5492657706208 (54 9 + código de área + número)." },
  horario_atencion: { etiqueta: "Horario de atención", ayuda: "Ej.: Lunes a viernes de 9 a 18 h." },
  instagram_url: { etiqueta: "Instagram", ayuda: "Link completo que empiece con https://. Vacío = no se muestra." },
  texto_envios: { etiqueta: "Texto de la página de envíos", ayuda: "Se muestra arriba de las formas de entrega.", area: true },
  beneficio_1_titulo: { etiqueta: "Beneficio 1: título", ayuda: "Tarjetas del inicio." },
  beneficio_1_texto: { etiqueta: "Beneficio 1: texto", ayuda: "" },
  beneficio_2_titulo: { etiqueta: "Beneficio 2: título", ayuda: "" },
  beneficio_2_texto: { etiqueta: "Beneficio 2: texto", ayuda: "" },
  beneficio_3_titulo: { etiqueta: "Beneficio 3: título", ayuda: "" },
  beneficio_3_texto: { etiqueta: "Beneficio 3: texto", ayuda: "" },
  cp_origen: { etiqueta: "Código postal de origen", ayuda: "4 dígitos, desde donde despachás. Se usa para cotizar el envío." },
};

export function ConfigAdminView() {
  const carga = useCarga<ConfigAdmin>("/api/admin/config");
  const [form, setForm] = useState<ConfigAdmin | null>(null);
  const [error, setError] = useState<ErrorPanel | null>(null);
  const [errores, setErrores] = useState<string[]>([]);
  const [ok, setOk] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (carga.datos) setForm(carga.datos);
  }, [carga.datos]);

  const guardar = async () => {
    if (!form) return;
    setError(null);
    setErrores([]);
    setOk(false);
    const r = ConfigAdminSchema.safeParse(form);
    if (!r.success) return setErrores(r.error.issues.map((i) => `${CAMPOS[i.path[0] as Clave]?.etiqueta ?? "Configuración"}: ${i.message}`));
    setGuardando(true);
    try {
      setForm(await api<ConfigAdmin>("PUT", "/api/admin/config", r.data));
      setOk(true);
    } catch (e) {
      setError(comoPanel(e));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div>
      <Titulo>Configuración</Titulo>
      {carga.cargando ? <Cargando /> : null}
      {carga.error ? <CajaError error={carga.error} onReintentar={carga.recargar} /> : null}
      {form ? (
        <form onSubmit={(e) => { e.preventDefault(); void guardar(); }} className={tarjeta + " flex max-w-2xl flex-col gap-4"}>
          {CLAVES_CONFIG.map((k) => (
            <Campo key={k} etiqueta={CAMPOS[k].etiqueta} ayuda={CAMPOS[k].ayuda || undefined}>
              {CAMPOS[k].area ? (
                <textarea value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} rows={4} className={campoCls + " py-2"} />
              ) : (
                <input value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} inputMode={k === "whatsapp_numero" || k === "cp_origen" ? "numeric" : undefined} className={campoCls} />
              )}
            </Campo>
          ))}
          <CajaError error={error} errores={errores} />
          {ok ? <p role="status" className="m-0 rounded-[10px] bg-exito-fondo p-3 text-sm text-exito-texto">Guardado. Recordá “Publicar cambios” para verlo en la tienda.</p> : null}
          <div><button type="submit" disabled={guardando} className={botonPrimario}>{guardando ? "Guardando…" : "Guardar configuración"}</button></div>
        </form>
      ) : null}
    </div>
  );
}
