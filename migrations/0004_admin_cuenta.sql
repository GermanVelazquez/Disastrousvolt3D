-- Credenciales del panel (S13): una sola fila. `clave_hash` = pbkdf2$<iteraciones>$<sal b64>$<hash b64>.
-- `version` sube con cada cambio de usuario o contraseña: las sesiones emitidas con otra versión dejan de valer.
-- Sin fila, el panel usa ADMIN_USUARIO / ADMIN_CLAVE_HASH del entorno como respaldo inicial (versión 0).
CREATE TABLE admin_cuenta (
  id          INTEGER PRIMARY KEY CHECK (id = 1),
  usuario     TEXT NOT NULL,
  clave_hash  TEXT NOT NULL,
  version     INTEGER NOT NULL DEFAULT 1,
  actualizado TEXT NOT NULL
);
