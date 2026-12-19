// Opstartvolgorde van de app (PLAN.md §6.5): thema → db → slot → app → service worker.

// Bootstrap: alleen reboot, raster en utilities. Geen componenten, geen Bootstrap-JS.
import 'bootstrap/dist/css/bootstrap-reboot.min.css';
import 'bootstrap/dist/css/bootstrap-grid.min.css';
import 'bootstrap/dist/css/bootstrap-utilities.min.css';

// De huisstijl: bloei-huisstijl/tokens.css is de enige bron van kleuren, lettertypes en maten
// (de lettertypes staan lokaal in fonts/). Daarna afgeleide maten en onze eigen opmaak.
import '../bloei-huisstijl/tokens.css';
import './stijl/streepje.css'; // het korte streepje recht in het sierlettertype (BESLISSING 460): vlak na tokens.css, want gelijke familie, het latere wint
import './stijl/afgeleid.css';
import './stijl/basis.css';
import './stijl/componenten.css';
import './stijl/beweging.css'; // het logo en het weerbeeld van nu bewegen zacht, zonder einde; staat stil bij prefers-reduced-motion
import './stijl/herstel.css'; // teruggehaalde regels (BESLISSING 267), vóór schermen.css zodat de huidige regels winnen
import './stijl/schermen.css';
// Eén stijlbestand per scherm (BESLISSING 267): elke bouwer schrijft alleen in het bestand van zijn scherm.
import './stijl/scherm-vandaag.css';
import './stijl/scherm-dagboek.css';
import './stijl/scherm-dagboek-dag.css';
import './stijl/scherm-dagboek-maand.css';
import './stijl/scherm-drinken.css';
import './stijl/scherm-supplementen.css';
import './stijl/scherm-gewicht.css';
import './stijl/scherm-algemeen.css';
import './stijl/kaartkop-lijn.css'; // één lijn onder elke kaartkop in de hele app (BESLISSING 273)
import './stijl/layout.css';
import './stijl/slot.css';
import './stijl/uitleg.css';
import './stijl/tabkleur.css'; // elk tabblad in zijn eigen kleurfamilie (BESLISSINGEN 357 - 359); als laatste, zodat het de familietokens per scherm herbenoemt
import './stijl/telefoon.css'; // onder 720 px: "Goed om te weten" onderaan en gelijke ruimte (BESLISSING 363); na tabkleur.css, de laatste
import './stijl/glas.css'; // Liquid Glass voor de zwevende laag: knoppen bovenaan, vaste kop, meldingen, bladen (BESLISSING 754); als allerlaatste

// Dezelfde voorwaarde als DEMO in kern/demo.js, maar hier rechtstreeks: de bundelaar vervangt ze dan bij het bouwen door een letterlijke
// waarde en laat de demo-bestanden bij de echte versie weg. Met de optionele keten van DEMO gebeurt dat niet.
const IS_DEMO = import.meta.env.VITE_DEMO === 'true';
import { openDb } from './data/db.js';
import { startBadges } from './data/badges.js';
import { leesInstelling, migreerKan, ruimWeerOp } from './data/instellingen.js';
import { herstelVangnet } from './data/vangnet.js';
import { startKanaal } from './data/kanaal.js';
import { pasThemaToe } from './thema/thema.js';
import { startSlot } from './vergrendeling/slot.js';
import { startApp } from './app.js';
import { startVieringen } from './ui/vieringen.js';
import { registreerSw } from './pwa/registratie.js';
import { activeerWachtendeBijStart } from './pwa/opstart.js';
import { vraagBlijvendeOpslagStil } from './pwa/opslag.js';
import { startMeldingen } from './meldingen/push.js';
import { installeerVrijstellingen } from './vergrendeling/vrijstelling.js';
import { volgBediening } from './kern/bediening.js';
import { toonWatIsNieuwBijStart } from './ui/watisnieuw.js';
import { startFeest } from './ui/feest.js';
import { startWeer } from './data/weer.js';
import { startKlok } from './data/klok.js';

