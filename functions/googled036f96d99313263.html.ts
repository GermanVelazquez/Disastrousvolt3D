/**
 * Google Search Console verification file. Served from a function because Cloudflare Pages
 * redirects static `*.html` to the extensionless URL (308), and the verifier expects a 200
 * at this exact URL.
 */
export function onRequest(): Response {
  return new Response("google-site-verification: googled036f96d99313263.html", {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}
