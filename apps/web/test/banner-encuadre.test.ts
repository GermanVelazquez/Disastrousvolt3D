import { describe, expect, it } from "vitest";
import {
  ASPECTO_BANNER, ASPECTO_MOVIL, avisoDeformacion, ajustarUniforme, centrarEn, clamp, deformacionPct, encajarJusto, escalarEje, escalarJunto,
  escalaCubrir, escalaMaxima, estiloImagenEnCaja, llenarSinDeformar, moverPorPantalla, multiplicadorPellizco, multiplicadorRueda, posicionObjeto,
  rectMovil, rectRecorte, tamanoExportacion, type Encuadre,
} from "@/lib/banner-encuadre";

const FOTOS: [number, number][] = [[4000, 2000], [1200, 600], [1000, 3000], [10000, 1000], [1192, 320], [800, 800]];
const E = 1e-6;

/** El rectángulo visible está dentro de la foto: ningún borde vacío. */
function dentro(r: { x: number; y: number; w: number; h: number }, w: number, h: number) {
  expect(r.x).toBeGreaterThanOrEqual(-E);
  expect(r.y).toBeGreaterThanOrEqual(-E);
  expect(r.x + r.w).toBeLessThanOrEqual(w + E);
  expect(r.y + r.h).toBeLessThanOrEqual(h + E);
}

