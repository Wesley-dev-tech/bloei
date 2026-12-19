// Meer · Drinken: dagdoel en de grootte per drank (water is de glasgrootte), in de vaste opbouw van een instelscherm
// (BESLISSING 164): links elke instelling één rij met de bediening rechts op één lijn, rechts "Zo ziet het eruit" dat meebeweegt.
// Het streefgewicht staat in meer-gewicht.js. Elke wijziging bewaart zichzelf en is meteen zichtbaar op Vandaag, Drinken en Gewicht.
import { h } from '../ui/dom.js';
import { kaart, kaartkop, rij, stapper, schermkop } from '../ui/componenten.js';
import { drankbaan, lettertegel, openEigenDrank } from './drankbaan.js';
import { DRANKSOORTEN } from '../data/dranken.js';
import { DRANKICOON } from '../ui/beeld.js';
import { weetjesVoor } from '../ui/weetjes.js';
import { drinkWeekKaart } from './weekkaart.js';
import { leesWeekoverzicht } from '../data/statistiek.js';
import { vandaag, weekStart } from '../kern/datum.js';
import { watervulling } from '../ui/watervulling.js';
import { bloeiOp, eersteToon, komOp, telOp } from '../ui/beweging.js';
import { beheerScherm, terugKnop, uitgesteldBewaren, scrolAanwijzing } from './hulp.js';
import { t } from '../teksten.js';
import { opmaakLiter, opmaakMl } from '../kern/getal.js';
import { GRENZEN, STANDAARD, leesInstelling, zetInstelling } from '../data/instellingen.js';
import { begripIcoon, begripOpties } from '../ui/iconenkaart.js';
import { haakUitleg } from '../ui/uitleghaken.js';

const ANDERE = DRANKSOORTEN.filter((soort) => soort !== 'water'); // elke drank behalve Water, dat zijn eigen rij met uitleg heeft

