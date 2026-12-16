// De macro's als tabel (0.9.6, voorstel van Tessa), gedeeld door de dag, de week en de maand van het Dagboek.
// Kolommen: een label, dan Koolhydraten, Eiwitten en Vetten in gram en de Energie in kcal (eigenaar, 16 december 2026), rechts uitgelijnd onder hun kop. Onderaan een of meer totaalrijen
// (Hele dag, Hele week, Gemiddeld per dag) op een zacht vlak, met grotere cijfers. Op een smalle kaart (container queries in componenten.css)
// wordt alles kleiner; waar het nodig is, staat het label op een eigen regel boven zijn getallen, zodat niets afgekapt wordt.
// Een getal dat nog niet bekend is, is een streepje; tijdens het rekenen ademt het zacht (laden).
// Geen doelen, geen kleuren per macro, geen oordeel: alleen een inschatting.
import { h } from './dom.js';
import { blad, kaart, kaartkop, knop } from './componenten.js';
import { begripIcoon, begripOpties } from './iconenkaart.js';
import { scrolAanwijzing } from '../schermen/hulp.js';
import { MAALTIJDSOORTEN } from '../data/maaltijden.js';
import { bewaardeMacros, leesPeriode, macroExtra, samenvatExtra, schatDag, schatPeriode } from '../data/macros.js';
import { t } from '../teksten.js';
import { MACROS, MOMENTEN, WAARDEN, dagdeelVanMaaltijd, deelMacros, somMacros, verdelingEnergie, verdelingMacros } from '../logica/macros.js';
import { opmaakDatum, weekdag } from '../kern/datum.js';

const KOLOM = ['k', 'e', 'v', 'kcal']; // de vaste kolom van elke waarde (componenten.css: macrotabel__getal--k, --e, --v, --kcal)

