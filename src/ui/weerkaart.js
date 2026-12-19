// Het weerbericht op Vandaag: een kaart naast de motivator (op een telefoon helemaal onderaan)
// (data/weer.js, logica/weer.js). Alleen op het hoofdscherm.
// Van boven naar onder:
//   nu        het weerbeeld (icoon en naam), de temperatuur en hoe het aanvoelt;
//   vandaag   tien vakken, elk een woord met één waarde: de laagste en de hoogste temperatuur, de kans op regen, de hoeveelheid neerslag,
//             de wind (kracht en richting), de windsnelheid, zon op, zon onder, de uv-index en de luchtvochtigheid;
//   de week   zeven dagen vanaf vandaag: per dag het weerbeeld, de hoogste en de laagste temperatuur en de kans op regen.
// De kaart houdt altijd dezelfde opbouw en dezelfde hoogte, en er staat nooit een zin dat het niet lukt: zolang er geen weer is, staan
// de vakken en de dagen er met een streepje. Zo verspringt Vandaag niet als het weer binnenkomt, en blijft de kaart even hoog als de
// motivator ernaast. data/weer.js zorgt dat er altijd weer is zodra dit toestel één keer een weerbericht kreeg (de plek van het
// toestel, anders de noodplek, anders het bewaarde weerbericht).
// weerkaart(stand) → { el, teken(stand) }: teken past de kaart ter plaatse aan bij 'weer:gewijzigd'.
import { WEEKDAGEN, WEERICOON_ONBEKEND, WEERICOON_WACHT, uvWoord, verwachtingTekst, vooruit, weerBeeld, windkracht, windrichting } from '../logica/weer.js';
import { naarDatum, opmaakDatum, plusDagen, vandaag } from '../kern/datum.js';
import { t } from '../teksten.js';
import { h } from './dom.js';
import { icoontegel, kaart, kaartkop } from './componenten.js';
import { icoon } from './iconen.js';

// Een hoeveelheid zoals ze hier gelezen wordt: 2 mm, 12 mm, 0,4 mm.
const hoeveel = (x) => (Number.isInteger(x) || x >= 10 ? String(Math.round(x)) : x.toFixed(1).replace('.', ','));
const LEEG = '-';
// Een weerbeeld beweegt (stijl/beweging.css): de zon draait, regen valt, een wolk drijft. Het icoon in de weerregel bovenaan, dat in de
// tegel van de kaart en de iconen van de komende dagen krijgen deze klasse (eigenaar 3 december 2026: ook de week beweegt). Zolang het
// weer laadt, of voor een dag zonder weerbeeld, beweegt er niets.
const WEER_LEEFT = 'icoon--leeft';
// De dag van de week bij een datum: 1 (maandag) tot 7 (zondag), zoals TEKSTEN.algemeen.dagen.
const dagNr = (datum) => ((naarDatum(datum).getDay() + 6) % 7) + 1;
const dagNaam = (datum) => t('algemeen.dagen.' + dagNr(datum));
const graden = (x) => (x == null ? LEEG : t('weer.graden', { aantal: x }));
// Hoe ver de inkt van het eerste teken van de temperatuur van de linkerrand van zijn vak af staat, in em van het sierlettertype (gemeten per
// cijfer). De kaart schuift de temperatuur zoveel naar links: zo begint het cijfer precies op de lijn waarop de V van "Voelt als" eronder begint.
const INKT_LINKS = { 0: 0.04, 1: 0.0825, 2: 0.0575, 3: 0.0775, 4: 0.04, 5: 0.0725, 6: 0.0575, 7: 0.07, 8: 0.045, 9: 0.0525, '-': 0.0275, '\u2212': 0.0275 };
const inktLinks = (tekst) => INKT_LINKS[String(tekst).trim()[0]] ?? 0.06;

// De waarschuwing van het KMI (data-niveau) op een element zetten of weghalen (stijl/scherm-vandaag.css): bij een waarschuwing krijgen
// het rondje in de weerbalk en het label in de kaart de kleur van de code.
const zetData = (el, naam, waarde) => (waarde ? (el.dataset[naam] = waarde) : delete el.dataset[naam]);
// De zin voor een schermlezer bij een waarschuwing van het KMI.
const waarschuwingZin = (wa) => (wa ? t('weer.labelWaarschuwing', { code: t('weer.code.' + wa.niveau), soort: t('weer.waarschuwing.' + wa.soort).toLowerCase() }) : null);

