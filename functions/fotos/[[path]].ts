/** GET /fotos/productos/..., /fotos/banners/... y /fotos/borrador/... — sirve las fotos desde el bucket R2 `FOTOS` (solo esos prefijos). */

interface R2ObjetoLike {
  body: ReadableStream;
  httpEtag?: string;
  httpMetadata?: { contentType?: string };
}
interface Contexto {
  params: { path?: string | string[] };
  env: { FOTOS: { get(clave: string): Promise<R2ObjetoLike | null> } };
}

const TIPOS: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  avif: "image/avif",
};

const PREFIJOS = ["productos", "banners", "borrador"];

const noEncontrada = () => new Response("No encontrada", { status: 404 });

export async function onRequestGet(context: Contexto): Promise<Response> {
  const p = context.params.path;
  const partes = Array.isArray(p) ? p : p ? [p] : [];
  if (
    partes.length < 2 ||
    !PREFIJOS.includes(partes[0]!) ||
    partes.some((s) => s === "" || s === "." || s.includes("..") || s.includes("\\"))
  ) {
    return noEncontrada();
  }
  const clave = partes.join("/");
  let objeto: R2ObjetoLike | null;
  try {
    objeto = await context.env.FOTOS.get(clave);
  } catch {
    return new Response("Error", { status: 500 });
  }
  if (!objeto) return noEncontrada();
  const ext = clave.split(".").pop()?.toLowerCase() ?? "";
  const headers = new Headers({
    "Content-Type": objeto.httpMetadata?.contentType ?? TIPOS[ext] ?? "application/octet-stream",
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });
  if (objeto.httpEtag) headers.set("ETag", objeto.httpEtag);
  return new Response(objeto.body, { headers });
}
