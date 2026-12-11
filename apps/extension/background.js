// Service worker: menú contextual "Usar esta foto en el borrador".
// Guarda la imagen elegida por pestaña; el popup la lee al abrirse.
const MENU_ID = "usar-foto-borrador";
const almacen = chrome.storage.session ?? chrome.storage.local;

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Usar esta foto en el borrador",
      contexts: ["image"],
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab || tab.id == null || !info.srcUrl) return;
  almacen.set({ [`foto_${tab.id}`]: { src: info.srcUrl, pagina: tab.url ?? "" } });
  chrome.action.setBadgeBackgroundColor({ color: "#1f7a4d", tabId: tab.id });
  chrome.action.setBadgeText({ text: "✓", tabId: tab.id });
});

// La elección vale solo para la página donde se hizo.
chrome.tabs.onRemoved.addListener((tabId) => almacen.remove(`foto_${tabId}`));
chrome.tabs.onUpdated.addListener((tabId, cambio) => {
  if (cambio.status === "loading" && cambio.url) {
    almacen.remove(`foto_${tabId}`);
    chrome.action.setBadgeText({ text: "", tabId });
  }
});
