import { describe, expect, it } from "vitest";
import {
  ASPECTO_BANNER, ASPECTO_MOVIL, centrar, clamp, clampZoom, estiloImagenEnCaja, moverPorPantalla, posicionObjeto, rectMovil, rectRecorte,
  tamanoExportacion, zoomar, zoomPellizco, zoomRueda, ZOOM_MAX, ZOOM_MIN,
} from "@/lib/banner-encuadre";

describe("encuadre de banners (S17)", () => {
  it("el marco tiene la proporción del carrusel de compu (1192:320) y el celular ≈360×320", () => {
    expect(ASPECTO_BANNER).toBeCloseTo(1192 / 320, 6);
    expect(ASPECTO_MOVIL).toBeCloseTo(360 / 320, 6);
  });

  it("clamp acota entre mínimo y máximo", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it("zoom: mínimo = cubrir el marco (1), máximo 4×; valores raros caen en el rango", () => {
    expect([ZOOM_MIN, ZOOM_MAX]).toEqual([1, 4]);
    expect(clampZoom(0.2)).toBe(1);
    expect(clampZoom(2.5)).toBe(2.5);
    expect(clampZoom(9)).toBe(4);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it("rectRecorte: con zoom 1 cubre todo el ancho (foto horizontal) y respeta la proporción", () => {
    const r = rectRecorte(4000, 2000, centrar(4000, 2000));
    expect(r.w).toBeCloseTo(4000, 4);
    expect(r.h).toBeCloseTo(4000 / ASPECTO_BANNER, 4);
    expect(r.x).toBeCloseTo(0, 4);
    expect(r.y).toBeCloseTo((2000 - r.h) / 2, 4);
  });

  it("rectRecorte: foto vertical o cuadrada también cubre el ancho; con zoom el recorte se achica", () => {
    const v = rectRecorte(1000, 3000, centrar(1000, 3000));
    expect(v.w).toBeCloseTo(1000, 4);
    expect(v.h).toBeCloseTo(1000 / ASPECTO_BANNER, 4);
    // foto muy panorámica: manda el alto
    const p = rectRecorte(10000, 1000, centrar(10000, 1000));
    expect(p.h).toBeCloseTo(1000, 4);
    expect(p.w).toBeCloseTo(1000 * ASPECTO_BANNER, 4);
    const z = rectRecorte(4000, 2000, { zoom: 2, cx: 2000, cy: 1000 });
    expect(z.w).toBeCloseTo(2000, 4);
    expect(z.h).toBeCloseTo(2000 / ASPECTO_BANNER, 4);
    expect(z.x).toBeCloseTo(1000, 4);
  });

  it("rectRecorte: nunca se sale de la foto aunque el centro pida otra cosa", () => {
    const r = rectRecorte(4000, 2000, { zoom: 2, cx: -500, cy: 99999 });
    expect(r.x).toBe(0);
    expect(r.y + r.h).toBeCloseTo(2000, 4);
    const q = rectRecorte(4000, 2000, { zoom: 4, cx: 99999, cy: -4 });
    expect(q.x + q.w).toBeCloseTo(4000, 4);
    expect(q.y).toBe(0);
  });

  it("centrar pone el centro de la foto y zoom 1", () => {
    expect(centrar(4000, 2000)).toEqual({ zoom: 1, cx: 2000, cy: 1000 });
  });

  it("arrastrar la foto hacia la derecha muestra más de la izquierda (el centro se mueve al revés)", () => {
    // marco de 596 px de ancho mostrando 2000 px de foto => 1 px de pantalla = 2000/596 px de foto
    const e0 = { zoom: 2, cx: 2000, cy: 1000 };
    const e1 = moverPorPantalla(e0, 100, 0, 596, 4000, 2000);
    expect(e1.cx).toBeCloseTo(2000 - (100 * 2000) / 596, 4);
    expect(e1.cy).toBe(1000);
    const e2 = moverPorPantalla(e0, 0, -30, 596, 4000, 2000);
    expect(e2.cy).toBeCloseTo(1000 + (30 * 2000) / 596, 4);
  });

  it("arrastrar no pasa del borde de la foto", () => {
    const e = moverPorPantalla({ zoom: 2, cx: 2000, cy: 1000 }, 100000, 100000, 596, 4000, 2000);
    const r = rectRecorte(4000, 2000, e);
    expect(r.x).toBeCloseTo(0, 4);
    expect(r.y).toBeCloseTo(0, 4);
  });

  it("zoomar cambia el zoom (dentro de 1–4) y mantiene el recorte dentro de la foto", () => {
    const e = zoomar({ zoom: 4, cx: 3900, cy: 100 }, 1, 4000, 2000);
    expect(e.zoom).toBe(1);
    expect(zoomar(e, 99, 4000, 2000).zoom).toBe(4);
    const r = rectRecorte(4000, 2000, zoomar({ zoom: 4, cx: 3950, cy: 1000 }, 2, 4000, 2000));
    expect(r.x + r.w).toBeLessThanOrEqual(4000 + 1e-6);
  });

  it("pellizco: el zoom sigue la relación entre las distancias de los dedos; rueda: arriba acerca, abajo aleja", () => {
    expect(zoomPellizco(1.5, 100, 200)).toBeCloseTo(3, 6);
    expect(zoomPellizco(1.5, 100, 10)).toBe(1);
    expect(zoomPellizco(3, 100, 400)).toBe(4);
    expect(zoomPellizco(2, 0, 100)).toBe(2);
    expect(zoomRueda(2, -100)).toBeGreaterThan(2);
    expect(zoomRueda(2, 100)).toBeLessThan(2);
    expect(zoomRueda(1, 5000)).toBe(1);
    expect(zoomRueda(4, -5000)).toBe(4);
  });

  it("tamaño exportado: 2400×644 como máximo y sin agrandar la foto", () => {
    expect(tamanoExportacion(4000)).toEqual({ ancho: 2400, alto: 644 });
    expect(tamanoExportacion(2400)).toEqual({ ancho: 2400, alto: 644 });
    expect(tamanoExportacion(1000)).toEqual({ ancho: 1000, alto: 268 });
    expect(tamanoExportacion(100.4)).toEqual({ ancho: 100, alto: 27 });
    expect(tamanoExportacion(0.2)).toEqual({ ancho: 1, alto: 1 });
  });

  it("object-position del celular: foco% 50%, acotado y redondeado", () => {
    expect(posicionObjeto(30)).toBe("30% 50%");
    expect(posicionObjeto(0)).toBe("0% 50%");
    expect(posicionObjeto(100)).toBe("100% 50%");
    expect(posicionObjeto(150)).toBe("100% 50%");
    expect(posicionObjeto(-4)).toBe("0% 50%");
    expect(posicionObjeto(33.6)).toBe("34% 50%");
    expect(posicionObjeto(Number.NaN)).toBe("50% 50%");
  });

  it("rectMovil: lo que se ve en el celular es una franja del recorte, según el foco", () => {
    const rect = { x: 100, y: 50, w: 3725, h: 1000 };
    const frac = ASPECTO_MOVIL / ASPECTO_BANNER;
    const centro = rectMovil(rect, 50);
    expect(centro.w).toBeCloseTo(3725 * frac, 4);
    expect(centro.h).toBe(1000);
    expect(centro.y).toBe(50);
    expect(centro.x).toBeCloseTo(100 + (3725 - centro.w) / 2, 4);
    expect(rectMovil(rect, 0).x).toBeCloseTo(100, 4);
    expect(rectMovil(rect, 100).x + rectMovil(rect, 100).w).toBeCloseTo(100 + 3725, 4);
    expect(rectMovil(rect, 500)).toEqual(rectMovil(rect, 100));
    // una caja más ancha que el recorte lo muestra entero
    expect(rectMovil(rect, 20, 10)).toEqual(rect);
  });

  it("estiloImagenEnCaja: posiciona la foto entera para que el recorte llene la caja (en %)", () => {
    const e = estiloImagenEnCaja({ x: 1000, y: 500, w: 2000, h: 500 }, 4000, 2000);
    expect(e).toEqual({ left: -50, top: -100, width: 200, height: 400 });
    expect(estiloImagenEnCaja({ x: 0, y: 0, w: 4000, h: 2000 }, 4000, 2000)).toEqual({ left: 0, top: 0, width: 100, height: 100 });
  });
});
