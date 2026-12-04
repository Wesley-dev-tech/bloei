// De klok op Vandaag (data/klok.js, ui/klok.js): het rekenwerk, zonder netwerk en zonder scherm.
//
// Bloei vraagt de tijd in UTC op bij haar eigen functie op Vercel (api/tijd.js, /api/tijd) en zet ze om naar de tijdzone van het toestel. Die tijdzone kent het
// toestel zelf (Europe/Brussels, Europe/Madrid, America/New_York, ...): de omzetting doet de browser (Intl), met zomer- en wintertijd erbij.
// Reist ze naar een andere tijdzone en past het toestel zich aan, dan loopt de klok bij de volgende seconde mee.
//
// De dienst geeft één moment. Bloei onthoudt alleen hoeveel de klok van het toestel daarvan afwijkt (het verschil) en telt daarna zelf
// verder met de klok van het toestel: zo verspringt de seconde elke seconde zonder elke seconde iets op te vragen.

// Het adres voor de tijd van nu in UTC: op hetzelfde adres als de app (geen andere dienst, 0.9.3).
export const tijdAdres = () => '/api/tijd';

// leesUtc(antwoord) -> ms sinds 1 januari 1970 (UTC), of null als het antwoord niet klopt. api/tijd.js geeft { utc }.
const OUDSTE = Date.UTC(2026, 0, 1); // een tijd van voor Bloei bestond, kan niet kloppen
export function leesUtc(antwoord) {
  const utc = antwoord?.utc;
  return Number.isFinite(utc) && utc >= OUDSTE ? Math.trunc(utc) : null;
}

// klokVerschil(utc, verstuurd, ontvangen) -> ms die bij de klok van het toestel opgeteld moeten worden.
// De dienst gaf utc ergens tussen het versturen en het ontvangen van de vraag: Bloei neemt het midden.
export const klokVerschil = (utc, verstuurd, ontvangen) => Math.round(utc + (ontvangen - verstuurd) / 2 - ontvangen);

// De tijdzone van het toestel, of Brussel als het toestel er geen geeft.
export const STANDAARD_TIJDZONE = 'Europe/Brussels';
export function tijdzoneVanToestel() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || STANDAARD_TIJDZONE;
  } catch {
    return STANDAARD_TIJDZONE;
  }
}

// klokTekst(ms, tijdzone) -> '20:31:45': uren, minuten en seconden, altijd twee cijfers, 24 uur.
const opmakers = new Map();
function opmaker(tijdzone) {
  let f = opmakers.get(tijdzone);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat('nl-BE', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: tijdzone });
    } catch {
      f = tijdzone === STANDAARD_TIJDZONE ? null : opmaker(STANDAARD_TIJDZONE); // een tijdzone die de browser niet kent: Brussel
    }
    opmakers.set(tijdzone, f);
  }
  return f;
}
export function klokTekst(ms, tijdzone = tijdzoneVanToestel()) {
  const f = opmaker(tijdzone);
  if (!f) return '--:--:--';
  const deel = Object.fromEntries(f.formatToParts(ms).map((p) => [p.type, p.value]));
  return `${deel.hour}:${deel.minute}:${deel.second}`;
}

// Hoe lang tot de volgende hele seconde, zodat de klok op de seconde verspringt (en nooit een seconde overslaat).
export const totVolgendeSeconde = (ms) => 1000 - (((ms % 1000) + 1000) % 1000) + 5;
