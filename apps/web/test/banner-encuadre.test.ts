import { describe, expect, it } from "vitest";
import {
  ASPECTO_BANNER, ASPECTO_MOVIL, centrar, centrarEn, clamp, clampZoom, colorPromedio, estiloImagenEnCaja, moverPorPantalla, posicionObjeto,
  rectDestino, rectMovil, rectRecorte, tamanoExportacion, zoomar, zoomContener, zoomMinimo, zoomPellizco, zoomRueda, ZOOM_MAX, ZOOM_MIN_FACTOR,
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

  it("zoom: cubrir = 1; contener = foto entera en el marco; mínimo = contener × 0.5; máximo 4×; valores raros caen en el rango", () => {
    expect([ZOOM_MIN_FACTOR, ZOOM_MAX]).toEqual([0.5, 4]);
    // foto 4000×2000: cubrir = 1192/4000... contener = 320/2000 por alto? min(1192/4000, 320/2000)=0.16; cubrir=0.298
    expect(zoomContener(4000, 2000)).toBeCloseTo(0.16 / (1192 / 4000), 6);
    expect(zoomMinimo(4000, 2000)).toBeCloseTo(zoomContener(4000, 2000) * 0.5, 6);
    // foto vertical: contener manda el alto del marco
    expect(zoomContener(1000, 3000)).toBeCloseTo(320 / 3000 / (1192 / 1000), 6);
    // foto con la proporción del marco: contener = cubrir = 1
    expect(zoomContener(1192, 320)).toBeCloseTo(1, 6);
    expect(zoomMinimo(1192, 320)).toBeCloseTo(0.5, 6);
    const min = zoomMinimo(4000, 2000);
    expect(clampZoom(0.01, 4000, 2000)).toBeCloseTo(min, 9);
    expect(clampZoom(min + 0.1, 4000, 2000)).toBeCloseTo(min + 0.1, 9);
    expect(clampZoom(0.2, 4000, 2000)).toBeLessThan(1);
    expect(clampZoom(2.5, 4000, 2000)).toBe(2.5);
    expect(clampZoom(9, 4000, 2000)).toBe(4);
    expect(clampZoom(Number.NaN, 4000, 2000)).toBe(1);
  });

  it("rectRecorte con foto más chica que el marco: se puede mover libre mientras quede entera dentro", () => {
    const z = zoomContener(4000, 2000); // la foto entra justo de alto: sobra ancho
    const a = rectRecorte(4000, 2000, { zoom: z, cx: 2000, cy: 1000 });
    expect(a.h).toBeCloseTo(2000, 3);
    expect(a.w).toBeCloseTo(2000 * ASPECTO_BANNER, 3);
    expect(a.x).toBeCloseTo(2000 - a.w / 2, 3); // centrada
    // pedir mucho a la izquierda: la foto queda pegada al borde derecho del marco (rect.x = srcW - w)
    expect(rectRecorte(4000, 2000, { zoom: z, cx: -99999, cy: 1000 }).x).toBeCloseTo(4000 - a.w, 3);
    // mucho a la derecha: pegada al borde izquierdo (rect.x = 0)
    expect(rectRecorte(4000, 2000, { zoom: z, cx: 99999, cy: 1000 }).x).toBeCloseTo(0, 3);
    // más chica en ambos ejes: puede quedar en cualquier punto dentro, nunca fuera
    const zm = zoomMinimo(4000, 2000);
    const b = rectRecorte(4000, 2000, { zoom: zm, cx: 2000 + 300, cy: 1000 + 300 });
    expect(b.x).toBeLessThanOrEqual(0);
    expect(b.x + b.w).toBeGreaterThanOrEqual(4000);
    expect(b.y).toBeLessThanOrEqual(0);
    expect(b.y + b.h).toBeGreaterThanOrEqual(2000);
    expect(b.x + b.w / 2).toBeCloseTo(2300, 3); // se respetó el pedido (hay margen)
    expect(b.y + b.h / 2).toBeCloseTo(1300, 3);
    // eje con foto más grande que el marco mantiene la regla vieja (sin borde vacío)
    const c = rectRecorte(4000, 2000, { zoom: 2, cx: -500, cy: 99999 });
    expect(c.x).toBe(0);
    expect(c.y + c.h).toBeCloseTo(2000, 4);
  });

  it("centrarEn centra sin cambiar el zoom; centrar = cubrir centrado", () => {
    const z = zoomMinimo(4000, 2000);
    expect(centrarEn({ zoom: z, cx: 10, cy: 20 }, 4000, 2000)).toEqual({ zoom: z, cx: 2000, cy: 1000 });
    expect(centrar(4000, 2000)).toEqual({ zoom: 1, cx: 2000, cy: 1000 });
  });

  it("\"Foto entera\" = zoom contener centrado: el rectángulo contiene la foto completa", () => {
    const e = { zoom: zoomContener(1000, 3000), cx: 500, cy: 1500 };
    const r = rectRecorte(1000, 3000, e);
    expect(r.h).toBeCloseTo(3000, 3);
    expect(r.x).toBeLessThanOrEqual(1e-6);
    expect(r.x + r.w).toBeGreaterThanOrEqual(1000 - 1e-6);
  });

  it("rectDestino: dónde se dibuja la foto en el lienzo exportado (fondo alrededor)", () => {
    // foto 1000×3000 entera: rect.h = 3000, rect.w = 3000*ASPECTO; lienzo 2400 de ancho
    const rect = rectRecorte(1000, 3000, { zoom: zoomContener(1000, 3000), cx: 500, cy: 1500 });
    const { ancho, alto } = tamanoExportacion(rect.w);
    expect({ ancho, alto }).toEqual({ ancho: 2400, alto: 644 });
    const d = rectDestino(rect, 1000, 3000, ancho, alto);
    expect(d.h).toBeCloseTo(alto, 3);
    expect(Math.abs(d.w - d.h / 3)).toBeLessThan(0.5); // el alto se redondea a px enteros
    expect(d.x + d.w / 2).toBeCloseTo(ancho / 2, 3);
    expect(d.y).toBeCloseTo(0, 3);
    // cubrir: la foto llena el lienzo y se sale por los lados
    const c = rectDestino({ x: 0, y: 500, w: 4000, h: 1073.8 }, 4000, 2000, 2400, 644);
    expect(c.x).toBeCloseTo(0, 6);
    expect(c.w).toBeCloseTo(2400, 6);
    expect(c.y).toBeCloseTo(-500 * 0.6, 0);
  });

  it("tamaño exportado con la foto chica: nunca más resolución que la foto", () => {
    const rect = rectRecorte(800, 400, { zoom: zoomMinimo(800, 400), cx: 400, cy: 200 });
    const t = tamanoExportacion(rect.w);
    const d = rectDestino(rect, 800, 400, t.ancho, t.alto);
    expect(d.w).toBeLessThanOrEqual(800 + 1e-6);
  });

  it("colorPromedio: promedio RGBA de los píxeles como #RRGGBB (ignora los transparentes)", () => {
    expect(colorPromedio(new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255]))).toBe("#800080");
    expect(colorPromedio(new Uint8ClampedArray([10, 20, 30, 255, 200, 200, 200, 0]))).toBe("#0A141E");
    expect(colorPromedio(new Uint8ClampedArray([]))).toBe("#FFFFFF");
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
    expect(zoomar(e, 0.0001, 4000, 2000).zoom).toBeCloseTo(zoomMinimo(4000, 2000), 9);
    expect(zoomar(e, 99, 4000, 2000).zoom).toBe(4);
    const r = rectRecorte(4000, 2000, zoomar({ zoom: 4, cx: 3950, cy: 1000 }, 2, 4000, 2000));
    expect(r.x + r.w).toBeLessThanOrEqual(4000 + 1e-6);
  });

  it("pellizco: el zoom sigue la relación entre las distancias de los dedos; rueda: arriba acerca, abajo aleja", () => {
    const min = zoomMinimo(4000, 2000);
    expect(zoomPellizco(1.5, 100, 200, 4000, 2000)).toBeCloseTo(3, 6);
    expect(zoomPellizco(1.5, 100, 10, 4000, 2000)).toBeCloseTo(min, 9);
    expect(zoomPellizco(3, 100, 400, 4000, 2000)).toBe(4);
    expect(zoomPellizco(2, 0, 100, 4000, 2000)).toBe(2);
    expect(zoomRueda(2, -100, 4000, 2000)).toBeGreaterThan(2);
    expect(zoomRueda(2, 100, 4000, 2000)).toBeLessThan(2);
    expect(zoomRueda(1, 5000, 4000, 2000)).toBeCloseTo(min, 9);
    expect(zoomRueda(4, -5000, 4000, 2000)).toBe(4);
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
