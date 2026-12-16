// De macro's (0.9.6, voorstel van Tessa): de inschatting van koolhydraten, eiwitten en vetten (in gram) en energie (in kcal) bij de maaltijden, per maaltijd,
// per dag, per week en per maand. De inschatting staat altijd aan: elke maaltijd met tekst krijgt er een.
// Daarvoor gaan per maaltijd alleen een betekenisloos nummer, de soort en de tekst naar de Worker van Bloei op Cloudflare (POST /macros,
// worker/src/macros.js, drie AI-modellen op Workers AI), dezelfde dienst als de herinneringen (VITE_PUSH_URL):
// geen datum, naam of uur. De inschatting wordt bij de maaltijd zelf bewaard, samen met de tekst waarvoor ze gold: zolang de tekst niet
// verandert, wordt er niets opnieuw gevraagd. Verandert de tekst, dan vervalt de bewaarde inschatting vanzelf.
// De demo vraagt nooit iets aan een dienst: ze rekent een vaste inschatting uit de tekst zelf (logica/macros.js, demoMacros).
// Er gaat hier geen 'data:gewijzigd' uit: de inschatting is geen wijziging van de gebruiker en mag het scherm niet opnieuw laten tekenen.
import { db } from './db.js';
import { DEMO } from '../kern/demo.js';
import { MAX_PER_VRAAG, demoMacros, macroWaarden, somMacros, vraagVoor } from '../logica/macros.js';
import { PUSH_URL } from '../meldingen/config.js';

// Het adres van de berekening: de Worker van Bloei (zonder VITE_PUSH_URL, en in de demo, is er geen en toont de app geen getallen).
let adres = PUSH_URL ? `${PUSH_URL}/macros` : '';
// Alleen voor de tests: een ander adres.
export function zetMacrosAdres(nieuw) {
  adres = nieuw;
}

const tekstVan = (m) => (typeof m?.tekst === 'string' ? m.tekst.trim() : '');

// De manier van berekenen (eigenaar, 16 december 2026): 4 = drie AI-modellen die elkaar controleren (worker/src/macros.js), met de energie erbij. Een inschatting van
// een oudere manier geldt niet meer en wordt één keer opnieuw gevraagd.
export const METHODE = 4;
const sleutelVan = (m) => `${m.datum}|${m.soort}`;

// Een bewaarde inschatting die nog geldt voor de tekst van nu (en de huidige manier van berekenen), of null.
export function bewaardeMacros(m) {
  const tekst = tekstVan(m);
  if (!tekst || !m.macros || m.macros.tekst !== tekst || m.macros.methode !== METHODE) return null;
  return macroWaarden(m.macros);
}

// Vragen die al onderweg zijn, per inhoud: wie hetzelfde vraagt terwijl het antwoord nog komt, wacht op hetzelfde antwoord.
const onderweg = new Map();

async function vraagAan(vraag) {
  if (!adres) return null;
  const sleutel = JSON.stringify(vraag);
  if (onderweg.has(sleutel)) return onderweg.get(sleutel);
  const belofte = (async () => {
    try {
      const antwoord = await fetch(adres, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ maaltijden: vraag }),
        signal: AbortSignal.timeout(30000),
      });
      if (!antwoord.ok) return null;
      const data = await antwoord.json();
      return data?.maaltijden && typeof data.maaltijden === 'object' ? data.maaltijden : null;
    } catch {
      return null;
    } finally {
      setTimeout(() => onderweg.delete(sleutel), 0);
    }
  })();
  onderweg.set(sleutel, belofte);
  return belofte;
}

// Bewaart een inschatting bij de maaltijd, alleen als de tekst intussen niet veranderde (lezen en schrijven in één transactie).
// gewijzigdOp en tekstOp blijven ongemoeid: dit is geen wijziging van de gebruiker.
// Naast de getallen: zeker (false bij een vage maaltijd, zonder hoeveelheid, of als de modellen het niet eens waren).
async function bewaar(datum, soort, tekst, waarden, extra) {
  await db.transaction('rw', db.maaltijden, async () => {
    const huidig = await db.maaltijden.get([datum, soort]);
    if (!huidig || tekstVan(huidig) !== tekst) return;
    await db.maaltijden.put({ ...huidig, macros: { tekst, methode: METHODE, ...macroWaarden(waarden), ...extra } });
  });
}

// Wat er naast de getallen bewaard is: { zeker }.
export function macroExtra(m) {
  return bewaardeMacros(m) ? { zeker: m.macros.zeker !== false } : null;
}

