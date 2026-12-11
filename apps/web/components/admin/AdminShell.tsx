"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Boxes, ClipboardList, Bookmark, ExternalLink, Image as ImagenIcon, LogOut, Palette, UserCog, Rocket, Settings, Tags, Truck } from "lucide-react";
import type { PublicarRespuesta } from "@dv/schema";
import { LogoCubo } from "@/components/Logo";
import { api, cerrarSesion, comoPanel } from "@/lib/admin-api";
import type { ErrorPanel } from "@/lib/admin-helpers";
import { botonPrimario, botonSecundario, CajaError, Cargando } from "./ui";

const NAV = [
  { href: "/admin", texto: "Productos", Icono: Boxes, tambien: ["/admin/producto"] },
  { href: "/admin/pedidos", texto: "Pedidos", Icono: ClipboardList, tambien: ["/admin/pedido"] },
  { href: "/admin/categorias", texto: "Categorías", Icono: Tags, tambien: [] },
  { href: "/admin/colores", texto: "Colores", Icono: Palette, tambien: [] },
  { href: "/admin/banners", texto: "Carrusel", Icono: ImagenIcon, tambien: [] },
  { href: "/admin/entregas", texto: "Entregas", Icono: Truck, tambien: [] },
  { href: "/admin/borrador", texto: "Borrador", Icono: Bookmark, tambien: [] },
  { href: "/admin/configuracion", texto: "Configuración", Icono: Settings, tambien: [] },
];

type Sesion = { fase: "cargando" } | { fase: "ok"; usuario: string } | { fase: "error"; error: ErrorPanel };

