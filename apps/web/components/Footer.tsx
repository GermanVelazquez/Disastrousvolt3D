import Link from "next/link";
import { Instagram, Undo2 } from "lucide-react";
import type { Config } from "@dv/schema";
import { hayWhatsApp } from "@/lib/tienda";
import { linkArrepentimiento } from "@/lib/whatsapp";
import { Logo } from "./Logo";

const LEGALES = [
  { href: "/legales/como-comprar", texto: "Cómo comprar" },
  { href: "/legales/privacidad", texto: "Privacidad" },
  { href: "/legales/terminos", texto: "Términos y condiciones" },
  { href: "/legales/arrepentimiento", texto: "Derecho de arrepentimiento" },
];

export function Footer({ config }: { config: Config }) {
  const link = "flex min-h-toque items-center text-sm text-white/85 hover:text-dorado-claro";
  return (
    <footer className="mt-16 bg-texto text-white">
      <div className="mx-auto grid max-w-contenido gap-8 px-6 py-10 sm:grid-cols-2 lg:grid-cols-3">
        <div className="flex flex-col gap-2">
          <Logo oscuro />
          <p className="m-0 text-sm text-white/85">{config.nombreTienda}</p>
          {config.horarioAtencion && <p className="m-0 text-sm text-white/70">Horario de atención: {config.horarioAtencion}</p>}
        </div>
        <nav aria-label="Información" className="flex flex-col">
          <h2 className="m-0 mb-1 font-titulo text-sm font-extrabold uppercase tracking-wider text-dorado-claro">Información</h2>
          <Link href="/envios" className={link}>Envíos</Link>
          {LEGALES.map((l) => (
            <Link key={l.href} href={l.href} className={link}>{l.texto}</Link>
          ))}
          {/* Obligatorio y destacado (Res. 424/2020): abre WhatsApp directo con la solicitud escrita. */}
          {hayWhatsApp(config.whatsappNumero) && (
          <a
            href={linkArrepentimiento(config.whatsappNumero)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 flex min-h-toque items-center gap-2 self-start rounded-pill border border-dorado-claro px-4 text-sm font-extrabold text-dorado-claro hover:bg-dorado-claro hover:text-texto"
          >
            <Undo2 size={18} aria-hidden="true" />
            Botón de arrepentimiento
          </a>
          )}
        </nav>
        {config.instagramUrl && (
          <div className="flex flex-col">
            <h2 className="m-0 mb-1 font-titulo text-sm font-extrabold uppercase tracking-wider text-dorado-claro">Seguinos</h2>
            <a href={config.instagramUrl} target="_blank" rel="noopener noreferrer" className={link + " gap-2"}>
              <Instagram size={20} aria-hidden="true" /> Instagram
            </a>
          </div>
        )}
      </div>
    </footer>
  );
}