export function toon(houder) {
  // Eén bewaarder per instelling; wat nog wacht wordt bij het verlaten van het scherm bewaard.
  const bewaarder = (sleutel) => uitgesteldBewaren((waarde) => zetInstelling(sleutel, waarde));
  const glasBewaarder = bewaarder('drinken.glasMl');
  const doelBewaarder = bewaarder('drinken.dagdoelMl');
  const groottesBewaarder = bewaarder('drinken.groottes');
  const eigenBewaarder = bewaarder('drinken.eigen');

  // Geen automatische hertekening: de stappers houden hun eigen stand, de opslag volgt.
  const opruimScherm = beheerScherm(
    houder,
    async () => {
      const [glas0, doel0, groottes, overzicht, eigen0] = await Promise.all([leesInstelling('drinken.glasMl'), leesInstelling('drinken.dagdoelMl'), leesInstelling('drinken.groottes'), leesWeekoverzicht(weekStart(vandaag())), leesInstelling('drinken.eigen')]);
      const stand = { glas: glas0, doel: doel0, groottes: { ...groottes }, eigen: eigen0.map((e) => ({ ...e })) };
      const opent = eersteToon('meer-instellingen');

      // ---- Zo ziet het eruit: het glas groot zoals op Drinken, de glazen van de dag en de zes dranktegels zoals ze daar staan
      const glas = watervulling({ vulling: 0.65, grootte: 190, label: t('instellingen.voorbeeldGlas') });
      const glazenRij = h('div', { class: 'drinkvoorbeeld__glazen', 'aria-hidden': 'true' });
      const glazenTekst = h('p', { class: 'drinkvoorbeeld__som' });
      const mlLabels = {};
      const tegels = {};
      const dranksoorten = ['water', ...ANDERE];
      const huidigMl = (soort) => (soort === 'water' ? stand.glas : stand.groottes[soort]);
      // De tegels staan in de drankbaan, zoals op Vandaag en Drinken: bladzijden van zes, met de stippen erboven. Hier zijn ze geen bediening.
      const baanHouder = h('div', { class: 'drinkvoorbeeld__baan' });
      function tekenBaan() {
        const baan = drankbaan({ sleutel: 'instellingen', glas: stand.glas, groottes: stand.groottes, eigen: stand.eigen, groot: true, voorbeeld: true });
        for (const blz of baan.el.querySelectorAll('.drankrij')) blz.classList.add('drinkvoorbeeld__dranken');
        baanHouder.replaceChildren(baan.stippen, baan.el);
        for (const soort of dranksoorten) {
          const tegel = baan.el.querySelector(`.drankknop[data-soort="${soort}"]`);
          tegels[soort] = tegel;
          mlLabels[soort] = { el: tegel.querySelector('.drankknop__ml'), waarde: huidigMl(soort) };
        }
      }
      tekenBaan();
      // Een stapper links verandert hier meteen: de tegel die verandert bloeit kort op en het getal telt mee
      function tekenVoorbeeld(gewijzigd) {
        // Het dagdoel in kannen, op een halve kan afgerond ("ongeveer 2,5 kannen van 800 ml").
        const kannen = Math.max(0.5, Math.round((stand.doel / stand.glas) * 2) / 2);
        glazenRij.replaceChildren(...Array.from({ length: Math.min(Math.ceil(kannen), 24) }, () => h('span', { class: 'drinkvoorbeeld__glas' })));
        const aantal = t(kannen === 1 ? 'instellingen.kannenEen' : 'instellingen.kannenMeer', { aantal: String(kannen).replace('.', ',') });
        glazenTekst.textContent = t('instellingen.glazenSom', { aantal, glas: opmaakMl(stand.glas), doel: opmaakLiter(stand.doel) });
        for (const soort of dranksoorten) {
          const nu = huidigMl(soort);
          const label = mlLabels[soort];
          if (label.waarde !== nu) {
            telOp(label.el, nu, { van: label.waarde, opmaak: opmaakMl, duur: 400 });
            label.waarde = nu;
            bloeiOp(tegels[soort]);
          }
        }
        if (gewijzigd === 'glas') bloeiOp(glas);
      }
      // Deze week (de weekkaart van Drinken, zoals ze is) volgt het dagdoel dat je links aanpast
      const weekHouder = h('div', { class: 'drinkvoorbeeld__week' });
      const tekenWeek = () => {
        weekHouder.replaceChildren(drinkWeekKaart({ dagen: overzicht.dagen.map((d) => ({ datum: d.datum, ml: d.ml })), doel: stand.doel, vandaag: vandaag() }));
        // Het voorbeeld is geen bediening (BESLISSING 296): de staven zijn hier geen links.
        for (const staaf of weekHouder.querySelectorAll('.weekstaaf')) {
          staaf.removeAttribute('href');
          staaf.tabIndex = -1;
          staaf.setAttribute('role', 'img'); // zonder href is het geen link meer: als afbeelding houdt de staaf haar naam (BESLISSING 756)
        }
      };
      tekenWeek();
      glazenTekst.textContent = '';
      tekenVoorbeeld();

      const voorbeeld = h(
        'aside',
        { class: 'instel__voorbeeld' },
        kaart(
          { klasse: 'drinkvoorbeeld' },
          kaartkop({ tegel: begripOpties('drinken'), label: t('instellingen.zoZietHetEruit') }),
          h('div', { class: 'instel__groei instel__voorbeeldinhoud' }, h('div', { class: 'drinkvoorbeeld__glasrij' }, glas, h('div', { class: 'drinkvoorbeeld__tekst' }, glazenTekst, glazenRij)), baanHouder, weekHouder),
        ),
      );

      // ---- De instellingen: één deel met twee groepen, elke instelling één rij met de bediening rechts
      const groep = (tekst) => h('p', { class: 'label instel__groep' }, tekst);
      // Een eigen drank: dezelfde rij als elke andere drank (tegel, naam, min, grootte, plus), zodat alles onder elkaar staat. De naam is
      // een knop: ze opent het blad Eigen drank, waar je de naam en de grootte aanpast of de drank weghaalt bij je tegels.
      const bewaarEigen = () => eigenBewaarder.plan(stand.eigen.map((e) => ({ ...e })));
      const naEigenBlad = (nieuw) => {
        stand.eigen = nieuw.map((e) => ({ ...e }));
        tekenEigenRijen();
        tekenBaan();
      };
      const eigenRij = (e) => {
        const el = rij({
          tegel: lettertegel(e.naam),
          titel: e.naam,
          eind: stapper({
            waarde: e.ml,
            stap: GRENZEN.drankMl.stap,
            min: GRENZEN.drankMl.min,
            max: GRENZEN.drankMl.max,
            // Zelfde regel als bij de vaste dranken: veelvouden van 50, met de eigen grootte van de drank als halte (bv. 330 ml).
            raster: true,
            stops: [e.ml],
            opmaak: opmaakMl,
            label: e.naam,
            opWijzig: (n) => {
              e.ml = n;
              bewaarEigen();
              tekenBaan();
            },
          }),
        });
        el.classList.add('instellingen__eigen');
        const openBlad = () => openEigenDrank({ bewerk: e, lijst: stand.eigen, opKlaar: naEigenBlad });
        // Op een telefoon is er naast de naam geen plaats voor het potloodje: daar staat het als klein rondje op de tegel, en een tik op de tegel opent het blad ook.
        const tegelEl = el.querySelector('.tegel');
        tegelEl?.classList.add('eigenrij__tegel');
        tegelEl?.addEventListener('click', openBlad);
        const naamKnop = h('button', { type: 'button', class: 'rij__tekst eigenrij__naam', 'aria-label': t('drinken.eigenBewerk', { naam: e.naam }), onclick: openBlad }, h('span', { class: 'rij__titel' }, e.naam), begripIcoon('bewerken', { grootte: 14 }));
        el.querySelector('.rij__tekst').replaceWith(naamKnop);
        return el;
      };
      function tekenEigenRijen() {
        const houderEl = lijst.querySelector('.instellingen__groottes');
        for (const oud of houderEl.querySelectorAll('.instellingen__eigen')) oud.remove();
        houderEl.append(...stand.eigen.map(eigenRij));
      }
      const lijst = kaart(
        { klasse: 'instellingen__drinken' },
        kaartkop({ tegel: begripOpties('drinken'), label: t('drinken.titel') }),
        groep(t('instellingen.dagdoel')),
        rij({
          tegel: begripOpties('drinken'),
          titel: t('instellingen.dagdoel'),
          tekst: t('instellingen.dagdoelHint'),
          eind: stapper({
            waarde: stand.doel,
            stap: GRENZEN.dagdoelMl.stap,
            min: GRENZEN.dagdoelMl.min,
            max: GRENZEN.dagdoelMl.max,
            opmaak: opmaakLiter,
            label: t('instellingen.dagdoel'),
            opWijzig: (n) => {
              stand.doel = n;
              doelBewaarder.plan(n);
              tekenVoorbeeld();
              tekenWeek();
            },
          }),
        }),
        groep(t('instellingen.dranken')),
        // De lijst met groottes schuift binnenin: de kaart blijft even hoog als voordien, hoeveel dranken er ook bijkomen.
        scrolAanwijzing(h('div', { class: 'instellingen__groottes', tabindex: '0', role: 'group', 'aria-label': t('instellingen.dranken') },
        rij({
          tegel: { naam: DRANKICOON.water, familie: 'drank' },
          titel: t('drank.water'),
          tekst: t('instellingen.glasHint'),
          eind: stapper({
            waarde: stand.glas,
            stap: GRENZEN.glasMl.stap,
            min: GRENZEN.glasMl.min,
            max: GRENZEN.glasMl.max,
            opmaak: opmaakMl,
            label: t('instellingen.glas'),
            opWijzig: (n) => {
              stand.glas = n;
              glasBewaarder.plan(n);
              tekenVoorbeeld('glas');
            },
          }),
        }),
        ...ANDERE.map((soort) =>
          rij({
            tegel: { naam: DRANKICOON[soort], familie: 'drank' },
            titel: t('drank.' + soort),
            eind: stapper({
              waarde: stand.groottes[soort],
              stap: GRENZEN.drankMl.stap,
              min: GRENZEN.drankMl.min,
              max: GRENZEN.drankMl.max,
              // BESLISSING 705: frisdrank begint op 330 ml, naast het raster van 50. Op een raster kom je wel op 500 uit, en de
              // standaardmaat van de drank blijft een halte, zodat je er altijd naar terug kan.
              raster: true,
              stops: [STANDAARD['drinken.groottes'][soort]],
              opmaak: opmaakMl,
              label: t('drank.' + soort),
              opWijzig: (n) => {
                stand.groottes[soort] = n;
                groottesBewaarder.plan({ ...stand.groottes });
                tekenVoorbeeld();
              },
            }),
          }),
        ),
        ...stand.eigen.map(eigenRij),
        )),
      );

      const kaarten = [lijst, voorbeeld.firstElementChild];
      if (opent) komOp(kaarten, { stap: 90 });

      return h(
        'div',
        { class: 'stapel stapel--sectie meer-sub' },
        schermkop({ titel: t('drinken.titel'), acties: [terugKnop()] }),
        h('div', { class: 'instelscherm' }, h('div', { class: 'instel__lijst' }, lijst, weetjesVoor('drinken', ['drinken', 'badge', 'supplementen'])), voorbeeld),
      );
    },
    { events: [] },
  );
  const stopHaken = haakUitleg(houder, { haken: [['.instellingen__drinken > .rij','dagdoel-rij',0],['.instellingen__groottes > .rij','groottes-groep',0],['.instellingen__groottes','groottes-lijst',0],['.instellingen__eigen','eigen-rij',0],['.drinkvoorbeeld__baan','voorbeeld-baan',0],['.drinkvoorbeeld__glas','drinkvoorbeeld']], toonHet: 'meer/instellingen' });
  return () => {
    stopHaken();
    opruimScherm();
  };
}
