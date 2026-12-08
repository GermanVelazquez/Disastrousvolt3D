import type { Banner, Categoria, Producto } from "@dv/schema";

export type Slide = {
  /** Foto del banner (`/fotos/banners/...`); con ella el slide va a pantalla completa. */
  imagen: string | null;
  etiqueta: string;
  titulo: string;
  texto: string;
  boton: string;
  /** Link a la categoría; null = el banner no lleva a ningún lado. */
  href: string | null;
  /** Con categoría y sin botón, toda la foto es el link. */
  enlazaTodo: boolean;
  /** Hay texto para dibujar sobre la foto (si no, solo la foto). */
  hayTexto: boolean;
  colorFondo: string;
  colorTexto: string;
  /** Sin foto del banner: foto del producto principal de la categoría, o null para mostrar su cubo. */
  foto: string | null;
  colorCubo: string;
  alt: string;
  /** Punto de foco horizontal de la foto en pantallas chicas (0–100). */
  focoMovil: number;
};

export function armarSlides(banners: Banner[], categorias: Categoria[], productos: Producto[]): Slide[] {
  return [...banners]
    .sort((a, b) => a.orden - b.orden)
    .map((b, i) => {
      const cat = b.categoria ? categorias.find((x) => x.id === b.categoria) : undefined;
      const p = b.categoria ? productos.find((x) => x.categorias.includes(b.categoria!)) : undefined;
      const href = b.categoria ? `/categoria/${b.categoria}` : null;
      return {
        imagen: b.imagen,
        etiqueta: b.etiqueta,
        titulo: b.titulo,
        texto: b.texto,
        boton: b.boton,
        href,
        enlazaTodo: href !== null && !b.boton,
        hayTexto: Boolean(b.etiqueta || b.titulo || b.texto || b.boton),
        colorFondo: b.colorFondo,
        colorTexto: b.colorTexto,
        foto: p?.fotos[0] ?? null,
        colorCubo: p?.colores[0]?.hex ?? cat?.colorAcento ?? "#D4A72C",
        alt: b.titulo || `Promoción ${i + 1}`,
        focoMovil: b.focoMovil,
      };
    });
}
