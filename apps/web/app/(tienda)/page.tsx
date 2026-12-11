import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle, Tag, Truck } from "lucide-react";
import { Carousel } from "@/components/Carousel";
import { ProductCard } from "@/components/ProductCard";
import { ProductImage } from "@/components/ProductImage";
import { armarSlides } from "@/lib/banners";
import { categoriasOrdenadas, conteoPorCategoria, getCatalog, productosOrdenados } from "@/lib/catalog";
import { beneficiosVisibles, hayWhatsApp, tiendaVacia } from "@/lib/tienda";
import { botonBeneficio as textoBoton } from "@dv/schema";
import { HOME_LINEA, homeDescripcion, homeJsonLd, homeTitulo, jsonLdScript, pageMetadata } from "@/lib/seo";
import { linkSeguimiento, linkWhatsApp } from "@/lib/whatsapp";

export function generateMetadata(): Metadata {
  const { nombreTienda } = getCatalog().config;
  return pageMetadata({
    path: "/",
    titulo: homeTitulo(nombreTienda),
    descripcion: homeDescripcion(),
    nombreTienda,
    tituloAbsoluto: true,
    verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
  });
}

export default function Inicio() {
  const c = getCatalog();
  const cats = categoriasOrdenadas(c);
  const prods = productosOrdenados(c);
  const conteo = conteoPorCategoria(c);

  const slides = armarSlides(c.banners, c.categorias, prods);

  const beneficios = [
    { icono: Tag, href: "/ofertas/menos-de-5000" as string | null, externo: false },
    {
      icono: MessageCircle,
      href: hayWhatsApp(c.config.whatsappNumero) ? linkWhatsApp(c.config.whatsappNumero, "¡Hola! Quiero hacer una consulta.") : null,
      externo: true,
    },
    {
      icono: Truck,
      href: hayWhatsApp(c.config.whatsappNumero) ? linkSeguimiento(c.config.whatsappNumero) : null,
      externo: true,
    },
  ];
  const botonBeneficio = "flex h-11 items-center rounded-pill border-[1.5px] border-dorado bg-superficie px-[18px] text-sm font-bold text-texto";

  const tarjetas = beneficiosVisibles(c.config.beneficios);
  const vacia = tiendaVacia(c);
  const destacados = prods.filter((p) => p.destacado);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(homeJsonLd(c.config.nombreTienda)) }} />
      {vacia ? (
        <section aria-labelledby="preparando" className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-borde-punteado bg-superficie px-6 py-16 text-center">
          <h1 id="preparando" className="m-0 font-titulo text-[32px] font-extrabold">Estamos preparando la tienda</h1>
          <p className="m-0 max-w-md text-texto-2">Muy pronto vas a encontrar acá nuestros productos impresos en 3D. Volvé en unos días.</p>
        </section>
      ) : (
        <Carousel slides={slides} />
      )}

      <p className="m-0 mt-4 text-center text-sm text-texto-2">{HOME_LINEA}</p>

      {tarjetas.length > 0 && (
      <section className="mt-7 grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
        {tarjetas.map((b) => {
          const Icono = beneficios[b.indice].icono;
          const { href, externo } = beneficios[b.indice];
          const cta = textoBoton(b.indice, b.boton);
          return (
            <div key={b.indice} className="flex flex-col items-center gap-1.5 rounded-2xl border border-borde bg-superficie p-6 text-center">
              <Icono size={36} strokeWidth={1.8} className="text-dorado-hover" aria-hidden="true" />
              <h3 className="m-0 mt-1.5 font-titulo text-[15px] uppercase tracking-[.04em]">{b.titulo}</h3>
              <p className="m-0 mb-2.5 text-sm text-texto-2">{b.texto}</p>
              {href === null ? null : externo ? (
                <a href={href} target="_blank" rel="noopener noreferrer" className={botonBeneficio}>{cta}</a>
              ) : (
                <Link href={href} className={botonBeneficio}>{cta}</Link>
              )}
            </div>
          );
        })}
      </section>
      )}

      {cats.length > 0 && (
      <>
      <h2 className="mb-[18px] mt-11 font-titulo text-[30px] font-extrabold">Categorías destacadas</h2>
      <section className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
        {cats.map((cat) => (
          <Link key={cat.id} href={`/categoria/${cat.id}`} className="flex items-center gap-4 rounded-2xl border border-borde bg-superficie p-4 transition hover:-translate-y-0.5 hover:shadow-tarjeta">
            <ProductImage producto={prods.find((p) => p.categorias.includes(cat.id))} categoria={cat} className="h-[72px] w-[72px] flex-none rounded-[14px]" cubeSize={40} />
            <div className="flex flex-col gap-0.5">
              <span className="font-titulo text-[17px] font-bold text-texto">{cat.nombre}</span>
              <span className="text-sm text-texto-2">{cat.descripcion}</span>
              <span className="text-[13px] font-bold text-link">{conteo[cat.id] ?? 0} productos →</span>
            </div>
          </Link>
        ))}
      </section>
      </>
      )}

      {destacados.length > 0 && (
      <>
      <h2 className="mb-[18px] mt-11 font-titulo text-[30px] font-extrabold">Los más pedidos</h2>
      <section className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))" }}>
        {destacados.map((p) => (
          <ProductCard key={p.id} producto={p} categoria={c.categorias.find((x) => x.id === p.categoria)!} />
        ))}
      </section>
      </>
      )}
    </>
  );
}
