-- Base inicial de disastrousvolt (Cloudflare D1 / SQLite).
-- Catálogo (categorías, colores, productos, banners, entregas, config) + pedidos.
-- "Pausar" un producto = activo = 0 (no hay cantidades de stock).

CREATE TABLE categorias (
  id            TEXT PRIMARY KEY,
  nombre        TEXT NOT NULL,
  descripcion   TEXT NOT NULL DEFAULT '',
  color_fondo   TEXT NOT NULL,
  color_acento  TEXT NOT NULL,
  orden         INTEGER NOT NULL DEFAULT 0,
  activa        INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE colores (
  id      TEXT PRIMARY KEY,
  nombre  TEXT NOT NULL,
  hex     TEXT NOT NULL
);

CREATE TABLE productos (
  id                 TEXT PRIMARY KEY,
  categoria_id       TEXT NOT NULL REFERENCES categorias (id),
  titulo             TEXT NOT NULL,
  descripcion_corta  TEXT NOT NULL DEFAULT '',
  descripcion        TEXT NOT NULL DEFAULT '',
  precio             INTEGER NOT NULL CHECK (precio > 0),
  precio_anterior    INTEGER CHECK (precio_anterior IS NULL OR precio_anterior > 0),
  material           TEXT NOT NULL CHECK (material IN ('PLA', 'PETG', 'TPU')),
  personalizable     INTEGER NOT NULL DEFAULT 0 CHECK (personalizable IN (0, 1)),
  retiro_inmediato   INTEGER NOT NULL DEFAULT 0 CHECK (retiro_inmediato IN (0, 1)),
  destacado          INTEGER NOT NULL DEFAULT 0 CHECK (destacado IN (0, 1)),
  dimensiones        TEXT NOT NULL DEFAULT '',
  peso_kg            REAL CHECK (peso_kg IS NULL OR peso_kg > 0),
  paquete_alto_cm    REAL CHECK (paquete_alto_cm IS NULL OR paquete_alto_cm > 0),
  paquete_ancho_cm   REAL CHECK (paquete_ancho_cm IS NULL OR paquete_ancho_cm > 0),
  paquete_largo_cm   REAL CHECK (paquete_largo_cm IS NULL OR paquete_largo_cm > 0),
  orden              INTEGER NOT NULL DEFAULT 0,
  -- 1 = visible en la tienda, 0 = pausado.
  activo             INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_productos_categoria ON productos (categoria_id);
CREATE INDEX idx_productos_activo_orden ON productos (activo, orden);

CREATE TABLE producto_colores (
  producto_id  TEXT NOT NULL REFERENCES productos (id) ON DELETE CASCADE,
  color_id     TEXT NOT NULL REFERENCES colores (id),
  orden        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (producto_id, color_id)
);
CREATE INDEX idx_producto_colores_orden ON producto_colores (producto_id, orden);

CREATE TABLE producto_fotos (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  producto_id  TEXT NOT NULL REFERENCES productos (id) ON DELETE CASCADE,
  -- Clave del objeto en R2 (ej. productos/<id>/<uuid>.webp). Un link http(s) se publica tal cual.
  clave        TEXT NOT NULL,
  orden        INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_producto_fotos_orden ON producto_fotos (producto_id, orden);

CREATE TABLE banners (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  etiqueta      TEXT NOT NULL DEFAULT '',
  titulo        TEXT NOT NULL,
  texto         TEXT NOT NULL DEFAULT '',
  boton         TEXT NOT NULL,
  categoria_id  TEXT NOT NULL REFERENCES categorias (id),
  color_fondo   TEXT NOT NULL,
  color_texto   TEXT NOT NULL,
  orden         INTEGER NOT NULL DEFAULT 0,
  activo        INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1))
);
CREATE INDEX idx_banners_categoria ON banners (categoria_id);

CREATE TABLE entregas (
  id              TEXT PRIMARY KEY,
  nombre          TEXT NOT NULL,
  descripcion     TEXT NOT NULL DEFAULT '',
  costo_texto     TEXT NOT NULL,
  gratis          INTEGER NOT NULL DEFAULT 0 CHECK (gratis IN (0, 1)),
  pide_direccion  INTEGER NOT NULL DEFAULT 0 CHECK (pide_direccion IN (0, 1)),
  -- Transportista que cotiza en el momento (ej. 'andreani'); NULL = a confirmar por WhatsApp.
  cotizador       TEXT,
  orden           INTEGER NOT NULL DEFAULT 0,
  activa          INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1))
);

-- Mismas claves que la hoja Config (nombre_tienda, whatsapp_numero, beneficio_1_titulo, ...).
CREATE TABLE config (
  clave  TEXT PRIMARY KEY,
  valor  TEXT NOT NULL DEFAULT ''
);

-- Pedidos: el id autoincremental es el número de pedido.
CREATE TABLE pedidos (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  nombre        TEXT NOT NULL DEFAULT '',
  entrega       TEXT NOT NULL DEFAULT '',
  localidad     TEXT NOT NULL DEFAULT '',
  cp            TEXT NOT NULL DEFAULT '',
  consultas     TEXT NOT NULL DEFAULT '[]',   -- JSON (lista de consultas elegidas)
  consulta      TEXT NOT NULL DEFAULT '',
  total         INTEGER NOT NULL DEFAULT 0,
  envio         TEXT,                          -- JSON de la opción de envío elegida (nullable)
  estado        TEXT NOT NULL DEFAULT 'nuevo'
                CHECK (estado IN ('nuevo', 'pagado', 'en-impresion', 'enviado', 'entregado', 'cancelado')),
  nota_interna  TEXT NOT NULL DEFAULT '',
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_pedidos_estado ON pedidos (estado, created_at);

-- Snapshot de lo pedido: sin FK a productos para no perder historia si se edita o borra un producto.
CREATE TABLE pedido_items (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id        INTEGER NOT NULL REFERENCES pedidos (id),
  producto_id      TEXT NOT NULL,
  titulo           TEXT NOT NULL,
  color            TEXT NOT NULL DEFAULT '',
  texto            TEXT NOT NULL DEFAULT '',
  cantidad         INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unitario  INTEGER NOT NULL,
  subtotal         INTEGER NOT NULL
);
CREATE INDEX idx_pedido_items_pedido ON pedido_items (pedido_id);
