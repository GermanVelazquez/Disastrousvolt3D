-- Borrador (extensión de Chrome): modelos guardados desde sitios de terceros (link, título y una foto de referencia en R2).
-- Cada guardado es una fila nueva (varias personas, misma cuenta): nunca se pisa otra. `link_clave` es el link normalizado
-- (lo calcula el servidor) para detectar repetidos; no es único: guardar un repetido está permitido.
CREATE TABLE borrador (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  link       TEXT NOT NULL,
  link_clave TEXT NOT NULL,
  titulo     TEXT NOT NULL,
  foto       TEXT,
  creado     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX idx_borrador_link_clave ON borrador (link_clave);
