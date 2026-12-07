"use client";
import { EntidadAdmin } from "./EntidadAdmin";

export function ColoresAdmin() {
  return (
    <EntidadAdmin
      titulo="Colores"
      ruta="colores"
      singular="el color"
      nuevo="Nuevo color"
      idTexto
      sugerirIdDe="nombre"
      vacio={{ id: "", nombre: "", hex: "#D4A72C" }}
      campos={[
        { clave: "nombre", etiqueta: "Nombre", tipo: "texto" },
        { clave: "id", etiqueta: "Identificador", tipo: "texto", soloAlCrear: true, ayuda: "Solo minúsculas, números y guiones." },
        { clave: "hex", etiqueta: "Color", tipo: "color" },
      ]}
      tituloDe={(i) => String(i.nombre)}
      detalleDe={(i) => `${i.productos ?? 0} productos`}
      muestraDe={(i) => <span aria-hidden="true" className="block h-8 w-8 rounded-full border border-borde" style={{ background: String(i.hex) }} />}
      ayuda="Un color que usan productos no se puede borrar."
    />
  );
}