// Het weer in het kort, onder de datum op Vandaag. Alleen op een telefoon (de css verbergt de regel vanaf 720 px): daar staat de kaart
// helemaal onderaan, en zo ziet ze het weer toch meteen. Eén regel in een afgeronde pil, even breed als de kaart eronder: het weerbeeld
// (als icoon, zonder naam: die staat in de kaart), de temperatuur van nu, de laagste en de hoogste temperatuur, de kans op regen (of
// sneeuw) en de hoeveelheid, gelijk verdeeld over de breedte met een puntje ertussen. Er valt nooit iets weg en er steekt nooit iets
// buiten de pil: past alles niet met de gewone letters, dan wordt de hele pil kleiner (pas). Eén tik brengt haar naar de kaart (naar).
// Zolang er geen weer is, staan er streepjes, nooit een zin.
// weerregel(stand, { naar }) -> { el, teken(stand) }
export function weerregel(stand, { naar } = {}) {
  const pil = h('span', { class: 'weerregel__pil', 'aria-hidden': 'true' });
  const knop = h('button', { type: 'button', class: 'weerregel__knop' }, pil);
  knop.addEventListener('click', () => naar?.());
  // De rij, de knop en de pil zijn zo breed als de kolom, net als de kaart eronder.
  const el = h('div', { class: 'weerregel' }, knop);
  // Eén vak van de regel: overal dezelfde opbouw, eerst het woord en dan het cijfer (Min. 6°, Max. 12°, Regen 70%). Het cijfer staat
  // duidelijk los van het woord en valt op; het woord is zachter van kleur. Tussen twee vakken staat een puntje.
  const vak = (...kinderen) => h('span', { class: 'weerregel__vak' }, ...kinderen);
  const woord = (tekst) => h('span', { class: 'weerregel__woord' }, tekst);
  const getal = (tekst) => h('span', { class: 'weerregel__getal' }, tekst ?? LEEG);
  const punt = () => h('span', { class: 'weerregel__punt' });
  // Alles blijft altijd staan, op één regel en binnen de pil. Past de tekst met de gewone letters niet (een lange naam, een smalle
  // telefoon), dan krimpen eerst de tussenruimtes tot een smal puntje en daarna de hele pil: letters, icoon, binnenruimte en hoogte hangen
  // allemaal aan één lettermaat (em, scherm-vandaag.css) en worden samen net zoveel kleiner als nodig. Zo blijft de pil één geheel.
  // Omdat alles meekrimpt, volstaat één meting. Is er ruimte over, dan verdelen de puntjes ze gelijk.
  const pas = () => {
    if (!el.isConnected) return;
    el.style.fontSize = '';
    const plaats = el.clientWidth;
    if (!plaats) return; // vanaf 720 px staat de regel er niet
    pil.classList.add('is-meten'); // de kleinste breedte met deze lettermaat: niets rekt, de puntjes op hun smalst
    const nodig = pil.getBoundingClientRect().width;
    const basis = Number.parseFloat(getComputedStyle(pil).fontSize);
    pil.classList.remove('is-meten');
    if (!(nodig > plaats + 0.25) || !basis) return;
    el.style.fontSize = `${Math.floor(((basis * plaats) / nodig) * 20) / 20}px`; // naar beneden afgerond op 0,05 px: nooit te breed
  };
  // De kolom wordt breder of smaller (het toestel draait, het venster verandert) of de letters komen binnen: opnieuw passen.
  if (typeof ResizeObserver === 'function') new ResizeObserver(pas).observe(el);
  globalThis.document?.fonts?.ready?.then(pas);
  const teken = (s = { fase: 'laden' }) => {
    const w = s.fase === 'klaar' && weerBeeld(s.weer) ? s.weer : null;
    const beeld = w ? weerBeeld(w) : null; // dezelfde naam als op de kaart: wat de weerdienst meldt (de weercode), geen eigen regels
    const naam = beeld ? t('weer.' + beeld.naam) : null;
    // De kans op neerslag en de hoeveelheid: de voorspelling van het lopende uur (logica/weer.js, vooruit), dezelfde cijfers als in de kaart.
    const v = w ? vooruit(w, new Date()) : null;
    const sneeuw = !!v && Number.isFinite(v.sneeuw) && v.sneeuw > 0;
    const hoeveelheid = v ? (sneeuw ? v.sneeuw : v.mm) : null;
    const heeftHoeveel = Number.isFinite(hoeveelheid);
    const uurOfDag = v?.perUur ? 'Uur' : '';
    const wa = w ? (s.waarschuwing ?? null) : null;
    el.dataset.fase = w ? 'klaar' : 'laden';
    zetData(pil, 'niveau', wa?.niveau);
    // Een schermlezer hoort het weer in gewone zinnen, de waarschuwing van het KMI, en waar de knop naartoe gaat.
    knop.setAttribute(
      'aria-label',
      (w
        ? [
            waarschuwingZin(wa),
            t('weer.label', { naam, aantal: w.temp }),
            w.min != null && w.max != null && t('weer.labelBereik', { min: w.min, max: w.max }),
            v.kans != null && t((sneeuw ? 'weer.labelKansSneeuw' : 'weer.labelKansRegen') + uurOfDag, { aantal: v.kans }),
            heeftHoeveel && t((sneeuw ? 'weer.labelVerwachtSneeuw' : 'weer.labelVerwachtRegen') + uurOfDag, { aantal: hoeveel(hoeveelheid) }),
            t('weer.naarKaart'),
          ]
        : [t('weer.laden'), t('weer.naarKaart')]
      )
        .filter(Boolean)
        .join(' '),
    );
    // De naam van het weer staat hier niet: het weerbeeld is het icoon, de naam staat in de kaart Het weer.
    const vakken = [
      // Bij een waarschuwing van het KMI: vooraan een rondje in de kleur van de code, met een waarschuwingsdriehoek.
      wa ? h('span', { class: 'weerregel__letop' }, icoon('triangle-exclamation', { grootte: 14 })) : null,
      h('span', { class: 'weerregel__vak weerregel__vak--nu' }, icoon(beeld?.icoon ?? WEERICOON_WACHT, { grootte: 18, klasse: beeld ? WEER_LEEFT : null }), h('span', { class: 'weerregel__getal weerregel__graden' }, w ? graden(w.temp) : LEEG)),
      punt(),
      vak(woord(t('weer.min')), getal(w?.min != null ? graden(w.min) : null)),
      punt(),
      vak(woord(t('weer.max')), getal(w?.max != null ? graden(w.max) : null)),
      v?.kans != null ? [punt(), vak(woord(t(sneeuw ? 'weer.sneeuw' : 'weer.regen')), getal(t('weer.procent', { aantal: v.kans })))] : null,
      heeftHoeveel ? [punt(), h('span', { class: 'weerregel__vak weerregel__vak--eenheid' }, getal(hoeveel(hoeveelheid)), woord(t(sneeuw ? 'weer.eenheidCm' : 'weer.eenheidMm')))] : null,
    ];
    pil.replaceChildren(...vakken.flat().filter(Boolean));
    pas();
  };
  teken(stand);
  return { el, teken };
}