// Zorgt voor een inschatting bij elke maaltijd met tekst in de lijst (records met datum en soort). Wat ontbreekt, wordt gevraagd in stukken
// van hoogstens MAX_PER_VRAAG, na elkaar. Geeft een Map 'datum|soort' -> { koolhydraten, eiwitten, vetten } van alles wat bekend is.
// Lukt een vraag niet, dan ontbreken die maaltijden gewoon (een volgende keer wordt het opnieuw geprobeerd).
export async function schatMaaltijden(records) {
  const metTekst = (records ?? []).filter((m) => m && tekstVan(m) !== '');
  const bekend = new Map();
  const extras = new Map();
  const ontbreekt = [];
  for (const m of metTekst) {
    const bewaard = bewaardeMacros(m);
    if (bewaard) {
      bekend.set(sleutelVan(m), bewaard);
      extras.set(sleutelVan(m), macroExtra(m));
    } else ontbreekt.push(m);
  }
  for (let i = 0; i < ontbreekt.length; i += MAX_PER_VRAAG) {
    const stuk = ontbreekt.slice(i, i + MAX_PER_VRAAG);
    let antwoord;
    if (DEMO) antwoord = Object.fromEntries(stuk.map((m, n) => ['m' + n, { ...demoMacros(m.soort, tekstVan(m)), zeker: true }]));
    else antwoord = await vraagAan(vraagVoor(stuk));
    if (!antwoord) continue;
    for (const [n, m] of stuk.entries()) {
      const waarden = antwoord['m' + n];
      if (!waarden) continue;
      const net = macroWaarden(waarden);
      const extra = { zeker: waarden.zeker !== false };
      bekend.set(sleutelVan(m), net);
      extras.set(sleutelVan(m), extra);
      await bewaar(m.datum, m.soort, tekstVan(m), net, extra).catch(() => {});
    }
  }
  bekend.extras = extras;
  return bekend;
}

// Over een reeks maaltijden: is er een die onzeker is (vaag, zonder hoeveelheid, of de modellen waren het niet eens).
export function samenvatExtra(extras) {
  return { vaag: extras.filter(Boolean).some((x) => x.zeker === false) };
}

// De macro's van een dag. maaltijden: zoals leesMaaltijden ze geeft ({ soort: record of null }).
// Geeft { per, som }: per de inschatting per soort, som de optelling (null als er niets te tellen valt of een maaltijd nog geen inschatting heeft).
// Een maaltijd met alleen een foto (oude gegevens) telt niet mee.
export async function schatDag(datum, maaltijden) {
  const records = Object.values(maaltijden ?? {}).filter(Boolean).map((m) => ({ ...m, datum }));
  const bekend = await schatMaaltijden(records);
  const per = {};
  let volledig = true;
  for (const m of records) {
    if (tekstVan(m) === '') continue;
    if (bekend.has(sleutelVan(m))) per[m.soort] = bekend.get(sleutelVan(m));
    else volledig = false;
  }
  // De som van de dag alleen als elke maaltijd een inschatting heeft: een halve som zou te laag lijken.
  return { per, som: volledig ? somMacros(Object.values(per)) : null, extra: samenvatExtra([...bekend.extras.values()]) };
}

// De macro's van een periode (van en tot inbegrepen): een Map datum -> { per, teksten, som, volledig } voor elke dag met minstens één maaltijd met
// tekst. teksten: de tekst per soort, voor "Het meest" in het blad (welke maaltijd die dag het meest bijdroeg).
export async function schatPeriode(van, tot) {
  const records = await db.maaltijden.where('datum').between(van, tot, true, true).toArray();
  const bekend = await schatMaaltijden(records);
  const dagen = new Map();
  for (const m of records) {
    if (tekstVan(m) === '') continue;
    if (!dagen.has(m.datum)) dagen.set(m.datum, { per: {}, teksten: {}, som: null, volledig: true });
    dagen.get(m.datum).teksten[m.soort] = tekstVan(m);
    const waarden = bekend.get(sleutelVan(m));
    if (waarden) dagen.get(m.datum).per[m.soort] = waarden;
    else dagen.get(m.datum).volledig = false;
  }
  for (const dag of dagen.values()) dag.som = dag.volledig ? somMacros(Object.values(dag.per)) : null;
  dagen.extra = samenvatExtra([...bekend.extras.values()]);
  return dagen;
}

// Alleen lezen, zonder iets te vragen: welke dagen van een periode maaltijden met tekst hebben, en wat er al bekend is.
// Voor de eerste tekening van de week en de maand, voor de vraag naar de dienst klaar is.
export async function leesPeriode(van, tot) {
  const records = await db.maaltijden.where('datum').between(van, tot, true, true).toArray();
  const dagen = new Map();
  for (const m of records) {
    if (tekstVan(m) === '') continue;
    if (!dagen.has(m.datum)) dagen.set(m.datum, { per: {}, teksten: {}, som: null, volledig: true });
    const dag = dagen.get(m.datum);
    dag.teksten[m.soort] = tekstVan(m);
    const bewaard = bewaardeMacros(m);
    if (bewaard) dag.per[m.soort] = bewaard;
    else dag.volledig = false;
  }
  for (const dag of dagen.values()) dag.som = dag.volledig ? somMacros(Object.values(dag.per)) : null;
  dagen.extra = samenvatExtra(records.map(macroExtra));
  return dagen;
}
