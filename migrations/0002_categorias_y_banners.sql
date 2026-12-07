-- Varias categorías por producto y foto en los banners.
-- productos.categoria_id queda como categoría principal (= la de orden 0 en producto_categorias).

CREATE TABLE producto_categorias (
  producto_id   TEXT NOT NULL REFERENCES productos (id) ON DELETE CASCADE,
  categoria_id  TEXT NOT NULL REFERENCES categorias (id),
  orden         INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (producto_id, categoria_id)
);
CREATE INDEX idx_producto_categorias_categoria ON producto_categorias (categoria_id);
CREATE INDEX idx_producto_categorias_orden ON producto_categorias (producto_id, orden);

INSERT INTO producto_categorias (producto_id, categoria_id, orden)
  SELECT id, categoria_id, 0 FROM productos;

-- banners: imagen (clave de R2, opcional) y categoria_id opcional. SQLite no cambia NOT NULL en
-- el lugar: se reconstruye la tabla conservando ids y datos (nadie la referencia).
CREATE TABLE banners_nueva (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  etiqueta      TEXT NOT NULL DEFAULT '',
  titulo        TEXT NOT NULL DEFAULT '',
  texto         TEXT NOT NULL DEFAULT '',
  boton         TEXT NOT NULL DEFAULT '',
  categoria_id  TEXT REFERENCES categorias (id),
  color_fondo   TEXT NOT NULL,
  color_texto   TEXT NOT NULL,
  orden         INTEGER NOT NULL DEFAULT 0,
  activo        INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  -- Clave del objeto en R2 (banners/<uuid>.<ext>); NULL = banner sin foto.
  imagen        TEXT
);
INSERT INTO banners_nueva (id, etiqueta, titulo, texto, boton, categoria_id, color_fondo, color_texto, orden, activo)
  SELECT id, etiqueta, titulo, texto, boton, categoria_id, color_fondo, color_texto, orden, activo FROM banners;
DROP TABLE banners;
ALTER TABLE banners_nueva RENAME TO banners;
CREATE INDEX idx_banners_categoria ON banners (categoria_id);
