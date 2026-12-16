// Dagboek · Dag: een raster met Eten (de zes maaltijdregels), Drinken, Supplementen per moment, en een notitie (V1, V2, E1, E2). Elke kaart begint met dezelfde kaartkop met de stand rechts. Op een groot scherm vult het raster
// de hoogte van het venster. Een dag in de toekomst is te bekijken maar niet in te vullen.
import { h } from '../ui/dom.js';
import { kaart, kaartkop, bladerkop, knop, icoontegel, icoonknop, tekstvak, legeToestand, strook, tril } from '../ui/componenten.js';
import { maaltijdenRijen } from '../ui/maaltijdregel.js';
import { heeftMacros, macroKnop, openDagMacros } from '../ui/macrotabel.js';
import { DRANKICOON } from '../ui/beeld.js';
import { drankbaan, lettertegel } from './drankbaan.js';
import { bloeiOp, eersteToon, komOp, vervaag } from '../ui/beweging.js';
import { beheerScherm, uitgesteldBewaren, drinkbaan, drankErbij, scrolAanwijzing } from './hulp.js';
import { t } from '../teksten.js';
import { opmaakDatum, plusDagen, vandaag, isToekomst, DAGDEEL_UREN, datumVoluit, datumKortDag } from '../kern/datum.js';
import { opmaakLiter } from '../kern/getal.js';
import { leesDag, zetNotitie } from '../data/dagen.js';
import { DRANKSOORTEN, leesDranken, totaalMl, verwijderDrank, zetDrankTerug } from '../data/dranken.js';
import { isIngevuld, leesMaaltijden } from '../data/maaltijden.js';
import { leesInstelling } from '../data/instellingen.js';
import { schemaVanDag, zetMoment, innameTijdstippen } from '../data/supplementen.js';
import { leesAgenda } from '../data/agenda.js';
import { MAX_LENGTE } from '../data/grenzen.js';
import { zetBeurt } from '../ui/beurt.js';
import { begripOpties, begripTegel, begripIcoon, ICOON } from '../ui/iconenkaart.js';
import { haakUitleg } from '../ui/uitleghaken.js';

const ga = (pad) => {
  window.location.hash = pad;
};

// Welke dagen alle momenten van hun supplementen afgevinkt hadden bij de vorige tekening: een nieuw volledige dag bloeit op.
const eerderKlaar = new Map();

// Eén moment als afvinkregel: één vinkvak; de hele regel is het tikvlak. Zoals op het hoofdscherm (BESLISSING 209) staat er geen aantal maar
// het tijdvak van het moment, en na het afvinken het tijdstip waarop het genomen is.
function momentRij({ moment, items, datum, alleenLezen, tijdstip }) {
  const genomen = items.filter((i) => i.genomen).length;
  const alle = genomen === items.length;
  const tot = { ochtend: DAGDEEL_UREN.middag, middag: DAGDEEL_UREN.avond }[moment];
  const vink = tijdstip ? `${new Date(tijdstip).getHours()}.${String(new Date(tijdstip).getMinutes()).padStart(2, '0')}` : null;
  const regel = alle ? (vink ? t('supplementen.genomenOm', { tijd: vink }) : '') : t('supplementen.tijdvak.' + moment, { van: DAGDEEL_UREN[moment], tot });
  const el = h(
    'button',
    { type: 'button', class: ['vinkvak momentrij licht-op-icoon', alle && 'is-klaar'], role: 'checkbox', 'aria-checked': String(alle), 'aria-label': t('supplementen.moment.' + moment), disabled: alleenLezen, dataset: { moment } },
    begripTegel('supplementen'),
    h('span', { class: 'momentrij__tekst' }, h('span', { class: 'rij__titel' }, t('supplementen.moment.' + moment)), regel ? h('span', { class: 'rij__sub' }, regel) : null),
    h('span', { class: 'vinkvak__vak', 'aria-hidden': 'true' }, h('span', { class: 'vinkje' })),
  );
  el.addEventListener('click', () => {
    tril();
    zetMoment(datum, moment, !alle).catch((fout) => {
      console.error(fout);
      strook(t('algemeen.foutOpslagStrook'));
    });
  });
  return el;
}