async function start() {
  // BESLISSING 405: wacht er een nieuwe versie, dan neemt die nu over en herlaadt de pagina één keer, vóór er iets getekend wordt.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    let opslag = null;
    try {
      opslag = window.sessionStorage;
    } catch {
      /* geen sessionStorage: dan nooit automatisch herladen */
    }
    const herlaadt = await activeerWachtendeBijStart({ sw: navigator.serviceWorker, opslag, herlaad: () => window.location.reload() });
    if (herlaadt) return;
  }
  // Het weerbericht: de plek en het weer van nu ophalen begint hier al, naast al de rest, zodat ze klaarstaan als Vandaag getekend wordt.
  // Alleen als het toestel de locatie voor Bloei al toeliet; anders begint het pas op Vandaag (data/weer.js). Niet blokkerend.
  startWeer({ vroeg: true });
  startKlok(); // de klok op Vandaag gelijkt af met de tijddienst, ook voor het eerste scherm
  volgBediening(); // data-bediening op html (aanraak, muis, toetsen): basis.css verbergt de ring bij aanraking, vóór het slot
  // Het vlak onder de statusbalk (glas.css) ligt tot de eerste aanraking boven alles, zodat iOS 26 het kiest voor de kleur van de statusbalk en
  // geen blad of slot dat bij het openen even over de app ligt. iOS legt die keuze vast bij de eerste aanraking; ruim daarna (anderhalve seconde,
  // zodat de volgorde nooit krap is) gaat het vlak terug naar zijn gewone laag.
  const eersteAanraking = (e) => {
    if (!e.isTrusted) return;
    for (const soort of ['click', 'keydown']) window.removeEventListener(soort, eersteAanraking, true);
    setTimeout(() => document.documentElement.classList.add('is-aangeraakt'), 1500);
  };
  for (const soort of ['click', 'keydown']) window.addEventListener(soort, eersteAanraking, true);
  installeerVrijstellingen();
  await pasThemaToe();
  await openDb();
  vraagBlijvendeOpslagStil(); // AN-01/440: overal behalve Firefox, niet blokkerend, zonder venster (src/pwa/opslag.js)
  // demo: een nieuw bezoek zet Sofie en haar voorbeeldgegevens terug (BESLISSING 674, demo/bezoek.js), vóór de badges starten (die worden dan stil toegekend)
  if (IS_DEMO) await (await import('./demo/start.js')).startBezoek();
  await migreerKan(); // BESLISSING 270: water is een kan van 800 ml; een oude standaard van 250 gaat één keer mee
  await ruimWeerOp(); // het weer dat 0.4.8 tot 0.5.6 in de database bewaarde, gaat weg: het weerbericht bewaart daar niets meer (data/weer.js)
  await herstelVangnet(); // R5-03: tekst die vlak voor herladen of afsluiten getypt was, en wist het vangnet meteen
  startKanaal(); // R5-01: wat een ander tabblad bewaart, verschijnt ook hier
  // Voor het blad "Nieuw in Bloei": kende dit toestel al een versie van na 24 november? De warme zin bewaart sinds 0.4.7 bij elke opening
  // 'motivatie.dag'. Hier gelezen, voor het eerste scherm tekent en die sleutel zelf schrijft (ui/watisnieuw.js, gezienVersie).
  const kendeLater = Boolean(await leesInstelling('motivatie.dag').catch(() => null));
  await startSlot();
  startApp(document.getElementById('app'));
  if (IS_DEMO) (await import('./demo/start.js')).toonBalk(); // demo: de balk met "Opnieuw beginnen"
  // R5-09: blijft de demo over middernacht open, dan begint bij de dagwissel een nieuw bezoek met de voorbeeldgegevens van de nieuwe dag;
  // dat doet demo/bezoek.js (bewaakBezoekdag, onder het slot van de tabbladen), main.js luistert daar niet meer apart naar.
  startBadges();
  startVieringen();
  registreerSw();
  startMeldingen(); // doet niets zolang er geen push-dienst is ingesteld (BESLISSING 38)
  // BESLISSING 701: na een update één keer het blad "Nieuw in Bloei"; niet blokkerend. Daarna de feesten (ui/feest.js): confetti op haar
  // verjaardag en vuurwerk bij de jaarwissel, pas als er geen ander blad meer openstaat.
  toonWatIsNieuwBijStart({ kendeLater }).finally(() => startFeest());
}

start();
