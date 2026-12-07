import type { Catalog, Producto } from "@dv/schema";

export function producto(id: string, extra: Partial<Producto> = {}): Producto {
  return {
    id,
    categoria: "hogar",
    titulo: id,
    descripcionCorta: "",
    descripcion: "",
    precio: 1000,
    precioAnterior: null,
    material: "PLA",
    colores: [{ id: "rojo", nombre: "Rojo", hex: "#FF0000" }],
    personalizable: false,
    retiroInmediato: true,
    destacado: false,
    dimensiones: "",
    pesoKg: 0.5,
    paqueteCm: { alto: 10, ancho: 10, largo: 10 },
    fotos: [],
    orden: 1,
    ...extra,
  };
}

export function catalogo(productos: Producto[], cpOrigen: string | null = "5730"): Catalog {
  return {
    generado: "2025-01-01T00:00:00.000Z",
    config: {
      nombreTienda: "t",
      whatsappNumero: "5492657706208",
      horarioAtencion: "",
      instagramUrl: null,
      textoEnvios: "",
      beneficios: [1, 2, 3].map((n) => ({ titulo: `b${n}`, texto: "" })),
      pedidosUrl: null,
      cpOrigen,
    },
    categorias: [],
    productos,
    banners: [],
    entregas: [
      { id: "correo", nombre: "Correo", descripcion: "", costoTexto: "x", gratis: false, pideDireccion: true, cotizador: "andreani", orden: 1 },
    ],
  };
}

export const ENV = {
  ANDREANI_USUARIO: "usuario-secreto",
  ANDREANI_CLAVE: "clave-secreta",
  ANDREANI_CLIENTE: "cliente-secreto",
  ANDREANI_CONTRATO_DOMICILIO: "contrato-dom-secreto",
  ANDREANI_CONTRATO_SUCURSAL: "contrato-suc-secreto",
};
