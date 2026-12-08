"use client";
import { createContext, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import { carritoReducer, contar, type LineaCarrito } from "@/lib/cart-core";

const CLAVE = "dv-carrito";

type Ctx = {
  lineas: LineaCarrito[];
  cantidad: number;
  listo: boolean;
  /** Hay una entrega activa que pide dirección: las tarjetas muestran "Envíos a todo el país". */
  enviosPais: boolean;
  agregar: (linea: LineaCarrito) => void;
  cambiarCantidad: (indice: number, cantidad: number) => void;
  quitar: (indice: number) => void;
  vaciar: () => void;
};

const CartCtx = createContext<Ctx | null>(null);

export function CartProvider({ enviosPais, children }: { enviosPais: boolean; children: ReactNode }) {
  const [lineas, dispatch] = useReducer(carritoReducer, []);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    try {
      const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? "[]");
      if (Array.isArray(guardado)) dispatch({ tipo: "cargar", lineas: guardado });
    } catch {
      /* carrito corrupto: se ignora */
    }
    setListo(true);
  }, []);

  useEffect(() => {
    if (!listo) return;
    try {
      localStorage.setItem(CLAVE, JSON.stringify(lineas));
    } catch {
      /* sin almacenamiento disponible */
    }
  }, [lineas, listo]);

  const valor = useMemo<Ctx>(
    () => ({
      lineas,
      cantidad: contar(lineas),
      listo,
      enviosPais,
      agregar: (linea) => dispatch({ tipo: "agregar", linea }),
      cambiarCantidad: (indice, cantidad) => dispatch({ tipo: "cantidad", indice, cantidad }),
      quitar: (indice) => dispatch({ tipo: "quitar", indice }),
      vaciar: () => dispatch({ tipo: "vaciar" }),
    }),
    [lineas, listo, enviosPais],
  );
  return <CartCtx.Provider value={valor}>{children}</CartCtx.Provider>;
}

export function useCart(): Ctx {
  const c = useContext(CartCtx);
  if (!c) throw new Error("useCart debe usarse dentro de CartProvider");
  return c;
}
