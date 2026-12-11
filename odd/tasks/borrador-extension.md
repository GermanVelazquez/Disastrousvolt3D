# Borrador + extensión de Chrome

Chrome extension (MV3, loaded unpacked, no Web Store) that several people use with the shared admin account to save 3D models (link, title, photo) from model sites into a new "Borrador" section of the panel. Store: https://disastrousvolt3d.pages.dev (Pages project `disastrousvolt3d`, D1 `disastrousvolt`, R2 `disastrousvolt-fotos`).

## Specs

- S1 Extension. User: "crea la extension la van a usar varias personas", "crea la extension apra que la otra persona se lo descague y ya este andando  no lo vmaos a subir a web store ya que despues la desactivaremos". Built as a Chrome MV3 extension loaded with "Cargar descomprimida"; downloadable as a zip from the panel; no Web Store.
- S2 Saved data. User: "guarda la foto y el link y un titulo". User: "deja lo de las fotos ya que cuando se tengan se añade para venderla despues pero sirve para que se vea que producto es y no tener que entrar a cada link". The photo is a copy stored in R2 (only to identify the model); it is not a product photo.
- S3 Borrador section. User: "si es mejor qeu la guarde en un borrador las que se van guardadno que se pueda quitar o eliminar", "se guarda en un a´partado llamado borrador". Panel page "Borrador" lists saved models and each one can be deleted (its R2 photo is deleted too).
- S4 Several admins, shared account. User: "pueden avaer varios admin la idea es que no se solapen las cosas". Decision (L2): "Todos con la misma cuenta". Concurrent saves from several PCs never overwrite each other (each save is a new row).
- S5 Duplicates. User: "si hay repetidas que se advierta". Decision (L2): "Avisa y deja guardarlo igual". The extension warns before saving when the link is already in the borrador (title and date of the existing one) and offers "Guardar igual"; the panel marks repeated items.

## Contract (decided by the parent)

DB — `migrations/0006_borrador.sql`: table `borrador` (`id INTEGER PRIMARY KEY AUTOINCREMENT`, `link TEXT NOT NULL`, `link_clave TEXT NOT NULL`, `titulo TEXT NOT NULL`, `foto TEXT` = R2 key `borrador/<uuid>.<ext>` or NULL, `creado TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))`), index on `link_clave`. Add it to `packages/db/test/helpers.ts` MIGRACIONES.

`link_clave` (server-side only, in packages/api or packages/db): lowercase host without `www.`, path without query/hash/trailing slash, leading locale segment removed (`/es`, `/en`, `/pt-br`, any `/xx` or `/xx-yy`); special cases: makerworld.com `/models/<digits>…` → `makerworld.com/models/<digits>`; printables.com `/model/<digits>…` → `printables.com/model/<digits>`; thingiverse.com `/thing:<digits>…` → `thingiverse.com/thing:<digits>`.

Extension API (new, `/api/ext/*`, routed by a new Pages function `functions/api/ext/[[ruta]].ts`, NOT behind the admin cookie middleware):
- `POST /api/ext/login` JSON `{usuario, clave}` → 200 `{token, usuario, vence}`; wrong credentials → 401 `{error:"Usuario o contraseña incorrectos"}`; same attempt lockout as the panel login (`login_intentos`, 429). Same credential source as the panel (D1 `admin_cuenta`, env fallback).
- Token: HMAC-SHA256 with `SESION_SECRETO`, includes usuario, account `version`, expiry 30 days, and a purpose marker so an extension token is NOT accepted as the `dv_sesion` cookie and a panel token is NOT accepted as an extension token. Changing password/user (version) invalidates it.
- Every other `/api/ext/*` requires `Authorization: Bearer <token>`; missing/invalid/expired → 401 `{error:"Sesión vencida: volvé a iniciar sesión en la extensión"}`. Cookies are ignored here; no Origin/CSRF check (bearer-only); no CORS headers needed (extension host_permissions).
- `GET /api/ext/borrador/existe?link=<url>` → 200 `{repetidos:[{id,titulo,creado,fotoUrl}]}` (same `link_clave`), 400 on invalid link.
- `POST /api/ext/borrador` `multipart/form-data`: `link` (http/https, ≤2000 chars), `titulo` (trimmed, 1–200), `foto` optional file (webp/jpeg/png, ≤5 MB, byte-signature check like `subirFoto`) → 201 `BorradorItem`. Duplicates allowed. Invalid → 400 `{error, detalles}`.
- `BorradorItem` = `{id, link, titulo, fotoUrl: string|null ("/fotos/borrador/…"), creado, repetido: boolean}`; `repetido` = another row shares `link_clave`.

