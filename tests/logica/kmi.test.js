// De waarschuwingen van het KMI (logica/kmi.js) en de gebieden waarin een plek ligt (logica/kmigebieden.js), zonder netwerk.
import { describe, expect, test } from 'vitest';
import { KMI_EIGEN_PAD, kmiAdres, leesKmi, verkleinKmi } from '../../src/logica/kmi.js';
import { kmiAntwoord } from '../../api/kmi.js';
import { waarschuwingsgebieden } from '../../src/logica/kmigebieden.js';
import { TEKSTEN } from '../../src/teksten.js';

// Een melding zoals MeteoAlarm ze geeft (CAP in JSON), met alleen wat Bloei leest.
const melding = ({ id, verwijst, sent, gebied = 'BE21', soort = '1; wind', kleur = '2; yellow; Moderate', onset, expires, msgType = 'Alert', taal = 'nl-BE' }) => ({
  alert: {
    ...(id ? { identifier: id } : {}),
    ...(verwijst ? { references: verwijst } : {}),
    sent,
    msgType,
    info: [
      {
        language: taal,
        onset,
        expires,
        area: [{ areaDesc: 'gebied', geocode: [{ valueName: 'NUTS2', value: gebied }] }],
        parameter: [
          { valueName: 'awareness_level', value: kleur },
          { valueName: 'awareness_type', value: soort },
        ],
      },
    ],
  },
});
const NU = Date.parse('2026-11-27T12:00:00+01:00');
const EINDE = Date.parse('2026-11-28T00:00:00+01:00');
const feed = (...m) => ({ warnings: m });

describe('in welk gebied van het KMI ligt een plek', () => {
  test('de provincies, Brabant en de kust', () => {
    expect(waarschuwingsgebieden(51.168, 5.17)).toEqual(['BE21']); // Balen
    expect(waarschuwingsgebieden(50.93, 5.33)).toEqual(['BE22']); // Hasselt
    expect(waarschuwingsgebieden(51.05, 3.72)).toEqual(['BE23']); // Gent
    expect(waarschuwingsgebieden(51.21, 3.22)).toEqual(['BE25']); // Brugge
    expect(waarschuwingsgebieden(51.23, 2.92)).toEqual(['BE25', 'BE801']); // Oostende: ook de kust
    expect(waarschuwingsgebieden(50.85, 4.35)).toEqual(['BE004']); // Brussel hoort bij Brabant
    expect(waarschuwingsgebieden(50.88, 4.7)).toEqual(['BE004']); // Leuven
    expect(waarschuwingsgebieden(50.72, 4.61)).toEqual(['BE004']); // Waver
    expect(waarschuwingsgebieden(50.45, 3.95)).toEqual(['BE32']); // Bergen
    expect(waarschuwingsgebieden(50.63, 5.57)).toEqual(['BE33']); // Luik
    expect(waarschuwingsgebieden(49.68, 5.82)).toEqual(['BE34']); // Aarlen
    expect(waarschuwingsgebieden(50.47, 4.87)).toEqual(['BE35']); // Namen
  });

  test('buiten België geen gebied, en zonder plek ook niet', () => {
    expect(waarschuwingsgebieden(48.86, 2.35)).toEqual([]); // Parijs
    expect(waarschuwingsgebieden(52.37, 4.9)).toEqual([]); // Amsterdam
    expect(waarschuwingsgebieden(NaN, 4)).toEqual([]);
    expect(waarschuwingsgebieden(null, null)).toEqual([]);
  });
});

