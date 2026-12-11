/** Fotos subidas al panel y a la extensión: tipos permitidos, tope de tamaño y comprobación de la firma de bytes. */
export const MAX_FOTO = 5 * 1024 * 1024;

export const TIPOS_FOTO: Record<string, { ext: string; firma: (b: Uint8Array) => boolean }> = {
  "image/webp": {
    ext: "webp",
    firma: (b) => ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP",
  },
  "image/jpeg": { ext: "jpg", firma: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", firma: (b) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v) },
};

function ascii(b: Uint8Array, desde: number, n: number) {
  return String.fromCharCode(...b.slice(desde, desde + n));
}
