import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Undo2 } from "lucide-react";
import { getCatalog } from "@/lib/catalog";
import { BORRADOR, LEGALES, legalPorSlug } from "@/lib/legales";
import { pageMetadata } from "@/lib/seo";
import { hayWhatsApp } from "@/lib/tienda";
import { linkArrepentimiento } from "@/lib/whatsapp";

type Params = { slug: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return LEGALES.map((l) => ({ slug: l.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const legal = legalPorSlug(slug);
  if (!legal) return { title: "Información" };
  const { nombreTienda } = getCatalog().config;
  return pageMetadata({ path: `/legales/${slug}`, titulo: legal.titulo, descripcion: `${legal.titulo} de ${nombreTienda}: tienda de impresión 3D a pedido en Villa Mercedes, San Luis, con envíos a todo el país.`, nombreTienda });
}

export default async function LegalPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const legal = legalPorSlug(slug);
  if (!legal) notFound();
  const { config } = getCatalog();
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <nav aria-label="Migas de pan" className="flex items-center gap-2 text-sm text-texto-2">
        <Link href="/" className="flex min-h-toque items-center font-bold text-link">Inicio</Link>
        <span aria-hidden="true">›</span>
        <span>{legal.titulo}</span>
      </nav>
      <p role="note" className="m-0 rounded-[10px] border border-borde-punteado bg-crema-suave-sel px-4 py-3 text-sm font-extrabold">{BORRADOR}</p>
      <h1 className="m-0 font-titulo text-[28px] font-extrabold">{legal.titulo}</h1>
      {legal.parrafos.map((p, i) => (
        <section key={i} className="flex flex-col gap-1">
          {p.h ? <h2 className="m-0 font-titulo text-lg font-extrabold">{p.h}</h2> : null}
          <p className="m-0 leading-relaxed text-texto-2">{p.t}</p>
        </section>
      ))}
      {slug === "arrepentimiento" && hayWhatsApp(config.whatsappNumero) ? (
        <a
          href={linkArrepentimiento(config.whatsappNumero)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[50px] items-center gap-2 self-start rounded-xl bg-dorado px-6 font-extrabold text-texto hover:bg-dorado-hover"
        >
          <Undo2 size={20} aria-hidden="true" />
          Botón de arrepentimiento
        </a>
      ) : null}
    </div>
  );
}