Panel API: `GET /api/admin/borrador` → `BorradorItem[]` newest first; `DELETE /api/admin/borrador/:id` → 204 (deletes the R2 photo, best effort), 404 when missing. `functions/fotos/[[path]].ts` serves prefix `borrador`. `barrerHuerfanas` also sweeps `borrador/` (referenced: `borrador.foto`).

Panel UI: nav item "Borrador" → `/admin/borrador`: cards (photo, title, link opening in a new tab, date, "Repetido" badge), "Quitar" with two-step confirmation, empty state, button "Descargar extensión" → `/extension/disastrousvolt-borrador.zip` with install steps: 1) descomprimir, 2) Chrome → `chrome://extensions`, 3) activar "Modo desarrollador", 4) "Cargar descomprimida" y elegir la carpeta, 5) fijar el ícono e iniciar sesión con el usuario del panel.

Extension (`apps/extension/`, vanilla JS ES modules, no build step): manifest MV3 name "Disastrousvolt Borrador"; permissions `activeTab`, `scripting`, `storage`, `contextMenus`; host_permissions `<all_urls>` (download photos from any model site, reach the store). Store URL default `https://disastrousvolt3d.pages.dev`, editable in an options section (for `http://localhost:8788`). Popup: login (usuario, contraseña) → token in `chrome.storage.local`, "Cerrar sesión"; then: link of the active tab, editable title prefilled from `og:title` / `document.title`, photo preview from `og:image` > `twitter:image` > largest visible `<img>`, ◀ ▶ to cycle candidates; context menu on images "Usar esta foto en el borrador". On open it calls `existe`; if repeated shows "Ya está en el borrador: <título> (guardado el dd/mm/aaaa)" and the button becomes "Guardar igual". Save: download image bytes in the extension, convert to WebP max 1200 px (OffscreenCanvas; fall back to the original if allowed type), POST multipart; success "Guardado en el borrador ✓"; 401 → back to login; errors shown in plain Spanish. Pure logic in a testable module with vitest tests. Packaging: `scripts/empaquetar-extension.mjs` writes `apps/web/public/extension/disastrousvolt-borrador.zip` and runs before the web build so Pages serves it.

## Tasks

- T1 S2-S5 backend + panel (migration, db repo, link_clave, /api/ext auth+borrador, panel API, /fotos prefix, sweep, panel page, tests, README). Route: worker A. Risk: item 2 (new auth path/token). Commit: `421e78e`
- T2 S1-S2, S5 extension + zip packaging + install doc. Route: worker B (parallel, contract above). Commit: `4c6d2fb`
- T3 Independent verify T1 (Risk item 2), migration 0006 in production, deploy, smoke. Route: parent + gentle-ai-verify. Commit: —

## Log

- L1 User (verbatim): "crea la extension la van a usar varias personas , si es mejor qeu la guarde en un borrador las que se van guardadno que se pueda quitar o eliminar , deja lo de las fotos ya que cuando se tengan se añade para venderla despues pero sirve para que se vea que producto es y no tener que entrar a cada link , se guarda en un a´partado llamado borrador , pueden avaer varios admin la idea es que no se solapen las cosas y si hay repetidas que se advierta , guarda la foto y el link y un titulo , y crea la extension apra que la otra persona se lo descague y ya este andando  no lo vmaos a subir a web store ya que despues la desactivaremos"
- L2 Decisions (ask_user_question): access "Todos con la misma cuenta"; duplicates "Avisa y deja guardarlo igual".
- L3 Exploration: admin cookie `dv_sesion` is SameSite=Strict and `origenAjeno` rejects foreign Origin on mutations → the extension gets its own bearer-token API `/api/ext/*` instead of weakening the panel guard.
- L4 T2 done (worker B): apps/extension MV3 vanilla JS, 22 tests; zip built by `pnpm ext:zip` inside root `pnpm build` (pnpm 10 skips pre-scripts; Cloudflare runs `pnpm build` from root); zip gitignored. Commit `4c6d2fb`.
- L5 T1 done (worker A): ext token `ext.<usuario>.<version>.<exp>.<firma>` 30 days, shared lockout, no ADMIN_LOCAL bypass, photo constants moved to packages/api/src/fotos.ts; `vence` ISO string (extension only stores it). Tests: api 359, db 99, web 190, sync 71, envios 19, extension 22. Commit `421e78e`.
- L6 Independent verify (Risk item 2): PASS, no blockers; 67 local end-to-end probes on isolated state (token separation both ways, lockout shared, 503 unconfigured, validation leaves D1/R2 unchanged, duplicates across locale/www/query, delete removes only its photo, zip served with valid MV3). Not checked: UI in a browser, extension loaded in Chrome, live expiry, real password change. Native review due but blocked (no model for review-risk). User: "Dejarlo local por ahora" — commits stay local; next: user configures review-* models, new session, run native review, then migrate 0006 in production, push, deploy, smoke.
