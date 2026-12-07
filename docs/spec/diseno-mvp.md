# Diseño del MVP por WhatsApp

Complementa a `MVP por WhatsApp.md`. Reemplaza, solo para el MVP, a la pestaña "Front" del documento general: esa pestaña describe el sistema completo (panel, Mercado Pago, API) y **no** forma parte de este alcance.

La referencia visual es el prototipo en `docs/prototipo/` (ver `docs/prototipo/LEEME.md`). Cuando este archivo y el prototipo no coincidan, manda este archivo.

## Cómo funciona (texto del diagrama de la especificación)

```
VOS PUBLICÁS
  Vos (cargás productos) → Google Sheets (planilla y fotos)
    → [menú "Publicar cambios"] → Cloudflare Pages (sync-sheet: lee, valida, publica)
    → Sitio estático (disastrousvolt3d.com)

EL CLIENTE COMPRA
  Sitio estático → Cliente (arma su carrito)
    → Formulario (nombre, entrega, CP)
    → WhatsApp (mensaje ya armado, al número de la hoja Config)
    → Vos (cotizás el envío y cobrás)
  Formulario → (opcional, en paralelo) Apps Script → hoja Pedidos
```

## Tokens de diseño

Se cargan una sola vez en la configuración de Tailwind (`packages/ui`).

| Token | Valor | Uso |
| --- | --- | --- |
| `fondo` | #FBF8F2 | Fondo de la página |
| `superficie` | #FFFFFF | Tarjetas, cajas, tablas |
| `texto` | #2A2419 | Texto principal, barra de categorías, botones oscuros, pie |
| `texto-2` | #5E5440 | Texto secundario |
| `borde` / `borde-campo` | #EFE2C2 / #E6D9B8 | Bordes de tarjetas / de campos |
| `crema-suave` | #F6F1E6 / #F6EBCB | Fondo de buscador y campos / opción seleccionada |
| `dorado` | #D4A72C | Botón principal (texto oscuro encima), línea bajo el menú |
| `dorado-claro` | #F2D27A | Categoría activa sobre fondo oscuro, logo ".3D" en el pie |
| `dorado-oscuro` | #9A7414 | Íconos, interruptores activos, ".3D" del logo |
| `link` | #7A5A12 | Links y migas de pan |
| `exito` / `exito-fondo` | #2F6B3F / #E6F2E8 (texto de chip #1F5A30) | "¡Retiralo YA!", "Agregado", estados OK |
| `error` | #A3261C | Errores |
| `descuento` | #C2185B | Chip "% OFF" junto al precio tachado |
| `oferta` | #7A1F7A | Etiqueta "% OFF" sobre la foto |

