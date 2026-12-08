import Link from "next/link";

/** Logo de la tienda (`public/logo.png`). También es el ícono de la pestaña (`app/icon.png`). */
export function LogoCubo({ size = 36 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- sitio exportado estático, sin optimizador de imágenes
    <img src="/logo.png" width={size} height={size} alt="" aria-hidden="true" className="flex-none rounded-lg" />
  );
}

export function Logo({ oscuro = false, nombre = "disastrousvolt" }: { oscuro?: boolean; nombre?: string }) {
  return (
    <Link href="/" className="flex min-h-toque items-center gap-2.5" aria-label="disastrousvolt.3D, ir al inicio">
      <LogoCubo />
      <span className={"font-titulo text-[22px] font-extrabold " + (oscuro ? "text-white" : "text-texto")}>
        {nombre}
        <span className={oscuro ? "text-dorado-claro" : "text-dorado-oscuro"}>.3D</span>
      </span>
    </Link>
  );
}
