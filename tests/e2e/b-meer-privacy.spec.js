// 0.9.3: de knop Privacy op de kaart Over en de privacyverklaring in een blad (de kaart Privacy van BESLISSING 339 is weg). BESLISSING 345: Algemeen, Gewicht en Favorieten van 960 tot 1440 px
// (kolommen eindigen gelijk, geen leeg vlak in het voorbeeld, geen uitgerekte rij) en Badges op Algemeen met alle badges behaald.
import { test, expect } from '@playwright/test';
import { vasteKlok } from './vaste-klok.js';
import { ALLE_BADGES } from '../../src/logica/badgeregels.js';
import { afbrekingen } from './r-meting.js';
import { zaaiAlgemeen, meetLegeVlakken } from './r-algemeen-gegevens.js';

const ALLE = ALLE_BADGES.map((b) => b.id);

async function begin(page, route, soort, ids = ALLE) {
  await page.goto('./#/vandaag');
  await expect(page.locator('#scherm[data-scherm]')).toBeAttached();
  await zaaiAlgemeen(page, soort, ids);
  await page.goto('./#/' + route);
  await expect(page.locator('#scherm h1').first()).toBeVisible();
  await page.waitForTimeout(2000);
}

test('Algemeen: Over heeft de knop Privacy, die de privacyverklaring opent; er is geen kaart Privacy meer', async ({ page }) => {
  await begin(page, 'meer', 'gewoon');
  await expect(page.locator('.meer__raster > .privacy')).toHaveCount(0);
  const knoppen = page.locator('.over .over__acties > .knop');
  await expect(knoppen).toHaveText(['Wat is er nieuw', 'Privacy', 'Profiel verwijderen']);
  await page.locator('.over__privacy').click();
  const blad = page.locator('.privacyblad__blad dialog[open]');
  await expect(blad).toBeVisible();
  await expect(blad.locator('.dialoog__titel')).toHaveText('Privacy');
  for (const kop of ['Wie is verantwoordelijk', 'Wat op je toestel blijft', 'Wat je toestel verlaat', 'Waarom dat mag', 'Moet je gegevens geven', 'Buiten de Europese Unie', 'Hoe lang', 'Cookies', 'Vergrendeling en veiligheid', 'Je rechten', 'Een klacht', 'Als er iets verandert']) {
    await expect(blad.locator('.privacyblad__kop', { hasText: kop })).toHaveCount(1);
  }
  await expect(blad).toContainText('Gegevensbeschermingsautoriteit');
  // het blad houdt zijn vorm: de tekst schuift binnenin, de knop Sluiten blijft in beeld
  const m = await page.evaluate(() => { const r = document.querySelector('.privacyblad'); return { schuift: r.scrollHeight > r.clientHeight, sluit: !!document.querySelector('.privacyblad__blad .dialoog__acties .knop') }; });
  expect(m).toEqual({ schuift: true, sluit: true });
  await blad.getByRole('button', { name: 'Sluiten' }).last().click();
  await expect(page.locator('.privacyblad__blad')).toHaveCount(0);
  // "Profiel verwijderen" staat op één plaats: in Over
  await expect(page.getByRole('button', { name: 'Profiel verwijderen' })).toHaveCount(1);
});

