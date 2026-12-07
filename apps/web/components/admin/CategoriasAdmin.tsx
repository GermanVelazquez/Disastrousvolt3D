"use client";
import { EntidadAdmin } from "./EntidadAdmin";

export function CategoriasAdmin() {
  return (
    <EntidadAdmin
      titulo="Categorías"
      ruta="categorias"
      singular="la categoría"
      nuevo="Nueva categoría"
      idTexto
      sugerirIdDe="nombre"
      vacio={{ id: "", nombre: "", descripcion: "", colorFondo: "#F6EBCB", colorAcento: "#D4A72C", orden: 0, activa: true }}
      campos={[
        { clave: "nombre", etiqueta: "Nombre", tipo: "texto" },
        { clave: "id", etiqueta: "Identificador", tipo: "texto", soloAlCrear: true, ayuda: "Va en la dirección de la tienda (/categoria/…). Solo minúsculas, números y guiones." },
        { clave: "descripcion", etiqueta: "Descripción", tipo: "area" },
        { clave: "colorFondo", etiqueta: "Color de fondo", tipo: "color" },
        { clave: "colorAcento", etiqueta: "Color de acento", tipo: "color" },
        { clave: "orden", etiqueta: "Orden", tipo: "numero", entero: true, ayuda: "Más chico aparece primero." },
        { clave: "activa", etiqueta: "Activa (se muestra en la tienda)", tipo: "check" },
      ]}
      tituloDe={(i) => String(i.nombre)}
      detalleDe={(i) => `${i.productos ?? 0} productos${i.activa ? "" : " · oculta"}`}
      muestraDe={(i) => <span aria-hidden="true" className="block h-8 w-8 rounded-full border border-borde" style={{ background: String(i.colorFondo) }} />}
      ayuda="Si una categoría tiene productos no se puede borrar: primero pasalos a otra."
    />
  );
}
