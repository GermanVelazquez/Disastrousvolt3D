# Prototipo de diseño (solo referencia visual)

Estos archivos son el prototipo aprobado de la tienda, exportado desde la herramienta de diseño. **No son código para copiar ni para correr:** usan un formato propio de esa herramienta y no abren solos en el navegador (les falta su `support.js`).

- `Main.dc.html`: la tienda completa en una sola página con secciones (inicio, catálogo, producto, carrito, mis envíos).
- `Card.dc.html`: la tarjeta de producto.

## Cómo leerlos

- El HTML va dentro de `<x-dc>`. Los estilos están en atributos `style="…"` en línea: de ahí salen medidas, colores, radios y espaciados exactos.
- `{{ algo }}` es un valor que calcula el script; `<sc-for list=… as=…>` repite un bloque; `<sc-if value=…>` lo muestra u oculta; `<dc-import name="Card">` inserta `Card.dc.html`.
- El `<script type="text/x-dc">` del final tiene la lógica y **datos de ejemplo** (`CATS`, `P`, `SLIDES`, precios, descuentos). Sirven para entender el comportamiento; en el MVP los datos salen de la planilla de Google Sheets.
- Las secciones de `Main.dc.html` están marcadas con comentarios: `<!-- INICIO -->`, `<!-- CATALOGO: … -->`, `<!-- PAGINA DE PRODUCTO -->`, `<!-- CARRITO + ENVIO -->`, `<!-- MIS ENVIOS -->`.

## Qué ignorar

Todo lo que `docs/spec/diseno-mvp.md` marca en "Diferencias con el prototipo": "Mis envíos", seguimiento, link al panel, preguntas y reseñas, "Confirmar pedido", los cubos de colores en lugar de fotos y los datos de ejemplo.