// De eenheid staat één keer in de kop (g, kcal), de cellen tonen alleen het getal (eigenaar, 16 december 2026: met de energie erbij
// moeten vier kolommen op een gsm passen zonder dat de letters te klein worden). Voor de schermlezer leest elke rij een volledige zin.
const getal = (n) => String(Math.max(0, Math.round(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
function cellen(waarden, laden) {
  return WAARDEN.map((m, i) =>
    h('span', { class: ['macrotabel__getal cijfer', 'macrotabel__getal--' + KOLOM[i], !waarden && 'is-leeg', !waarden && laden && 'is-laden'], role: 'cell' }, waarden ? getal(waarden[m]) : t('macros.leeg')),
  );
}

// ---- Labels die netjes onder elkaar staan (eigenaar, 16 december 2026): de dagnaam in een vaste breedte, de cijfers met even brede
// tekens en de dagnummers rechts uitgelijnd in een vak van twee cijfers. Zo staan "ma 14/12" en "wo 16/12", of "1 - 6 dec" en "14 - 20 dec",
// recht onder elkaar.
const DAGEN = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];
const nr = (n) => h('span', { class: 'macrolabel__nr' }, String(n));
const maandKort = (datum) => opmaakDatum(datum, 'kort').split(' ').slice(2).join(' '); // "dec"
// vorm 'week': "ma 14/12" (zoals in het weekschema); vorm 'maand': "ma 14 dec"
export function dagLabelTekst(datum, vorm = 'week') {
  const dag = DAGEN[weekdag(datum) - 1];
  return vorm === 'week' ? `${dag} ${datum.slice(8, 10)}/${datum.slice(5, 7)}` : `${dag} ${Number(datum.slice(8, 10))} ${maandKort(datum)}`;
}
export function dagLabelEl(datum, vorm = 'week') {
  const dag = h('span', { class: 'macrolabel__dag' }, DAGEN[weekdag(datum) - 1]);
  if (vorm === 'week') return h('span', { class: 'macrolabel cijfer' }, dag, h('span', { class: 'macrolabel__datum' }, `${datum.slice(8, 10)}/${datum.slice(5, 7)}`));
  return h('span', { class: 'macrolabel cijfer' }, dag, nr(Number(datum.slice(8, 10))), h('span', { class: 'macrolabel__maand' }, maandKort(datum)));
}
// Een week binnen de maand: "1 - 6 dec"
export function weekLabelTekst(van, tot) {
  return t('macros.weekRij', { van: String(Number(van.slice(8, 10))), tot: `${Number(tot.slice(8, 10))} ${maandKort(tot)}` });
}
export function weekLabelEl(van, tot) {
  return h('span', { class: 'macrolabel macrolabel--week cijfer' }, nr(Number(van.slice(8, 10))), h('span', { class: 'macrolabel__streep' }, '-'), nr(Number(tot.slice(8, 10))), h('span', { class: 'macrolabel__maand' }, maandKort(tot)));
}

// Eén rij: label (tekst, voor de schermlezer) en eventueel labelEl (wat er staat, bv. een uitgelijnde datum).
// onder: een kleine regel onder de rij over de volle breedte (bv. welke maaltijden in een dagdeel vallen), zodat de eerste kolom niet breder wordt.
function rijEl({ label, labelEl = null, onder = null, waarden, totaal = false, laden = false }) {
  // De schermlezer hoort per rij een volledige zin; wie kijkt, ziet de tabel.
  const zin = waarden ? t('macros.rijVoorlezen', { label, koolhydraten: waarden.koolhydraten, eiwitten: waarden.eiwitten, vetten: waarden.vetten, energie: waarden.energie ?? 0 }) : `${label}: ${t('macros.nogNiet')}`;
  return h(
    'div',
    { class: ['macrotabel__rij', totaal && 'macrotabel__rij--totaal'], role: 'row', 'aria-label': zin },
    h('span', { class: 'macrotabel__label', role: 'rowheader' }, labelEl ? labelEl.cloneNode(true) : label), // een kopie: hetzelfde label kan op twee plaatsen staan
    ...cellen(waarden, laden),
    onder ? h('span', { class: 'macrotabel__onder', 'aria-hidden': 'true' }, onder) : null,
  );
}

// Alles op één regel, met evenredige ruimte tussen de kolommen (eigenaar, 16 december 2026). Voor een groep tabellen (alle tabellen in
// één blad, of de ene tabel op een kaart):
//  1. elke kolom krijgt de breedte van haar breedste inhoud over alle tabellen van de groep heen, zodat de tabellen onder elkaar recht staan;
//  2. de ruimte die overblijft, gaat gelijk verdeeld tussen de kolommen (justify-content: space-between in componenten.css), met minstens
//     MIN_GAT en hoogstens MAX_GAT pixels tussen twee kolommen, zodat niets tegen elkaar plakt en niets te ver uit elkaar staat;
//  3. past dat niet, dan wordt alles samen kleiner (--schaal: letters, ruimtes en binnenmarge), nooit kleiner dan MIN_SCHAAL.
// Een ResizeObserver rekent opnieuw als de breedte verandert (draaien, venster groter of kleiner), en nog eens als de letters geladen zijn.
const MIN_SCHAAL = 0.62;
const MIN_GAT = 18;
// Op een brede kaart (desktop) niet meer dan zoveel ruimte tussen de getalkolommen (eigenaar, 16 december 2026): de getallen blijven een
// groep, gelijk verdeeld; wat er dan nog over is, gaat naar de eerste kolom (het label).
const MAX_GAT = 40;
export function pasInGroep(houder) {
  let gezien = false;
  const meet = () => {
    const tabellen = houder.matches('.macrotabel') ? [houder] : [...houder.querySelectorAll('.macrotabel')];
    if (!tabellen.length) return;
    const rasters = tabellen.map((el) => el.querySelector('.macrotabel__raster'));
    const zet = (schaal) => {
      for (const el of tabellen) el.style.setProperty('--schaal', String(schaal));
      for (const r of rasters) r.style.gridTemplateColumns = '';
    };
    const breedtes = () => {
      const w = [];
      for (const r of rasters) getComputedStyle(r).gridTemplateColumns.split(' ').map(parseFloat).forEach((x, i) => (w[i] = Math.max(w[i] ?? 0, Number.isFinite(x) ? x : 0)));
      return w;
    };
    const ruimte = Math.min(...tabellen.map((el) => el.clientWidth));
    if (!(ruimte > 0)) return;
    let schaal = 1;
    zet(schaal);
    let w = breedtes();
    for (let poging = 0; poging < 5; poging += 1) {
      const nodig = w.reduce((a, b) => a + b, 0) + (w.length - 1) * MIN_GAT * schaal;
      if (nodig <= ruimte + 0.5 || schaal <= MIN_SCHAAL) break;
      schaal = Math.max(MIN_SCHAAL, Math.floor(schaal * (ruimte / nodig) * 1000) / 1000 - (poging ? 0.01 : 0));
      zet(schaal);
      w = breedtes();
    }
    const vrij = ruimte - w.reduce((a, b) => a + b, 0) - (w.length - 1) * MAX_GAT;
    if (vrij > 0) w[0] += vrij - 1;
    const kolommen = w.map((x) => `${Math.ceil(x * 10) / 10}px`).join(' ');
    for (const r of rasters) r.style.gridTemplateColumns = kolommen;
  };
  const waarnemer = new ResizeObserver(() => {
    if (!houder.isConnected) {
      if (gezien) waarnemer.disconnect();
      return;
    }
    gezien = true;
    meet();
  });
  waarnemer.observe(houder);
  document.fonts?.ready?.then(() => houder.isConnected && meet());
  return meet;
}

// macroTabel({ label, rijen: [{ label, labelEl?, waarden }], totalen: [{ label, waarden }], laden }): het element.
// waarden is { koolhydraten, eiwitten, vetten } of null (nog niet bekend).
export function macroTabel({ label = t('macros.titel'), rijen = [], totalen = [], laden = false, alleen = true } = {}) {
  const raster = h(
    'div',
    { class: 'macrotabel__raster', role: 'table', 'aria-label': label },
    h(
      'div',
      { class: 'macrotabel__rij macrotabel__rij--kop', role: 'row' },
      h('span', { class: 'macrotabel__label', role: 'columnheader', 'aria-hidden': 'true' }, ''),
      ...WAARDEN.map((m, i) =>
        h('span', { class: 'macrotabel__kolom macrotabel__getal--' + KOLOM[i], role: 'columnheader' }, h('span', {}, t('macros.' + m)), h('span', { class: 'macrotabel__eenheid' }, t(m === 'energie' ? 'macros.eenheidKcal' : 'macros.eenheidGram'))),
      ),
    ),
    ...rijen.map((r) => rijEl({ ...r, laden })),
    ...totalen.map((r) => rijEl({ ...r, totaal: true, laden })),
  );
  const el = h('div', { class: 'macrotabel' }, raster);
  // Alleen staand (een kaart) past de tabel zichzelf in; in een blad doet bladInhoud dat voor alle tabellen samen
  if (alleen) pasInGroep(el);
  return el;
}


// ======================================================================= het blad Macro's
// Alle cijfers staan in een blad (eigenaar, 16 december 2026): zo rekt geen enkele kaart uit, ook de Notitie niet. Een overzicht:
// { titel, feit, rijenKop, rijen: [{ label, waarden }], geheel: { label, waarden }, gemiddelden: [{ label, waarden }], som, momentKop,
// momenten: [{ label, waarden }] }. som is het totaal van de periode (voor de verdeling); momenten is Over de dag (dag) of Per maaltijdmoment. Een waarde die nog niet bekend is, is null: dan staat er een streepje.

function verdelingEl(v, laden, kop) {
  return h(
    'ul',
    { class: 'macroblad__verdeling', 'aria-label': kop },
    h('li', { class: 'macroblad__subkop t-klein t-gedempt', 'aria-hidden': 'true' }, kop),
    ...MACROS.map((m) =>
      h(
        'li',
        { class: 'macroblad__deel' },
        h('span', { class: 'macroblad__naam' }, t('macros.' + m)),
        h('span', { class: 'macroblad__baan', 'aria-hidden': 'true' }, h('span', { class: 'macroblad__vulling', style: { '--deel': `${v ? v[m] : 0}%` } })),
        h('span', { class: ['macroblad__pct cijfer', !v && 'is-leeg', !v && laden && 'is-laden'] }, v ? t('macros.procent', { pct: v[m] }) : t('macros.leeg')),
      ),
    ),
  );
}

function bladInhoud(o, laden) {
  const deel = (kop, ...inhoud) => h('section', { class: 'macroblad__sectie' }, h('h3', { class: 'label macroblad__kop' }, kop), ...inhoud);
  return h(
    'div',
    { class: 'stapel macroblad', role: 'document', 'aria-label': o.titel },
    o.feit ? h('p', { class: 't-klein t-gedempt macroblad__feit' }, o.feit) : null,
    deel(o.rijenKop, macroTabel({ label: o.rijenKop, rijen: o.rijen, totalen: [o.geheel], laden, alleen: false })),
    deel(t('macros.gemiddeldKop'), macroTabel({ label: t('macros.gemiddeldKop'), rijen: o.gemiddelden, laden, alleen: false })),
    // De verdeling (eigenaar, 16 december 2026: ook de energie): in gram, en welk deel van de energie elke macro levert
    deel(t('macros.verdelingKop'), verdelingEl(verdelingMacros(o.som), laden, t('macros.verdelingGram')), verdelingEl(verdelingEnergie(o.som), laden, t('macros.verdelingEnergie'))),
    // Het laatste deel (eigenaar, 16 december 2026, in de plaats van Het meest): bij een dag Over de dag (ochtend, middag, avond);
    // een week of maand heeft geen laatste deel
    o.momentKop ? deel(o.momentKop, macroTabel({ label: o.momentKop, rijen: o.momenten, laden, alleen: false })) : null,
    // Onderaan, klein: alleen als er een maaltijd zonder duidelijke hoeveelheid bij is
    o.extra?.vaag ? h('div', { class: 'macroblad__voet' }, h('p', {}, t('macros.vaag'))) : null,
  );
}

// Opent het blad. voorlopig() geeft meteen wat al bewaard is (alleen lezen); laad() vraagt wat nog ontbreekt (alleen als voorlopig onvolledig is).
export async function openMacroBlad({ voorlopig, laad }) {
  const eerst = await voorlopig();
  // De houder schuift binnenin (zoals de privacyverklaring): de titel en Sluiten blijven staan
  const houder = h('div', { class: 'macroblad__houder', tabindex: '0' }, bladInhoud(eerst, !eerst.volledig));
  const meet = pasInGroep(houder);
  const b = blad({
    titel: eerst.titel,
    familie: 'dagboek',
    inhoud: scrolAanwijzing(houder),
    acties: [knop(t('algemeen.sluiten'), { soort: 'primair', breed: true, opKlik: () => b.sluit() })],
  });
  b.open();
  if (!eerst.volledig) {
    const klaar = await laad().catch(() => eerst);
    if (houder.isConnected) {
      houder.replaceChildren(bladInhoud(klaar, false));
      meet();
    }
  }
  return b;
}

// De knop die het blad opent, in de stijl van de stand rechts in een kaartkop ("Macro's >").
export function macroKnop(opKlik, klasse = '', tekst = t('macros.titel')) {
  return h(
    'button',
    { type: 'button', class: `dag__meer macroknop ${klasse}`, 'aria-haspopup': 'dialog', onclick: opKlik },
    tekst,
    begripIcoon('volgende', { grootte: 14 }),
  );
}

// ----------------------------------------------------------------------- de dag
// Het overzicht van een dag: per maaltijd met tekst, de hele dag en het gemiddelde per maaltijd; Over de dag: Ochtend, Middag, Vieruurtje,
// Avond en Late snack (logica/macros.js, MOMENTEN), alleen de rijen waarin iets gegeten werd.
function dagOverzicht(datum, maaltijden, per, extra = null) {
  const lijst = MAALTIJDSOORTEN.map((soort) => maaltijden?.[soort]).filter((m) => typeof m?.tekst === 'string' && m.tekst.trim() !== '');
  const volledig = lijst.every((m) => per[m.soort]);
  const som = volledig ? somMacros(lijst.map((m) => per[m.soort])) : null;
  const rijen = lijst.map((m) => ({ label: t('maaltijd.' + m.soort), waarden: per[m.soort] ?? null, tekst: m.tekst.trim() }));
  return {
    titel: t('macros.titelDag'),
    extra,
    feit: t(lijst.length === 1 ? 'macros.feitDagEen' : 'macros.feitDag', { maaltijden: lijst.length }),
    rijenKop: t('macros.maaltijdenKop'),
    rijen,
    geheel: { label: t('macros.heleDag'), waarden: som },
    gemiddelden: [{ label: t('macros.perMaaltijd'), waarden: deelMacros(som, lijst.length) }],
    som,
    momentKop: t('macros.overDeDag'),
    momenten: MOMENTEN.filter((deel) => lijst.some((m) => dagdeelVanMaaltijd(m) === deel)).map((deel) => {
      const binnen = lijst.filter((m) => dagdeelVanMaaltijd(m) === deel);
      return {
        label: ['ochtend', 'middag', 'avond'].includes(deel) ? t('supplementen.moment.' + deel) : t('maaltijd.' + deel),
        waarden: volledig ? somMacros(binnen.map((m) => per[m.soort])) : null,
      };
    }),
    volledig,
  };
}

// Heeft de dag minstens een maaltijd met tekst?
export const heeftMacros = (maaltijden) => Object.values(maaltijden ?? {}).some((m) => typeof m?.tekst === 'string' && m.tekst.trim() !== '');

export function openDagMacros(datum, maaltijden) {
  return openMacroBlad({
    voorlopig: async () => {
      const per = {};
      for (const m of Object.values(maaltijden ?? {})) {
        const w = m ? bewaardeMacros(m) : null;
        if (w) per[m.soort] = w;
      }
      return dagOverzicht(datum, maaltijden, per, samenvatExtra(Object.values(maaltijden ?? {}).map((m) => (m ? macroExtra(m) : null))));
    },
    laad: async () => {
      const { per, extra } = await schatDag(datum, maaltijden);
      return dagOverzicht(datum, maaltijden, per, extra);
    },
  });
}

// ----------------------------------------------------------------------- de week en de maand
// groepen: [{ van, tot }] (een dag in de week, een week in de maand); de labels maakt dit bestand zelf, recht onder elkaar.
function periodeOverzicht({ soort, dagen, groepen }) {
  const lijst = [...dagen.values()];
  const volledig = lijst.length > 0 && lijst.every((d) => d.som);
  const som = volledig ? somMacros(lijst.map((d) => d.som)) : null;
  const aantalMaaltijden = lijst.reduce((x, d) => x + Object.keys(d.per).length, 0);
  // Een rij per dag (week) of per week (maand); de labels staan recht onder elkaar (dagLabelEl, weekLabelEl)
  const groepRijen = groepen
    .map((g) => {
      const binnen = [...dagen].filter(([datum]) => datum >= g.van && datum <= g.tot).map(([, d]) => d);
      if (!binnen.length) return null;
      const label = soort === 'week' ? dagLabelTekst(g.van, 'week') : weekLabelTekst(g.van, g.tot);
      const labelEl = soort === 'week' ? dagLabelEl(g.van, 'week') : weekLabelEl(g.van, g.tot);
      return { label, labelEl, waarden: binnen.every((d) => d.som) ? somMacros(binnen.map((d) => d.som)) : null };
    })
    .filter(Boolean);
  const geheel = { label: t(soort === 'week' ? 'macros.heleWeek' : 'macros.heleMaand'), waarden: som };
  const gemiddelden = [];
  if (soort === 'maand') gemiddelden.push({ label: t('macros.perWeek'), waarden: deelMacros(som, groepRijen.length) });
  gemiddelden.push({ label: t('macros.perDag'), waarden: deelMacros(som, lijst.length) });
  gemiddelden.push({ label: t('macros.perMaaltijd'), waarden: volledig ? deelMacros(som, aantalMaaltijden) : null });
  return {
    titel: t(soort === 'week' ? 'macros.titelWeek' : 'macros.titelMaand'),
    extra: dagen.extra ?? null,
    feit: volledig ? t('macros.feitPeriode', { dagen: t(lijst.length === 1 ? 'macros.dagenEen' : 'macros.dagen', { aantal: lijst.length }), maaltijden: t(aantalMaaltijden === 1 ? 'macros.maaltijdenEen' : 'macros.maaltijden', { aantal: aantalMaaltijden }) }) : '',
    rijenKop: t(soort === 'week' ? 'macros.dagenKop' : 'macros.wekenKop'),
    rijen: groepRijen,
    geheel,
    gemiddelden,
    // de compacte kaart: alleen het geheel en het gemiddelde per dag
    kort: [geheel, { label: t('macros.gemiddeld'), waarden: deelMacros(som, lijst.length) }],
    som,
    // Per maaltijdmoment is weggelaten (eigenaar, 16 december 2026): het blad van een week of maand eindigt bij de verdeling
    momentKop: null,
    momenten: [],
    volledig,
  };
}

// De compacte kaart Macro's van de week of de maand: de kop met de knop naar het blad, en alleen het totaal en het gemiddelde per dag.
// null als er in de periode geen maaltijd met tekst staat. Wat bewaard is, staat er meteen; de rest komt erin na de vraag.
export async function macroPeriodeKaart({ soort, van, tot, groepen, klasse }) {
  const eerst = await leesPeriode(van, tot);
  if (!eerst.size) return null;
  const opties = { soort, groepen };
  const houder = h('div', { class: 'macrokaart__inhoud' });
  const open = () => openMacroBlad({ voorlopig: async () => periodeOverzicht({ ...opties, dagen: await leesPeriode(van, tot) }), laad: async () => periodeOverzicht({ ...opties, dagen: await schatPeriode(van, tot) }) });
  const el = kaart(
    { klasse: `macrokaart ${klasse}`, role: 'region', 'aria-label': t('macros.titel') },
    // De knop in de kop heet hier "Alles bekijken": de titel van de kaart zegt al Macro's
    kaartkop({ tegel: begripOpties('eten'), label: t('macros.titel'), eind: macroKnop(open, 'macrokaart__knop', t('macros.allesBekijken')) }),
    houder,
  );
  const teken = (dagen, laden) => {
    const o = periodeOverzicht({ ...opties, dagen });
    houder.replaceChildren(macroTabel({ label: o.titel, rijen: [], totalen: o.kort, laden }));
  };
  const klaar = [...eerst.values()].every((d) => d.som);
  teken(eerst, !klaar);
  if (!klaar) {
    schatPeriode(van, tot)
      .then((dagen) => teken(dagen, false))
      .catch(() => teken(eerst, false));
  }
  return el;
}
