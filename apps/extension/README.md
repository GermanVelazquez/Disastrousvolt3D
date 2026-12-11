# Disastrousvolt Borrador (extensión de Chrome)

Guarda el link, un título y una foto de un modelo 3D en la sección **Borrador** del panel. Es una extensión MV3 que se carga a mano (no está en la Chrome Web Store).

## Instalar

1. Descargá el zip desde el panel (**Borrador → Descargar extensión**) y **descomprimilo** en una carpeta que no vayas a borrar (queda `disastrousvolt-borrador/`).
2. En Chrome abrí `chrome://extensions`.
3. Activá **Modo desarrollador** (arriba a la derecha).
4. Tocá **Cargar descomprimida** y elegí la carpeta `disastrousvolt-borrador`.
5. **Fijá el ícono** (puzzle → alfiler) e **iniciá sesión** con el usuario y la contraseña del panel.

## Usar

- Abrí la página de un modelo y tocá el ícono. Se completan el título y la foto; podés editar el título y cambiar de foto con ◀ ▶.
- También podés hacer clic derecho sobre cualquier imagen → **Usar esta foto en el borrador**, y después tocar el ícono.
- Si el link ya estaba en el borrador, aparece el aviso con el título y la fecha; el botón pasa a **Guardar igual**.
- **Opciones** (link al pie del popup): dirección de la tienda. Por defecto `https://disastrousvolt3d.pages.dev`; para probar en local usá `http://localhost:8788`.
- Para actualizar la extensión: reemplazá la carpeta y tocá ⟳ en `chrome://extensions`.

## Desarrollo

- JS con módulos ES, sin build. La lógica pura está en `src/logica.js` (tests en `test/`, `pnpm --filter @dv/extension test`).
- El zip se genera con `pnpm ext:zip` (`scripts/empaquetar-extension.mjs`) y también al hacer `pnpm build`. Sale en `apps/web/public/extension/` (ignorado por git).
- Contrato de la API: `odd/tasks/borrador-extension.md`.
