# SEO de la tienda

Technical SEO for the public store (Next.js 15 App Router, `output: "export"`, apps/web) deployed at https://disastrousvolt3d.pages.dev. Goal: indexable, keyword-targeted pages for "impresiones 3d", "disastrousvolt" and local Villa Mercedes (San Luis) searches, with nationwide shipping.

## Specs

- S1 Domain. User: "Seguimos con pages.dev". Site origin is `https://disastrousvolt3d.pages.dev`, defined in ONE place (a single constant, overridable by env var at build) so a future custom domain is a one-line change. All absolute URLs (sitemap, canonical, Open Graph, JSON-LD) derive from it.
- S2 Market. User: "haria envios a todo el pais pero mi mercado fuerte es dentro de villa mercedes san luis arg". Titles, descriptions and business data target Villa Mercedes, San Luis (local) and mention shipping to all of Argentina.
- S3 Sitemap. Static `sitemap.xml` (Next `app/sitemap.ts`, works with static export) listing: home, every category page, every product page in the catalog (paused products are already absent from the catalog), `/envios`, `/ofertas/menos-de-5000`, and the `/legales/*` pages. Excludes `/buscar`, `/carrito`, `/admin*`, `/api*`, and the empty-catalog placeholder `sin-datos`.
- S4 Robots. `robots.txt` (Next `app/robots.ts`) allowing all crawlers, disallowing `/admin`, `/api`, `/carrito`, `/buscar`, and linking the sitemap absolute URL.
- S5 Canonical. `metadataBase` from S1 and a canonical URL on every public page.
- S6 Titles/descriptions with keywords. Examples approved by the user: home title "Impresiones 3D en Villa Mercedes, San Luis · disastrousvolt.3D"; category "Luminaria · impresión 3D · disastrousvolt.3D" (single pattern "<Categoría> · impresión 3D" for any name, see L6); product "Lámpara Luna impresa en 3D · disastrousvolt.3D" (pattern: "<Producto> impreso/a en 3D" — avoid gender mistakes; a neutral form like "<Producto> · impresión 3D" is acceptable if gender cannot be known). Descriptions mention impresión 3D a pedido, price on products, envíos a todo el país desde Villa Mercedes. `/envios`, `/ofertas`, `/legales/*` get descriptions. Store name comes from catalog config `nombreTienda` (never hardcode it where config exists). Titles must not duplicate the store name (root template already appends it).
- S7 Share preview. Open Graph + Twitter card: product pages use the first product photo (absolute URL), title and price; home and other pages use the logo (`/logo.png`) and store name. `og:locale` `es_AR`.
- S8 Structured data (JSON-LD). Product pages: `Product` with `Offer` (price, `priceCurrency` ARS, availability InStock, url) and `BreadcrumbList` (Inicio › Categoría › Producto). Home: `Organization`/`LocalBusiness`-style data with name, url, logo, and `areaServed` Villa Mercedes (San Luis) + Argentina. User: "por ahora nada despues pondremos contacto" — NO telephone, WhatsApp, Instagram, sameAs or address in JSON-LD for now.
- S9 Visible keyword text. Home shows a short visible line such as "Impresiones 3D a pedido en Villa Mercedes, San Luis. Envíos a todo el país." (keep existing design; one H1 per page). Category pages keep showing their panel-editable description.
- S10 Image alt. Product detail gallery images get `alt` with the product title (currently `alt=""`).
- S11 Search Console verification support: an optional build-time env var (e.g. `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`) that, when set, emits the `google-site-verification` meta tag on the home page; absent → nothing emitted.
- S12 Docs. README section explaining SEO pieces, the origin constant/env var, the verification env var, and the user-side steps (Search Console, Google Business Profile as service-area business in Villa Mercedes, writing 2–3 keyword lines per category description in the panel).

## Tasks

- T1 S1–S12 · worker · commit: 95ec1a6

## Log

- L1 User: "okey ya anda la extension la probe en mi pc , otra cosa https://disastrousvolt3d.pages.dev/ , que sea .page.dev hace algo realmente ? tipo solo pueden accedeer las personas con el link? no la podemos indexar ? y posicionar y ir teniendo una estrategia para que ciertas palabras claves ayuden , como impresiones 3d , disastrousvolt , y demas , como seria es?"
- L2 Decisions: SEO técnico "Primero mostrame un plan"; dominio "Seguimos con pages.dev"; zona "haria envios a todo el pais pero mi mercado fuerte es dentro de villa mercedes san luis arg".
- L3 After the plan (sitemap, robots, canonical, titles/descriptions, OG preview, JSON-LD Product/Breadcrumb/business, visible home text, gallery alt, Search Console tag, user-side guide): "Sí, implementalo completo"; contact data: "por ahora nada despues pondremos contacto".
- L4 Evidence (explore): Next ^15.1.3 static export; routes `/`, `/categoria/[id]`, `/producto/[id]`, `/buscar`, `/carrito`, `/envios`, `/ofertas/menos-de-5000`, `/legales/[slug]`; root metadata in apps/web/app/layout.tsx:10-16; product gallery alt="" at components/ProductoDetalle.tsx:56; no robots/sitemap/OG today; tests are vitest logic tests in apps/web/test importing lib/*.
- L5 Evidence (T1 worker, uncommitted): S1-S12 implemented. apps/web/lib/seo.ts (origin constant + builders), app/sitemap.ts, app/robots.ts, metadata on layout/home/categoria/producto/envios/ofertas/legales/buscar/carrito, JSON-LD on home and product, HOME_LINEA text, gallery thumbnail alt, verification env, README "## SEO". Tests apps/web/test/seo.test.ts: RED (module missing) then GREEN; `pnpm --filter @dv/web test` 15 files / 211 tests pass; tsc --noEmit exit 0; `pnpm build` exit 0; out/sitemap.xml 55 URLs, out/robots.txt has 4 Disallow + Sitemap line.
- L6 User on category titles: "las categorian van ir cambiando se indexaran acorde ? o que conviene ? por ahora las que estan pero luego cambiaran". Decision (parent, asked "qué conviene"): S6 category titles use the single pattern "<Categoría> · impresión 3D" for any name (no gender heuristic); product titles keep the approved pattern. Publish: "Merge a main y push".