describe("encuadre de banners con escalas independientes (S17, S19)", () => {
  it("el marco tiene la proporción del carrusel de compu (1192:320) y el celular ≈360×320", () => {
    expect(ASPECTO_BANNER).toBeCloseTo(1192 / 320, 6);
    expect(ASPECTO_MOVIL).toBeCloseTo(360 / 320, 6);
  });

  it("clamp acota entre mínimo y máximo", () => {
    expect([clamp(5, 0, 10), clamp(-1, 0, 10), clamp(11, 0, 10)]).toEqual([5, 0, 10]);
  });

  it.each(FOTOS)("foto %i×%i: en los mínimos de ambos ejes (encajar justo) la foto entera llena el marco exacto", (w, h) => {
    const r = rectRecorte(w, h, encajarJusto(w, h));
    expect(r).toEqual({ x: 0, y: 0, w, h });
    // y aunque se pida mover o achicar por debajo del mínimo, no cambia: la foto no puede ser más chica que el marco
    expect(rectRecorte(w, h, { fx: 0.2, fy: 0.5, cx: -999, cy: 99999 })).toEqual({ x: 0, y: 0, w, h });
    expect(rectRecorte(w, h, { fx: Number.NaN, fy: -3, cx: Number.NaN, cy: 0 })).toEqual({ x: 0, y: 0, w, h });
  });

  it("cada eje tiene su propio mínimo (1) y máximo (4× el mínimo; más solo para poder llenar una foto muy alargada)", () => {
    expect(escalaMaxima(4000, 2000)).toEqual({ fx: 4, fy: 4 });
    expect(escalaMaxima(1200, 600)).toEqual({ fx: 4, fy: 4 });
    // foto vertical 1000×3000: llenar sin deformar necesita fy > 4; sigue siendo alcanzable
    const c = escalaCubrir(1000, 3000);
    expect(c.fx).toBe(1);
    expect(c.fy).toBeCloseTo((3000 * ASPECTO_BANNER) / 1000, 6);
    expect(escalaMaxima(1000, 3000).fy).toBeCloseTo(c.fy, 6);
    // un eje puede crecer mientras el otro queda en el mínimo
    const a = escalarEje(encajarJusto(4000, 2000), "x", 3, false, 4000, 2000);
    expect([a.fx, a.fy]).toEqual([3, 1]);
    const r = rectRecorte(4000, 2000, a);
    expect(r.w).toBeCloseTo(4000 / 3, 6);
    expect(r.h).toBe(2000);
    expect(escalarEje(a, "y", 99, false, 4000, 2000).fy).toBe(4);
    expect(escalarEje(a, "x", 0, false, 4000, 2000).fx).toBe(1);
  });

  it.each(FOTOS)("foto %i×%i: el recorte nunca deja un borde vacío con cualquier escala o centro", (w, h) => {
    const escalas = [0.1, 1, 1.7, 4, 12];
    const centros = [-1e6, 0, w / 2, w, 1e6];
    for (const fx of escalas) for (const fy of escalas) for (const cx of centros) for (const cy of centros) {
      const r = rectRecorte(w, h, { fx, fy, cx, cy });
      dentro(r, w, h);
      expect(r.w).toBeLessThanOrEqual(w + E);
      expect(r.h).toBeLessThanOrEqual(h + E);
    }
  });

  it("arrastrar: hacia la derecha muestra más de la izquierda (el centro va al revés), por eje, y sin pasar del borde", () => {
    // 4000×2000 con fx=fy=2: rect 2000×1000; marco de 596 px => 2000/596 px de foto por px de pantalla; vertical: 1000/(596/ASPECTO)
    const e0: Encuadre = { fx: 2, fy: 2, cx: 2000, cy: 1000 };
    const e1 = moverPorPantalla(e0, 100, 0, 596, 4000, 2000);
    expect(e1.cx).toBeCloseTo(2000 - (100 * 2000) / 596, 4);
    expect(e1.cy).toBe(1000);
    const e2 = moverPorPantalla(e0, 0, -30, 596, 4000, 2000);
    expect(e2.cy).toBeCloseTo(1000 + (30 * 1000) / (596 / ASPECTO_BANNER), 4);
    const tope = rectRecorte(4000, 2000, moverPorPantalla(e0, 1e5, 1e5, 596, 4000, 2000));
    expect(tope.x).toBeCloseTo(0, 4);
    expect(tope.y).toBeCloseTo(0, 4);
    // en el mínimo de un eje, ese eje no se mueve
    const ancho = moverPorPantalla({ fx: 2, fy: 1, cx: 2000, cy: 1000 }, 0, 500, 596, 4000, 2000);
    expect(rectRecorte(4000, 2000, ancho).y).toBe(0);
    expect(moverPorPantalla(e0, 10, 10, 0, 4000, 2000)).toEqual(e0);
  });

  it("\"Llenar sin deformar\" cubre el marco con la proporción original, centrado (como el comportamiento viejo)", () => {
    const e = llenarSinDeformar(4000, 2000);
    const r = rectRecorte(4000, 2000, e);
    expect(r.w).toBeCloseTo(4000, 4);
    expect(r.h).toBeCloseTo(4000 / ASPECTO_BANNER, 4);
    expect(r.x).toBeCloseTo(0, 4);
    expect(r.y).toBeCloseTo((2000 - r.h) / 2, 4);
    const v = rectRecorte(1000, 3000, llenarSinDeformar(1000, 3000));
    expect(v.w).toBeCloseTo(1000, 4);
    expect(v.h).toBeCloseTo(1000 / ASPECTO_BANNER, 4);
    const p = rectRecorte(10000, 1000, llenarSinDeformar(10000, 1000));
    expect(p.h).toBeCloseTo(1000, 4);
    expect(p.w).toBeCloseTo(1000 * ASPECTO_BANNER, 4);
    for (const [w, h] of FOTOS) expect(deformacionPct(llenarSinDeformar(w, h), w, h)).toBe(0);
  });

  it("\"Centrar\" conserva las escalas y centra", () => {
    const c = centrarEn({ fx: 2, fy: 3, cx: 10, cy: 20 }, 4000, 2000);
    expect(c).toEqual({ fx: 2, fy: 3, cx: 2000, cy: 1000 });
  });

  it("\"Mantener proporción\": mover un slider mueve el otro con la proporción original (uniforme desde cubrir)", () => {
    const [w, h] = [4000, 2000];
    const c = escalaCubrir(w, h); // 4000×2000: fx = 1, fy = 1.8625
    const a = escalarEje(encajarJusto(w, h), "x", c.fx * 2, true, w, h);
    expect(a.fx).toBeCloseTo(c.fx * 2, 6);
    expect(a.fy).toBeCloseTo(c.fy * 2, 6);
    expect(deformacionPct(a, w, h)).toBe(0);
    const b = escalarEje(a, "y", 1, true, w, h); // no baja de cubrir
    expect([b.fx, b.fy]).toEqual([c.fx, c.fy]);
    const t = escalarEje(a, "y", 99, true, w, h); // el tope lo marca el eje que llega antes a 4
    expect(t.fy).toBeCloseTo(4, 6);
    expect(t.fx).toBeCloseTo(4 / c.fy, 6);
  });

  it("al activar \"Mantener proporción\" se pasa a la escala uniforme más cercana que aún cubre el marco", () => {
    const [w, h] = [4000, 2000];
    const c = escalaCubrir(w, h);
    // encajar justo (1,1) → el más cercano que cubre es cubrir
    const u = ajustarUniforme(encajarJusto(w, h), w, h);
    expect(u.fx).toBeCloseTo(c.fx, 6);
    expect(u.fy).toBeCloseTo(c.fy, 6);
    expect(u.cx).toBe(2000);
    // escalas ya uniformes no cambian
    const ya = { fx: c.fx * 1.5, fy: c.fy * 1.5, cx: 2000, cy: 1000 };
    const v = ajustarUniforme(ya, w, h);
    expect(v.fx).toBeCloseTo(ya.fx, 6);
    expect(v.fy).toBeCloseTo(ya.fy, 6);
    // escalas muy distintas: queda en el medio (geométrico) y nunca debajo de cubrir ni encima del máximo
    const d = ajustarUniforme({ fx: 4, fy: 1, cx: 2000, cy: 1000 }, w, h);
    expect(deformacionPct(d, w, h)).toBe(0);
    expect(d.fx).toBeGreaterThanOrEqual(c.fx - E);
    expect(d.fy).toBeGreaterThanOrEqual(1 - E);
    expect(Math.max(d.fx, d.fy)).toBeLessThanOrEqual(4 + E);
    dentro(rectRecorte(w, h, d), w, h);
    expect(ajustarUniforme({ fx: Number.NaN, fy: 2, cx: 0, cy: 0 }, w, h).fx).toBeGreaterThanOrEqual(c.fx - E);
  });

  it("rueda, pellizco y +/-: agrandan o achican los dos ejes juntos, respetando el toggle", () => {
    const [w, h] = [4000, 2000];
    const e: Encuadre = { fx: 1.2, fy: 2, cx: 2000, cy: 1000 };
    const libre = escalarJunto(e, 1.5, false, w, h);
    expect(libre.fx).toBeCloseTo(1.8, 6);
    expect(libre.fy).toBeCloseTo(3, 6);
    const tope = escalarJunto(e, 100, false, w, h);
    expect([tope.fx, tope.fy]).toEqual([4, 4]);
    const piso = escalarJunto(e, 0.001, false, w, h);
    expect([piso.fx, piso.fy]).toEqual([1, 1]);
    const uni = escalarJunto(e, 1.1, true, w, h);
    expect(deformacionPct(uni, w, h)).toBe(0);
    const abajo = escalarJunto(e, 0.001, true, w, h);
    const c = escalaCubrir(w, h);
    expect(abajo.fx).toBeCloseTo(c.fx, 6);
    expect(abajo.fy).toBeCloseTo(c.fy, 6);
    expect(escalarJunto(e, Number.NaN, false, w, h)).toEqual(e);
    expect(multiplicadorPellizco(100, 200)).toBeCloseTo(2, 6);
    expect(multiplicadorPellizco(0, 200)).toBe(1);
    expect(multiplicadorRueda(-100)).toBeGreaterThan(1);
    expect(multiplicadorRueda(100)).toBeLessThan(1);
  });

  it("deformación: 0 % con la proporción original; el aviso aparece solo por encima de 5 %", () => {
    const [w, h] = [4000, 2000];
    expect(deformacionPct(llenarSinDeformar(w, h), w, h)).toBe(0);
    // encajar justo una foto 4000×2000 en 1192:320: la foto es 2:1 y el marco 3.725:1 → se estira 86 % en horizontal
    expect(deformacionPct(encajarJusto(w, h), w, h)).toBe(86);
    expect(avisoDeformacion(encajarJusto(w, h), w, h)).toBe("La foto se ve estirada un 86 %");
    expect(avisoDeformacion(llenarSinDeformar(w, h), w, h)).toBeNull();
    // foto con la proporción del marco: encajar justo no deforma
    expect(deformacionPct(encajarJusto(1192, 320), 1192, 320)).toBe(0);
    expect(avisoDeformacion(encajarJusto(1192, 320), 1192, 320)).toBeNull();
    // justo en el límite: 5 % no avisa, 6 % sí
    const base = { fx: 1, fy: 1, cx: 596, cy: 160 };
    expect(avisoDeformacion({ ...base, fy: 1.05 }, 1192, 320)).toBeNull();
    expect(avisoDeformacion({ ...base, fy: 1.06 }, 1192, 320)).toBe("La foto se ve estirada un 6 %");
    expect(avisoDeformacion({ ...base, fx: 1.06 }, 1192, 320)).toBe("La foto se ve estirada un 6 %");
  });

  it("exportación: el rectángulo visible se dibuja estirado sobre todo el lienzo, sin pasar de la resolución de la foto", () => {
    expect(tamanoExportacion({ w: 4000, h: 1073.8 })).toEqual({ ancho: 2400, alto: 644 });
    expect(tamanoExportacion({ w: 1000, h: 100 })).toEqual({ ancho: 1000, alto: 268 });
    expect(tamanoExportacion({ w: 0.2, h: 0.1 })).toEqual({ ancho: 1, alto: 1 });
    // foto alta encajada justo: el eje vertical manda (600 px × 3.725)
    expect(tamanoExportacion(rectRecorte(1200, 600, encajarJusto(1200, 600)))).toEqual({ ancho: 2235, alto: 600 });
    expect(tamanoExportacion(rectRecorte(4000, 2000, encajarJusto(4000, 2000)))).toEqual({ ancho: 2400, alto: 644 });
    // proporción siempre la del carrusel
    for (const [w, h] of FOTOS) {
      const t = tamanoExportacion(rectRecorte(w, h, encajarJusto(w, h)));
      expect(Math.abs(t.ancho / t.alto - ASPECTO_BANNER)).toBeLessThan(0.05 + 2 / t.alto);
      expect(t.ancho).toBeLessThanOrEqual(2400);
    }
  });

  it("la vista previa y la exportación usan el mismo rectángulo: la foto en la caja equivale a recortar rect", () => {
    const r = rectRecorte(4000, 2000, { fx: 2, fy: 4, cx: 1000, cy: 500 });
    const e = estiloImagenEnCaja(r, 4000, 2000);
    // la foto escalada a e.width/e.height % de la caja; el origen del rectángulo visible cae en la esquina de la caja
    expect(e.width).toBeCloseTo(200, 6);
    expect(e.height).toBeCloseTo(400, 6);
    expect(e.left).toBeCloseTo((-r.x / r.w) * 100, 6);
    expect(estiloImagenEnCaja({ x: 0, y: 0, w: 4000, h: 2000 }, 4000, 2000)).toEqual({ left: 0, top: 0, width: 100, height: 100 });
    expect(estiloImagenEnCaja({ x: 1000, y: 500, w: 2000, h: 500 }, 4000, 2000)).toEqual({ left: -50, top: -100, width: 200, height: 400 });
  });

  it("object-position del celular: foco% 50%, acotado y redondeado", () => {
    expect(posicionObjeto(30)).toBe("30% 50%");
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
    expect(centro.x).toBeCloseTo(100 + (3725 - centro.w) / 2, 4);
    expect(rectMovil(rect, 0).x).toBeCloseTo(100, 4);
    expect(rectMovil(rect, 100).x + rectMovil(rect, 100).w).toBeCloseTo(100 + 3725, 4);
    expect(rectMovil(rect, 500)).toEqual(rectMovil(rect, 100));
    expect(rectMovil(rect, 20, 10)).toEqual(rect);
  });
});