// 0.9.3: met de derde knop wordt Over niet hoger dan voordien. Vanaf 1180 px staan de drie op één regel; tussen 720 en 1180 px op twee regels
// (Wat is er nieuw en Privacy, dan Profiel verwijderen), zoals de twee knoppen daar al stonden. Op een telefoon onder elkaar, zonder dat ze raken.
for (const [breedte, hoogte, regels] of [[1690, 1230, 1], [1440, 900, 1], [1280, 800, 1], [1180, 820, 1], [820, 1180, 2], [390, 844, 3]]) {
  test(`Over ${breedte}: de knoppen staan op ${regels} regel(s) en raken elkaar niet`, async ({ page }) => {
    await page.setViewportSize({ width: breedte, height: hoogte });
    await begin(page, 'meer', 'gewoon');
    const m = await page.evaluate(() => [...document.querySelectorAll('.over__acties > .knop')].map((k) => { const r = k.getBoundingClientRect(); return { top: Math.round(r.top), onder: r.bottom, links: r.left, rechts: r.right, hoogte: r.height }; }));
    expect(new Set(m.map((k) => k.top)).size).toBe(regels);
    for (const k of m) expect(k.hoogte, 'tikvlak minstens 44 px').toBeGreaterThanOrEqual(44);
    for (let i = 1; i < m.length; i++) if (m[i].top === m[i - 1].top) expect(m[i].links - m[i - 1].rechts, 'ruimte tussen twee knoppen op één regel').toBeGreaterThanOrEqual(8);
  });
}

for (const [breedte, hoogte] of [[1690, 1230], [1440, 900], [1280, 800], [1180, 820], [820, 1180], [390, 844]]) {
  test.describe(`Algemeen ${breedte}x${hoogte}`, () => {
    test.use({ viewport: { width: breedte, height: hoogte }, hasTouch: breedte < 720, isMobile: breedte < 720 });
    for (const soort of ['leeg', 'vol']) {
      test(`elke rij kaarten eindigt gelijk en heeft geen leeg vlak (${soort})`, async ({ page }) => {
        await begin(page, 'meer', soort);
        const m = await page.evaluate(() => {
          const kaarten = [...document.querySelectorAll('.meer__raster > .kaart')].map((k) => { const r = k.getBoundingClientRect(); return { naam: [...k.classList].find((c) => c !== 'kaart') ?? 'kaart', top: Math.round(r.top + scrollY), onder: r.bottom + scrollY, links: Math.round(r.left) }; });
          const rijen = {};
          for (const k of kaarten) (rijen[k.top] ??= []).push(k);
          return Object.values(rijen).map((r) => ({ namen: r.map((k) => k.naam).join(' | '), verschil: Math.max(...r.map((k) => k.onder)) - Math.min(...r.map((k) => k.onder)), aantal: r.length }));
        });
        for (const rij of m) expect(rij.verschil, `rij ${rij.namen} eindigt gelijk`).toBeLessThanOrEqual(2);
        // twee kaarten naast elkaar op 720 px en breder, één kolom daaronder; drie rijen van twee (0.9.3: de kaart Privacy is weg)
        if (breedte >= 720) expect(m.map((r) => r.aantal)).toEqual([2, 2, 2]);
        else expect(m.every((r) => r.aantal === 1)).toBe(true);
        const gaten = await page.evaluate(meetLegeVlakken, '.meer__raster');
        // De kaart Naam en profielfoto heeft vanaf 1440 px een ruimte van 41 px onder de foto: ze bestond al en die breedte verandert niet (BESLISSING 345).
        const slecht = gaten.filter((k) => k.gat > 34 && !(soort === 'leeg' && /favorieten|badge/.test(k.naam)) && !(breedte >= 1440 && /meer__profiel/.test(k.naam))).map((k) => `${k.naam}: ${Math.round(k.gat)} px tussen ${k.tussen}`);
        expect(slecht, 'leeg vlak in een kaart').toEqual([]);
        // Over: elke regel binnen de kaart en geen afgebroken woord
        expect(await afbrekingen(page, '.over')).toEqual([]);
      });
    }
  });
}

