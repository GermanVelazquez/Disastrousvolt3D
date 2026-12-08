"use client";
import { useEffect, useState } from "react";
import { BOTONES_BENEFICIO_DEFECTO, CLAVES_CONFIG, ConfigAdminSchema, TEXTOS_PRODUCTO_DEFECTO, type ConfigAdmin } from "@dv/schema";
import { api, comoPanel } from "@/lib/admin-api";
import type { ErrorPanel } from "@/lib/admin-helpers";
import { botonPrimario, Campo, CajaError, campoCls, Cargando, tarjeta, Titulo, useCarga } from "./ui";

type Clave = (typeof CLAVES_CONFIG)[number];
const CAMPOS: Record<Clave, { etiqueta: string; ayuda: string; area?: boolean; placeholder?: string }> = {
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
  beneficio_1_boton: { etiqueta: "Tarjeta 1: botón", ayuda: "Lleva a los productos por menos de $5.000.", placeholder: BOTONES_BENEFICIO_DEFECTO[0] },
  beneficio_2_boton: { etiqueta: "Tarjeta 2: botón", ayuda: "Abre el chat de WhatsApp. Sin número de WhatsApp no se muestra.", placeholder: BOTONES_BENEFICIO_DEFECTO[1] },
  beneficio_3_boton: { etiqueta: "Tarjeta 3: botón", ayuda: "Abre WhatsApp para consultar el estado del envío. Sin número de WhatsApp no se muestra.", placeholder: BOTONES_BENEFICIO_DEFECTO[2] },
  producto_envio_titulo: { etiqueta: "Envío: título", ayuda: "Vacío = el texto de ejemplo.", placeholder: TEXTOS_PRODUCTO_DEFECTO.envioTitulo },
  producto_envio_texto: { etiqueta: "Envío: texto", ayuda: "", area: true, placeholder: TEXTOS_PRODUCTO_DEFECTO.envioTexto },
  producto_retiro_titulo: { etiqueta: "Retiro: título", ayuda: "", placeholder: TEXTOS_PRODUCTO_DEFECTO.retiroTitulo },
  producto_retiro_texto: { etiqueta: "Retiro: texto", ayuda: "", area: true, placeholder: TEXTOS_PRODUCTO_DEFECTO.retiroTexto },
};

const GRUPOS: { titulo: string; claves: Clave[] }[] = [
  { titulo: "Botones de las tarjetas del inicio", claves: ["beneficio_1_boton", "beneficio_2_boton", "beneficio_3_boton"] },
  { titulo: "Textos de envío en cada producto", claves: ["producto_envio_titulo", "producto_envio_texto", "producto_retiro_titulo", "producto_retiro_texto"] },
];
const EN_GRUPO = new Set<Clave>(GRUPOS.flatMap((g) => g.claves));
const CLAVES_GENERALES = CLAVES_CONFIG.filter((k) => !EN_GRUPO.has(k));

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

  const campo = (k: Clave) =>
    form ? (
      <Campo key={k} etiqueta={CAMPOS[k].etiqueta} ayuda={CAMPOS[k].ayuda || undefined}>
        {CAMPOS[k].area ? (
          <textarea value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} rows={CAMPOS[k].placeholder ? 2 : 4} placeholder={CAMPOS[k].placeholder} className={campoCls + " py-2"} />
        ) : (
          <input value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} placeholder={CAMPOS[k].placeholder} inputMode={k === "whatsapp_numero" || k === "cp_origen" ? "numeric" : undefined} className={campoCls} />
        )}
      </Campo>
    ) : null;

  return (
    <div>
      <Titulo>Configuración</Titulo>
      {carga.cargando ? <Cargando /> : null}
      {carga.error ? <CajaError error={carga.error} onReintentar={carga.recargar} /> : null}
      {form ? (
        <form onSubmit={(e) => { e.preventDefault(); void guardar(); }} className={tarjeta + " flex max-w-2xl flex-col gap-4"}>
          {CLAVES_GENERALES.map((k) => campo(k))}
          {GRUPOS.map((g) => (
            <fieldset key={g.titulo} className="m-0 flex flex-col gap-4 border-0 border-t border-borde p-0 pt-4">
              <legend className="mb-2 p-0 font-titulo text-lg font-extrabold">{g.titulo}</legend>
              {g.claves.map((k) => campo(k))}
            </fieldset>
          ))}
          <CajaError error={error} errores={errores} />
          {ok ? <p role="status" className="m-0 rounded-[10px] bg-exito-fondo p-3 text-sm text-exito-texto">Guardado. Recordá “Publicar cambios” para verlo en la tienda.</p> : null}
          <div><button type="submit" disabled={guardando} className={botonPrimario}>{guardando ? "Guardando…" : "Guardar configuración"}</button></div>
        </form>
      ) : null}
    </div>
  );
}
