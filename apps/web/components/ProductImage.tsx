import type { ReactNode } from "react";
import type { Categoria, Producto } from "@dv/schema";
import { CubePlaceholder } from "./CubePlaceholder";

/**
 * Primera foto del producto, o el cubo de su color sobre el fondo de la categoría.
 * La foto se ve completa (`object-contain`) sea cual sea su proporción; el resto se rellena de blanco
 * (las fotos suelen tener fondo blanco). El color de la categoría queda solo para el cubo sin foto.
 */
export function ProductImage({
  producto,
  categoria,
  className = "h-[180px] w-full rounded-[10px]",
  cubeSize = 106,
  children,
}: {
  producto?: Producto;
  categoria: Categoria;
  className?: string;
  cubeSize?: number;
  children?: ReactNode;
}) {
  const foto = producto?.fotos[0];
  return (
    <div className={"relative flex items-center justify-center overflow-hidden " + className} style={{ background: foto ? "#fff" : categoria.colorFondo }}>
      {foto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={foto} alt={producto?.titulo ?? ""} className="h-full w-full object-contain" loading="lazy" />
      ) : (
        <CubePlaceholder color={producto?.colores[0]?.hex ?? categoria.colorAcento} size={cubeSize} bordeado />
      )}
      {children}
    </div>
  );
}
