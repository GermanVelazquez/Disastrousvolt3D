// Se inyecta en la pestaña activa con chrome.scripting.executeScript (debe ser autocontenida).
export function leerPagina() {
  const meta = (sel) => document.querySelector(sel)?.getAttribute("content") ?? "";
  const visibles = [];
  for (const img of document.images) {
    const r = img.getBoundingClientRect();
    const estilo = getComputedStyle(img);
    if (r.width <= 0 || r.height <= 0 || estilo.visibility === "hidden" || estilo.display === "none") continue;
    const src = img.currentSrc || img.src;
    if (src) visibles.push({ src, ancho: Math.round(r.width), alto: Math.round(r.height) });
  }
  return {
    url: location.href,
    titulo: meta('meta[property="og:title"]') || document.title || "",
    ogImage: meta('meta[property="og:image"]') || meta('meta[property="og:image:url"]'),
    twitterImage: meta('meta[name="twitter:image"]') || meta('meta[property="twitter:image"]'),
    imagenes: visibles,
  };
}
