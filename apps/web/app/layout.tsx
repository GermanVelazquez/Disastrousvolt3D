import type { Metadata } from "next";
import { Montserrat, Nunito } from "next/font/google";
import type { ReactNode } from "react";
import { getCatalog } from "@/lib/catalog";
import "./globals.css";

const montserrat = Montserrat({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-montserrat", display: "swap" });
const nunito = Nunito({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-nunito", display: "swap" });

export function generateMetadata(): Metadata {
  const { config } = getCatalog();
  return {
    title: { default: config.nombreTienda, template: `%s · ${config.nombreTienda}` },
    description: "Productos impresos en 3D a pedido: juguetería, luminaria, organizadores y más. Pedí por WhatsApp.",
  };
}

/** Raíz común: fuentes y fondo. El marco de la tienda está en `(tienda)/layout` y el del panel en `admin/layout`. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={`${montserrat.variable} ${nunito.variable}`}>
      <body className="bg-fondo font-cuerpo text-[15px] text-texto">{children}</body>
    </html>
  );
}
