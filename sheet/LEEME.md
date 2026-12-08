# Planilla (la "base de datos" del MVP)

La tienda no tiene base de datos propia: los datos viven en una planilla de Google Sheets. Cada archivo CSV de esta carpeta es una hoja de esa planilla, con sus encabezados exactos y datos de ejemplo.

> Esquema provisorio. Se ajusta cuando esté `docs/spec/MVP por WhatsApp.md`.

Para crear la planilla real: importá cada CSV como una hoja con el mismo nombre (Archivo › Importar › Insertar hojas nuevas).

## Reglas comunes

- Valores sí/no: `SI` o `NO`.
- Las filas con `activo`/`activa` = `NO` no se publican.
- `orden`: número entero; se muestra de menor a mayor.
- `id`: minúsculas, números y guiones. No lo cambies una vez publicado (forma parte de las URLs).

## Hojas

| Hoja | Columnas | Notas |
| --- | --- | --- |
| Productos | `id, categoria, titulo, descripcion_corta, descripcion, precio, precio_anterior, material, colores, personalizable, retiro_inmediato, destacado, dimensiones, fotos, orden, activo` | `categoria` acepta una o varias categorías (ids de la hoja Categorias) separadas por coma, ej. `luminaria, hogar`: la primera es la principal (miga de pan y color de fondo de la foto) y el producto aparece en el listado de cada una; cada id tiene que existir. Si alguna está inactiva solo se publican las activas, y el producto sale mientras quede al menos una. `precio` y `precio_anterior` en pesos enteros; `precio_anterior` vacío = sin descuento (si existe debe ser mayor que `precio`). `material`: `PLA`, `PETG` o `TPU`. `colores`: ids de la hoja Colores separados por coma. `fotos`: links de Google Drive ("Copiar vínculo" con la foto compartida como "Cualquier persona con el enlace") u otros links a imágenes, separados por coma; la primera es la principal. Al publicar se descargan dentro del sitio. `peso_kg` y `paquete_cm` (opcionales) son el peso y las medidas del paquete listo para enviar, y sirven para cotizar el envío en el momento: `peso_kg` con punto o coma (`0,35`), `paquete_cm` como `alto x ancho x largo` en cm (`10 x 15 x 20`; se acepta `x`, `X` o `×`). Vacíos = sin medidas: si un carrito tiene un producto así, el envío queda "A confirmar por WhatsApp". |
| Categorias | `id, nombre, descripcion, color_fondo, color_acento, orden, activa` | Colores en `#RRGGBB`. `color_fondo` es el fondo suave de las fotos de esa categoría. |
| Colores | `id, nombre, hex` | Paleta de colores de filamento. |
| Banners | `etiqueta, titulo, texto, boton, categoria, color_fondo, color_texto, orden, activo, imagen, foco_movil` | Carrusel del inicio. `imagen` (opcional): link http(s) a una foto; al publicar se descarga dentro del sitio (`/fotos/banners/...`). Con foto, `titulo` puede quedar vacío; sin foto hace falta `titulo`. `categoria` (opcional): a dónde lleva el banner; vacía = sin link. `boton` (texto del botón) solo se puede completar si hay `categoria`; vacío = sin botón. Un banner cuya categoría está inactiva no se publica. Una planilla vieja sin la columna `imagen` sigue funcionando. `foco_movil` (opcional): entero de 0 a 100, qué parte de la foto se ve en el celular (0 = izquierda, 50 = centro, 100 = derecha); vacío o sin la columna = 50. |
| Entregas | `id, nombre, descripcion, costo_texto, gratis, pide_direccion, orden, activa, cotizador` | Formas de entrega del carrito y de `/envios`. Con `pide_direccion = SI` el carrito pide localidad y código postal. `cotizador` (opcional): vacío = costo a confirmar por WhatsApp; `andreani` = se cotiza en el momento con Andreani (solo si hay credenciales; ver README, "Envíos con Andreani"). |
| Config | `clave, valor` | Claves: `whatsapp_numero` (solo dígitos con código de país), `nombre_tienda`, `horario_atencion`, `instagram_url`, `texto_envios`, `beneficio_1_titulo` … `beneficio_3_texto`, `beneficio_1_boton` … `beneficio_3_boton` (opcionales: texto del botón de cada tarjeta del inicio; vacío = "Ver productos", "Consultá 24 h", "Seguir mis envíos"), `producto_envio_titulo`, `producto_envio_texto`, `producto_retiro_titulo`, `producto_retiro_texto` (opcionales: bloques de envío y retiro de la página del producto; vacíos = "Envíos a todo el país" / "Con reparto propio en nuestras zonas. Correo a todo el país según tu código postal." / "Listo para retirar en 2 días hábiles" / "Retiro gratis en el taller"), `pedidos_url` (opcional), `cp_origen` (opcional): código postal de 4 dígitos desde donde despachás; hace falta para cotizar con Andreani. |