- **Tipografía:** Montserrat 600–800 para títulos, precios y logo; Nunito 400–800 para textos (Google Fonts vía `next/font`). Tamaños: título de página 28–32 px, sección 22 px (inicio 30 px), cuerpo 15 px, chico 13 px.
- **Formas:** tarjetas radio 14–16 px, campos 10–12 px, botones de navegación y CTA del inicio en píldora (999 px), carrusel radio 20 px.
- **Toque:** todo botón o campo mide al menos 44 px de alto.
- **Anchos:** contenido de hasta 1240 px con 24 px de margen; probar en 360, 768 y 1280 px.
- **Íconos:** Lucide, de trazo. El logo es un cubo isométrico de 3 caras en dorado (#D4A72C, #A9831C, #7A5E12) + "disastrousvolt" en Montserrat 800 + ".3D" en `dorado-oscuro`. Sin emojis.

## Pantallas del MVP

| Ruta | Pantalla | Referencia en el prototipo |
| --- | --- | --- |
| `/` | Inicio | Sección `<!-- INICIO -->` de `Main.dc.html` (línea ~56) |
| `/categoria/[id]` | Catálogo | Sección `<!-- CATALOGO: … -->` (línea ~112) |
| `/buscar?q=` | Resultados (mismo layout del catálogo, búsqueda en el navegador sobre el JSON del catálogo) | Sección `<!-- CATALOGO: … -->` (línea ~112) con búsqueda |
| `/ofertas/menos-de-5000` | Catálogo filtrado por precio < 5000 | Sección `<!-- CATALOGO: … -->` (línea ~112) |
| `/producto/[id]` | Producto | Sección `<!-- PAGINA DE PRODUCTO -->` (línea ~203) |
| `/carrito` | Carrito + datos de entrega + envío por WhatsApp | Sección `<!-- CARRITO + ENVIO -->` (línea ~343) |
| `/envios` | Formas de entrega y cómo se coordina | Nueva (usar el estilo de las tarjetas) |
| `/legales/*` | Cómo comprar, privacidad, términos, botón de arrepentimiento | Nueva (texto simple) |

### Encabezado y pie (todas las páginas)

- Fila blanca: logo (link al inicio) · buscador en píldora (#F6F1E6, borde #E6D9B8, 46 px) · botón "Envíos" (borde dorado, link a `/envios`) · botón "Carrito" oscuro con contador dorado.
- Barra de categorías oscura (#2A2419) con línea inferior dorada de 3 px; la categoría activa en #F2D27A con subrayado.
- Pie oscuro: nombre de la tienda, horario de atención (Config), links a Envíos y legales, Instagram.
- Botón flotante de WhatsApp abajo a la derecha (W-16), 56 px, con `aria-label`.

### Inicio (W-01)

1. Carrusel de 320 px de alto desde la hoja Banners: etiqueta blanca, título Montserrat 40 px, texto, botón dorado que lleva a `/categoria/[categoria]`; ilustración a la derecha (en el prototipo es un cubo: reemplazar por la foto del producto principal de esa categoría). Pasa solo cada 6 s, flechas de 44 px y puntos.
2. Tres tarjetas de beneficios: "Productos por menos de $5.000" (→ ofertas), "Atención personalizada" (→ WhatsApp), "Envíos a todo el país" (→ `/envios`). El texto de cada una puede salir de Config.
3. "Categorías destacadas": grilla de tarjetas con miniatura, nombre, descripción y "N productos →".
4. "Los más pedidos": productos con `destacado = SI`.

### Catálogo (W-03 a W-06)

- Columna izquierda (250 px; en celular pasa arriba y los filtros se pliegan): título + cantidad de resultados · lista de categorías con su cantidad (activa con fondo #F6EBCB) · interruptores "Retiro inmediato" y "Personalizable" · Material (PLA, PETG, TPU) con cantidades · Precio mínimo y máximo · Colores como círculos de 32 px · "Limpiar filtros".
- Derecha: migas de pan + "ORDENAR POR" (más relevantes, menor precio, mayor precio, mayor descuento) · grilla `repeat(auto-fill, minmax(230px, 1fr))`.
- Filtros y orden van en la URL para poder compartir el listado.

### Tarjeta de producto (W-07) — ver `Card.dc.html`

Foto 180 px con fondo suave de la categoría · etiqueta "% OFF" (#7A1F7A) arriba a la izquierda si hay `precio_anterior` · etiqueta "PERSONALIZABLE" (fondo #2A2419, texto #F2D27A) abajo a la derecha · título (800, 15 px) · descripción corta en 2 líneas · precio anterior tachado + chip de descuento · precio (Montserrat 800, 21 px) · chip "¡Retiralo YA!" si `retiro_inmediato = SI` · abajo: selector de cantidad (− n +) y botón "Agregar al carrito" dorado que cambia a "✓ Agregado" por 1,8 s. Toda la parte superior es un link al producto.

### Producto (W-08, W-09)

- Migas de pan: Inicio › Categoría › Producto.
- Izquierda: galería en tarjeta blanca (foto principal de 440 px + miniaturas de 76 px, la elegida con borde oscuro).
- Derecha (caja de compra): "DISASTROUSVOLT.3D · CATEGORÍA" en mayúsculas chicas · título · precio anterior + chip · precio en 32 px (se multiplica por la cantidad) · colores en círculos de 44 px con el nombre del elegido · campo "Texto a personalizar" solo si `personalizable = SI` (máx. 30) · cantidad · línea de entrega (texto de la hoja Entregas) y de retiro · **botón principal dorado "Pedir por WhatsApp"** (pide solo este producto) · botón secundario "Agregar al carrito" (#F6EBCB).
- Debajo: "Características técnicas" (dimensiones, material, colores, personalizable) · "Descripción del producto" · "Más de [categoría]" con 4 tarjetas.
- **No van** en el MVP: preguntas, reseñas ni el selector de tamaño.

### Carrito (W-10 a W-14)

- Izquierda: filas con miniatura, título, detalle (color · texto · cantidad editable), subtotal y botón quitar (44 px). Debajo, "¿Cómo lo recibís?": una tarjeta por fila activa de la hoja Entregas (nombre, descripción, `costo_texto`), la elegida con borde oscuro y fondo #F6EBCB. Después: Nombre, y si la entrega tiene `pide_direccion = SI`, Localidad y Código postal; Nota opcional.
- Derecha (resumen): Productos, Envío ("Gratis" o "A confirmar por WhatsApp"), Total de productos, y el botón **"Enviar pedido por WhatsApp"** (dorado, 50 px). Antes de abrir WhatsApp se muestra el resumen del mensaje (W-13).
- Carrito vacío: mensaje y botón "Ver productos".

### Envíos (W-15)

Una tarjeta por forma de entrega (hoja Entregas) + el texto `texto_envios` de Config + un botón "Consultar por WhatsApp".

## Diferencias con el prototipo (no copiar)

- El prototipo tiene datos de ejemplo escritos en el código; en el MVP todo sale de la planilla.
- Las fotos del prototipo son cubos de colores; en el MVP van las fotos reales.
- "Mis envíos", seguimiento de pedidos, link al panel, preguntas y reseñas: fuera del MVP.
- El carrito del prototipo tiene "Confirmar pedido" con validaciones y "Mis envíos": se reemplaza por "Enviar pedido por WhatsApp".
- El prototipo muestra "Llega GRATIS" en todas las tarjetas: en el MVP el texto de envío sale de la hoja Entregas; no se muestra ese chip salvo que una entrega sea gratis para todo el país.