// BESLISSING 345: Gewicht en Favorieten van 960 tot 1440 px, met een lege, een gewone en een volle gebruiker.
for (const breedte of [960, 1024, 1180, 1280, 1366, 1439]) {
  test.describe(`Instellingen Gewicht en Favorieten ${breedte}`, () => {
    test.use({ viewport: { width: breedte, height: 900 } });
    for (const [route, soorten] of [['meer/gewicht', ['leeg', 'gewoon']], ['meer/favorieten', ['leeg', 'gewoon', 'vol']]]) {
      for (const soort of soorten) {
        test(`${route} (${soort}): kolommen gelijk, geen leeg vlak, geen uitgerekte rij`, async ({ page }) => {
          await begin(page, route, soort);
          const m = await page.evaluate(() => {
            // het laatste blok van elke kolom (links de kaart of "Goed om te weten", rechts het voorbeeld of "Goed om te weten" eronder)
            const zijde = document.querySelector('.instel__voorbeeld');
            return { links: document.querySelector('.instel__lijst').lastElementChild.getBoundingClientRect().bottom, rechts: zijde.lastElementChild.getBoundingClientRect().bottom, rijen: [...zijde.querySelectorAll('.rij')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect().height), balans: document.querySelector('.instelscherm').classList.contains('is-balans') };
          });
          expect(m.balans, 'de balans is actief').toBe(true);
          expect(Math.abs(m.links - m.rechts), 'beide kolommen eindigen op dezelfde lijn').toBeLessThanOrEqual(2);
          expect(Math.max(0, ...m.rijen), 'geen uitgerekte rij').toBeLessThanOrEqual(80.5);
          const gaten = await page.evaluate(meetLegeVlakken, '.instel__voorbeeld');
          expect(Math.max(0, ...gaten.map((k) => k.gat)), 'leeg vlak in het voorbeeld').toBeLessThanOrEqual(32);
        });
      }
    }
  });
}

// Vanaf 1440 px verandert er niets: de balans doet niet mee.
test.describe('Instellingen op 1440 px', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  for (const route of ['meer/gewicht', 'meer/favorieten']) {
    test(`${route}: geen balans, "Goed om te weten" links`, async ({ page }) => {
      await begin(page, route, 'gewoon');
      expect(await page.evaluate(() => document.querySelector('.instelscherm').classList.contains('is-balans'))).toBe(false);
      expect(await page.evaluate(() => document.querySelector('.instel__weetjes').parentElement.classList.contains('instel__lijst'))).toBe(true);
    });
  }
});

// Alle badges behaald: de medaille staat naast haar tekst over de volle breedte van de kaart.
for (const [breedte, hoogte] of [[1690, 1230], [1180, 820], [820, 1180], [390, 844]]) {
  test.describe(`Badges ${breedte}x${hoogte}`, () => {
  test.use({ viewport: { width: breedte, height: hoogte }, hasTouch: breedte < 720, isMobile: breedte < 720 });
  test('met alle badges behaald staat de medaille naast haar tekst, zonder leeg vak', async ({ page }) => {
    await begin(page, 'meer', 'vol');
    const kaart = page.locator('.meer__badges');
    await expect(kaart.locator('.meer__allebehaald')).toHaveText(`Alle ${ALLE_BADGES.length} badges behaald.`); // het aantal volgt de app (126 sinds 0.5.8)
    const m = await page.evaluate(() => {
      const k = document.querySelector('.meer__badges').getBoundingClientRect();
      const label = document.querySelector('.meer__medaillelabel');
      const lh = parseFloat(getComputedStyle(label).lineHeight) || parseFloat(getComputedStyle(label).fontSize) * 1.3;
      const medaille = document.querySelector('.meer__badges .medaille--groot').getBoundingClientRect();
      const regel = document.querySelector('.meer__allebehaald').getBoundingClientRect();
      const naam = document.querySelector('.meer__badges .medaille-bijschrift__naam').getBoundingClientRect();
      return { labelRegels: Math.round(label.getBoundingClientRect().height / lh), links: medaille.right <= naam.left + 1, naastElkaar: Math.abs((naam.top + regel.bottom) / 2 - (medaille.top + medaille.bottom) / 2) < 30, rechts: naam.left - k.left };
    });
    expect(m.labelRegels, '"Laatst behaald" op één regel').toBe(1);
    expect(m.links, 'de medaille staat links van haar naam').toBe(true);
    expect(m.naastElkaar, 'de tekst staat midden naast de medaille').toBe(true);
    expect(await afbrekingen(page, '.meer__badges')).toEqual([]);
  });
  });
}

