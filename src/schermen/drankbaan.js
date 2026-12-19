// De drankbaan: alle dranktegels van Bloei in bladzijden van zes, naast elkaar. Je veegt opzij om de volgende
// bladzijde te zien; de kaart zelf wordt daardoor nooit hoger. Eerst de zes vaste dranken, dan de zes andere, dan je eigen dranken
// met als laatste tegel "Drank toevoegen", die het blad opent waarin je een eigen drank toevoegt. Gedeeld door Vandaag, Drinken en het
// voorbeeld in Algemeen, Drinken.
import { h } from '../ui/dom.js';
import { knop, icoonknop, icoontegel, blad, bevestig, tekstveld, stapper, strook, tril } from '../ui/componenten.js';
import { DRANKICOON } from '../ui/beeld.js';
import { drankErbij } from './hulp.js';
import { t } from '../teksten.js';
import { opmaakMl } from '../kern/getal.js';
import { leesInstelling, zetInstelling } from '../data/instellingen.js';
import { DRANKSOORTEN } from '../data/dranken.js';

export const PER_BLADZIJDE = 6;
const EIGEN_NAAM_MAX = 20;
const EIGEN_START = 200;
const EIGEN_MIN = 50;
const EIGEN_MAX = 1000;
const EIGEN_STAP = 50;

// Op welke bladzijde een baan stond, per scherm: een scherm dat hertekent na een tik blijft op dezelfde bladzijde staan.
const bladzijde = new Map();
const zetBladzijdeOveral = (i) => { for (const sleutel of ['vandaag', 'drinken', 'instellingen', 'dagboek']) bladzijde.set(sleutel, i); };

// De tegel van een eigen drank: een fles met een glas (eigen tekening), een beeld dat bij elke drank past en nergens anders in Bloei voorkomt.
export function lettertegel(naam, groot = false) {
  return icoontegel(DRANKICOON.eigen, 'drank', { groot });
}