// Op een breed scherm (twee kolommen) is de Notitie het elastische blok: haar kolom is korter dan de andere en ze vult het verschil, zodat beide
// kolommen altijd gelijk eindigen. De andere kaarten houden hun eigen hoogte: er komt nergens lucht bij (geen ruimere rijen, geen leeg vlak).
// De Notitie is liefst een ruime kaart (minstens NOTITIE_RUIM hoog). Standaard staat links Eten en rechts Drinken en Supplementen, met de
// Notitie in de kortste van die twee. Is ze daar kleiner dan ruim, of past ze er niet, dan schuift Supplementen of Drinken naar de andere
// kolom (Eten + Supplementen | Drinken + Notitie, of Eten + Drinken | Supplementen + Notitie): de indeling waarin de Notitie het dichtst
// bij NOTITIE_DOEL uitkomt. Lange tekst scrolt binnen het tekstvak; de kaart groeit niet mee. Gemeten na het tekenen en bij elke
// verandering van een vaste kaart; tot de eerste meting is het raster onzichtbaar (is-meet), zodat er niets verspringt. Er wordt niets
// verplaatst zolang er focus binnen het raster staat.
const REK_MAX = 0; // de rijen van de andere kaarten worden nooit ruimer gemaakt
const NOTITIE_RUIM = 360; // zo hoog is de kaart Notitie liefst minstens
const NOTITIE_DOEL = 460; // en hier ligt ze liefst het dichtst bij als er gekozen moet worden
function verdeelKolommen({ raster, links, zij, eten, drinken, supplementen, notitie, vak }) {
  const breed = window.matchMedia('(min-width: 1100px)');
  let raf = 0;
  let wacht = 0;
  const zet = (kolom, px) => kolom.style.setProperty('--dag-rek', `${px}px`);
  const meet = () => {
    cancelAnimationFrame(raf);
    clearTimeout(wacht);
    raf = 0;
    wacht = 0;
    if (!raster.isConnected) return;
    zet(links, 0);
    zet(zij, 0);
    raster.classList.remove('is-meet');
    // De kaart Drinken wordt eerst op haar eigen hoogte gemeten (de grens gaat er even af); onderaan krijgt ze de grens terug.
    drinken.style.maxHeight = '';
    if (!breed.matches) return;
    const gat = parseFloat(getComputedStyle(zij).rowGap) || 0;
    const minimum = notitie.offsetHeight - vak.offsetHeight + (parseFloat(getComputedStyle(vak).minHeight) || 0);
    const kaart_ = { e: { el: eten, h: eten.offsetHeight, rijen: eten.querySelectorAll('.maaltijd').length - 1 }, d: { el: drinken, h: drinken.offsetHeight, rijen: drinken.querySelectorAll('.dagdranklijst__rij').length }, s: { el: supplementen, h: supplementen.offsetHeight, rijen: supplementen.querySelectorAll('.momentrij').length - 1 } };
    const som = (lijst) => lijst.reduce((x, k) => x + kaart_[k].h, 0) + Math.max(0, lijst.length - 1) * gat;
    const rijenIn = (lijst) => lijst.reduce((x, k) => x + Math.max(0, kaart_[k].rijen), 0);
    // Alle indelingen: [links, rechts, zit de Notitie rechts]. De eerste twee zijn de standaard.
    const keuzes = [
      { l: ['e'], r: ['d', 's'], n: 'l', vast: true },
      { l: ['e'], r: ['d', 's'], n: 'r', vast: true },
      { l: ['e', 's'], r: ['d'], n: 'r', vast: false }, // leest rij voor rij nog als Eten, Drinken, Supplementen, Notitie
      { l: ['e', 'd'], r: ['s'], n: 'r', vast: false },
    ].map((k) => {
      const eigen = k.n === 'l' ? k.l : k.r;
      const andere = k.n === 'l' ? k.r : k.l;
      const nodig = som(eigen) + gat + minimum - som(andere); // > 0: de Notitie op haar minimum steekt zoveel uit
      const rek = nodig > 1 ? Math.min(REK_MAX, nodig / Math.max(1, rijenIn(andere))) : 0;
      const rest = nodig > 1 ? Math.max(0, nodig - rek * rijenIn(andere)) : 0;
      return { ...k, eigen, andere, nodig, rek, rest, hoogte: som(andere) - som(eigen) - gat };
    });
    const huidig = (k) => [...k.l].every((c) => kaart_[c].el.parentNode === links) && [...k.r].every((c) => kaart_[c].el.parentNode === zij);
    const vastgezet = raster.contains(document.activeElement);
    const lijst = vastgezet ? keuzes.filter((k) => huidig(k) && (k.n === 'r') === (notitie.parentNode === zij)) : keuzes;
    if (!lijst.length) return;
    // De Notitie past (op haar minimum steekt ze niet uit): eerst de standaard als de Notitie daar ruim is, anders de indeling waarin ze
    // het dichtst bij haar doel uitkomt. Past ze nergens (dat gebeurt alleen met de focus in het raster), dan de indeling die het minst uitsteekt.
    const passend = lijst.filter((k) => k.nodig <= 1);
    const ruimVast = passend.filter((k) => k.vast && k.hoogte >= NOTITIE_RUIM);
    const kies = ruimVast.length
      ? ruimVast.sort((a, b) => a.hoogte - b.hoogte)[0]
      : passend.length
        ? passend.sort((a, b) => Math.abs(a.hoogte - NOTITIE_DOEL) - Math.abs(b.hoogte - NOTITIE_DOEL) || Number(b.vast) - Number(a.vast))[0]
        : lijst.slice().sort((a, b) => a.nodig - b.nodig)[0];
    if (!vastgezet) {
      kies.l.forEach((c, i) => { if (links.children[i] !== kaart_[c].el) links.insertBefore(kaart_[c].el, links.children[i] ?? null); });
      kies.r.forEach((c, i) => { if (zij.children[i] !== kaart_[c].el) zij.insertBefore(kaart_[c].el, zij.children[i] ?? null); });
      const kolom = kies.n === 'l' ? links : zij;
      if (notitie.parentNode !== kolom) kolom.append(notitie);
      else if (notitie !== kolom.lastElementChild) kolom.append(notitie);
    }
    if (kies.nodig > 1) zet(kies.n === 'l' ? zij : links, kies.rek);
    // Staat Drinken bovenaan naast Eten, dan is ze nooit hoger dan Eten: wie veel soorten dronk, schuift binnenin de lijst (scherm-dagboek-dag.css).
    if (drinken.parentNode !== eten.parentNode && drinken === drinken.parentNode.firstElementChild) drinken.style.maxHeight = eten.offsetHeight + 'px';
  };
  const plan = () => {
    if (raf) return;
    raf = requestAnimationFrame(meet);
    wacht = setTimeout(meet, 120); // een achtergrondtab geeft geen frames: dan toch meten
  };
  const waarnemer = new ResizeObserver(plan);
  [raster, eten, drinken, supplementen].forEach((el) => waarnemer.observe(el));
  breed.addEventListener('change', plan);
  plan();
  return () => {
    waarnemer.disconnect();
    breed.removeEventListener('change', plan);
    cancelAnimationFrame(raf);
    clearTimeout(wacht);
  };
}

