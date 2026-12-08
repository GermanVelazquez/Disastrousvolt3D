import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Slide } from "@/components/Carousel";

// El transform JSX de vitest es el clásico (tsconfig "preserve"): el componente necesita `React` global.
(globalThis as { React?: unknown }).React = React;
const { Carousel } = await import("@/components/Carousel");

const base: Slide = {
  imagen: "/fotos/banners/a.webp", etiqueta: "", titulo: "Hola", texto: "", boton: "", href: null, enlazaTodo: false, hayTexto: true,
  colorFondo: "#F6EBCB", colorTexto: "#2A2419", foto: null, colorCubo: "#D4A72C", alt: "Hola", focoMovil: 50,
};
const html = (s: Partial<Slide>) => renderToStaticMarkup(React.createElement(Carousel, { slides: [{ ...base, ...s }] }));

describe("carrusel de la tienda (S17)", () => {
  it("con foto: alto fijo de 320 px y la foto cubre el marco (como antes del cambio de proporción)", () => {
    const h = html({});
    expect(h).toContain("h-[320px]");
    expect(h).toContain('class="absolute inset-0 h-full w-full object-cover');
    expect(h).not.toContain("h-auto");
    expect(h).toContain('<div class="relative">');
  });
  it("solo foto: se achica en proporción 1192:320 en cualquier ancho (nunca recorta) y sin alto fijo", () => {
    const h = html({ titulo: "", hayTexto: false });
    expect(h).toContain("aspect-[1192/320]");
    expect(h).not.toContain("h-[320px]");
    expect(h).toContain("object-cover");
  });

  it("con texto escrito en el panel mantiene los 320 px para que entre el texto", () => {
    const h = html({ titulo: "Hola", hayTexto: true });
    expect(h).toContain("h-[320px]");
    expect(h).not.toContain("aspect-[1192/320]");
  });

  it("el foco del celular se aplica solo en pantallas chicas: foco% 50% abajo de md, 50% 50% desde md", () => {
    const h = html({ focoMovil: 20 });
    expect(h).toContain("--foco:20% 50%");
    expect(h).toContain("[object-position:var(--foco)]");
    expect(h).toContain("md:[object-position:50%_50%]");
  });
  it("sin foto el diseño de color no cambia", () => {
    const h = html({ imagen: null });
    expect(h).toContain("h-[320px]");
    expect(h).not.toContain("--foco");
    expect(h).not.toContain("object-position");
  });
});
