"use client";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cambiarCuenta } from "@/lib/admin-api";
import { mensajeCuenta, validarFormCuenta, type ErroresCuenta, type FormCuenta } from "@/lib/admin-cuenta";
import { RUTA_LOGIN } from "@/lib/admin-login";
import { botonPrimario, botonSecundario, CajaError, campoCls, Cargando, Titulo, tarjeta, useCarga } from "./ui";

export const EVENTO_CUENTA = "dv-cuenta";
const VACIO: FormCuenta = { claveActual: "", usuarioNuevo: "", claveNueva: "", claveNueva2: "" };

type Aviso = { tipo: "ok" | "error"; texto: string };

function CampoClave({
  id, etiqueta, valor, onCambio, ver, error, autoComplete, inputRef, deshabilitado,
}: {
  id: string; etiqueta: string; valor: string; onCambio: (v: string) => void; ver: boolean; error?: string; autoComplete: string;
  inputRef?: React.Ref<HTMLInputElement>; deshabilitado: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-bold">{etiqueta}</label>
      <input
        id={id}
        ref={inputRef}
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        type={ver ? "text" : "password"}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        disabled={deshabilitado}
        className={campoCls}
      />
      {error ? <span id={`${id}-error`} className="text-[13px] text-error">{error}</span> : null}
    </div>
  );
}