export function toon(houder, params = {}) {
  const datum = params.sleutel;
  const toekomst = isToekomst(datum);
  // R5-03: met een vangnet voor als de pagina verdwijnt voor het bewaren klaar is.
  const notitieBewaarder = uitgesteldBewaren((tekst) => zetNotitie(datum, tekst), 400, (tekst) => ({ soort: 'notitie', datum, tekst }));

  const opruimScherm = beheerScherm(houder, async (ctx) => {
    const [maaltijden, dag, ml, doel, dranken, schema, agenda, tijdstippen, glasMl, groottes, eigenDranken] = await Promise.all([
      leesMaaltijden(datum),
      leesDag(datum),
      totaalMl(datum),
      leesInstelling('drinken.dagdoelMl'),
      leesDranken(datum),
      schemaVanDag(datum),
      leesAgenda(datum, datum),
      innameTijdstippen(datum),
      leesInstelling('drinken.glasMl'),
      leesInstelling('drinken.groottes'),
      leesInstelling('drinken.eigen'),
    ]);
    const opent = !params.bladeren && eersteToon('dagboek:dag');

    const kop = bladerkop({
      titel: datumVoluit(datum), // BESLISSING 489: met het jaar; op een telefoon de korte vorm ("ma 16 november 2026"), de schermlezer hoort de volle
      titelKort: datumKortDag(datum),
      titelNaam: datumVoluit(datum),
      label: datum === vandaag() ? t('tab.vandaag') : undefined,
      opVorige: () => ga(`#/dagboek/dag/${plusDagen(datum, -1)}`),
      opVolgende: () => ga(`#/dagboek/dag/${plusDagen(datum, 1)}`),
    });

    // ---- Eten: de zes maaltijdregels, bewerkbaar en verwijderbaar op elke dag
    const ingevuld = Object.values(maaltijden).filter((m) => m && isIngevuld(m)).length;
    const eten = kaart(
      { klasse: 'maaltijden dag__eten kaart--licht-op', role: 'region', 'aria-label': t('dag.eten') },
      // 0.9.6: rechts in de kop, naast de stand, de knop Macro's: ze opent een blad met alle cijfers, zodat de kaart niet uitrekt
      // (eigenaar, 16 december 2026). Alleen op een dag met minstens een maaltijd met tekst.
      kaartkop({
        tegel: begripOpties('eten'),
        label: t('dag.eten'),
        eind: heeftMacros(maaltijden)
          ? h('span', { class: 'dag__etenkop' }, h('span', {}, t('week.maaltijdStand', { aantal: ingevuld })), macroKnop(() => openDagMacros(datum, maaltijden), 'dag__macroknop'))
          : t('week.maaltijdStand', { aantal: ingevuld }),
      }),
      ...maaltijdenRijen({ datum, maaltijden, alleenLezen: toekomst }),
    );

    // ---- Drinken: de stand, de voortgangsbaan, een tik per drank en de dranken van die dag (weghalen kan met Ongedaan maken)
    const baan = drinkbaan(doel > 0 ? ml / doel : 0, doel > 0 && ml >= doel);
    // De dranken staan in de drankbaan (schermen/drankbaan.js): zes naast elkaar per bladzijde, opzij vegen voor de volgende.
    const tegelBaan = drankbaan({ sleutel: 'dagboek', vorm: 'dag', glas: glasMl, groottes, eigen: eigenDranken, datum: () => datum, uit: toekomst });
    const toevoegen = tegelBaan.el;
    // De teller met zijn pijltjes staat op elke breedte gecentreerd onder de tegels (BESLISSING van de eigenaar, 29 november 2026).
    const tellerOnder = h('div', { class: 'drankstippen-onder' }, tegelBaan.stippen);
    // De dranken van de dag als één rij per soort ("Water  8x · 2 l"); de knop rechts haalt er één van die soort weg (met Terugzetten).
    const groepen = DRANKSOORTEN.map((soort) => {
      const van = dranken.filter((d) => d.soort === soort);
      return { soort, aantal: van.length, ml: van.reduce((som, d) => som + d.ml, 0), laatste: van.at(-1) };
    }).filter((g) => g.aantal > 0);
    // Eigen dranken: één rij per naam, na de vaste soorten.
    for (const naam of [...new Map(dranken.filter((d) => d.soort === 'eigen').map((d) => [String(d.naam).toLowerCase(), d.naam])).values()]) {
      const van = dranken.filter((d) => d.soort === 'eigen' && String(d.naam).toLowerCase() === naam.toLowerCase());
      groepen.push({ soort: 'eigen', naam, aantal: van.length, ml: van.reduce((som, d) => som + d.ml, 0), laatste: van.at(-1) });
    }
    const naamVan = (g) => g.naam ?? t('drank.' + g.soort);
    const lijst = groepen.length
      ? h(
          'ul',
          { class: 'dagdranklijst' },
          ...groepen.map((g) =>
            h(
              'li',
              { class: 'dagdranklijst__rij', dataset: { soort: g.soort } },
              g.soort === 'eigen' ? lettertegel(g.naam) : icoontegel(DRANKICOON[g.soort], 'drank'),
              h('span', { class: 'dagdranklijst__naam' }, naamVan(g)),
              h('span', { class: 'dagdranklijst__stand cijfer t-gedempt' }, t('dag.drankStand', { aantal: g.aantal, hoeveelheid: opmaakLiter(g.ml) })),
              toekomst
                ? null
                : icoonknop(ICOON.weghalen.naam, {
                    label: t('dag.drankWeg', { naam: naamVan(g).toLowerCase() }),
                    klasse: 'drank__weg',
                    opKlik: () => {
                      verwijderDrank(g.laatste.id);
                      strook(t('drinken.weggehaald'), { duur: 6000, actie: { label: t('drinken.terugzetten'), opKlik: () => zetDrankTerug(g.laatste) } });
                    },
                  }),
            ),
          ),
        )
      : h('p', { class: 't-klein t-gedempt dagdranken__leeg' }, t(datum === vandaag() ? 'drinken.leeg' : 'drinken.leegDag')); // R2-11: "vandaag" alleen op vandaag
    const drinken = kaart(
      { klasse: 'dag__drinken kaart--licht-op', role: 'region', 'aria-label': t('tab.drinken') },
      kaartkop({ tegel: begripOpties('drinken'), label: t('tab.drinken'), eind: h('span', { class: 'dag__drinkkop' }, h('span', {}, t('drinken.stand', { liter: opmaakLiter(ml), doel: opmaakLiter(doel) }))) }),
      baan,
      toevoegen,
      tellerOnder,
      groepen.length ? scrolAanwijzing(lijst) : lijst, // een lange lijst schuift binnenin, met een aanwijzing onderaan
    );

    // ---- Supplementen: de drie momenten met elk één vinkvak; de stand telt momenten ("2 van 3")
    const momenten = schema.momenten;
    const klaar = momenten.filter((m) => m.items.every((i) => i.genomen)).length;
    const alleKlaar = momenten.length > 0 && klaar === momenten.length;
    const spuiten = agenda[datum] ?? []; // de geplande beurt van een periodiek supplement, onder de dagelijkse momenten (BESLISSING 208)
    // De geplande spuit is een eigen rij, gebouwd als een moment: spuit-tegel, naam, de beurt eronder en rechts hetzelfde vinkvak.
    const spuitRij = (x) => {
      const afgevinkt = x.status === 'afgevinkt';
      const kanAfvinken = datum <= vandaag(); // BESLISSING 286: een afgevinkte beurt is hier ook terug te zetten
      const regel = afgevinkt ? t('agenda.afgevinkt') : [t('agenda.kop'), x.hoeveelheid].filter(Boolean).join(' · ');
      const el = h(
        'button',
        { type: 'button', class: ['vinkvak momentrij licht-op-icoon dag__spuit', afgevinkt && 'is-klaar'], role: 'checkbox', 'aria-checked': String(afgevinkt), 'aria-label': `${t('agenda.afvinken')}: ${x.naam}`, disabled: !kanAfvinken, dataset: { spuit: String(x.supplementId) } },
        begripTegel(x.spuit ? 'spuit' : 'supplementen'), // het spuitje alleen bij een spuit (BESLISSING 275)
        h('span', { class: 'momentrij__tekst' }, h('span', { class: 'rij__titel' }, x.naam), h('span', { class: 'rij__sub' }, regel)),
        h('span', { class: 'vinkvak__vak', 'aria-hidden': 'true' }, h('span', { class: 'vinkje' })),
      );
      if (kanAfvinken) {
        el.addEventListener('click', () => {
          tril();
          zetBeurt({ datum, supplementId: x.supplementId, naam: x.naam, genomen: !afgevinkt, spuit: x.spuit });
        });
      }
      return el;
    };
    // De stand ("1 van 3") is tegelijk de weg naar alle supplementen van die dag: zo kost de link geen eigen regel.
    const stand_ = t('supplementen.momentStand', { genomen: klaar, totaal: momenten.length });
    const naarSupp = h(
      'button',
      { type: 'button', class: 'dag__meer cijfer', title: t('dag.supplementenBekijken'), 'aria-label': `${stand_}. ${t('dag.supplementenBekijken')}`, onclick: () => ga(`#/supplementen/${datum}`) },
      stand_,
      begripIcoon('volgende', { grootte: 14 }),
    );
    const supplementen = kaart(
      { klasse: 'dag__supplementen kaart--licht-op', role: 'region', 'aria-label': t('tab.supplementen') },
      kaartkop({ tegel: begripOpties('supplementen'), label: t('tab.supplementen'), eind: momenten.length ? naarSupp : null }),
      ...(momenten.length || spuiten.length
        ? [h('div', { class: 'dag__momenten' }, ...momenten.map((m) => momentRij({ moment: m.moment, items: m.items, datum, alleenLezen: toekomst, tijdstip: tijdstippen?.[m.moment] })), ...spuiten.map(spuitRij))]
        : [legeToestand({ tekst: t('supplementen.leeg'), actie: { label: t('supplementen.eerste'), opKlik: () => ga('#/supplementen') } })]),
    );

    // ---- Notitie
    const vak = tekstvak({ waarde: dag.notitie, plaats: t('dag.notitiePlaats'), label: t('dag.notitie'), rijen: 7, uitgeschakeld: toekomst, opWijzig: (v) => notitieBewaarder.plan(v) });
    vak.maxLength = MAX_LENGTE.notitie;
    vak.addEventListener('blur', () => notitieBewaarder.nu());
    const notitie = kaart({ klasse: 'dag__notitie kaart--licht-op' }, kaartkop({ tegel: begripOpties('notitie'), label: t('dag.notitieTitel') }), vak);

    // Op een groot scherm twee onafhankelijke kolommen: links Eten en daaronder de Notitie (die de resterende hoogte vult), rechts Drinken en
    // Supplementen; op een telefoon één kolom: Eten, Drinken, Supplementen, Notitie.
    // Er staat niets anders: de dag bestaat uit haar vier eigen kaarten, in twee even hoge kolommen.
    const links = h('div', { class: 'dag__links' }, eten, notitie);
    const zij = h('div', { class: 'dag__zij' }, drinken, supplementen);
    const kaarten = [eten, drinken, supplementen, notitie];
    if (opent) komOp(kaarten, { stap: 90 });
    // Een dag waarop alle momenten net afgevinkt zijn: het tegeltje bloeit één keer op.
    if (eerderKlaar.has(datum) && !eerderKlaar.get(datum) && alleKlaar) bloeiOp(supplementen.querySelector('.tegel'));
    eerderKlaar.set(datum, alleKlaar);

    const raster = h('div', { class: 'raster dag__raster is-meet' }, links, zij);
    ctx.opruim(verdeelKolommen({ raster, links, zij, eten, drinken, supplementen, notitie, vak }));
    const inhoud = h(
      'div',
      { class: 'stapel dag' },
      kop,
      toekomst ? h('p', { class: 'dag__toekomst t-cursief' }, t('dag.toekomst')) : null,
      raster,
    );
    if (params.bladeren) vervaag(inhoud);
    return inhoud;
  });
  const stopHaken = haakUitleg(houder, { haken: [['.dag__eten','dag-stand'],['.dag__drinken','dag-drinken'],['.dag__supplementen','dag-supplementen'],['.dag__notitie','dag-notitie']] });
  return () => {
    stopHaken();
    opruimScherm();
  };
}
