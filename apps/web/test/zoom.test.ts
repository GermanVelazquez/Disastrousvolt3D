import { describe, expect, it } from "vitest";
import { ZOOM_ESCALA, clamp, indiceSiguiente, indiceAnterior, origenZoom, limitarPan } from "@/lib/zoom";

describe("zoom", () => {
  it("escala de zoom ~2.5", () => {
    expect(ZOOM_ESCALA).toBe(2.5);
  });

  it("siguiente/anterior dan la vuelta", () => {
    expect(indiceSiguiente(0, 4)).toBe(1);
    expect(indiceSiguiente(3, 4)).toBe(0);
    expect(indiceAnterior(0, 4)).toBe(3);
    expect(indiceAnterior(2, 4)).toBe(1);
    expect(indiceSiguiente(0, 1)).toBe(0);
    expect(indiceAnterior(0, 0)).toBe(0);
  });

  it("clamp", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it("origenZoom: porcentaje del puntero dentro del rect, limitado a 0–100", () => {
    const rect = { left: 100, top: 50, width: 200, height: 100 };
    expect(origenZoom(200, 100, rect)).toEqual({ x: 50, y: 50 });
    expect(origenZoom(0, 1000, rect)).toEqual({ x: 0, y: 100 });
    expect(origenZoom(400, 0, rect)).toEqual({ x: 100, y: 0 });
    expect(origenZoom(10, 10, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ x: 50, y: 50 });
  });

  it("limitarPan: no deja salir la imagen ampliada del cuadro", () => {
    // 200x100 a 2.5x => sobra (2.5-1)/2 * tamaño por lado
    expect(limitarPan({ x: 0, y: 0 }, 200, 100, 2.5)).toEqual({ x: 0, y: 0 });
    expect(limitarPan({ x: 999, y: -999 }, 200, 100, 2.5)).toEqual({ x: 150, y: -75 });
    expect(limitarPan({ x: 10, y: 20 }, 200, 100, 1)).toEqual({ x: 0, y: 0 });
  });
});
