/** Sección "Borrador" del panel: constantes y helpers puros (la pantalla vive en `components/admin/BorradorAdmin.tsx`). */

export const RUTA_BORRADOR = "/api/admin/borrador";
export const URL_ZIP_EXTENSION = "/extension/disastrousvolt-borrador.zip";

export const PASOS_INSTALACION = [
  "Descomprimí el archivo zip en una carpeta.",
  "En Chrome, abrí chrome://extensions",
  "Activá el “Modo desarrollador” (arriba a la derecha).",
  "Tocá “Cargar descomprimida” y elegí la carpeta que descomprimiste.",
  "Fijá el ícono de la extensión en la barra de Chrome e iniciá sesión con el usuario del panel.",
];

/** `2025-03-07T23:30:00Z` → `07/03/2025` (UTC, igual que el aviso de la extensión); vacío si no es una fecha. */
export function fechaBorrador(iso: string): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${dos(d.getUTCDate())}/${dos(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}
