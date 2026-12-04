// De klok op Vandaag: de tijd van nu, met de seconden, naast de datum onder de begroeting (ui/klok.js). Het rekenwerk staat in logica/klok.js.
//
// Waar de tijd vandaan komt: Bloei vraagt de tijd in UTC op bij haar eigen functie op Vercel (api/tijd.js, /api/tijd; 0.9.3, eerst TimeAPI.io,
// maar die stond niet in de CSP en de klok liep zo op het toestel). Er gaat niets van haar mee: geen plek, geen naam, geen cookie. Uit het antwoord onthoudt Bloei alleen hoeveel de klok van het toestel afwijkt (in het geheugen, nergens bewaard).
// De klok telt daarna zelf verder: elke seconde de klok van het toestel plus dat verschil, omgezet naar de tijdzone van het toestel.
//
// De klok staat er altijd. Er komt nooit een zin dat het niet lukt:
// 1. Bij de opening van de app vraagt Bloei de tijd op. Tot het antwoord er is (een fractie van een seconde) loopt de klok van het toestel.
// 2. Antwoordt de dienst niet of is er geen netwerk, dan blijft de klok van het toestel lopen (of het verschil van de vorige keer) en
//    probeert Bloei het opnieuw: na 3, 6, 12 en 24 seconden en daarna elke minuut.
// 3. Zolang de app open blijft, gelijkt Bloei de klok om de tien minuten opnieuw af (LIVE_MS), en telkens ze terugkomt naar de app.
// 4. Duurt een antwoord te lang (MAX_HEEN_TERUG_MS), dan telt het niet: de tijd zou er te ver naast kunnen zitten.
// De demo verbindt met geen enkele dienst (BESLISSING 364): daar loopt de klok van het toestel, op dezelfde plek en op dezelfde manier.
import { zend } from '../kern/bus.js';
import { DEMO } from '../kern/demo.js';
import { klokVerschil, leesUtc, tijdAdres } from '../logica/klok.js';

const LIVE_MS = 10 * 60 * 1000; // zolang de app in beeld blijft: om de tien minuten opnieuw afgelijken
const OPNIEUW_MS = [3, 6, 12, 24, 60].map((s) => s * 1000); // na een mislukte poging: snel opnieuw, daarna elke minuut
const MAX_HEEN_TERUG_MS = 4000; // een antwoord dat er langer over deed, telt niet
const TERUG_MS = 3000; // terugkomen geeft meer dan één seintje (zichtbaar, pageshow): samen één keer opvragen

let verschil = 0; // ms die bij de klok van het toestel komen
let gestart = false;
let gelijk = false; // true zodra de dienst één keer antwoordde
let timer = null;
let laatsteVraag = 0;
let beurt = 0;

// De tijd van nu in ms sinds 1970 (UTC), zo juist als Bloei ze kent.
export const nuMs = () => Date.now() + verschil;
// Of de klok al eens met de dienst afgelijkt is (voor de tests en de stijlpagina; het scherm toont het niet).
export const isAfgelijkt = () => gelijk;

// Eén vraag naar buiten, zonder iets over de gebruiker (geen cookie, geen herkomst, niets uit een tussenopslag).
async function haalUtc() {
  const vraag = { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', headers: { accept: 'application/json' } }; // de service worker bewaart /api/ nooit (sw.js leest alleen uit zijn cache)
  if (typeof AbortSignal?.timeout === 'function') vraag.signal = AbortSignal.timeout(8000);
  const verstuurd = Date.now();
  const antwoord = await fetch(tijdAdres(), vraag);
  const ontvangen = Date.now();
  if (!antwoord.ok || ontvangen - verstuurd > MAX_HEEN_TERUG_MS) return null;
  const utc = leesUtc(await antwoord.json());
  return utc == null ? null : klokVerschil(utc, verstuurd, ontvangen);
}

async function gelijkAf(poging = 0) {
  clearTimeout(timer);
  const mijn = ++beurt;
  laatsteVraag = Date.now();
  let nieuw = null;
  try {
    nieuw = await haalUtc();
  } catch {
    nieuw = null;
  }
  if (mijn !== beurt) return; // er liep intussen een nieuwere vraag
  if (nieuw == null) {
    timer = setTimeout(() => gelijkAf(poging + 1), OPNIEUW_MS[Math.min(poging, OPNIEUW_MS.length - 1)]);
    return;
  }
  verschil = nieuw;
  gelijk = true;
  zend('klok:afgelijkt', { verschil });
  timer = setTimeout(() => gelijkAf(0), LIVE_MS);
}

// Start de klok: één keer per opening (main.js en Vandaag roepen dit aan; de tweede keer doet niets).
export function startKlok() {
  if (gestart) return;
  gestart = true;
  if (DEMO || typeof fetch !== 'function') return;
  gelijkAf(0);
  const terug = () => {
    if (document.visibilityState !== 'visible' || Date.now() - laatsteVraag < TERUG_MS) return;
    gelijkAf(0);
  };
  document.addEventListener('visibilitychange', terug);
  window.addEventListener('pageshow', terug);
}
