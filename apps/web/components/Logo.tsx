import Link from "next/link";

export function LogoCubo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <polygon points="50,8 92,31 50,54 8,31" fill="#D4A72C" />
      <polygon points="8,31 50,54 50,96 8,73" fill="#A9831C" />
      <polygon points="92,31 50,54 50,96 92,73" fill="#7A5E12" />
    </svg>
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
