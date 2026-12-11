import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crearDbEnMemoria } from "../src/node-sqlite";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

export const MIGRACIONES = ["0001_inicial.sql", "0002_categorias_y_banners.sql", "0003_login.sql", "0004_admin_cuenta.sql", "0005_banner_foco.sql", "0006_borrador.sql"];
export const RAIZ_REPO = RAIZ;

/** Base en memoria con las migraciones reales aplicadas. */
export function dbMigrada() {
  const db = crearDbEnMemoria();
  for (const m of MIGRACIONES) db.exec(readFileSync(resolve(RAIZ, "migrations", m), "utf8"));
  return db;
}

/** Datos mínimos válidos: 2 categorías, 3 colores, 3 productos y config completa. */
export const FIXTURE_SQL = `
INSERT INTO categorias (id, nombre, descripcion, color_fondo, color_acento, orden, activa) VALUES
  ('jugueteria', 'Juguetería', 'Juegos', '#FFEEDD', '#FF0000', 2, 1),
  ('hogar', 'Hogar', 'Cosas', '#DDEEFF', '#0000FF', 1, 1),
  ('oculta', 'Oculta', '', '#FFFFFF', '#000000', 3, 0);
INSERT INTO colores (id, nombre, hex) VALUES
  ('rojo', 'Rojo', '#FF0000'), ('azul', 'Azul', '#0000FF'), ('verde', 'Verde', '#00FF00');
INSERT INTO productos (id, categoria_id, titulo, precio, material, orden, activo) VALUES
  ('p1', 'jugueteria', 'Uno', 1000, 'PLA', 2, 1),
  ('p2', 'jugueteria', 'Pausado', 2000, 'PETG', 1, 0),
  ('p3', 'oculta', 'De categoría oculta', 3000, 'TPU', 3, 1),
  ('p4', 'hogar', 'Cuatro', 4000, 'PLA', 1, 1);
INSERT INTO producto_categorias (producto_id, categoria_id, orden) VALUES
  ('p1', 'jugueteria', 0), ('p2', 'jugueteria', 0), ('p3', 'oculta', 0), ('p4', 'hogar', 0);
INSERT INTO producto_colores (producto_id, color_id, orden) VALUES
  ('p1', 'verde', 2), ('p1', 'rojo', 0), ('p1', 'azul', 1),
  ('p2', 'rojo', 0), ('p3', 'rojo', 0), ('p4', 'azul', 0);
INSERT INTO producto_fotos (producto_id, clave, orden) VALUES
  ('p1', 'productos/p1/b.webp', 1), ('p1', 'productos/p1/a.webp', 0);
INSERT INTO entregas (id, nombre, descripcion, costo_texto, gratis, pide_direccion, cotizador, orden, activa) VALUES
  ('retiro', 'Retiro', '', 'Gratis', 1, 0, NULL, 1, 1),
  ('correo', 'Correo', '', 'A confirmar', 0, 1, 'andreani', 2, 1),
  ('viejo', 'Viejo', '', 'x', 0, 0, NULL, 3, 0);
INSERT INTO banners (etiqueta, titulo, texto, boton, categoria_id, color_fondo, color_texto, orden, activo) VALUES
  ('', 'B1', '', 'Ver', 'jugueteria', '#111111', '#FFFFFF', 1, 1),
  ('', 'B2 inactivo', '', 'Ver', 'jugueteria', '#111111', '#FFFFFF', 2, 0);
INSERT INTO config (clave, valor) VALUES
  ('nombre_tienda', 'Tienda'), ('whatsapp_numero', '5491122334455'), ('horario_atencion', 'L a V'),
  ('instagram_url', 'https://instagram.com/x'), ('texto_envios', 'Envíos'),
  ('beneficio_1_titulo', 'A'), ('beneficio_1_texto', 'a'),
  ('beneficio_2_titulo', 'B'), ('beneficio_2_texto', 'b'),
  ('beneficio_3_titulo', 'C'), ('beneficio_3_texto', 'c'),
  ('pedidos_url', ''), ('cp_origen', '5700');
UPDATE productos SET peso_kg = 0.35, paquete_alto_cm = 10, paquete_ancho_cm = 15, paquete_largo_cm = 20 WHERE id = 'p1';
`;
