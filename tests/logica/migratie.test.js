// Migratie van schema 1 rechtstreeks naar schema 3: alle oude gegevens blijven staan, de nieuwe stores werken.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, test } from 'vitest';

describe('database schema 1 naar 3', () => {
  test('alle oude gegevens blijven staan en de nieuwe stores werken', async () => {
    // Een database zoals de app van vóór stap 15 hem maakte: Dexie-versie 1 (IndexedDB-versie 10).
    const oud = new Dexie('bloei-dagboek');
    oud.version(1).stores({
      dagen: 'datum',
      maaltijden: '[datum+soort], datum, soort',
      fotos: '++id',
      dranken: '++id, datum',
      wegingen: 'week, datum',
      favorieten: '++id, &sleutel',
      badges: 'id',
      instellingen: 'sleutel',
    });
    await oud.open();
    await oud.table('dagen').put({ datum: '2026-11-10', notitie: 'oud', stemming: 4, energie: 3, doelGehaald: true, voorbeeld: false, gewijzigdOp: 1 });
    // macros: de inschatting die 0.9.6 bij een maaltijd bewaarde (schema 7 wist ze)
    await oud.table('maaltijden').put({ datum: '2026-11-10', soort: 'ontbijt', tijd: '08:00', tekst: 'havermout', fotoId: null, gevoel: 4, voorbeeld: false, gewijzigdOp: 1, macros: { tekst: 'havermout', methode: 4, koolhydraten: 40, eiwitten: 8, vetten: 6, energie: 250, zeker: true } });
    await oud.table('maaltijden').put({ datum: '2026-11-10', soort: 'middagmaal', tijd: '12:00', tekst: '', fotoId: null, gevoel: 3, voorbeeld: false, gewijzigdOp: 1 });
    await oud.table('dranken').add({ datum: '2026-11-10', tijdstip: 5, soort: 'water', ml: 250, voorbeeld: false });
    await oud.table('wegingen').put({ week: '2026-11-09', datum: '2026-11-10', kg: 68.4, voorbeeld: false, gewijzigdOp: 1 });
    await oud.table('favorieten').add({ tekst: 'havermout', sleutel: 'havermout', laatstGebruikt: 1 });
    await oud.table('badges').put({ id: 'eerste-bladzijde', behaaldOp: 1, gezien: true });
    await oud.table('badges').put({ id: 'gemoed', behaaldOp: 2, gezien: true });
    await oud.table('instellingen').put({ sleutel: 'profiel.naam', waarde: 'Testnaam' });
    await oud.table('instellingen').put({ sleutel: 'gewicht.weegdag', waarde: 4 });
    await oud.table('instellingen').put({ sleutel: 'meldingen.weegdag', waarde: { aan: true, uur: '08:00' } });
    await oud.table('instellingen').put({ sleutel: 'gewicht.streefKg', waarde: 66 });
    expect(oud.verno).toBe(1);
    oud.close();

    const { db, openDb, SCHEMA_VERSIE } = await import('../../src/data/db.js');
    await openDb();
    expect(SCHEMA_VERSIE).toBe(7);
    expect(db.verno).toBe(7);
    expect(db.tables.map((t) => t.name).sort()).toEqual(
      ['badges', 'dagen', 'dranken', 'favorieten', 'fotos', 'instellingen', 'maaltijden', 'momentinnames', 'supplementen', 'wegingen'],
    );

    // Schema 5 (0.5.8) wist wat er van stemming, energie en het gevoel bij een maaltijd bewaard was; de rest van elk record blijft.
    const dagNa = await db.dagen.get('2026-11-10');
    expect(dagNa).toMatchObject({ notitie: 'oud', doelGehaald: true });
    expect(dagNa).not.toHaveProperty('stemming');
    expect(dagNa).not.toHaveProperty('energie');
    const maaltijdNa = await db.maaltijden.get(['2026-11-10', 'ontbijt']);
    expect(maaltijdNa).toMatchObject({ tekst: 'havermout' });
    expect(maaltijdNa).not.toHaveProperty('gevoel');
    // Schema 7 (0.9.6) wist de macro's die 0.9.6 bij een maaltijd bewaarde; de maaltijd zelf blijft.
    expect(maaltijdNa).not.toHaveProperty('macros');
    expect(maaltijdNa).toMatchObject({ tijd: '08:00', tekst: 'havermout', gewijzigdOp: 1 });
    expect(await db.maaltijden.get(['2026-11-10', 'middagmaal'])).toBeUndefined(); // had alleen een gevoel: niets meer over
    expect(await db.badges.get('gemoed')).toBeUndefined(); // de medailles erover zijn weg
    expect(await db.badges.get('eerste-bladzijde')).toBeTruthy();
    expect(await db.dranken.count()).toBe(1);
    expect(await db.wegingen.get('2026-11-09')).toMatchObject({ kg: 68.4 });
    expect(await db.favorieten.count()).toBe(1);
    expect(await db.badges.get('eerste-bladzijde')).toMatchObject({ gezien: true });
    expect(await db.instellingen.get('profiel.naam')).toMatchObject({ waarde: 'Testnaam' });
    // Schema 6 (0.6.3) wist de weegdag en de oude herinnering op de weegdag; het streefgewicht blijft.
    expect(await db.instellingen.get('gewicht.weegdag')).toBeUndefined();
    expect(await db.instellingen.get('meldingen.weegdag')).toBeUndefined();
    expect(await db.instellingen.get('gewicht.streefKg')).toMatchObject({ waarde: 66 });
    expect(await db.supplementen.count()).toBe(0);
    expect(await db.momentinnames.count()).toBe(0);

    // De nieuwe stores zijn bruikbaar naast de oude gegevens.
    const { voegSupplementToe, zetInname, leesInnames } = await import('../../src/data/supplementen.js');
    const vitamine = await voegSupplementToe({ naam: 'Vitamine D' });
    await zetInname('2026-11-10', vitamine.id, 'ochtend', true);
    expect(await leesInnames('2026-11-10')).toEqual([vitamine.id]);
  });
});
