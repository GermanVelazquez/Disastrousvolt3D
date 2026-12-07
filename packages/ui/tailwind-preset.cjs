/**
 * Tokens de diseño de disastrousvolt.3D (ver docs/spec/diseno-mvp.md, "Tokens de diseño").
 * Se cargan una sola vez acá; las apps los usan con `presets: [require("@dv/ui/tailwind-preset")]`.
 */
/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    extend: {
      colors: {
        fondo: "#FBF8F2",
        superficie: "#FFFFFF",
        texto: { DEFAULT: "#2A2419", 2: "#5E5440", 3: "#6B5E45" },
        borde: { DEFAULT: "#EFE2C2", campo: "#E6D9B8", suave: "#F2EBDA", punteado: "#D9C48E" },
        // `crema-suave` tiene dos usos: fondo de buscador y campos / opción seleccionada.
        "crema-suave": { DEFAULT: "#F6F1E6", sel: "#F6EBCB" },
        dorado: { DEFAULT: "#D4A72C", claro: "#F2D27A", oscuro: "#9A7414", hover: "#C89B22" },
        link: { DEFAULT: "#7A5A12", hover: "#4A360A" },
        exito: { DEFAULT: "#2F6B3F", fondo: "#E6F2E8", texto: "#1F5A30", agregado: "#CFE6D4" },
        error: "#A3261C",
        descuento: "#C2185B",
        oferta: "#7A1F7A",
        whatsapp: "#25D366",
      },
      fontFamily: {
        titulo: ["var(--font-montserrat)", "Montserrat", "sans-serif"],
        cuerpo: ["var(--font-nunito)", "Nunito", "system-ui", "sans-serif"],
      },
      maxWidth: { contenido: "1240px" },
      borderRadius: { pill: "999px" },
      minHeight: { toque: "44px" },
      minWidth: { toque: "44px" },
      boxShadow: { tarjeta: "0 8px 24px rgba(60,40,0,.12)" },
    },
  },
};
