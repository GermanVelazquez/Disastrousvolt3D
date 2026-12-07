/** Sitio 100 % estático: `next build` deja todo en `out/` para Cloudflare Pages. */
const nextConfig = {
  output: "export",
  images: { unoptimized: true },
  transpilePackages: ["@dv/schema"],
};
export default nextConfig;
