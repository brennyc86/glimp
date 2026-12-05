// Glimp, achtergrond (service worker).
// Doet bewust bijna niets: alleen zorgen dat een klik op het icoon het zijpaneel opent.
// Er wordt hier niets gelezen of verstuurd.

function zetPaneelGedrag() {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((fout) => console.warn('Glimp: zijpaneelgedrag niet gezet', fout));
}

chrome.runtime.onInstalled.addListener(zetPaneelGedrag);
chrome.runtime.onStartup.addListener(zetPaneelGedrag);