export function weerkaart(stand) {
  const binnen = h('div', { class: 'weerkaart__binnen' });
  // Bij een waarschuwing van het KMI: rechts in de kop een label "Let op!" met de soort, in de kleur van de code.
  const letop = h('span', { class: 'weerkaart__letop', 'aria-hidden': 'true' });
  // De kop (tegel en "Het weer") staat er alleen waar de kaart tussen andere kaarten met een kop staat: op een telefoon en een tablet. Naast
  // de motivator, die zelf geen kop heeft, verbergt de css hem (scherm-vandaag.css): zo zijn de twee kaarten van nature even hoog.
  const el = kaart(
    { klasse: 'weerkaart', tag: 'section', 'aria-label': t('weer.titel'), 'data-uitleg': 'weer' },
    kaartkop({ tegel: { naam: 'temperature-half', familie: 'dag' }, label: t('weer.titel'), eind: letop }),
    binnen,
  );

  // Eén vak: het woord, en eronder één regel met de waarde. bij: een kleine toevoeging achter de waarde (0,4 mm, matig).
  const vak = (klasse, label, waarde, bij) =>
    h(
      'div',
      { class: ['weerkaart__vak', klasse && 'weerkaart__vak--' + klasse] },
      h('span', { class: 'weerkaart__woord' }, label),
      h('span', { class: 'weerkaart__waarde cijfer' }, waarde ?? LEEG, waarde != null && bij ? h('span', { class: 'weerkaart__bij' }, bij) : null),
    );

  // "Voelt als 2° · Regen over 25 min" blijft altijd op één regel, zodat de kaart even hoog blijft: past de regel niet (een telefoon van
  // 320 px, een lange verwachting), dan worden haar letters net zoveel kleiner als nodig, zoals de weerregel bovenaan dat doet.
  const pasVoelt = () => {
    const groep = binnen.querySelector('.weerkaart__vast');
    if (!groep?.isConnected) return;
    groep.style.fontSize = '';
    const plaats = groep.closest('.weerkaart__voelt').clientWidth;
    const basis = Number.parseFloat(getComputedStyle(groep).fontSize);
    const nodig = groep.getBoundingClientRect().width - basis; // de groep draagt links 1em voor haar puntje, dat buiten het vak valt
    if (!plaats || !basis || !(nodig > plaats + 0.25)) return;
    groep.style.fontSize = `${Math.floor(((basis * plaats) / nodig) * 20) / 20}px`;
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(pasVoelt).observe(el);
  globalThis.document?.fonts?.ready?.then(pasVoelt);

  const teken = (s = { fase: 'laden' }) => {
    const w = s.fase === 'klaar' && weerBeeld(s.weer) ? s.weer : null;
    const fase = w ? 'klaar' : 'laden';
    const wa = w ? (s.waarschuwing ?? null) : null;
    el.dataset.fase = fase;
    zetData(el, 'niveau', wa?.niveau);
    letop.replaceChildren(...(wa ? [icoon('triangle-exclamation', { grootte: 14 }), h('span', null, t('weer.letOp', { soort: t('weer.waarschuwing.' + wa.soort) }))] : []));
    el.setAttribute('aria-busy', String(fase === 'laden'));

    // ---- vandaag: acht vakken
    // Valt er vandaag sneeuw, dan gaat het vak over sneeuw (met de centimeters); anders over regen (met de millimeters).
    // Wat met de klok meegaat (logica/weer.js, vooruit): zon op, zon onder en de uv-index tonen de eerstvolgende, de verwachting zegt
    // wanneer er neerslag komt, en de kans en de hoeveelheid zijn de voorspelling van het lopende uur. Er wordt niet afgeteld.
    const nu = new Date();
    const v = w ? vooruit(w, nu) : null;
    const sneeuw = !!v && Number.isFinite(v.sneeuw) && v.sneeuw > 0;
    const hoeveelheid = v ? (sneeuw ? v.sneeuw : v.mm) : null;
    const uurOfDag = v?.perUur ? 'Uur' : '';
    const kracht = w ? windkracht(w.wind) : null;
    const streek = w ? windrichting(w.richting) : null;
    const uv = v ? uvWoord(v.uv) : null;
    // Welke neerslag er volgt en wanneer: 'Lichte regen over 1 u', 'Sneeuw om 11:30', 'Buien morgen om 06:00'. Staat naast "Voelt als".
    const vt = v ? verwachtingTekst(v.verwachting, nu) : null;
    const verwacht = vt ? t('weer.verwacht.' + vt.sleutel, { naam: t('weer.' + vt.naam), aantal: vt.aantal, uur: vt.uur }) : null;
    const hoeveelTekst = Number.isFinite(hoeveelheid) ? t(sneeuw ? 'weer.cm' : 'weer.mm', { aantal: hoeveel(hoeveelheid) }) : null;
    // Tien vakken, elk met één waarde. Op een smalle kaart staan ze als een lijst in twee kolommen van vijf (het woord links, de waarde
    // rechts); op een brede kaart in vijf kolommen op twee rijen (het woord boven de waarde). Zo is het raster altijd helemaal gevuld.
    const vakken = h(
      'div',
      { class: 'weerkaart__cijfers', 'aria-hidden': 'true' },
      vak('min', t('weer.min'), w?.min != null ? graden(w.min) : null),
      vak('max', t('weer.max'), w?.max != null ? graden(w.max) : null),
      vak('regen', t(sneeuw ? 'weer.sneeuw' : 'weer.regen'), v?.kans != null ? t('weer.procent', { aantal: v.kans }) : null),
      vak('neerslag', t('weer.neerslag'), w ? hoeveelTekst : null),
      vak('wind', t('weer.wind'), kracht != null ? [t('weer.bft', { aantal: kracht }), streek].filter(Boolean).join(' ') : null),
      vak('snelheid', t('weer.snelheid'), w?.wind != null ? t('weer.kmu', { aantal: w.wind }) : null),
      vak('zonop', t('weer.zonOp'), v?.zonOp ?? null),
      vak('zononder', t('weer.zonOnder'), v?.zonOnder ?? null),
      vak('uv', t('weer.uv'), v?.uv != null ? String(v.uv) : null, uv ? t('weer.' + uv) : null),
      vak('vocht', t('weer.vocht'), w?.vocht != null ? t('weer.procent', { aantal: w.vocht }) : null),
    );

    // ---- de week: de zeven dagen na vandaag (vandaag zelf staat erboven). Zonder weer staan de dagen er al, met een streepje.
    const eerste = vandaag();
    const dagen = w?.dagen?.length > WEEKDAGEN ? w.dagen.slice(1, WEEKDAGEN + 1) : Array.from({ length: WEEKDAGEN }, (_, i) => ({ datum: plusDagen(eerste, i + 1), ...(w?.dagen?.[i + 1] ?? {}) }));
    // Een korte datum onder de dag: 27/11
    const korteDatum = (datum) => `${datum.slice(8, 10)}/${datum.slice(5, 7)}`;
    const week = h(
      'div',
      { class: 'weerkaart__week' },
      h('p', { class: 'label weerkaart__weekkop' }, t('weer.week')),
      h(
        'ul',
        { class: 'weerweek' },
        ...dagen.map((d) => {
          const beeld = weerBeeld({ code: d.code, stoot: d.stootMax, temp: d.max });
          const naam = beeld ? t('weer.' + beeld.naam) : '';
          const dag = opmaakDatum(d.datum, 'lang'); // de schermlezer hoort de hele datum: vrijdag 27 november
          const voorLezer = beeld
            ? [`${dag}: ${naam}`, d.max != null && d.min != null && t('weer.labelDag', { min: d.min, max: d.max }), d.kans != null && t('weer.labelKansDag', { aantal: d.kans })].filter(Boolean).join(', ')
            : dag;
          return h(
            'li',
            // Een gewoon lijstitem met de zin als verborgen tekst: als afbeelding telde de dag niet mee in de lijst (BESLISSING 756).
            { class: 'weerweek__dag' },
            h('span', { class: 'alleen-lezer' }, voorLezer),
            h('span', { class: 'label weerweek__naam', 'aria-hidden': 'true' }, dagNaam(d.datum).slice(0, 2)),
            h('span', { class: 'weerweek__datum cijfer', 'aria-hidden': 'true' }, korteDatum(d.datum)),
            icoontegel(beeld?.icoon ?? WEERICOON_ONBEKEND, beeld ? 'dag' : 'neutraal', { gedimd: !beeld, icoonKlasse: beeld ? WEER_LEEFT : null }),
            h('span', { class: 'weerweek__max cijfer', 'aria-hidden': 'true' }, graden(d.max)),
            h('span', { class: 'weerweek__min cijfer', 'aria-hidden': 'true' }, graden(d.min)),
            h('span', { class: 'weerweek__kans cijfer', 'aria-hidden': 'true' }, d.kans != null ? t('weer.procent', { aantal: d.kans }) : LEEG),
          );
        }),
      ),
    );

    if (!w) {
      // Nog geen weer: dezelfde kaart met streepjes, zonder zin. Een schermlezer hoort dat het weer wordt opgehaald.
      binnen.replaceChildren(
        h('p', { class: 'alleen-lezer' }, t('weer.laden')),
        h('div', { class: 'weerkaart__nu', 'aria-hidden': 'true' }, icoontegel(WEERICOON_WACHT, 'neutraal'), h('p', { class: 'cijfer-groot weerkaart__graden' }, LEEG), h('div', { class: 'weerkaart__waar' })),
        vakken,
        week,
      );
      return;
    }

    const beeld = weerBeeld(w);
    const naam = t('weer.' + beeld.naam);
    // Een schermlezer krijgt het weer van nu en van vandaag in gewone zinnen; de tekens en cijfers zelf leest hij niet voor.
    const voorLezer = [
      waarschuwingZin(wa),
      t('weer.label', { naam, aantal: w.temp }),
      w.gevoel != null && t('weer.labelVoelt', { aantal: w.gevoel }),
      w.min != null && w.max != null && t('weer.labelBereik', { min: w.min, max: w.max }),
      verwacht && t('weer.labelVerwacht', { tekst: verwacht }),
      v.kans != null && t((sneeuw ? 'weer.labelKansSneeuw' : 'weer.labelKansRegen') + uurOfDag, { aantal: v.kans }),
      Number.isFinite(hoeveelheid) && t((sneeuw ? 'weer.labelVerwachtSneeuw' : 'weer.labelVerwachtRegen') + uurOfDag, { aantal: hoeveel(hoeveelheid) }),
      kracht != null && t('weer.labelWind', { aantal: kracht, kmu: w.wind }),
      v.zonOp && v.zonOnder && t('weer.labelZon', { op: v.zonOp, onder: v.zonOnder }),
      v.uv != null && uv && t('weer.labelUv', { aantal: v.uv, woord: t('weer.' + uv) }),
      w.vocht != null && t('weer.labelVocht', { aantal: w.vocht }),
    ];
    // Alleen in de demo staat er achter de gevoelstemperatuur dat het een voorbeeld is. Verder ziet de kaart er altijd hetzelfde uit,
    // of het weer nu van de plek van het toestel komt, van de noodplek of uit het bewaarde weerbericht.
    const bij = s.voorbeeld ? t('weer.voorbeeld') : null;
    binnen.replaceChildren(
      h('p', { class: 'alleen-lezer' }, voorLezer.filter(Boolean).join(' ')),
      h(
        'div',
        { class: 'weerkaart__nu', 'aria-hidden': 'true' },
        icoontegel(beeld.icoon, 'dag', { icoonKlasse: WEER_LEEFT }),
        h('p', { class: 'cijfer-groot weerkaart__graden', style: `--weer-inkt: ${inktLinks(t('weer.graden', { aantal: w.temp }))}em` }, t('weer.graden', { aantal: w.temp })),
        h(
          'div',
          { class: 'weerkaart__waar' },
          // De langste naam (Onweer met zware hagel) krijgt op het smalste toestel iets kleinere letters, zodat hij op één regel blijft
          // en de kaart even hoog (scherm-vandaag.css).
          h('p', { class: ['weerkaart__beeld', naam.length > 18 && 'weerkaart__beeld--lang'] }, naam),
          // De delen staan met een puntje ertussen. Past de toevoeging niet meer op de regel, dan gaat ze als geheel naar de volgende,
          // zonder puntje vooraan (scherm-vandaag.css).
          h('p', { class: 'weerkaart__voelt cijfer' }, h(
            'span',
            { class: 'weerkaart__voeltrij' },
            // "Voelt als" en de verwachting horen samen en blijven op één regel (pasVoelt); de toevoeging van de demo mag naar de volgende.
            w.gevoel != null || verwacht ? h('span', { class: 'weerkaart__vast' }, w.gevoel != null ? h('span', null, t('weer.voelt', { aantal: w.gevoel })) : null, verwacht ? h('span', { class: 'weerkaart__verwacht' }, verwacht) : null) : null,
            bij ? h('span', null, bij) : null,
          )),
        ),
      ),
      vakken,
      week,
    );
    pasVoelt();
  };
  teken(stand);
  return { el, teken };
}
