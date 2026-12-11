import {
  cerrarSesion,
  consultarExiste,
  guardarBorrador,
  iniciarSesion,
  leerConfig,
} from "../src/api.js";
import { prepararFoto } from "../src/foto.js";
import { construirFormulario, ordenarCandidatas, textoRepetido } from "../src/logica.js";
import { leerPagina } from "../src/pagina.js";

const $ = (id) => document.getElementById(id);
const estado = { config: null, tab: null, link: "", candidatas: [], indice: 0, repetido: false };

function mostrarMensaje(texto, tipo = "error") {
  const el = $("mensaje");
  el.textContent = texto;
  el.className = tipo;
  el.hidden = !texto;
}

function mostrarVista(nombre) {
  $("vista-login").hidden = nombre !== "login";
  $("vista-guardar").hidden = nombre !== "guardar";
  $("sesion").hidden = nombre === "login";
  $("usuario").textContent = estado.config?.usuario ?? "";
}

function pintarFoto() {
  const hay = estado.candidatas.length > 0;
  $("vista-foto").hidden = !hay;
  $("sin-foto").hidden = hay;
  if (hay) $("vista-foto").src = estado.candidatas[estado.indice];
  $("contador").textContent = hay ? `Foto ${estado.indice + 1} de ${estado.candidatas.length}` : "";
  $("anterior").disabled = $("siguiente").disabled = estado.candidatas.length < 2;
}

function volverALogin(mensaje) {
  estado.config.token = null;
  mostrarVista("login");
  mostrarMensaje(mensaje, "error");
}

async function revisarRepetido() {
  const r = await consultarExiste(estado.config.tienda, estado.config.token, estado.link);
  if (r.tipo === "sesion") return volverALogin(r.mensaje);
  if (!r.ok) return; // si falla la consulta igual se puede guardar
  const texto = textoRepetido(r.cuerpo?.repetidos);
  estado.repetido = Boolean(texto);
  $("repetido").hidden = !texto;
  $("repetido").textContent = texto ?? "";
  $("guardar").textContent = texto ? "Guardar igual" : "Guardar en el borrador";
}

async function abrirGuardar() {
  mostrarVista("guardar");
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  estado.tab = tab;
  if (!tab || !/^https?:/i.test(tab.url ?? "")) {
    $("guardar").disabled = true;
    mostrarMensaje("Esta pestaña no se puede guardar. Abrí la página de un modelo (http o https).");
    return;
  }
  estado.link = tab.url;
  $("link").textContent = tab.url;
  $("link").href = tab.url;
  $("titulo").value = tab.title ?? "";

  let pagina = null;
  try {
    [{ result: pagina }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: leerPagina });
  } catch {
    mostrarMensaje("No pude leer la página (puede estar protegida). Podés guardar igual con el título que quieras.");
  }
  const almacen = chrome.storage.session ?? chrome.storage.local;
  const guardada = (await almacen.get(`foto_${tab.id}`))[`foto_${tab.id}`];
  if (pagina?.titulo) $("titulo").value = pagina.titulo.trim();
  estado.candidatas = ordenarCandidatas({
    base: tab.url,
    elegida: guardada?.src,
    ogImage: pagina?.ogImage,
    twitterImage: pagina?.twitterImage,
    imagenes: pagina?.imagenes ?? [],
  });
  pintarFoto();
  await revisarRepetido();
}

async function guardar() {
  const titulo = $("titulo").value.trim();
  if (!titulo) return mostrarMensaje("Escribí un título.");
  $("guardar").disabled = true;
  mostrarMensaje("Guardando…", "ok");
  let foto = null;
  if (estado.candidatas.length) {
    try {
      foto = await prepararFoto(estado.candidatas[estado.indice]);
    } catch {
      foto = null;
    }
    if (!foto) mostrarMensaje("No pude bajar la foto; se guarda solo el link y el título.", "ok");
  }
  const form = construirFormulario({ link: estado.link, titulo, foto: foto?.blob, nombreFoto: foto?.nombre });
  const r = await guardarBorrador(estado.config.tienda, estado.config.token, form);
  $("guardar").disabled = false;
  if (r.tipo === "sesion") {
    await cerrarSesion();
    return volverALogin(r.mensaje);
  }
  mostrarMensaje(r.mensaje, r.ok ? "ok" : "error");
  if (r.ok) {
    $("guardar").disabled = true;
    $("repetido").hidden = true;
  }
}

$("anterior").addEventListener("click", () => {
  estado.indice = (estado.indice - 1 + estado.candidatas.length) % estado.candidatas.length;
  pintarFoto();
});
$("siguiente").addEventListener("click", () => {
  estado.indice = (estado.indice + 1) % estado.candidatas.length;
  pintarFoto();
});
$("guardar").addEventListener("click", guardar);
$("salir").addEventListener("click", async () => {
  await cerrarSesion();
  estado.config = await leerConfig();
  mostrarMensaje("");
  mostrarVista("login");
});
$("vista-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("login-enviar").disabled = true;
  mostrarMensaje("");
  const r = await iniciarSesion(estado.config.tienda, $("login-usuario").value.trim(), $("login-clave").value);
  $("login-enviar").disabled = false;
  if (!r.ok) return mostrarMensaje(r.mensaje);
  $("login-clave").value = "";
  estado.config = await leerConfig();
  await abrirGuardar();
});

async function iniciar() {
  estado.config = await leerConfig();
  if (!estado.config.token) return mostrarVista("login");
  await abrirGuardar();
}
iniciar();