// BESLISSING 296: de grafiek in het voorbeeld van de instellingen Gewicht is statisch: inert, geen tabstop, een klik doet niets.
test('Instellingen Gewicht: de grafiek in het voorbeeld is inert (geen tabstop, een klik kiest geen punt)', async ({ page }) => {
  // Vaste klok (do 12 november 2026, 12:00): de wegingen hieronder worden gezaaid vanaf de maandag van "deze week" in de pagina.
  //
  await vasteKlok(page, { stil: true });
  await page.goto('./#/vandaag');
  await expect(page.locator('#scherm[data-scherm]')).toBeAttached();
  await zaaiAlgemeen(page, 'gewoon', ['eerste-favoriet', 'dag-rond']);
  await page.evaluate(() => new Promise((klaar) => {
    const o = indexedDB.open('bloei-dagboek');
    o.onsuccess = () => {
      const tx = o.result.transaction('wegingen', 'readwrite');
      const d = new Date();
      d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      for (let i = 0; i < 5; i++) {
        const x = new Date(d);
        x.setDate(x.getDate() - 7 * i);
        const s = x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
        tx.objectStore('wegingen').put({ week: s, datum: s, kg: 70 - i * 0.6, voorbeeld: false, gewijzigdOp: Date.now() });
      }
      tx.oncomplete = () => { o.result.close(); klaar(); };
    };
  }));
  await page.goto('./#/meer/gewicht');
  const echt = page.locator('.gewvoorbeeld__echt');
  await expect(echt).toHaveCount(1);
  await expect(echt).toHaveAttribute('inert', '');
  await expect(echt).toHaveAttribute('aria-hidden', 'true');
  const voor = await echt.innerHTML();
  // De klik moet echt op de grafiek vallen. Een klik met force op een vaste plek viel op 390 px soms op de tabbalk (de grafiek
  // begon op y = 760, de klik op y = 800 opende Dagboek) en wachtte dan 90 s op een grafiek die niet meer bestond.
  await echt.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  let vorige = '';
  await expect.poll(async () => { const r = JSON.stringify(await echt.boundingBox()); const stil = r === vorige; vorige = r; return stil; }).toBe(true);
  const vak = await echt.boundingBox();
  const punt = { x: vak.x + 40, y: vak.y + vak.height / 2 };
  expect(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.gewvoorbeeld'), punt), 'het klikpunt ligt in het voorbeeld, niet onder de tabbalk').toBe(true);
  const hash = await page.evaluate(() => location.hash);
  await page.mouse.click(punt.x, punt.y);
  await page.evaluate(() => new Promise((klaar) => requestAnimationFrame(() => requestAnimationFrame(klaar)))); // de klik is verwerkt en getekend
  expect(await page.evaluate(() => location.hash)).toBe(hash);
  expect(await echt.innerHTML(), 'een klik verandert niets').toBe(voor);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.gewvoorbeeld__echt')), 'geen tabstop in de grafiek').toBe(false);
  }
});

