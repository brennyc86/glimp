// Glimp, achtergrond (service worker).
// Doet bewust bijna niets: alleen zorgen dat een klik op het icoon het zijpaneel opent.
// Er wordt hier niets gelezen of verstuurd.

function zetPaneelGedrag() {
  if (!chrome.sidePanel?.setPanelBehavior) return;
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((fout) => console.warn('Glimp: zijpaneelgedrag niet gezet', fout));
}

// Bij elke start van de service worker, niet alleen bij installeren: na "Opnieuw laden" of een update
// van de browser stond het gedrag soms niet goed, en dan deed een klik op het icoon niets.
zetPaneelGedrag();
chrome.runtime.onInstalled.addListener(zetPaneelGedrag);
chrome.runtime.onStartup.addListener(zetPaneelGedrag);

// Vangnet. Deze klik komt alleen binnen als het zijpaneel NIET vanzelf opent (gedrag niet gezet, of een browser
// zonder zijpaneel zoals Opera). Dan het paneel zelf openen, of anders als los venster naast de pagina.
chrome.action.onClicked.addListener((tab) => {
  if (chrome.sidePanel?.open) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => losVenster(tab));
  } else {
    losVenster(tab);
  }
});

function losVenster(tab) {
  chrome.windows.create({
    url: chrome.runtime.getURL('zijpaneel.html?tab=' + tab.id),
    type: 'popup',
    width: 440,
    height: 760,
  });
}
