import { guardarTienda, leerConfig } from "../src/api.js";
import { TIENDA_POR_DEFECTO, normalizarUrlTienda } from "../src/logica.js";

const campo = document.getElementById("tienda");
const mensaje = document.getElementById("mensaje");
const decir = (texto, tipo) => {
  mensaje.textContent = texto;
  mensaje.className = tipo;
};

campo.value = (await leerConfig()).tienda;

document.getElementById("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const r = normalizarUrlTienda(campo.value);
  if (!r.ok) return decir(r.error, "error");
  if (r.url !== (await leerConfig()).tienda) await chrome.storage.local.remove(["token", "usuario", "vence"]);
  await guardarTienda(r.url);
  campo.value = r.url;
  decir("Guardado. Si cambiaste de tienda, iniciá sesión de nuevo.", "ok");
});

document.getElementById("restablecer").addEventListener("click", async () => {
  await chrome.storage.local.remove(["token", "usuario", "vence"]);
  await guardarTienda(TIENDA_POR_DEFECTO);
  campo.value = TIENDA_POR_DEFECTO;
  decir("Restablecido.", "ok");
});
