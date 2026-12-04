// De klok op Vandaag (logica/klok.js): het antwoord van de tijddienst lezen, het verschil met de klok van het toestel en de tijd in een tijdzone.
import { describe, expect, test } from 'vitest';
import { klokTekst, klokVerschil, leesUtc, tijdAdres, totVolgendeSeconde } from '../../src/logica/klok.js';

const ANTWOORD = { year: 2026, month: 12, day: 4, hour: 19, minute: 31, seconds: 45, milliSeconds: 250, dateTime: '2026-12-04T19:31:45.2500000', timeZone: 'UTC' };

describe('klok', () => {
  test('vraagt UTC op', () => {
    expect(tijdAdres()).toBe('https://timeapi.io/api/time/current/zone?timeZone=UTC');
  });
  test('leest de delen van het antwoord als UTC', () => {
    expect(leesUtc(ANTWOORD)).toBe(Date.UTC(2026, 11, 4, 19, 31, 45, 250));
  });
  test('een onvolledig of fout antwoord telt niet', () => {
    expect(leesUtc(null)).toBeNull();
    expect(leesUtc({ ...ANTWOORD, hour: undefined })).toBeNull();
    expect(leesUtc({ ...ANTWOORD, month: 13 })).toBeNull();
  });
  test('het verschil rekent met het midden van de vraag', () => {
    // verstuurd op 1000, ontvangen op 1200: de dienst gaf haar tijd rond 1100
    expect(klokVerschil(5100, 1000, 1200)).toBe(4000);
  });
  test('zet UTC om naar de tijdzone, met winter- en zomertijd', () => {
    expect(klokTekst(Date.UTC(2026, 11, 4, 19, 31, 45), 'Europe/Brussels')).toBe('20:31:45'); // winter: UTC+1
    expect(klokTekst(Date.UTC(2026, 6, 4, 19, 31, 45), 'Europe/Brussels')).toBe('21:31:45'); // zomer: UTC+2
    expect(klokTekst(Date.UTC(2026, 11, 4, 19, 31, 45), 'America/New_York')).toBe('14:31:45');
    expect(klokTekst(Date.UTC(2026, 11, 4, 23, 5, 9), 'UTC')).toBe('23:05:09');
  });
  test('rond middernacht: 24-uursklok met 00', () => {
    expect(klokTekst(Date.UTC(2026, 11, 4, 23, 0, 0), 'Europe/Brussels')).toBe('00:00:00');
  });
  test('een onbekende tijdzone valt terug op Brussel', () => {
    expect(klokTekst(Date.UTC(2026, 11, 4, 19, 31, 45), 'Nergens/Niets')).toBe('20:31:45');
  });
  test('wacht tot net na de volgende hele seconde', () => {
    expect(totVolgendeSeconde(10_250)).toBe(755);
    expect(totVolgendeSeconde(10_000)).toBe(1005);
  });
});
