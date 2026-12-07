-- Login del panel: bloqueo por intentos fallidos, por IP (CF-Connecting-IP).
-- 5 fallos seguidos → bloqueado_hasta = ahora + 15 min (ms epoch). Un login correcto borra la fila.
CREATE TABLE login_intentos (
  ip               TEXT PRIMARY KEY,
  fallos           INTEGER NOT NULL DEFAULT 0,
  ultimo           INTEGER NOT NULL,
  bloqueado_hasta  INTEGER NOT NULL DEFAULT 0
);
