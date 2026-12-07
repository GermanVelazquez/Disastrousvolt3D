# disastrousvolt.3D — tienda MVP por WhatsApp

Tienda de productos impresos en 3D. Los productos, las fotos y los pedidos viven en Cloudflare (base D1 y almacenamiento R2) y se administran desde el panel `/admin`. La tienda se publica como sitio estático y el cliente cierra el pedido por WhatsApp.

## Arquitectura

Todo corre en **Cloudflare**: no hace falta Google Sheets ni Google Drive.

| Pieza | Dónde | Qué hace |
| --- | --- | --- |
| Tienda | `apps/web` | Next.js 15 con export estático. Lee el catálogo en el build; el carrito vive en el navegador (`localStorage`). |
| Panel | `apps/web/app/admin` | `/admin`: productos (pausar/activar, fotos), pedidos, categorías, colores, banners, entregas, configuración y "Publicar cambios". |
| API | `functions/` + `packages/api` | Cloudflare Pages Functions: `/api/catalogo`, `/api/admin/*` (protegida), `/api/pedidos`, `/api/cotizar`, `/fotos/*`. |
| Base de datos | Cloudflare **D1** (`DB`) | Productos, categorías, colores, fotos, banners, entregas, configuración y pedidos. Esquema en `migrations/`; acceso en `packages/db`. |
| Fotos | Cloudflare **R2** (`FOTOS`) | Las fotos que subís desde el panel (WebP, achicadas en el navegador). Se sirven en `/fotos/...`. |
| Acceso al panel | Login propio (`packages/api/src/auth.ts`) | Un solo usuario y contraseña; sesión por cookie. Ver "Cómo están separados la tienda y el panel". |
| Publicación | `apps/sync` | En el build lee el catálogo de `/api/catalogo` (`CATALOGO_URL`) y genera las páginas. Sin `CATALOGO_URL` usa los CSV de `sheet/` en local; en Cloudflare Pages (`CF_PAGES=1`) publica una tienda vacía. Con `CATALOGO_URL` caída el build falla y queda la versión anterior. |
| Contrato | `packages/schema` | Esquema (zod) del catálogo, el panel, los pedidos y la cotización de envíos. |
| Envíos | `packages/envios`, `functions/api/cotizar.ts` | Cotización de envíos en el momento con Andreani (función de Cloudflare Pages). Ver "Envíos con Andreani". |
| Tokens de diseño | `packages/ui` | Preset de Tailwind con colores, tipografías y medidas. |

Diseño: `docs/spec/diseno-mvp.md`. Seguimiento de la construcción: `odd/tasks/tienda-mvp-whatsapp.md` y `odd/tasks/panel-admin-d1.md`.

## Requisitos

- Node 20 o superior
- pnpm

## Comandos

```bash
pnpm install                 # instala dependencias
pnpm test                    # todos los tests
pnpm db:migrar               # crea las tablas en la base local
pnpm db:seed                 # carga los productos de ejemplo (sheet/) en la base local
pnpm dev:full                # build + tienda, panel y API en local (http://localhost:8788)
pnpm dev                     # solo la tienda con recarga en vivo (sin API ni panel)
pnpm build                   # build estático en apps/web/out
```

## Cómo están separados la tienda y el panel

- **La tienda es 100 % estática:** sus páginas y `/_next/static/*` son archivos que sirve Cloudflare directamente, sin ejecutar código (no gastan el límite de 100.000 invocaciones diarias del plan gratis). Los archivos `_routes.json` que genera el build solo mandan a funciones `/api/*`, `/fotos/*` y `/admin*`.
- **El panel (`/admin`) está detrás de un login.** Sin sesión válida, `/admin` y `/admin/*` redirigen a `/admin/login`, los datos internos de Next (`/admin.txt`, `/admin/*.txt`) responden 401 y toda la API `/api/admin/*` responde 401. Solo `/admin/login` es público.
- **Un solo usuario.** Contraseña guardada como hash (PBKDF2-SHA256, nunca en texto plano), sesión de 12 horas en una cookie `HttpOnly`/`Secure`/`SameSite=Strict` firmada, y bloqueo de 15 minutos tras 5 intentos fallidos desde la misma IP.
- **Cerrado hasta configurarlo:** si faltan los secretos de producción (ver abajo) el panel no se puede abrir (la API responde 503 "panel sin configurar").
- **Cloudflare Access es opcional:** ya no hace falta ni el código lo usa. Si querés una segunda capa, podés ponerla en el borde sobre `/admin*` y `/api/admin*` sin tocar nada del proyecto.

## Probar el panel en tu compu

1. Copiá `.dev.vars.example` a `.dev.vars` y dejá `ADMIN_LOCAL=1`. Abre el panel sin login ("por ahora libre"), así que **solo** en tu compu: el servidor lo ignora fuera de `localhost`/`127.0.0.1`, no lo cargues nunca en Cloudflare y no levantes el servidor local con `--ip 0.0.0.0` (alguien de tu red podría entrar al panel). Para probar el login real en local, ver `.dev.vars.example` (cargá las tres variables del login y sacá `ADMIN_LOCAL`).
2. `pnpm db:migrar` y `pnpm db:seed` (una vez).
3. `pnpm dev:full` y abrí **http://localhost:8788/admin**.
4. Los cambios del panel se guardan en la base local. Para verlos en la tienda local, volvé a correr `pnpm dev:full` (en producción lo hace el botón "Publicar cambios").

