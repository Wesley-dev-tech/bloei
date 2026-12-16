// De macro's in de gegevenslaag (data/macros.js, 0.9.6): wat er naar de Worker (POST /macros) gaat, in stukken, en dat een bewaarde inschatting
// blijft gelden tot de tekst van de maaltijd verandert. fetch is hier een nabootsing: er gaat niets naar buiten.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { db, openDb } from '../../src/data/db.js';
import { plusDagen, vandaag } from '../../src/kern/datum.js';
import { bewaarMaaltijd, leesMaaltijden } from '../../src/data/maaltijden.js';
import { leesPeriode, schatDag, schatPeriode, zetMacrosAdres } from '../../src/data/macros.js';
import { leesVerslag } from '../../src/data/verslag.js';
import { MAX_PER_VRAAG } from '../../src/logica/macros.js';

const dag = (n) => plusDagen(vandaag(), n);
let vragen;

beforeEach(async () => {
  await db.delete();
  await openDb();
  vragen = [];
  zetMacrosAdres('https://dienst.voorbeeld.test/macros');
  vi.stubGlobal('fetch', async (adres, opties) => {
    const lijf = JSON.parse(opties.body);
    vragen.push({ adres, lijf });
    const maaltijden = Object.fromEntries(lijf.maaltijden.map((m) => [m.id, { koolhydraten: 10, eiwitten: 5, vetten: 2, energie: 78 }]));
    return { ok: true, json: async () => ({ maaltijden }) };
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('macro\'s bewaren en vragen', () => {
  test('een dag: een vraag zonder datum, daarna bewaard; een nieuwe tekst vraagt opnieuw', async () => {
    await bewaarMaaltijd(dag(-1), 'ontbijt', { tekst: 'havermout', tijd: '08:00' });
    await bewaarMaaltijd(dag(-1), 'avondmaal', { tekst: 'pasta', tijd: '18:00' });
    const eerst = await schatDag(dag(-1), await leesMaaltijden(dag(-1)));
    expect(eerst.som).toEqual({ koolhydraten: 20, eiwitten: 10, vetten: 4, energie: 156 });
    expect(vragen).toHaveLength(1);
    expect(vragen[0].adres).toBe('https://dienst.voorbeeld.test/macros');
    expect(JSON.stringify(vragen[0].lijf)).not.toContain(dag(-1));
    await schatDag(dag(-1), await leesMaaltijden(dag(-1)));
    expect(vragen).toHaveLength(1); // bewaard: niets opnieuw gevraagd
    await bewaarMaaltijd(dag(-1), 'avondmaal', { tekst: 'pasta met kip' });
    await schatDag(dag(-1), await leesMaaltijden(dag(-1)));
    expect(vragen).toHaveLength(2);
    expect(vragen[1].lijf.maaltijden).toEqual([{ id: 'm0', soort: 'avondmaal', tekst: 'pasta met kip' }]);
  });

  test('een lange periode gaat in stukken van hoogstens MAX_PER_VRAAG', async () => {
    for (let i = 1; i <= 12; i += 1) for (const soort of ['ontbijt', 'middagmaal', 'avondmaal']) await bewaarMaaltijd(dag(-i), soort, { tekst: `${soort} ${i}`, tijd: '12:00' });
    const dagen = await schatPeriode(dag(-12), dag(-1));
    expect(dagen.size).toBe(12);
    expect([...dagen.values()].every((d) => d.som?.koolhydraten === 30)).toBe(true);
    expect(vragen.map((v) => v.lijf.maaltijden.length)).toEqual([MAX_PER_VRAAG, 36 - MAX_PER_VRAAG]);
    const gelezen = await leesPeriode(dag(-12), dag(-1));
    expect([...gelezen.values()].every((d) => d.volledig)).toBe(true);
  });

  test('lukt de vraag niet, dan geen halve som, en het verslag krijgt geen macro\'s', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false }));
    await bewaarMaaltijd(dag(-1), 'ontbijt', { tekst: 'havermout', tijd: '08:00' });
    const { som } = await schatDag(dag(-1), await leesMaaltijden(dag(-1)));
    expect(som).toBeNull();
    const verslag = await leesVerslag({ van: dag(-1), tot: dag(-1), onderdelen: { eten: true } });
    expect(verslag.dagen[0].eten[0].macros).toBeNull();
  });

  test('het verslag leest de bewaarde inschatting per maaltijd', async () => {
    await bewaarMaaltijd(dag(-1), 'ontbijt', { tekst: 'havermout', tijd: '08:00' });
    await schatPeriode(dag(-1), dag(-1));
    const verslag = await leesVerslag({ van: dag(-1), tot: dag(-1), onderdelen: { eten: true } });
    expect(verslag.dagen[0].eten[0].macros).toEqual({ koolhydraten: 10, eiwitten: 5, vetten: 2, energie: 78 });
  });
});
