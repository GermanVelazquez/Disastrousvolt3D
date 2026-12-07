/** Cubo isométrico del color del producto (placeholder cuando no hay foto). */
export function CubePlaceholder({ color, size = 106, bordeado = false }: { color: string; size?: number; bordeado?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <polygon points="50,8 92,31 50,54 8,31" fill={color} stroke={bordeado ? "#00000022" : undefined} />
      <polygon points="8,31 50,54 50,96 8,73" fill={color} />
      <polygon points="8,31 50,54 50,96 8,73" fill="#000" fillOpacity=".2" />
      <polygon points="92,31 50,54 50,96 92,73" fill={color} />
      <polygon points="92,31 50,54 50,96 92,73" fill="#000" fillOpacity=".38" />
    </svg>
  );
}
