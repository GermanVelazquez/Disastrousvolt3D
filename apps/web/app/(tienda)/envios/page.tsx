import type { Metadata } from "next";
import { EntregaCard } from "@/components/EntregaCard";
import { getCatalog } from "@/lib/catalog";
import { pageMetadata } from "@/lib/seo";
import { hayWhatsApp } from "@/lib/tienda";
import { linkWhatsApp } from "@/lib/whatsapp";

export function generateMetadata(): Metadata {
  return pageMetadata({
    path: "/envios",
    titulo: "Envíos a todo el país",
    descripcion: "Envíos a todo el país desde Villa Mercedes, San Luis, y retiro en el lugar. Consultá costo y plazo de tus productos de impresión 3D a pedido.",
    nombreTienda: getCatalog().config.nombreTienda,
  });
}

export default function EnviosPage() {
  const { entregas, config } = getCatalog();
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="m-0 font-titulo text-[28px] font-extrabold">Envíos</h1>
      {entregas.length === 0 ? (
        <p className="m-0 rounded-2xl border border-dashed border-borde-punteado bg-superficie p-6 text-texto-2">
          Todavía estamos definiendo las formas de entrega. Cuando las tengamos las vas a ver acá.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {[...entregas].sort((a, b) => a.orden - b.orden).map((e) => <EntregaCard key={e.id} entrega={e} />)}
        </div>
      )}
      {config.textoEnvios && <p className="m-0 whitespace-pre-line leading-relaxed text-texto-2">{config.textoEnvios}</p>}
      {hayWhatsApp(config.whatsappNumero) && (
      <a
        href={linkWhatsApp(config.whatsappNumero, "¡Hola! Quiero consultar por los envíos.")}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-[50px] w-fit items-center rounded-xl bg-dorado px-6 font-extrabold text-texto hover:bg-dorado-hover"
      >
        Consultar por WhatsApp
      </a>
      )}
    </div>
  );
}
