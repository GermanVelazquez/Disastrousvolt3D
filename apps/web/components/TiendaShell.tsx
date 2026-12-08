import type { ReactNode } from "react";
import { categoriasOrdenadas, getCatalog } from "@/lib/catalog";
import { hayEnvioPais } from "@/lib/tienda";
import { CartProvider } from "./cart-context";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { WhatsAppFab } from "./WhatsAppFab";

/** Marco de la tienda: carrito, encabezado, pie y botón de WhatsApp. Lo usan `(tienda)/layout` y la página 404. */
export function TiendaShell({ children }: { children: ReactNode }) {
  const catalog = getCatalog();
  return (
    <CartProvider enviosPais={hayEnvioPais(catalog.entregas)}>
      <Header categorias={categoriasOrdenadas(catalog)} productos={catalog.productos} />
      <main className="mx-auto max-w-contenido px-6 pb-16 pt-6">{children}</main>
      <Footer config={catalog.config} />
      <WhatsAppFab numero={catalog.config.whatsappNumero} />
    </CartProvider>
  );
}
