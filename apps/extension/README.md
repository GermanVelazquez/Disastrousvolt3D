# Disastrousvolt Borrador (extensión de Chrome)

Guarda el link, un título y una foto de un modelo 3D en la sección **Borrador** del panel. Es una extensión MV3 que se carga a mano (no está en la Chrome Web Store).

## Instalar

### Con el instalador (Windows, recomendado)

Pasale al cliente este link de descarga directa: <https://github.com/GermanVelazquez/Disastrousvolt3D/releases/latest/download/Instalar-Disastrousvolt-Borrador.exe> (el `.exe` se genera con `pnpm ext:exe`, queda en `dist/` y se publica como adjunto de un Release de GitHub con `gh release create extension-v<versión> dist/Instalar-Disastrousvolt-Borrador.exe`). Es un asistente paso a paso con dibujos: copia la extensión a `%LOCALAPPDATA%\Disastrousvolt\disastrousvolt-borrador`, abre `chrome://extensions`, explica cómo activar el **Modo de desarrollador** y tocar **Cargar extensión sin empaquetar**, y deja la ruta de la carpeta copiada para pegarla con Ctrl+V. Chrome no permite que un programa instale una extensión de fuera de la Web Store sin estos clics del usuario.

- No está firmado: Windows SmartScreen puede mostrar "Windows protegió su PC" → **Más información** → **Ejecutar de todas formas**.
- Para actualizar: volver a abrir el instalador, tocar **Copiar archivos** y después ⟳ en `chrome://extensions`.
- `Instalar-Disastrousvolt-Borrador.exe --solo-copiar <carpeta>` copia la extensión sin abrir el asistente (lo usan los tests).

### A mano (zip)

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
- El instalador `.exe` se genera con `pnpm ext:exe` (`scripts/instalador-extension.mjs`, fuente en `apps/instalador-extension/Instalador.cs`). Solo en Windows: usa el `csc.exe` de .NET Framework 4 que trae el sistema, sin dependencias. Sale en `dist/` (ignorado por git).
- El zip se genera con `pnpm ext:zip` (`scripts/empaquetar-extension.mjs`) y también al hacer `pnpm build`. Sale en `apps/web/public/extension/` (ignorado por git).
- Contrato de la API: `odd/tasks/borrador-extension.md`.
