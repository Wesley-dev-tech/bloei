// De functie /api/tijd (api/tijd.js): geeft alleen de tijd van nu, en het antwoord mag nergens bewaard worden.
import { describe, expect, test } from 'vitest';
import { tijdAntwoord } from '../../api/tijd.js';

describe('api/tijd', () => {
  test('geeft de tijd in ms sinds 1970 (UTC), zonder tussenopslag', () => {
    const a = tijdAntwoord(1796413837569);
    expect(a.status).toBe(200);
    expect(JSON.parse(a.tekst)).toEqual({ utc: 1796413837569 });
    expect(a.kop['Cache-Control']).toMatch(/no-store/);
  });
});
