import { MessageCircle } from "lucide-react";
import { hayWhatsApp } from "@/lib/tienda";
import { linkWhatsApp } from "@/lib/whatsapp";

export function WhatsAppFab({ numero }: { numero: string }) {
  if (!hayWhatsApp(numero)) return null;
  return (
    <a
      href={linkWhatsApp(numero, "¡Hola! Quiero hacer una consulta.")}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Consultar por WhatsApp"
      className="fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-whatsapp text-white shadow-tarjeta"
    >
      <MessageCircle size={28} aria-hidden="true" />
    </a>
  );
}