describe('de waarschuwing die nu geldt', () => {
  test('de vraag gaat naar MeteoAlarm, voor heel België, zonder plek', () => {
    expect(kmiAdres()).toBe('https://feeds.meteoalarm.org/api/v1/warnings/feeds-belgium');
  });

  test('een geldige waarschuwing voor het gebied: soort en kleur', () => {
    const json = feed(melding({ sent: '2026-11-27T08:00:00+01:00', soort: '1; wind', kleur: '3; orange; Severe', onset: '2026-11-27T10:00:00+01:00', expires: '2026-11-27T20:00:00+01:00' }));
    expect(leesKmi(json, ['BE21'], NU, EINDE)).toMatchObject({ soort: 'wind', niveau: 'oranje' });
    expect(leesKmi(json, ['BE22'], NU, EINDE)).toBe(null); // een ander gebied
  });

  test('alle soorten en kleuren', () => {
    const soorten = { '1; wind': 'wind', '2; snow-ice': 'gladheid', '3; thunderstorm': 'onweer', '4; fog': 'mist', '5; high-temperature': 'hitte', '6; low-temperature': 'koude', '10; rain': 'regen', '13; rain-flood': 'regen' };
    for (const [soort, naam] of Object.entries(soorten)) {
      for (const [kleur, niveau] of [['2; yellow; Moderate', 'geel'], ['3; orange; Severe', 'oranje'], ['4; red; Extreme', 'rood']]) {
        const json = feed(melding({ sent: '2026-11-27T08:00:00+01:00', soort, kleur, onset: '2026-11-27T08:00:00+01:00', expires: '2026-11-27T22:00:00+01:00' }));
        expect(leesKmi(json, ['BE21'], NU, EINDE), `${soort} ${kleur}`).toMatchObject({ soort: naam, niveau });
      }
      expect(TEKSTEN.weer.waarschuwing[naam], naam).toBeTruthy();
    }
  });

  test('stormtij, groen, voorbij en later dan vandaag tellen niet', () => {
    const tijd = { sent: '2026-11-27T08:00:00+01:00', onset: '2026-11-27T08:00:00+01:00', expires: '2026-11-27T22:00:00+01:00' };
    expect(leesKmi(feed(melding({ ...tijd, soort: '7; coastalevent' })), ['BE21'], NU, EINDE)).toBe(null);
    expect(leesKmi(feed(melding({ ...tijd, kleur: '1; green; Minor' })), ['BE21'], NU, EINDE)).toBe(null);
    expect(leesKmi(feed(melding({ ...tijd, expires: '2026-11-27T11:00:00+01:00' })), ['BE21'], NU, EINDE)).toBe(null);
    expect(leesKmi(feed(melding({ ...tijd, onset: '2026-11-28T06:00:00+01:00', expires: '2026-11-28T18:00:00+01:00' })), ['BE21'], NU, EINDE)).toBe(null);
    // later vandaag telt wel: de kaart gaat over vandaag
    expect(leesKmi(feed(melding({ ...tijd, onset: '2026-11-27T18:00:00+01:00' })), ['BE21'], NU, EINDE)).toMatchObject({ niveau: 'geel' });
  });

  test('een nieuwere melding vervangt de vorige, ook een groene of een intrekking', () => {
    const oud = melding({ sent: '2026-11-27T06:00:00+01:00', kleur: '3; orange; Severe', onset: '2026-11-27T06:00:00+01:00', expires: '2026-11-27T22:00:00+01:00' });
    const geel = melding({ sent: '2026-11-27T09:00:00+01:00', kleur: '2; yellow; Moderate', onset: '2026-11-27T06:00:00+01:00', expires: '2026-11-27T22:00:00+01:00', msgType: 'Update' });
    const groen = melding({ sent: '2026-11-27T10:00:00+01:00', kleur: '1; green; Minor', onset: '2026-11-27T06:00:00+01:00', expires: '2026-11-27T22:00:00+01:00', msgType: 'Update' });
    const weg = melding({ sent: '2026-11-27T10:00:00+01:00', onset: '2026-11-27T06:00:00+01:00', expires: '2026-11-27T22:00:00+01:00', msgType: 'Cancel' });
    expect(leesKmi(feed(geel, oud), ['BE21'], NU, EINDE)).toMatchObject({ niveau: 'geel' });
    expect(leesKmi(feed(oud, geel, groen), ['BE21'], NU, EINDE)).toBe(null);
    expect(leesKmi(feed(oud, weg), ['BE21'], NU, EINDE)).toBe(null);
  });

  // De meldingen van het KMI voor mist op 21 december 2026, met hun echte nummers, verwijzingen en tijdstippen (MeteoAlarm). Het KMI
  // opende om 05:45 een nieuwe reeks per provincie en sloot die van de avond ervoor groen af; die groene bijwerking draagt het tijdstip
  // van de melding die ze vervangt (20 december 20:30). Om 08:05 sloot het de reeks van 05:45 af voor Antwerpen.
  const BE = (nr, uur) => `2.49.0.0.56.0.BE.${uur}.${nr}`;
  const ref = (nummer, sent) => `kmi-irm,${nummer},${sent}`;
  const mist = { soort: '4; Fog' };
  const avond = BE(1619957, '20261220192920');
  const ochtend = BE(1619961, '20261221044049');
  const antwerpenAvond = melding({ ...mist, id: avond, sent: '2026-12-20T20:30:00+01:00', onset: '2026-12-20T22:00:00+01:00', expires: '2026-12-21T13:00:00+01:00' });
  const antwerpenAvondGroen = melding({
    ...mist,
    id: BE(1619973, '20261221054501'),
    verwijst: ref(avond, '2026-12-20T20:30:00+01:00'),
    msgType: 'Update',
    kleur: '1; Green; Minor',
    sent: '2026-12-20T20:30:00+01:00',
    onset: '2026-12-21T05:45:01+01:00',
    expires: '2026-12-21T13:00:00+01:00',
  });
  const antwerpenOchtend = melding({ ...mist, id: ochtend, sent: '2026-12-21T05:45:00+01:00', onset: '2026-12-21T05:45:00+01:00', expires: '2026-12-21T13:00:00+01:00' });
  const antwerpenOchtendGroen = melding({
    ...mist,
    id: BE(1619980, '20261221080500'),
    verwijst: ref(ochtend, '2026-12-21T05:45:00+01:00'),
    msgType: 'Update',
    kleur: '1; Green; Minor',
    sent: '2026-12-21T05:45:00+01:00',
    onset: '2026-12-21T08:05:00+01:00',
    expires: '2026-12-21T13:00:00+01:00',
  });
  const OM = (uur) => Date.parse(`2026-12-21T${uur}:00+01:00`);
  const EINDE_21 = Date.parse('2026-12-22T00:00:00+01:00');

  test('21 december: de gele mist van Antwerpen staat er tot het KMI die reeks groen afsluit', () => {
    // om 07:00: de reeks van de avond is groen afgesloten, die van 05:45 loopt nog
    expect(leesKmi(feed(antwerpenAvond, antwerpenAvondGroen, antwerpenOchtend), ['BE21'], OM('07:00'), EINDE_21)).toMatchObject({ soort: 'mist', niveau: 'geel' });
    // zoals MeteoAlarm het geeft: de vervangen melding van de avond staat er niet meer bij
    expect(leesKmi(feed(antwerpenAvondGroen, antwerpenOchtend), ['BE21'], OM('07:00'), EINDE_21)).toMatchObject({ soort: 'mist', niveau: 'geel' });
    // in een andere volgorde: hetzelfde
    expect(leesKmi(feed(antwerpenOchtend, antwerpenAvondGroen), ['BE21'], OM('07:00'), EINDE_21)).toMatchObject({ soort: 'mist', niveau: 'geel' });
    // om 09:00: ook de reeks van 05:45 is groen afgesloten
    expect(leesKmi(feed(antwerpenAvondGroen, antwerpenOchtend, antwerpenOchtendGroen), ['BE21'], OM('09:00'), EINDE_21)).toBe(null);
    expect(leesKmi(feed(antwerpenAvondGroen, antwerpenOchtendGroen), ['BE21'], OM('09:00'), EINDE_21)).toBe(null);
    // een andere provincie ziet er niets van
    expect(leesKmi(feed(antwerpenAvondGroen, antwerpenOchtend), ['BE22'], OM('07:00'), EINDE_21)).toBe(null);
  });

  test('21 december: de gele mist van Luik, Namen en Luxemburg (08:00 tot 13:00), zoals in het antwoord van MeteoAlarm', () => {
    const geel = (nr, gebied, sent) => melding({ ...mist, id: BE(nr, '20261221070050'), gebied, sent, onset: '2026-12-21T08:00:00+01:00', expires: '2026-12-21T13:00:00+01:00' });
    const groen = (nr, gebied, oud) =>
      melding({ ...mist, id: BE(nr, '20261221080501'), gebied, verwijst: ref(oud, '2026-12-21T05:45:00+01:00'), msgType: 'Update', kleur: '1; Green; Minor', sent: '2026-12-21T05:45:00+01:00', onset: '2026-12-21T08:05:01+01:00', expires: '2026-12-21T13:00:00+01:00' });
    const json = feed(
      groen(1619984, 'BE33', BE(1619965, '20261221044049')),
      groen(1619985, 'BE35', BE(1619966, '20261221044049')),
      groen(1619986, 'BE34', BE(1619967, '20261221044049')),
      geel(1619976, 'BE33', '2026-12-21T08:05:00+01:00'),
      geel(1619977, 'BE35', '2026-12-21T08:05:00+01:00'),
      geel(1619978, 'BE34', '2026-12-21T08:05:00+01:00'),
      geel(1619987, 'BE33', '2026-12-21T13:00:00+01:00'),
    );
    for (const gebied of ['BE33', 'BE34', 'BE35']) expect(leesKmi(json, [gebied], OM('10:00'), EINDE_21), gebied).toMatchObject({ soort: 'mist', niveau: 'geel' });
    expect(leesKmi(json, ['BE33'], OM('13:00'), EINDE_21)).toBe(null); // voorbij
  });

  test('een groene afsluiting van de ene reeks verbergt nooit de waarschuwing van een andere reeks, wat het tijdstip ook zegt', () => {
    const x = melding({ id: 'x0', sent: '2026-11-27T05:00:00+01:00', onset: '2026-11-27T05:00:00+01:00', expires: '2026-11-27T22:00:00+01:00' });
    const xOranje = melding({ id: 'x1', verwijst: 'kmi-irm,x0,2026-11-27T05:00:00+01:00', msgType: 'Update', kleur: '3; orange; Severe', sent: '2026-11-27T05:00:00+01:00', onset: '2026-11-27T05:00:00+01:00', expires: '2026-11-27T22:00:00+01:00' });
    const y = melding({ id: 'y0', sent: '2026-11-27T06:00:00+01:00', onset: '2026-11-27T06:00:00+01:00', expires: '2026-11-27T22:00:00+01:00' });
    const yGroen = melding({ id: 'y1', verwijst: 'kmi-irm,y0,2026-11-27T06:00:00+01:00', msgType: 'Update', kleur: '1; green; Minor', sent: '2026-11-27T06:00:00+01:00', onset: '2026-11-27T06:00:00+01:00', expires: '2026-11-27T22:00:00+01:00' });
    for (const json of [feed(x, xOranje, y, yGroen), feed(yGroen, y, xOranje, x), feed(xOranje, yGroen)]) {
      expect(leesKmi(json, ['BE21'], NU, EINDE)).toMatchObject({ soort: 'wind', niveau: 'oranje' });
    }
    // een intrekking met verwijzing haalt alleen haar eigen reeks weg
    const xWeg = melding({ id: 'x2', verwijst: 'kmi-irm,x1,2026-11-27T05:00:00+01:00', msgType: 'Cancel', sent: '2026-11-27T05:00:00+01:00', onset: '2026-11-27T05:00:00+01:00', expires: '2026-11-27T22:00:00+01:00' });
    expect(leesKmi(feed(xOranje, xWeg, y), ['BE21'], NU, EINDE)).toMatchObject({ niveau: 'geel' });
    expect(leesKmi(feed(xOranje, xWeg, yGroen), ['BE21'], NU, EINDE)).toBe(null);
  });

  test('meerdere waarschuwingen: de hoogste kleur, uit elk gebied van de plek', () => {
    const tijd = { sent: '2026-11-27T08:00:00+01:00', onset: '2026-11-27T08:00:00+01:00', expires: '2026-11-27T22:00:00+01:00' };
    const json = feed(
      melding({ ...tijd, gebied: 'BE25', soort: '10; rain', kleur: '2; yellow; Moderate' }),
      melding({ ...tijd, gebied: 'BE801', soort: '1; wind', kleur: '3; orange; Severe' }),
    );
    expect(leesKmi(json, ['BE25'], NU, EINDE)).toMatchObject({ soort: 'regen', niveau: 'geel' });
    expect(leesKmi(json, ['BE25', 'BE801'], NU, EINDE)).toMatchObject({ soort: 'wind', niveau: 'oranje' });
  });

  test('een kapot of leeg antwoord geeft geen waarschuwing', () => {
    expect(leesKmi(null, ['BE21'], NU, EINDE)).toBe(null);
    expect(leesKmi({}, ['BE21'], NU, EINDE)).toBe(null);
    expect(leesKmi({ warnings: [{}, { alert: { info: 'x' } }, null] }, ['BE21'], NU, EINDE)).toBe(null);
    expect(leesKmi(feed(melding({ sent: 'x', onset: 'x', expires: 'x' })), ['BE21'], NU, EINDE)).toBe(null);
    expect(leesKmi(feed(melding({ sent: '2026-11-27T08:00:00+01:00', onset: '2026-11-27T08:00:00+01:00', expires: '2026-11-27T22:00:00+01:00' })), [], NU, EINDE)).toBe(null);
  });
});

