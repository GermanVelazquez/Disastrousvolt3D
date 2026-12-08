-- Encuadre de banners (S17): punto de foco horizontal para pantallas chicas (celular), de 0 (izquierda) a 100 (derecha).
-- La foto ya viene recortada con la proporción del carrusel de compu; en el celular se ve una franja y esto elige cuál.
ALTER TABLE banners ADD COLUMN foco_movil INTEGER NOT NULL DEFAULT 50 CHECK (foco_movil BETWEEN 0 AND 100);
