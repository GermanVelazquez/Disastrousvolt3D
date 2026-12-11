import { describe, expect, it } from "vitest";
import {
  TIENDA_POR_DEFECTO,
  construirFormulario,
  dimensionesMaximas,
  formatearFecha,
  mensajeDeRespuesta,
  normalizarUrlTienda,
  ordenarCandidatas,
  textoRepetido,
  tipoFotoPermitido,
} from "../src/logica.js";

describe("ordenarCandidatas", () => {
  const base = "https://sitio.com/modelo/1";
  it("ordena og:image > twitter:image > imagen más grande", () => {
    const r = ordenarCandidatas({
      base,
      ogImage: "https://sitio.com/og.jpg",
      twitterImage: "/tw.jpg",
      imagenes: [
        { src: "https://sitio.com/chica.jpg", ancho: 100, alto: 100 },
        { src: "https://sitio.com/grande.jpg", ancho: 800, alto: 600 },
      ],
    });
    expect(r).toEqual([
      "https://sitio.com/og.jpg",
      "https://sitio.com/tw.jpg",
      "https://sitio.com/grande.jpg",
      "https://sitio.com/chica.jpg",
    ]);
  });
  it("la elegida con el menú contextual va primera y sin duplicados", () => {
    const r = ordenarCandidatas({
      base,
      elegida: "https://sitio.com/tw.jpg",
      ogImage: "https://sitio.com/og.jpg",
      twitterImage: "https://sitio.com/tw.jpg",
      imagenes: [],
    });
    expect(r).toEqual(["https://sitio.com/tw.jpg", "https://sitio.com/og.jpg"]);
  });
  it("ignora vacías, data: inválidas y esquemas raros; descarta imágenes diminutas", () => {
    const r = ordenarCandidatas({
      base,
      ogImage: "",
      twitterImage: "javascript:alert(1)",
      imagenes: [
        { src: "", ancho: 900, alto: 900 },
        { src: "https://sitio.com/pixel.gif", ancho: 1, alto: 1 },
        { src: "https://sitio.com/ok.png", ancho: 300, alto: 300 },
      ],
    });
    expect(r).toEqual(["https://sitio.com/ok.png"]);
  });
  it("sin nada devuelve lista vacía", () => {
    expect(ordenarCandidatas({ base })).toEqual([]);
  });
});

describe("formatearFecha", () => {
  it("da dd/mm/aaaa en hora de Argentina", () => {
    expect(formatearFecha("2025-03-07T15:04:05Z")).toBe("07/03/2025");
    expect(formatearFecha("2025-03-08T01:00:00Z")).toBe("07/03/2025");
  });
  it("fecha inválida devuelve cadena vacía", () => {
    expect(formatearFecha("nada")).toBe("");
  });
});

describe("normalizarUrlTienda", () => {
  it("default", () => {
    expect(TIENDA_POR_DEFECTO).toBe("https://disastrousvolt3d.pages.dev");
  });
  it("acepta https y quita barra final, ruta y espacios", () => {
    expect(normalizarUrlTienda("  https://disastrousvolt3d.pages.dev/  ")).toEqual({
      ok: true,
      url: "https://disastrousvolt3d.pages.dev",
    });
    expect(normalizarUrlTienda("https://x.com/admin?a=1")).toEqual({ ok: true, url: "https://x.com" });
  });
  it("acepta http solo en localhost", () => {
    expect(normalizarUrlTienda("http://localhost:8788/")).toEqual({ ok: true, url: "http://localhost:8788" });
    expect(normalizarUrlTienda("http://127.0.0.1:8788")).toEqual({ ok: true, url: "http://127.0.0.1:8788" });
    expect(normalizarUrlTienda("http://tienda.com").ok).toBe(false);
  });
  it("rechaza vacío, basura y otros esquemas con mensaje en español", () => {
    for (const v of ["", "tienda", "ftp://x.com", "javascript:1"]) {
      const r = normalizarUrlTienda(v);
      expect(r.ok).toBe(false);
      expect(typeof r.error).toBe("string");
    }
  });
});

describe("mensajeDeRespuesta", () => {
  it("201 y 200 son éxito", () => {
    expect(mensajeDeRespuesta(201, {})).toEqual({ tipo: "ok", mensaje: "Guardado en el borrador ✓" });
  });
  it("401 pide volver a iniciar sesión usando el texto del servidor", () => {
    expect(mensajeDeRespuesta(401, { error: "Sesión vencida: volvé a iniciar sesión en la extensión" })).toEqual({
      tipo: "sesion",
      mensaje: "Sesión vencida: volvé a iniciar sesión en la extensión",
    });
  });
  it("401 en el login es error de credenciales, no sesión vencida", () => {
    expect(mensajeDeRespuesta(401, { error: "Usuario o contraseña incorrectos" }, { login: true })).toEqual({
      tipo: "error",
      mensaje: "Usuario o contraseña incorrectos",
    });
  });
  it("400 usa el error del servidor", () => {
    expect(mensajeDeRespuesta(400, { error: "Datos inválidos" })).toEqual({ tipo: "error", mensaje: "Datos inválidos" });
  });
  it("429 y 5xx y sin cuerpo tienen mensajes en español", () => {
    expect(mensajeDeRespuesta(429, {}).mensaje).toMatch(/intentos/i);
    expect(mensajeDeRespuesta(500, null).mensaje).toMatch(/servidor/i);
    expect(mensajeDeRespuesta(404, null).tipo).toBe("error");
  });
});

describe("textoRepetido", () => {
  it("avisa con título y fecha del más reciente", () => {
    expect(
      textoRepetido([{ id: 3, titulo: "Soporte", creado: "2025-03-07T15:04:05Z", fotoUrl: null }]),
    ).toBe("Ya está en el borrador: Soporte (guardado el 07/03/2025)");
  });
  it("sin repetidos devuelve null", () => {
    expect(textoRepetido([])).toBeNull();
    expect(textoRepetido(undefined)).toBeNull();
  });
});

describe("construirFormulario", () => {
  it("arma link, titulo recortado y foto opcional", () => {
    const foto = new Blob([new Uint8Array([1, 2, 3])], { type: "image/webp" });
    const f = construirFormulario({ link: "https://a.com/x", titulo: "  Hola  ", foto, nombreFoto: "foto.webp" });
    expect(f.get("link")).toBe("https://a.com/x");
    expect(f.get("titulo")).toBe("Hola");
    expect(f.get("foto").name).toBe("foto.webp");
    expect(f.get("foto").type).toBe("image/webp");
  });
  it("sin foto no agrega el campo", () => {
    const f = construirFormulario({ link: "https://a.com/x", titulo: "T" });
    expect(f.has("foto")).toBe(false);
  });
});

describe("fotos", () => {
  it("tipoFotoPermitido", () => {
    expect(tipoFotoPermitido("image/webp")).toBe("webp");
    expect(tipoFotoPermitido("image/jpeg; charset=x")).toBe("jpg");
    expect(tipoFotoPermitido("image/png")).toBe("png");
    expect(tipoFotoPermitido("image/gif")).toBeNull();
    expect(tipoFotoPermitido("")).toBeNull();
  });
  it("dimensionesMaximas achica a 1200 sin agrandar", () => {
    expect(dimensionesMaximas(2400, 1200)).toEqual({ ancho: 1200, alto: 600 });
    expect(dimensionesMaximas(600, 1800)).toEqual({ ancho: 400, alto: 1200 });
    expect(dimensionesMaximas(800, 600)).toEqual({ ancho: 800, alto: 600 });
  });
});