describe('de waarschuwingen via Bloei zelf (api/kmi.js)', () => {
  test('eerst op hetzelfde adres als de app', () => {
    expect(KMI_EIGEN_PAD).toBe('/api/kmi');
  });

  test('verkleind tot wat Bloei leest, voorbije meldingen weg, en leesKmi leest het verkleinde antwoord', () => {
    const geldig = melding({ sent: '2026-11-27T08:00:00+01:00', soort: '1; wind', kleur: '3; orange; Severe', onset: '2026-11-27T08:00:00+01:00', expires: '2026-11-27T22:00:00+01:00' });
    geldig.alert.info.unshift({ language: 'fr-BE', headline: 'x' });
    geldig.alert.info[1].description = 'een lange tekst';
    geldig.alert.info[1].parameter.push({ valueName: 'impacts', value: 'x' });
    const voorbij = melding({ sent: '2026-11-26T08:00:00+01:00', onset: '2026-11-26T08:00:00+01:00', expires: '2026-11-26T22:00:00+01:00' });
    const klein = verkleinKmi(feed(geldig, voorbij), NU);
    expect(klein.warnings).toHaveLength(1);
    expect(klein.warnings[0].alert.info).toHaveLength(1);
    expect(klein.warnings[0].alert.info[0].language).toBe('nl-BE');
    expect(klein.warnings[0].alert.info[0].description).toBe(undefined);
    expect(klein.warnings[0].alert.info[0].parameter.map((p) => p.valueName)).toEqual(['awareness_level', 'awareness_type']);
    expect(leesKmi(klein, ['BE21'], NU, EINDE)).toMatchObject({ soort: 'wind', niveau: 'oranje' });
    expect(verkleinKmi(null)).toEqual({ warnings: [] });
  });

  test('verkleind: nummers en verwijzingen blijven, en een vervangen waarschuwing komt nooit terug', () => {
    const NU_21 = Date.parse('2026-12-21T18:30:00+01:00');
    const oud = melding({ id: 'a0', soort: '4; Fog', sent: '2026-12-21T05:45:00+01:00', onset: '2026-12-21T05:45:00+01:00', expires: '2026-12-22T13:00:00+01:00' });
    // de groene afsluiting is zelf al voorbij, de gele melding die ze verving nog niet
    const groen = melding({ id: 'a1', verwijst: 'kmi-irm,a0,2026-12-21T05:45:00+01:00', msgType: 'Update', soort: '4; Fog', kleur: '1; Green; Minor', sent: '2026-12-21T05:45:00+01:00', onset: '2026-12-21T08:05:00+01:00', expires: '2026-12-21T13:00:00+01:00' });
    const ander = melding({ id: 'b0', verwijst: 'kmi-irm,zz,2026-12-21T05:45:00+01:00', msgType: 'Update', soort: '4; Fog', sent: '2026-12-21T05:45:00+01:00', onset: '2026-12-21T18:00:00+01:00', expires: '2026-12-22T10:00:00+01:00' });
    expect(verkleinKmi(feed(oud, groen), NU_21)).toEqual({ warnings: [] });
    expect(leesKmi(verkleinKmi(feed(oud, groen), NU_21), ['BE21'], NU_21, NU_21)).toBe(null);
    const klein = verkleinKmi(feed(ander), NU_21);
    expect(klein.warnings[0].alert).toMatchObject({ identifier: 'b0', references: 'kmi-irm,zz,2026-12-21T05:45:00+01:00' });
    expect(leesKmi(klein, ['BE21'], NU_21, NU_21)).toMatchObject({ soort: 'mist', niveau: 'geel' });
  });

  test('de functie: bewaard bij Vercel als het lukt, en geen foutcode als MeteoAlarm niet antwoordt', async () => {
    const goed = await kmiAntwoord(async () => ({ ok: true, json: async () => feed() }));
    expect(goed.status).toBe(200);
    expect(goed.kop['Cache-Control']).toContain('s-maxage=300');
    expect(JSON.parse(goed.tekst)).toEqual({ warnings: [] });
    for (const haal of [async () => ({ ok: false }), async () => { throw new Error('geen netwerk'); }]) {
      const fout = await kmiAntwoord(haal);
      expect(fout.status).toBe(200);
      expect(fout.kop['Cache-Control']).toBe('no-store');
      expect(JSON.parse(fout.tekst)).toEqual({ warnings: [], onbereikbaar: true });
    }
  });
});