## Cómo se usa el panel

- **Productos:** creás, editás y **pausás** (un producto pausado no se muestra en la tienda). No hay stock por cantidades: todo se imprime a pedido.
- **Fotos:** arrastralas al formulario del producto. Se achican solas (1600 px, WebP) y se guardan en R2. Podés reordenarlas y borrarlas.
- **Pedidos:** cada pedido que un cliente manda por WhatsApp queda registrado con un número ("Pedido #1023" en el mensaje). Desde el panel le cambiás el estado (nuevo, pagado, en impresión, enviado, entregado, cancelado) y le dejás notas internas. El envío y el pago se coordinan por WhatsApp.
- **Publicar cambios:** la tienda es estática (rápida y barata); los cambios de productos, categorías o banners aparecen después de tocar este botón (tarda unos minutos).

## Envíos con Andreani

La tienda puede calcular el costo del envío y avisar si Andreani llega a la zona del cliente, en el momento, mientras arma el carrito. **Está todo preparado pero apagado**: se activa solo cuando hay credenciales.

**Qué está listo**

- Planilla: `peso_kg` y `paquete_cm` en Productos, `cotizador` en Entregas (la fila `correo` ya dice `andreani`) y `cp_origen` en Config (ver `sheet/LEEME.md`). Cargalos en cada producto: sin peso y medidas, ese producto no se cotiza.
- `packages/envios`: arma el bulto (kilos, volumen, valor declarado) y habla con Andreani (todo lo de Andreani está en `packages/envios/src/andreani.ts`).
- `functions/api/cotizar.ts`: recibe el código postal y el carrito del sitio y devuelve la cotización. Las claves nunca llegan al navegador.

**Qué falta**

- Una cuenta empresa de Andreani con acceso a la API (usuario, clave, código de cliente y número de contrato). Todavía no hay.
- Confirmar el adaptador contra la documentación de Andreani: se escribió sin poder probarlo con una cuenta real. Las URLs y nombres de campos están juntos en el bloque `ANDREANI` de `andreani.ts`, marcados "A CONFIRMAR". Los plazos de entrega no se informan (el mensaje muestra solo el precio).
- Completar `cp_origen` en Config (código postal desde donde despachás) y `peso_kg`/`paquete_cm` de los productos.

**Variables de entorno en Cloudflare Pages** (Settings › Variables and Secrets, como *Secret*)

| Variable | Obligatoria | Qué es |
| --- | --- | --- |
| `ANDREANI_USUARIO` | sí | Usuario de la API |
| `ANDREANI_CLAVE` | sí | Clave de la API |
| `ANDREANI_CLIENTE` | sí | Código de cliente |
| `ANDREANI_CONTRATO_DOMICILIO` | sí | Contrato para envío a domicilio |
| `ANDREANI_CONTRATO_SUCURSAL` | no | Contrato para retiro en sucursal (sin él, solo se ofrece domicilio) |

**Probarlo en local**

1. `pnpm build` (genera `apps/web/out` y `data/catalog.json`).
2. Creale a la raíz un archivo `.dev.vars` (tiene secretos: no lo subas a git) con las variables de arriba, una por línea: `ANDREANI_USUARIO=...`.
3. `pnpm dev:api` y abrí la dirección que muestra. Probá la función con:
   `curl -X POST http://localhost:8788/api/cotizar -H "Content-Type: application/json" -d '{"cpDestino":"5730","items":[{"productoId":"d1","cantidad":1}]}'`

La respuesta es `ok` (con las opciones), `sin-cobertura` o `no-disponible` (con el motivo). Typecheck de la función: `pnpm typecheck:api`.

**Sin credenciales** (o sin `cp_origen`, o con productos sin medidas, o si Andreani falla) la función responde `no-disponible` y la tienda sigue mostrando "A confirmar por WhatsApp": no se rompe nada.

## Puesta en marcha en Cloudflare

Se hace una sola vez. Necesitás una cuenta de Cloudflare (gratis) y, recomendado, el código en un repositorio **privado de GitHub**: así Cloudflare construye la tienda solo y el botón "Publicar cambios" funciona (los deploy hooks solo existen en proyectos conectados a Git).