/** /admin/cuenta — "Mi cuenta": cambiar la contraseña y, si se quiere, el usuario. Sigue con la sesión (cookie nueva). */
export function CuentaAdmin() {
  const { datos: yo, cargando, error: errorYo } = useCarga<{ usuario: string }>("/api/admin/yo");
  const [f, setF] = useState<FormCuenta>(VACIO);
  const [ver, setVer] = useState(false);
  const [errores, setErrores] = useState<ErroresCuenta>({});
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [enviando, setEnviando] = useState(false);
  const refs = {
    claveActual: useRef<HTMLInputElement>(null),
    usuarioNuevo: useRef<HTMLInputElement>(null),
    claveNueva: useRef<HTMLInputElement>(null),
    claveNueva2: useRef<HTMLInputElement>(null),
  };
  const refAviso = useRef<HTMLDivElement>(null);
  const set = (campo: keyof FormCuenta) => (v: string) => setF((x) => ({ ...x, [campo]: v }));

  if (errorYo) return <CajaError error={errorYo} />;
  if (cargando || !yo) return <Cargando />;
  const local = yo.usuario === "local";

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault();
    if (enviando) return;
    setAviso(null);
    const { errores: e, cuerpo } = validarFormCuenta(f, yo.usuario);
    setErrores(e);
    if (!cuerpo) {
      const primero = (["claveActual", "usuarioNuevo", "claveNueva", "claveNueva2"] as const).find((k) => e[k]);
      if (primero) refs[primero].current?.focus();
      else setTimeout(() => refAviso.current?.focus(), 0);
      if (e.general) setAviso({ tipo: "error", texto: e.general });
      return;
    }
    setEnviando(true);
    const r = await cambiarCuenta(cuerpo);
    setEnviando(false);
    if (r.ok) {
      setF(VACIO);
      setErrores({});
      setVer(false);
      setAviso({
        tipo: "ok",
        texto: cuerpo.usuarioNuevo ? `Listo. Tu usuario ahora es "${r.usuario}"${cuerpo.claveNueva ? " y tu contraseña quedó cambiada" : ""}. Seguís con la sesión abierta.` : "Listo. Tu contraseña quedó cambiada. Seguís con la sesión abierta.",
      });
      if (r.usuario) window.dispatchEvent(new CustomEvent(EVENTO_CUENTA, { detail: r.usuario }));
      setTimeout(() => refAviso.current?.focus(), 0);
      return;
    }
    const m = mensajeCuenta(r.status, r.body);
    if (m.tipo === "sesion") {
      window.location.assign(RUTA_LOGIN);
      return;
    }
    if (m.tipo === "clave-actual") {
      setErrores({ claveActual: m.mensaje });
      setF((x) => ({ ...x, claveActual: "" }));
      refs.claveActual.current?.focus();
      return;
    }
    setAviso({ tipo: "error", texto: m.mensaje });
    setTimeout(() => refAviso.current?.focus(), 0);
  };

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <Titulo>Mi cuenta</Titulo>
      <p className="m-0 text-texto-2">
        Estás ingresado como <b>{yo.usuario}</b>. Para cambiar tu contraseña (y, si querés, tu usuario) necesitamos la contraseña actual.
        Al guardar se cierran las demás sesiones abiertas; esta sigue activa.
      </p>
      {local ? (
        <p role="status" className="m-0 rounded-[10px] bg-crema-suave p-3 text-sm text-texto">
          Estás en el modo local (<code>ADMIN_LOCAL</code>): el cambio se guarda en la base local y rige cuando entres con usuario y contraseña.
        </p>
      ) : null}

      <form onSubmit={(ev) => void enviar(ev)} noValidate className={tarjeta + " flex flex-col gap-4"}>
        {aviso ? (
          <div
            ref={refAviso}
            tabIndex={-1}
            role={aviso.tipo === "error" ? "alert" : "status"}
            className={"rounded-[10px] p-3 text-sm " + (aviso.tipo === "error" ? "bg-[#FBEAE8] text-error" : "bg-exito-fondo text-exito-texto")}
          >
            {aviso.texto}
          </div>
        ) : null}

        <CampoClave id="cuenta-actual" etiqueta="Contraseña actual" valor={f.claveActual} onCambio={set("claveActual")} ver={ver} error={errores.claveActual} autoComplete="current-password" inputRef={refs.claveActual} deshabilitado={enviando} />

        <div className="flex flex-col gap-1.5">
          <label htmlFor="cuenta-usuario" className="text-sm font-bold">Usuario nuevo <span className="font-normal text-texto-2">(opcional)</span></label>
          <input
            id="cuenta-usuario"
            ref={refs.usuarioNuevo}
            value={f.usuarioNuevo}
            onChange={(e) => set("usuarioNuevo")(e.target.value)}
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder={yo.usuario}
            aria-invalid={errores.usuarioNuevo ? true : undefined}
            aria-describedby={errores.usuarioNuevo ? "cuenta-usuario-error" : "cuenta-usuario-ayuda"}
            disabled={enviando}
            className={campoCls}
          />
          <span id="cuenta-usuario-ayuda" className="text-[13px] text-texto-2">De 3 a 40 caracteres: letras (también con tilde o ñ), números y . _ - (sin espacios).</span>
          {errores.usuarioNuevo ? <span id="cuenta-usuario-error" className="text-[13px] text-error">{errores.usuarioNuevo}</span> : null}
        </div>

        <CampoClave id="cuenta-nueva" etiqueta="Contraseña nueva (12 caracteres o más)" valor={f.claveNueva} onCambio={set("claveNueva")} ver={ver} error={errores.claveNueva} autoComplete="new-password" inputRef={refs.claveNueva} deshabilitado={enviando} />
        <CampoClave id="cuenta-nueva2" etiqueta="Repetí la contraseña nueva" valor={f.claveNueva2} onCambio={set("claveNueva2")} ver={ver} error={errores.claveNueva2} autoComplete="new-password" inputRef={refs.claveNueva2} deshabilitado={enviando} />

        <button
          type="button"
          onClick={() => setVer((v) => !v)}
          aria-pressed={ver}
          className="inline-flex min-h-toque items-center gap-2 self-start rounded-[10px] border border-borde-campo bg-superficie px-3 text-sm font-bold text-texto hover:bg-crema-suave"
        >
          {ver ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
          {ver ? "Ocultar contraseñas" : "Mostrar contraseñas"}
        </button>

        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={enviando} className={botonPrimario}>{enviando ? "Guardando…" : "Guardar cambios"}</button>
          <Link href="/admin" className={botonSecundario}>Volver al panel</Link>
        </div>
      </form>
    </div>
  );
}