// drankbaan({ sleutel, glas, groottes, eigen, datum, groot, uit, voorbeeld }) → { el, stippen }
// sleutel: 'vandaag' | 'drinken' | 'instellingen'. datum(): de dag waarop een tik komt. groot: grote tegels (Vandaag).
// voorbeeld: tegels die je niet kan aantikken en zonder de tegel "Eigen drank" (Algemeen, Drinken).
// vorm 'dag': de smalle tegels van het Dagboek (icoon en naam, zonder grootte), zes naast elkaar per bladzijde.
export function drankbaan({ sleutel, glas, groottes, eigen = [], datum, groot = false, uit = false, voorbeeld = false, vorm = 'tegel' } = {}) {
  const dag = vorm === 'dag';
  const K = dag ? 'dagdrank' : 'drankknop';
  const dingen = [
    ...DRANKSOORTEN.map((soort) => ({ soort, naam: t(soort === 'water' ? 'drank.waterTegel' : 'drank.' + soort), ml: soort === 'water' ? glas : groottes[soort], tegel: () => icoontegel(DRANKICOON[soort], 'drank', { groot }), tik: () => drankErbij(datum(), soort) })),
    ...eigen.map((e) => ({ soort: 'eigen', eigenId: e.id, naam: e.naam, ml: e.ml, tegel: () => lettertegel(e.naam, groot), tik: () => drankErbij(datum(), 'eigen', { ml: e.ml, naam: e.naam }) })),
  ];
  const tegels = dingen.map((d) => {
    const inhoud = [d.tegel(), h('span', { class: K + '__naam' }, d.naam), dag ? null : h('span', { class: 'drankknop__ml cijfer' }, opmaakMl(d.ml))];
    if (voorbeeld) return h('div', { class: 'drankknop drankknop--voorbeeld', dataset: { soort: d.soort, ...(d.eigenId ? { eigen: d.eigenId } : {}) } }, ...inhoud);
    return h('button', { type: 'button', class: K + ' licht-op-icoon', disabled: uit, dataset: { soort: d.soort }, 'aria-label': `${d.naam}, ${opmaakMl(d.ml)}`, onclick: () => { tril(); d.tik(); } }, ...inhoud);
  });
  if (!voorbeeld) {
    tegels.push(
      h(
        'button',
        { type: 'button', class: K + ' drankknop--nieuw licht-op-icoon', disabled: uit, dataset: { soort: 'nieuw' }, 'aria-label': t('drinken.eigenKnop'), onclick: () => { tril(); openEigenDrank(); } },
        icoontegel('plus', 'drank', { groot }),
        // "Drank toevoegen" loopt op een tegel over twee regels, op de plaats van de naam en de grootte bij de andere tegels (in het Dagboek op één regel).
        h('span', { class: K + '__naam drankknop__naam--nieuw' }, t('drinken.eigenKnop')),
      ),
    );
  }
  const bladzijden = [];
  for (let i = 0; i < tegels.length; i += PER_BLADZIJDE) bladzijden.push(h('div', { class: dag ? 'dagdranken' : 'drankrij', role: 'group', 'aria-label': t('drinken.bladzijde', { nr: bladzijden.length + 1, van: Math.ceil(tegels.length / PER_BLADZIJDE) }) }, ...tegels.slice(i, i + PER_BLADZIJDE)));
  const el = h('div', { class: ['drankbaan', dag && 'drankbaan--dag'], dataset: { bladzijden: String(bladzijden.length) } }, ...bladzijden);
  // In het voorbeeld zijn de tegels geen knoppen: de baan krijgt dan zelf de focus, zodat ze ook met een toetsenbord opzij schuift (BESLISSING 756).
  if (voorbeeld) {
    el.tabIndex = 0;
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', t('drinken.baanVoorbeeld'));
  }

  // Waar je bent toont een teller met een pijltje aan elke kant, bijvoorbeeld < 2 / 3 > (BESLISSING van de eigenaar, 29 november 2026: altijd de teller,
  // geen stippen, en het moet duidelijk zijn dat je door de dranken kan bladeren). De pijltjes bladeren één bladzijde; aan het begin en het einde is er één
  // uitgeschakeld. Vegen over de tegels blijft werken. Met één bladzijde staat er niets.
  let huidig = 0;
  const meer = bladzijden.length > 1;
  const teller = meer ? h('span', { class: 'drankstippen__teller cijfer', role: 'status' }) : null;
  const vorige = meer ? icoonknop('chevron-left', { label: t('drinken.vorigeDranken'), opKlik: () => ga(huidig - 1, true), klasse: 'drankteller__pijl' }) : null;
  const volgende = meer ? icoonknop('chevron-right', { label: t('drinken.volgendeDranken'), opKlik: () => ga(huidig + 1, true), klasse: 'drankteller__pijl' }) : null;
  const stippen = h('div', { class: 'drankstippen', role: 'group', 'aria-label': t('drinken.bladzijden') }, vorige, teller, volgende);
  const toon = (i) => {
    huidig = i;
    if (!meer) return;
    teller.textContent = `${i + 1} / ${bladzijden.length}`;
    teller.setAttribute('aria-label', t('drinken.bladzijde', { nr: i + 1, van: bladzijden.length }));
    vorige.disabled = i <= 0;
    volgende.disabled = i >= bladzijden.length - 1;
  };
  const ga = (i, zacht) => {
    const doel = Math.max(0, Math.min(bladzijden.length - 1, i));
    bladzijde.set(sleutel, doel);
    toon(doel);
    el.scrollTo({ left: doel * el.clientWidth, behavior: zacht ? 'smooth' : 'instant' });
  };
  el.addEventListener('scroll', () => {
    if (!el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    bladzijde.set(sleutel, i);
    toon(i);
  }, { passive: true });
  const start = Math.min(bladzijde.get(sleutel) ?? 0, bladzijden.length - 1);
  toon(start);
  // Zodra de baan in beeld staat: terug naar de bladzijde waar ze stond (zonder beweging).
  const zetStart = () => { if (el.isConnected && el.clientWidth) el.scrollTo({ left: start * el.clientWidth, behavior: 'instant' }); };
  requestAnimationFrame(() => { zetStart(); requestAnimationFrame(zetStart); });
  el.gaNaar = ga;
  return { el, stippen };
}

// Het vak voor de grootte: min, het getal met ml erachter, plus; je kan ook typen. Zelfde opbouw en maten als het gewicht in Weging noteren.
function mlInvoer({ waarde, opWijzig }) {
  const veld = tekstveld({ waarde: String(waarde), label: t('drinken.eigenGrootte'), inputmode: 'numeric' });
  veld.className = 'gewicht__typveld cijfer';
  veld.maxLength = 4;
  const spiegel = h('span', { class: 'gewicht__typspiegel', 'aria-hidden': 'true' });
  const pas = () => {
    spiegel.textContent = veld.value || '0';
    const b = spiegel.getBoundingClientRect().width;
    if (b > 0) veld.style.width = Math.ceil(b) + 2 + 'px';
  };
  // Zelfde regel als bij de vaste dranken: min en plus gaan naar het volgende veelvoud van 50. De startgrootte en wat je zelf
  // typte (bv. 330) blijven een halte, zodat je er met de knoppen naar terug kan.
  const haltes = [waarde];
  const stap = stapper({ waarde, stap: EIGEN_STAP, min: EIGEN_MIN, max: EIGEN_MAX, raster: true, stops: haltes, opmaak: opmaakMl, label: t('drinken.eigenGrootte'), opWijzig: (n) => { veld.value = String(n); pas(); opWijzig(n); } });
  stap.classList.add('gewicht__stapper');
  const uitvoer = stap.querySelector('.stapper__waarde');
  uitvoer.className = 'stapper__lees';
  uitvoer.before(h('label', { class: 'gewicht__typvak' }, veld, h('span', { class: 'gewicht__typeenheid', 'aria-hidden': 'true' }, 'ml'), spiegel));
  requestAnimationFrame(pas);
  document.fonts?.ready.then(pas);
  veld.addEventListener('input', () => {
    pas();
    const n = Math.round(Number(veld.value.replace(',', '.')));
    const geldig = Number.isFinite(n) && n >= EIGEN_MIN && n <= EIGEN_MAX;
    if (geldig) { haltes[1] = n; stap.zetWaarde(n); }
    opWijzig(geldig ? n : null);
  });
  return stap;
}

// De knop "Drank toevoegen" naast de titel van een drankkaart: de zachte knop van Bloei in het klein, met het plusje en het woord, op elk scherm en
// elke breedte dezelfde. Hij opent hetzelfde blad als de laatste tegel, zonder dat je eerst moet vegen.
export function eigenDrankKnop({ uit = false } = {}) {
  const el = knop(t('drinken.eigenKnop'), { soort: 'secundair', icoon: 'plus', uitgeschakeld: uit, opKlik: () => openEigenDrank() });
  el.classList.add('knop--klein', 'eigendrankknop');
  el.setAttribute('aria-haspopup', 'dialog');
  return el;
}

// Het blad "Eigen drank": een naam en de grootte van één tik. Toevoegen zet de drank als tegel bij je dranken (ze wordt nog niet
// genoteerd: dat doe je met een tik op haar tegel). Met bewerk (een eigen drank uit de lijst) pas je haar naam en grootte aan of haal je
// ze weg bij je tegels: Klaar, Annuleren en Verwijderen, zoals het blad Streefgewicht. Opbouw, maten en knoppen zoals het blad Weging
// noteren (schermen/gewicht.js); het kruisje en de kop van het blad zijn het gedeelde onderdeel blad() met zijn Liquid Glass (stijl/glas.css).
// lijst: de eigen dranken zoals het scherm ze nu kent (Algemeen, Drinken bewaart met een korte vertraging); opKlaar(lijst) na elke wijziging.
export function openEigenDrank({ kijkstand = false, bewerk = null, lijst = null, opKlaar = null } = {}) {
  const stand = { naam: bewerk?.naam ?? '', ml: bewerk?.ml ?? EIGEN_START };
  const zetKnop = () => { klaarKnop.disabled = !stand.naam.trim() || stand.ml == null; };
  const naam = tekstveld({ waarde: stand.naam, plaats: t('drinken.eigenPlaats'), label: t('drinken.eigenNaam'), opWijzig: (v) => { stand.naam = v; zetKnop(); } });
  naam.classList.add('eigendrank__naam');
  naam.maxLength = EIGEN_NAAM_MAX;
  const grootte = mlInvoer({ waarde: stand.ml, opWijzig: (n) => { stand.ml = n; zetKnop(); } });
  let b = null;
  const huidig = async () => (lijst ?? (await leesInstelling('drinken.eigen'))).map((e) => ({ ...e }));
  const schrijf = async (nieuw) => { await zetInstelling('drinken.eigen', nieuw); opKlaar?.(nieuw); };
  const bewaar = async () => {
    const schoon = stand.naam.trim().slice(0, EIGEN_NAAM_MAX);
    const nu = await huidig();
    let plek = bewerk ? nu.findIndex((e) => e.id === bewerk.id) : nu.findIndex((e) => e.naam.toLowerCase() === schoon.toLowerCase());
    if (plek < 0) {
      nu.push({ id: Date.now().toString(36), naam: schoon, ml: stand.ml });
      plek = nu.length - 1;
    } else nu[plek] = { ...nu[plek], naam: bewerk ? schoon : nu[plek].naam, ml: stand.ml };
    zetBladzijdeOveral(Math.floor((DRANKSOORTEN.length + plek) / PER_BLADZIJDE));
    b.sluit();
    await schrijf(nu);
    strook(t(bewerk ? 'drinken.eigenAangepast' : 'drinken.eigenBewaard', { naam: schoon }));
  };
  const klaarKnop = knop(t(bewerk ? 'gewicht.klaar' : 'drinken.eigenToevoegen'), { soort: 'primair', uitgeschakeld: !bewerk, opKlik: () => { tril(); bewaar(); } });
  klaarKnop.prepend(h('span', { class: 'maaltijd__vink', 'aria-hidden': 'true' }));
  klaarKnop.classList.add('maaltijd__bewaar');
  const annuleerKnop = knop(t('gewicht.annuleren'), { soort: 'secundair', opKlik: () => b.sluit() });
  // Verwijderen (alleen bij aanpassen): eerst een vraag, daarna een melding met Ongedaan maken. Wat al genoteerd is, blijft in het dagboek staan.
  const verwijderHouder = bewerk
    ? h('div', { class: 'maaltijd__verwijder' }, knop(t('gewicht.verwijderen'), {
        soort: 'secundair',
        opKlik: async () => {
          const ja = await bevestig({ titel: bewerk.naam, tekst: t('drinken.eigenWisVraag'), ja: t('drinken.eigenWisJa'), nee: t('drinken.eigenWisNee') });
          if (!ja) return;
          const voor = await huidig();
          b.sluit();
          await schrijf(voor.filter((e) => e.id !== bewerk.id));
          strook(t('drinken.eigenWeg', { naam: bewerk.naam }), { duur: 6000, actie: { label: t('algemeen.ongedaan'), opKlik: () => schrijf(voor) } });
        },
      }))
    : null;
  b = blad({
    titel: t(bewerk ? 'drinken.eigenTitelBewerk' : 'drinken.eigenTitel'),
    familie: 'drank',
    inhoud: h(
      'div',
      { class: 'stapel eigendrank' },
      h('div', { class: 'gewicht__invoer gewicht__invoer--typ' }, h('p', { class: 'label gewicht__typlabel', 'aria-hidden': 'true' }, t('drinken.eigenNaamKop')), naam),
      h('div', { class: 'gewicht__invoer gewicht__invoer--typ' }, h('p', { class: 'label gewicht__typlabel', 'aria-hidden': 'true' }, t('drinken.eigenGrootteKop')), grootte),
      h('p', { class: 't-klein t-gedempt eigendrank__regel' }, t(bewerk ? 'drinken.eigenHintBewerk' : 'drinken.eigenHint')),
      h('div', { class: 'maaltijd__acties eigendrank__knoppen' }, klaarKnop, annuleerKnop, verwijderHouder),
    ),
  });
  b.classList.add('eigendrankblad');
  b.open({ modaal: !kijkstand });
  if (!kijkstand && !bewerk) naam.focus();
  return b;
}
