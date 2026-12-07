"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { LogoCubo } from "@/components/Logo";
import { api, iniciarSesion } from "@/lib/admin-api";
import { DESTINO_TRAS_LOGIN, mensajeLogin, validarFormLogin } from "@/lib/admin-login";
import { botonPrimario, campoCls } from "./ui";

type Aviso = { tipo: "error" | "info"; texto: string };

/** /admin/login — pública (el borde no pide sesión acá). Un solo usuario. */
export function LoginAdmin() {
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [ver, setVer] = useState(false);
  const [errores, setErrores] = useState<{ usuario?: string; clave?: string }>({});
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [revisando, setRevisando] = useState(true);
  const refUsuario = useRef<HTMLInputElement>(null);
  const refClave = useRef<HTMLInputElement>(null);
  const refAviso = useRef<HTMLDivElement>(null);

  // Si ya hay sesión (o el panel está abierto en local), directo al panel. Si no está configurado, se avisa.
  useEffect(() => {
    let vivo = true;
    api<{ usuario: string }>("GET", "/api/admin/yo").then(
      () => vivo && window.location.replace(DESTINO_TRAS_LOGIN),
      (e) => {
        if (!vivo) return;
        const status = (e as { panel?: { status?: number } }).panel?.status ?? 0;
        if (status === 503) setAviso({ tipo: "info", texto: mensajeLogin(503, null).mensaje });
        setRevisando(false);
      },
    );
    return () => {
      vivo = false;
    };
  }, []);

  // Foco: al usuario cuando termina de revisar; al primer campo con error; al aviso cuando falla el servidor.
  useEffect(() => {
    if (!revisando) refUsuario.current?.focus();
  }, [revisando]);

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault();
    if (enviando) return;
    const e = validarFormLogin(usuario, clave);
    setErrores(e);
    setAviso(null);
    if (e.usuario) return refUsuario.current?.focus();
    if (e.clave) return refClave.current?.focus();
    setEnviando(true);
    const r = await iniciarSesion(usuario.trim(), clave);
    if (r.ok) {
      window.location.assign(DESTINO_TRAS_LOGIN);
      return;
    }
    setEnviando(false);
    const m = mensajeLogin(r.status, r.body);
    setAviso({ tipo: "error", texto: m.mensaje });
    if (m.tipo === "credenciales") {
      setClave("");
      refClave.current?.focus();
    } else {
      setTimeout(() => refAviso.current?.focus(), 0);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 px-6 py-10">
      <div className="flex items-center gap-2.5">
        <LogoCubo />
        <span className="font-titulo text-[22px] font-extrabold">
          disastrousvolt<span className="text-dorado-oscuro">.3D</span>
        </span>
      </div>
      <h1 className="m-0 font-titulo text-[28px] font-extrabold">Ingresar al panel</h1>
      <p className="m-0 text-texto-2">Solo para quien administra la tienda.</p>

      <form onSubmit={(ev) => void enviar(ev)} noValidate className="flex flex-col gap-4 rounded-2xl border border-borde bg-superficie p-5">
        {aviso ? (
          <div
            ref={refAviso}
            tabIndex={-1}
            role={aviso.tipo === "error" ? "alert" : "status"}
            className={"rounded-[10px] p-3 text-sm " + (aviso.tipo === "error" ? "bg-[#FBEAE8] text-error" : "bg-crema-suave text-texto")}
          >
            {aviso.texto}
          </div>
        ) : null}

        <label className="flex flex-col gap-1.5 text-sm font-bold" htmlFor="login-usuario">
          Usuario
          <input
            id="login-usuario"
            ref={refUsuario}
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={errores.usuario ? true : undefined}
            aria-describedby={errores.usuario ? "login-usuario-error" : undefined}
            disabled={enviando}
            className={campoCls}
          />
          {errores.usuario ? <span id="login-usuario-error" className="text-[13px] font-normal text-error">{errores.usuario}</span> : null}
        </label>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="login-clave" className="text-sm font-bold">Contraseña</label>
          <div className="flex gap-2">
            <input
              id="login-clave"
              ref={refClave}
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              type={ver ? "text" : "password"}
              autoComplete="current-password"
              aria-invalid={errores.clave ? true : undefined}
              aria-describedby={errores.clave ? "login-clave-error" : undefined}
              disabled={enviando}
              className={campoCls}
            />
            <button
              type="button"
              onClick={() => setVer((v) => !v)}
              aria-pressed={ver}
              aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}
              className="inline-flex min-h-toque min-w-toque flex-none items-center justify-center rounded-[10px] border border-borde-campo bg-superficie text-texto hover:bg-crema-suave"
            >
              {ver ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
            </button>
          </div>
          {errores.clave ? <span id="login-clave-error" className="text-[13px] text-error">{errores.clave}</span> : null}
        </div>

        <button type="submit" disabled={enviando || revisando} className={botonPrimario}>
          {enviando ? "Ingresando…" : "Ingresar"}
        </button>
      </form>

      <Link href="/" className="flex min-h-toque items-center text-sm font-bold text-dorado-oscuro">← Volver a la tienda</Link>
    </main>
  );
}
