# Tienda MVP por WhatsApp (disastrousvolt.3D)

Tienda estática que lee una planilla de Google Sheets (la "BD"), se publica como sitio estático y cierra los pedidos por WhatsApp.
Fuente de diseño: `docs/spec/diseno-mvp.md`. `MVP por WhatsApp.md` no existe todavía: el esquema de la planilla es provisorio (S2) y se ajusta cuando aparezca.

## Specs

- S1 Estructura: "back y front separados , yla bd tambien va que seria el el sheelo no?". Front = `apps/web` (Next.js, export estático). Back = `apps/sync` (lee la planilla, valida, publica `data/catalog.json`). BD = la planilla de Google Sheets; su plantilla vive en `sheet/` como CSV por hoja. Contrato compartido en `packages/schema`, tokens en `packages/ui`.
- S2 Esquema provisorio: "No lo tengo: definí un esquema provisorio". Hojas: Productos, Categorias, Banners, Entregas, Config (ver `sheet/LEEME.md`).
- S3 Primer corte: "Base + tienda navegable" — "Estructura, tokens, encabezado/pie, inicio, catálogo, producto y carrito con WhatsApp, con datos de ejemplo."
- S4 Sin git: "No, sin git por ahora". No hay commits; la evidencia es el build y los tests.
- S5 Diseño: todo lo de `docs/spec/diseno-mvp.md` (tokens, tipografía, "todo botón o campo mide al menos 44 px de alto", pantallas `/`, `/categoria/[id]`, `/buscar?q=`, `/ofertas/menos-de-5000`, `/producto/[id]`, `/carrito`, `/envios`, `/legales/*`) y "Diferencias con el prototipo (no copiar)".

- S6 Buscador: "el buscador dejemos que ande , cual es la mejor manera ?"
- S7 Mensaje: "arma un mensaje para que la persona consulte desde el carreito todo lo que quire cuando se lo envie al whatsapp"
- S8 Fotos: "como subimos fotos?"
- S9 Número: "el numero quiero que sea 2657706208" → `whatsapp_numero` = `5492657706208` (formato wa.me).
- S10 Andreani: "se puede conectar a andreani para calcular cuanto sale los envios y la disponibilidad que hay en el momento"; disponibilidad = "la diponibilidad de si hya andreani para la ciudad en la que vive"; cuenta: "Todavía no tengo ninguna" → dejar todo preparado (peso y medidas en la planilla, función en el servidor) y activarlo cuando haya credenciales; mientras, el envío sigue "A confirmar por WhatsApp". Mensajes al cliente (propuestos y aceptados): "✓ Andreani llega a Villa Mercedes (CP 5730): $ 7.850, de 3 a 5 días hábiles"; "Andreani no entrega a domicilio en tu zona. Podés retirar en la sucursal más cercana: …"; "Andreani no llega a tu código postal. Elegí otra forma de entrega o consultanos por WhatsApp".

## Tasks

- T1 [x] S1,S2 inline — monorepo pnpm, `packages/schema`, planilla de ejemplo en `sheet/`.
- T2 [x] S1,S2 inline — `apps/sync`: CSV → validación → `data/catalog.json`, con tests.
- T3 [x] S5 worker W1 — `packages/ui` (tokens Tailwind) + `apps/web` base: layout, encabezado, pie, botón flotante WhatsApp.
- T4 [x] S3,S5 worker W1 — Inicio (W-01).
- T5 [x] S3,S5 worker W1 — Catálogo, búsqueda, ofertas y tarjeta (W-03 a W-07).
- T6 [x] S3,S5 worker W2 — Producto (W-08, W-09).
- T7 [x] S3,S5 worker W2 — Carrito + mensaje de WhatsApp (W-10 a W-14), con tests del mensaje.
- T8 [x] S5 worker W2 — Envíos y legales (W-15).
- T9 [x] S1-S5 worker W2
- T10 [x] S6 inline — buscador con resultados mientras escribís, plurales, descripción y material, orden por título.
- T11 [x] S7 inline — consultas en el carrito (tildables + libre) dentro del mensaje de WhatsApp.
- T13 [x] S10 worker W3 — back: columnas nuevas en la planilla + sync, `packages/envios` (cotización + adaptador Andreani), función `functions/api/cotizar.ts`, README.
- T14 [x] S10 worker W4 — front: cotización en el carrito, total y mensaje de WhatsApp con el envío.
- T12 [x] S8 inline — fotos desde Google Drive: el back las descarga a `apps/web/public/fotos` y reescribe las rutas. — build estático completo + README.

## Log

