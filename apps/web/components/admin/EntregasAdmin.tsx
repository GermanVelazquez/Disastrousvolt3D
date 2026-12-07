"use client";
import { EntidadAdmin } from "./EntidadAdmin";

export function EntregasAdmin() {
  return (
    <EntidadAdmin
      titulo="Entregas"
      ruta="entregas"
      singular="la forma de entrega"
      nuevo="Nueva entrega"
      idTexto
      sugerirIdDe="nombre"
      vacio={{ id: "", nombre: "", descripcion: "", costoTexto: "A confirmar por WhatsApp", gratis: false, pideDireccion: false, cotizador: null, orden: 0, activa: true }}
      campos={[
        { clave: "nombre", etiqueta: "Nombre", tipo: "texto" },
        { clave: "id", etiqueta: "Identificador", tipo: "texto", soloAlCrear: true, ayuda: "Solo minúsculas, números y guiones." },
        { clave: "descripcion", etiqueta: "Descripción", tipo: "area" },
        { clave: "costoTexto", etiqueta: "Texto del costo", tipo: "texto", ayuda: "Ej.: Gratis, o A confirmar por WhatsApp." },
        { clave: "gratis", etiqueta: "Es gratis", tipo: "check" },
        { clave: "pideDireccion", etiqueta: "Pide localidad y código postal", tipo: "check" },
        { clave: "cotizador", etiqueta: "Cotizar en el momento con", tipo: "select", anulable: true, opciones: [{ valor: "andreani", etiqueta: "Andreani" }], ayuda: "Ninguno = el envío se consulta por WhatsApp." },
        { clave: "orden", etiqueta: "Orden", tipo: "numero", entero: true },
        { clave: "activa", etiqueta: "Activa (se ofrece en el carrito)", tipo: "check" },
      ]}
      tituloDe={(i) => String(i.nombre)}
      detalleDe={(i) => `${i.costoTexto}${i.activa ? "" : " · desactivada"}`}
    />
  );
}