// BESLISSING 568 en 569 (vervangen 361 en 557): de tekst staat als blok in het midden van haar tegel (een regel in het midden, twee regels vullen de tegel),
// een tekst van drie of meer regels begint bij de bovenrand, en de tekst steekt nooit boven de tegel uit. De bovenkant van de hoofdletters wordt geschat met
// een Range over het eerste teken plus 0,37 x de lettergrootte (zoals op het scherm Uitleg); die schatting ligt door de halve regelafstand 4 tot 5 px onder
// de echte inkt, dus de grens is 6 px. De exacte stand van de inkt meet x-weetjes-uitlijning.spec.js op pixels.
const lijnMeting = () =>
  [...document.querySelectorAll('.instel__weetjesrij .weetje')]
    .filter((e) => e.offsetParent)
    .map((e) => {
      const t = e.querySelector('.weetje__tekst');
      if (!t?.firstChild || t.firstChild.nodeType !== 3 || e.classList.contains('weetje--link')) return null;
      const alle = document.createRange();
      alle.selectNodeContents(t);
      const regels = new Set([...alle.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
      const g = document.createRange();
      g.setStart(t.firstChild, 0);
      g.setEnd(t.firstChild, 1);
      const tegel = e.firstElementChild.getBoundingClientRect();
      const eerste = g.getBoundingClientRect();
      const letters = eerste.top + 0.37 * parseFloat(getComputedStyle(t).fontSize);
      const blok = [...alle.getClientRects()].filter((r) => r.width > 0);
      const blokMidden = (Math.min(...blok.map((r) => r.top)) + Math.max(...blok.map((r) => r.bottom))) / 2;
      return { regels, verschil: Math.round((letters - tegel.top) * 10) / 10, middenVerschil: Math.round((blokMidden - (tegel.top + tegel.bottom) / 2) * 10) / 10 };
    })
    .filter(Boolean);

for (const [breedte, hoogte] of [[1690, 1230], [1440, 900], [1280, 800], [820, 1180], [390, 844]]) {
  test.describe(`Tegel en tekst ${breedte}`, () => {
    test.use({ viewport: { width: breedte, height: hoogte }, hasTouch: breedte < 720, isMobile: breedte < 720 });
    // Vergrendeling bouwt zijn blok "Goed om te weten" zelf (src/vergrendeling/scherm.js, niet van deze bouwer): daar staat BESLISSING 361 en 362 nog open.
    for (const route of ['meer/instellingen', 'meer/gewicht', 'meer/profiel', 'meer/favorieten']) {
      test(`${route}: "Goed om te weten" heeft een kop met lijn eronder en uitgelijnde tegels`, async ({ page }) => {
        await begin(page, route, 'gewoon');
        const m = await page.evaluate(lijnMeting);
        for (const x of m) {
          expect(x.verschil, `de tekst steekt niet boven de tegel uit (${x.verschil} px)`).toBeGreaterThanOrEqual(-2);
          if (x.regels >= 3) expect(x.verschil, `drie of meer regels beginnen bij de tegelrand (${x.verschil} px)`).toBeLessThanOrEqual(6);
          else expect(Math.abs(x.middenVerschil), `${x.regels} regel(s) als blok in het midden van de tegel (${x.middenVerschil} px)`).toBeLessThanOrEqual(2);
        }
        if (route === 'meer/vergrendeling') return; // dit blok bouwt src/vergrendeling/scherm.js zelf (BESLISSING 362 staat daar nog open)
        const kop = await page.evaluate(() => {
          const k = document.querySelector('.instel__weetjes > .kaartkop');
          if (!k) return null;
          const cs = getComputedStyle(k);
          const rij = document.querySelector('.instel__weetjes .instel__weetjesrij').getBoundingClientRect();
          const kr = k.getBoundingClientRect();
          return { tegel: !!k.querySelector('.tegel'), lijn: cs.borderBottomWidth, titelNaarLijn: parseFloat(cs.paddingBottom), lijnNaarWeetje: Math.round(rij.top - kr.bottom) };
        });
        expect(kop, 'een kaartkop in het blok').not.toBeNull();
        expect(kop.tegel).toBe(true);
        expect(kop.lijn).toBe('1px');
        expect(kop.titelNaarLijn).toBe(8);
        expect(kop.lijnNaarWeetje).toBeGreaterThanOrEqual(11);
        expect(kop.lijnNaarWeetje).toBeLessThanOrEqual(13);
      });
    }
  });
}