1. **Iniciar sesión:** `npx wrangler login`.
2. **Base de datos:** `npx wrangler d1 create disastrousvolt` y pegá el `database_id` que devuelve en `wrangler.toml`.
3. **Fotos:** `npx wrangler r2 bucket create disastrousvolt-fotos`.
4. **Tablas:** `npx wrangler d1 migrations apply DB --remote`. Nada más: **la base de producción empieza completamente vacía** (sin seed; `migrations-seed/seed.sql` es solo para desarrollo local y reemplazaría tus datos).
5. **Proyecto de Pages:** en el panel de Cloudflare, Workers y Pages › Crear › Pages › Conectar a Git, elegí el repositorio. Build command `pnpm build`, output `apps/web/out`, directorio raíz `/`. Las conexiones a D1 y R2 salen de `wrangler.toml`.
6. **Usuario y contraseña del panel:** corré `pnpm admin:clave`. Te pide la contraseña (mínimo 12 caracteres, se escribe sin mostrarse; también acepta `echo "clave" | pnpm admin:clave`) e imprime `ADMIN_CLAVE_HASH` y un `SESION_SECRETO` nuevo. No guarda nada en disco. Cargá los tres como **secretos** del proyecto (cada comando te pide el valor):
   - `npx wrangler pages secret put ADMIN_USUARIO --project-name disastrousvolt3d` (el nombre de usuario que quieras)
   - `npx wrangler pages secret put ADMIN_CLAVE_HASH --project-name disastrousvolt3d`
   - `npx wrangler pages secret put SESION_SECRETO --project-name disastrousvolt3d`

   (o en Settings › Variables and Secrets › *Secret*). Sin los tres el panel queda cerrado ("panel sin configurar"). Los secretos se aplican en el próximo despliegue.
7. **Deploy hook:** en el proyecto de Pages, Settings › Builds › Deploy hooks › crear uno y copiar la URL.
8. **Variables del proyecto** (Settings › Variables, como *secret*): `DEPLOY_HOOK_URL` y `CATALOGO_URL` = `https://<tu-dominio>/api/catalogo`. **No** definas `ADMIN_LOCAL` en Cloudflare.
9. **Protección contra abuso (recomendado):** Security › WAF › Rate limiting, por ejemplo 10 pedidos por minuto por IP en `/api/pedidos`.
10. **Dominio propio:** en el proyecto de Pages, Custom domains › `disastrousvolt3d.com`.

**Primer despliegue con la base vacía.** En Cloudflare Pages (`CF_PAGES=1`) el build **nunca** usa los datos de ejemplo de `sheet/`. Si `CATALOGO_URL` **no está definida**, publica una tienda vacía ("Estamos preparando la tienda", sin categorías, sin WhatsApp ni pedidos) y avisa en el log; el build no falla. Definí `CATALOGO_URL` **después** del primer despliegue: si está definida y no responde, o responde con algo inválido, el build falla y Cloudflare mantiene la versión anterior (así una caída momentánea nunca reemplaza tu tienda por una vacía). El panel `/admin` funciona desde ese primer despliegue.

**Cargá todo desde el panel, en este orden:**

1. **Configuración:** nombre, **número de WhatsApp** (obligatorio y válido para guardar; hasta entonces la tienda oculta los botones de WhatsApp y el de arrepentimiento), horario, Instagram y beneficios (los que queden sin título no se muestran).
2. **Entregas:** sin al menos una, el carrito no deja enviar pedidos.
3. **Categorías** y **Colores**.
4. **Productos** (con sus fotos, categorías y colores).
5. **Banners**.
6. **Publicar cambios:** la tienda se reconstruye con lo cargado.

Desarrollo local sin cambios: `pnpm sync` (sin `CF_PAGES`) sigue leyendo `sheet/`.

**Sin GitHub:** se puede publicar a mano con `CATALOGO_URL=https://<tu-dominio>/api/catalogo pnpm build` y `npx wrangler pages deploy`, pero el botón "Publicar cambios" no va a funcionar.

### Cambiar la contraseña (o cerrar todas las sesiones)

1. `pnpm admin:clave` con la contraseña nueva.
2. `npx wrangler pages secret put ADMIN_CLAVE_HASH --project-name disastrousvolt3d` y pegá el hash nuevo. Para **cerrar también las sesiones abiertas**, cargá además el `SESION_SECRETO` nuevo que imprimió (cambiarlo invalida todas las cookies). Cambiar `ADMIN_USUARIO` también las invalida.
3. Volvé a desplegar (por ejemplo, con "Publicar cambios" o *Retry deployment* en Cloudflare).
4. Si te bloqueaste por intentos fallidos, esperá 15 minutos o borrá la fila: `npx wrangler d1 execute DB --remote --command "DELETE FROM login_intentos"`.

Iteraciones del hash: 30000, pensado para el límite de CPU del plan gratis de Workers (Cloudflare tampoco acepta más de 100000). `pnpm admin:clave --iteraciones N` permite cambiarlo; el valor viaja dentro del hash.

## Pendiente / supuestos

- Falta `docs/spec/MVP por WhatsApp.md`: el esquema de datos se armó a partir del diseño.
- Los textos legales (`/legales/*`) son **borradores** que tiene que revisar el dueño de la tienda antes de publicar.
- Los productos de ejemplo no tienen fotos: se cargan desde el panel.
- Andreani está apagado hasta tener cuenta empresa (ver "Envíos con Andreani").
- `sheet/` queda como fuente de los datos iniciales (seed) y para desarrollo sin base; ya no hace falta Google Sheets ni Drive.
- No hay git ni commits todavía: la evidencia es el build y los tests.