function PantallaAcceso({ error }: { error: ErrorPanel }) {
  let titulo = "No pudimos abrir el panel";
  let texto: ReactNode = error.mensaje;
  if (error.tipo === "acceso") {
    titulo = "No tenés acceso al panel";
    texto = "Tu sesión no es válida. Ingresá de nuevo con tu usuario y contraseña.";
  } else if (error.tipo === "no-configurado") {
    titulo = "El panel todavía no está configurado";
    texto = (
      <>
        Falta configurar el acceso. En tu computadora, el panel solo abre si arrancás el sitio con <code>ADMIN_LOCAL=1</code> (por ejemplo{" "}
        <code>wrangler pages dev --binding ADMIN_LOCAL=1</code>) y entrás por <code>localhost</code>. En producción hace falta una cuenta (corré <code>pnpm admin:crear</code>, o cargá <code>ADMIN_USUARIO</code> y{" "}
        <code>ADMIN_CLAVE_HASH</code> como respaldo inicial) y el secreto <code>SESION_SECRETO</code> (mirá el README).
      </>
    );
  } else if (error.tipo === "no-existe") {
    titulo = "El panel necesita el servidor de Cloudflare";
    texto = "Esta página sola no alcanza: el panel usa la API del sitio. Abrilo con pnpm dev:full (o wrangler pages dev) en vez de pnpm dev.";
  }
  return (
    <div className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-6 py-10">
      <div className="flex items-center gap-2.5"><LogoCubo /><span className="font-titulo text-[22px] font-extrabold">Panel de administración</span></div>
      <h1 className="m-0 font-titulo text-[28px] font-extrabold">{titulo}</h1>
      <p className="m-0 leading-relaxed text-texto-2" role="alert">{texto}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => window.location.reload()} className={botonPrimario}>Probar de nuevo</button>
        <Link href="/" className={botonSecundario}>Ir a la tienda</Link>
      </div>
    </div>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/admin";
  const [sesion, setSesion] = useState<Sesion>({ fase: "cargando" });
  const [publicando, setPublicando] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string; error?: ErrorPanel } | null>(null);

  useEffect(() => {
    let vivo = true;
    api<{ usuario: string }>("GET", "/api/admin/yo").then(
      (r) => vivo && setSesion({ fase: "ok", usuario: r.usuario }),
      (e) => vivo && setSesion({ fase: "error", error: comoPanel(e) }),
    );
    // "Mi cuenta" avisa cuando cambia el usuario, para que el saludo no quede viejo.
    const alCambiarUsuario = (ev: Event) => {
      const usuario = (ev as CustomEvent<string>).detail;
      if (vivo && usuario) setSesion({ fase: "ok", usuario });
    };
    window.addEventListener("dv-cuenta", alCambiarUsuario);
    return () => {
      vivo = false;
      window.removeEventListener("dv-cuenta", alCambiarUsuario);
    };
  }, []);

  const salir = async () => {
    setSaliendo(true);
    if (!(await cerrarSesion())) {
      setSaliendo(false);
      setAviso({ ok: false, texto: "No pudimos cerrar la sesión.", error: comoPanel(null) });
    }
  };

  const publicar = async () => {
    setPublicando(true);
    setAviso(null);
    try {
      const r = await api<PublicarRespuesta>("POST", "/api/admin/publicar");
      setAviso({ ok: true, texto: r.mensaje });
    } catch (e) {
      const error = comoPanel(e);
      setAviso({ ok: false, texto: error.mensaje, error });
    } finally {
      setPublicando(false);
    }
  };

  if (sesion.fase === "cargando") return <div className="min-h-screen pt-20"><Cargando texto="Entrando al panel…" /></div>;
  if (sesion.fase === "error") return <PantallaAcceso error={sesion.error} />;

  const activo = (n: (typeof NAV)[number]) =>
    n.href === "/admin" ? pathname === "/admin" || n.tambien.some((p) => pathname.startsWith(p)) : pathname.startsWith(n.href) || n.tambien.some((p) => pathname.startsWith(p));

  return (
    <div className="min-h-screen">
      <header className="border-b-[3px] border-dorado bg-texto text-white">
        <div className="mx-auto flex max-w-contenido flex-wrap items-center gap-x-4 gap-y-2 px-6 py-3">
          <Link href="/admin" className="flex min-h-toque items-center gap-2.5 text-white" aria-label="Panel de disastrousvolt.3D, ir a productos">
            <LogoCubo size={30} />
            <span className="font-titulo text-lg font-extrabold">Panel<span className="text-dorado-claro"> · admin</span></span>
          </Link>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            <span className="text-[13px] text-white/80" title="Sesión iniciada">Hola, <b>{sesion.usuario}</b></span>
            <Link href="/" target="_blank" className="flex min-h-toque items-center gap-1.5 text-sm font-bold text-dorado-claro">
              Ver tienda <ExternalLink size={16} aria-hidden="true" />
            </Link>
            <button type="button" onClick={() => void publicar()} disabled={publicando} className={botonPrimario}>
              <Rocket size={18} aria-hidden="true" />
              {publicando ? "Publicando…" : "Publicar cambios"}
            </button>
            <Link href="/admin/cuenta" aria-current={pathname.startsWith("/admin/cuenta") ? "page" : undefined} className="inline-flex min-h-toque items-center gap-1.5 rounded-pill border border-white/40 bg-transparent px-4 text-sm font-bold text-white hover:bg-white/10">
              <UserCog size={16} aria-hidden="true" />
              Mi cuenta
            </Link>
            <button type="button" onClick={() => void salir()} disabled={saliendo} className="inline-flex min-h-toque items-center gap-1.5 rounded-pill border border-white/40 bg-transparent px-4 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-60">
              <LogOut size={16} aria-hidden="true" />
              {saliendo ? "Saliendo…" : "Cerrar sesión"}
            </button>
          </div>
        </div>
      </header>
      {aviso ? (
        <div className="mx-auto max-w-contenido px-6 pt-4">
          {aviso.ok ? (
            <div role="status" className="flex items-start justify-between gap-3 rounded-[10px] bg-exito-fondo p-3 text-sm text-exito-texto">
              <span><b>Listo.</b> {aviso.texto}</span>
              <button type="button" onClick={() => setAviso(null)} className="min-h-toque min-w-toque rounded-[10px] border-0 bg-transparent font-bold text-exito-texto" aria-label="Cerrar aviso">✕</button>
            </div>
          ) : (
            <CajaError error={aviso.error} />
          )}
        </div>
      ) : null}
      <div className="mx-auto grid max-w-contenido grid-cols-[minmax(0,1fr)] gap-6 px-6 py-6 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Secciones del panel" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          {NAV.map((n) => {
            const on = activo(n);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={"flex min-h-toque flex-none items-center gap-2 rounded-[10px] px-3 text-[15px] font-bold " + (on ? "bg-crema-suave-sel text-texto" : "text-texto-2 hover:bg-crema-suave")}
              >
                <n.Icono size={20} className="text-dorado-oscuro" aria-hidden="true" />
                {n.texto}
              </Link>
            );
          })}
        </nav>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
