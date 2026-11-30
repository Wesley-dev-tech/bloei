// 0.8.7: de ronde knoppen rechtsboven (rondleiding, delen, huisje, tandwiel en in het Dagboek de knop Vandaag) zijn op elk tabblad even groot
// als op Vandaag: op een telefoon een zichtbare cirkel van 36 px met een icoon van 16 px. Voordien stonden de iconen op de andere tabbladen op 20 px.
import { test, expect } from '@playwright/test';

const TABBLADEN = ['vandaag', 'dagboek', 'drinken', 'supplementen', 'gewicht', 'meer'];
const KNOPPEN = '#scherm :is(.schermkop__acties, .dagboek__acties) > .icoonknop, #scherm .vandaag__begroeting > .knop.begroeting__delen';

for (const breed of [320, 360, 390, 430]) {
  test(`Kop op ${breed} px: de ronde knoppen en hun iconen zijn op elk tabblad even groot`, async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: breed, height: 800 });
    const gemeten = [];
    for (const tab of TABBLADEN) {
      await page.goto(`./#/${tab}`);
      await page.locator(`#scherm[data-scherm^="${tab}"]`).waitFor({ state: 'attached' });
      await page.locator('#scherm .schermkop__uitleg').first().waitFor({ state: 'visible' }); // de rondleiding voegt het vraagteken als laatste toe
      await page.waitForTimeout(400);
      const knoppen = await page.locator(KNOPPEN).evaluateAll((lijst) =>
        lijst
          .filter((k) => k.getClientRects().length > 0)
          .map((k) => {
            const s = getComputedStyle(k);
            const r = k.getBoundingClientRect();
            const i = k.querySelector('.icoon')?.getBoundingClientRect();
            return {
              naam: k.getAttribute('aria-label') || k.textContent.trim(),
              cirkel: Math.round(r.width - 2 * parseFloat(s.borderLeftWidth)),
              icoon: i ? Math.round(i.width) : null,
            };
          }),
      );
      expect(knoppen.length, `${tab}: knoppen in de kop`).toBeGreaterThan(1);
      for (const k of knoppen) gemeten.push({ tab, ...k });
      // geen titel met drie puntjes naast de knoppen
      const afgekapt = await page.locator('#scherm :is(.schermkop__titel, .dagboek__titel)').evaluateAll((l) => l.some((e) => e.scrollWidth > e.clientWidth + 1));
      expect(afgekapt, `${tab}: de titel is afgekapt`).toBe(false);
    }
    const tekst = JSON.stringify(gemeten);
    for (const k of gemeten) {
      expect(k.cirkel, `${k.tab} ${k.naam}: cirkel ${tekst}`).toBe(36);
      expect(k.icoon, `${k.tab} ${k.naam}: icoon ${tekst}`).toBe(16);
    }
  });
}