- L1 Pedido original: "vamos construyendo lo que se te pidio y bueno vamos viendo que falta sobre la marcha".
- L2 Respuestas: spec → "No lo tengo: definí un esquema provisorio"; estructura → "back y front separados , yla bd tambien va que seria el el sheelo no?"; git → "No, sin git por ahora"; arranque → "Base + tienda navegable".
- L4 Hecho (parent): `packages/schema` (contrato zod), `sheet/*.csv` + `sheet/LEEME.md`, `apps/sync` (10 tests verdes; `pnpm sync` publica 40 productos y 8 categorías en `data/catalog.json`), `packages/ui/tailwind-preset.cjs` (tokens), `apps/web` configurado (Next 15 `output: "export"`, Tailwind 3 con el preset, vitest con alias `@`), dependencias instaladas. `apps/web/test/logic.test.ts` está en RED: define la API exacta de `lib/format.ts`, `lib/listing.ts`, `lib/cart-core.ts` y `lib/whatsapp.ts` (formato del mensaje incluido).
- L5 Decisiones de implementación del front: datos leídos en build desde `data/catalog.json` (validados con `CatalogSchema`); carrito en `localStorage` con un contexto React sobre `carritoReducer`; sin fotos en la planilla se muestra el cubo isométrico del color del producto sobre `colorFondo` de la categoría (como el prototipo); imágenes con `<img>`; íconos `lucide-react`; tarjetas de beneficios → `/ofertas/menos-de-5000`, WhatsApp y `/envios`; legales en `/legales/como-comprar`, `/legales/privacidad`, `/legales/terminos`, `/legales/arrepentimiento` (link en el pie); si `config.pedidosUrl` existe, el carrito hace además un POST `no-cors` con el pedido en JSON sin bloquear la apertura de WhatsApp.
- L6 W1 (T3-T5): lib GREEN (16/16), tsc limpio, build exporta 14 páginas. Carrito en `components/cart-context.tsx` (clave `dv-carrito`, expone `gratisPais`); `resolverLineas` agrega `indice` a cada línea; "Llega GRATIS" solo si hay una entrega gratis que pide dirección (`hayEnvioGratisPais` en `lib/catalog.ts`).
- L7 W2 (T6-T9) + verificación del parent: `pnpm test` sync 10/10 y web 19/19; `pnpm build` exporta inicio, 8 categorías, buscar, ofertas, 40 productos, carrito, envíos, 4 legales y 404. Sin revisión visual en navegador (360/768/1280 px pendiente). Revisión nativa no aplicable: no hay repo git.
- L8 Usuario: "el numero quiero que sea 2657706208 , levanta el front , el back , y abre el google sheel asi veo todo pls" → Config actualizado, sync corrido, dev en :3000; se generó `sheet/planilla-disastrousvolt.xlsx` para subir a Drive (sin acceso a la cuenta de Google del usuario).
- L9 Usuario: "el buscador dejemos que ande , cual es la mejor manera ? otra cosa , como subimos fotos? otra cosa arma un mensaje para que la persona consulte desde el carreito todo lo que quire cuando se lo envie al whatsapp". T10/T11 hechos test-first (RED 9 → GREEN): web 28/28, sync 10/10, tsc limpio, build 60 páginas. `nota` pasó a `consultas` + `consulta` en `DatosPedido` y en el JSON de pedidos.
- L10 Usuario eligió fotos por "Google Drive (recomendado)". Hecho test-first (`apps/sync/src/fotos.ts`, 9 tests nuevos incl. CLI contra servidor HTTP local): sync 19/19, web 28/28. Esquema: `fotos` acepta links http(s) o rutas `/fotos/...`. No probado contra un archivo real de Drive (sin link público disponible).
- L11 Contrato fijado por el parent: `packages/schema/src/envios.ts` (`CotizarPedidoSchema`, `CotizarRespuestaSchema`, `OpcionEnvio`, `COTIZADORES`) y campos nuevos con default null: `Producto.pesoKg`, `Producto.paqueteCm {alto,ancho,largo}`, `Entrega.cotizador` ("andreani"|null), `Config.cpOrigen`. Endpoint: POST `/api/cotizar` (Cloudflare Pages Function en `functions/` de la raíz del repo, que importa `data/catalog.json` para calcular peso, volumen y valor declarado del lado del servidor; las credenciales van en variables de entorno de Cloudflare, nunca en el front). Sin credenciales responde `no-disponible/sin-credenciales` y el front cae a "A confirmar por WhatsApp". La API exacta de Andreani se confirma con la documentación que entregue Andreani al dar de alta la cuenta.
- L12 T13+T14 integrados y verificados por el parent: envios 19/19, web 45/45, sync 24/24; tsc web/sync/api limpio; build 60 páginas; catalog con `cotizador: andreani` en correo y peso/medidas en 4 productos. `.dev.vars` agregado a `.gitignore`. Excel regenerado como `sheet/planilla-disastrousvolt-v2.xlsx` (el original estaba bloqueado). Sin verificar: API real de Andreani (constantes "A CONFIRMAR" en `packages/envios/src/andreani.ts`) y `pnpm dev:api` (wrangler/workerd con build scripts no aprobados).
- L13 Usuario: "porba entra a la web desde mi cuenta capaz ya esta sino , bueno desactivalo y que nos consulten por el envio" → sin acceso a su cuenta de Andreani; `cotizador` vaciado en la fila `correo` de `sheet/Entregas.csv` (el código queda, se reactiva poniendo `andreani`). Pidió recomendación de base de datos, imágenes y almacenamiento con stock para "profesionalizarlo" (solo propuesta, sin implementar).
- L3 Decisión: el "back" del MVP no es un servidor con API (la pestaña "Front" del documento general queda fuera del MVP); es el proceso `sync` que lee la planilla y publica el JSON del catálogo.
