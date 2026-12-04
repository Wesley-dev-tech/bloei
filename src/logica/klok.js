// De klok op Vandaag (data/klok.js, ui/klok.js): het rekenwerk, zonder netwerk en zonder scherm.
//
// Bloei vraagt de tijd in UTC op bij een tijddienst (TimeAPI.io) en zet ze om naar de tijdzone van het toestel. Die tijdzone kent het
// toestel zelf (Europe/Brussels, Europe/Madrid, America/New_York, ...): de omzetting doet de browser (Intl), met zomer- en wintertijd erbij.
// Reist ze naar een andere tijdzone en past het toestel zich aan, dan loopt de klok bij de volgende seconde mee.
//
// De dienst geeft één moment. Bloei onthoudt alleen hoeveel de klok van het toestel daarvan afwijkt (het verschil) en telt daarna zelf
// verder met de klok van het toestel: zo verspringt de seconde elke seconde zonder elke seconde iets op te vragen.

export const TIJD_ORIGIN = 'https://timeapi.io';

// Het adres voor de tijd van nu in UTC.
export const tijdAdres = () => `${TIJD_ORIGIN}/api/time/current/zone?timeZone=UTC`;

// leesUtc(antwoord) -> ms sinds 1 januari 1970 (UTC), of null als het antwoord niet klopt.
// De dienst geeft de delen apart (year, month, day, hour, minute, seconds, milliSeconds). Bloei rekent met die delen en niet met de tekst
// dateTime: die heeft zeven cijfers na de seconde en geen Z, en niet elke browser leest dat hetzelfde.
export function leesUtc(antwoord) {
  const { year, month, day, hour, minute, seconds, milliSeconds } = antwoord ?? {};
  if (![year, month, day, hour, minute, seconds].every(Number.isInteger)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || seconds > 59) return null;
  const ms = Date.UTC(year, month - 1, day, hour, minute, seconds, Number.isFinite(milliSeconds) ? Math.trunc(milliSeconds) : 0);
  return Number.isFinite(ms) ? ms : null;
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
