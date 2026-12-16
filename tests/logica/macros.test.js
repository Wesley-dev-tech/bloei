// De macro's van een dag (0.9.6): de pure regels (logica/macros.js) en de route POST /macros van de Worker (worker/src/macros.js),
// met een nagebootste koppeling met Workers AI: er gaat niets naar buiten.
import { beforeEach, describe, expect, test } from 'vitest';
import { MAALTIJDSOORTEN } from '../../src/data/maaltijden.js';
import { MAX_GRAM, MAX_PER_VRAAG, MAX_TEKST, SOORTEN, MOMENTEN, combineer, controleInhoud, controleerVraag, dagdeelVanMaaltijd, deelMacros, demoMacros, gemiddeldeMacros, jsonUit, leesSchatting, mediaan, verdelingEnergie, verdelingMacros, gram, macroTekst, tekstUitAntwoord, macroWaarden, somMacros, vraagVoor } from '../../src/logica/macros.js';
import { opmaakGram, opmaakKcal } from '../../src/kern/getal.js';
import { t } from '../../src/teksten.js';
import { MACROS_REM, macros, modellenUit, wisMacrosRem } from '../../worker/src/macros.js';

describe('pure regels', () => {
  test('de soorten zijn die van de maaltijden', () => {
    expect(SOORTEN).toEqual(MAALTIJDSOORTEN);
  });

  test('gram: een geheel getal tussen 0 en het maximum, al de rest is 0', () => {
    expect(gram(12.6)).toBe(13);
    expect(gram('7,4')).toBe(7);
    expect(gram(-3)).toBe(0);
    expect(gram('veel')).toBe(0);
    expect(gram(null)).toBe(0);
    expect(gram(99999)).toBe(MAX_GRAM);
  });

  test('somMacros telt op, en een lege dag geeft null', () => {
    expect(somMacros([])).toBeNull();
    expect(somMacros([{ koolhydraten: 10, eiwitten: 5, vetten: 2, energie: 78 }, null, { koolhydraten: 1, eiwitten: 1, vetten: 1, energie: 17 }])).toEqual({ koolhydraten: 11, eiwitten: 6, vetten: 3, energie: 95 });
  });

  test('somMacros telt een week op zonder bovengrens, gemiddeldeMacros deelt door de dagen met eten', () => {
    const dag = { koolhydraten: 300, eiwitten: 100, vetten: 70, energie: 2230 };
    expect(somMacros([dag, dag, dag])).toEqual({ koolhydraten: 900, eiwitten: 300, vetten: 210, energie: 6690 });
    expect(gemiddeldeMacros([dag, null, { koolhydraten: 100, eiwitten: 50, vetten: 30, energie: 870 }])).toEqual({ koolhydraten: 200, eiwitten: 75, vetten: 50, energie: 1550 });
    expect(gemiddeldeMacros([])).toBeNull();
  });

  test('vraagVoor geeft elke maaltijd een betekenisloos nummer en stuurt alleen soort en tekst, ingekort', () => {
    const lang = 'a'.repeat(MAX_TEKST + 50);
    const vraag = vraagVoor([
      { soort: 'ontbijt', tekst: ' boterham met kaas ', tijd: '08:00', datum: '2026-12-16', fotoId: 3 },
      { soort: 'avondmaal', tekst: lang, datum: '2026-12-15' },
    ]);
    expect(vraag).toEqual([{ id: 'm0', soort: 'ontbijt', tekst: 'boterham met kaas' }, { id: 'm1', soort: 'avondmaal', tekst: 'a'.repeat(MAX_TEKST) }]);
    for (const m of vraag) expect(Object.keys(m).sort()).toEqual(['id', 'soort', 'tekst']);
    expect(JSON.stringify(vraag)).not.toContain('2026');
  });

  test('controleerVraag weigert alles wat niet klopt', () => {
    const goed = { id: 'm0', soort: 'ontbijt', tekst: 'yoghurt' };
    expect(controleerVraag({ maaltijden: [goed] })).toEqual([goed]);
    expect(controleerVraag(null)).toBeNull();
    expect(controleerVraag({ maaltijden: [] })).toBeNull();
    expect(controleerVraag({ maaltijden: [{ ...goed, soort: 'brunch' }] })).toBeNull();
    expect(controleerVraag({ maaltijden: [{ ...goed, id: '2026-12-16' }] })).toBeNull();
    expect(controleerVraag({ maaltijden: [goed, { ...goed, tekst: 'y' }] })).toBeNull();
    expect(controleerVraag({ maaltijden: [{ ...goed, tekst: 'a'.repeat(MAX_TEKST + 1) }] })).toBeNull();
    expect(controleerVraag({ maaltijden: Array.from({ length: MAX_PER_VRAAG + 1 }, (_, i) => ({ ...goed, id: 'm' + i })) })).toBeNull();
    expect(controleerVraag({ maaltijden: Array.from({ length: MAX_PER_VRAAG }, (_, i) => ({ ...goed, id: 'm' + i })) })).toHaveLength(MAX_PER_VRAAG);
  });

  test('jsonUit en leesSchatting: ook in stukken of tussen codetekens, alleen geldige getallen voor wat gevraagd was', () => {
    const gevraagd = [{ id: 'm0', soort: 'tussendoortje', tekst: 'chips' }];
    const antwoord = '```json\n' + JSON.stringify({ maaltijden: [{ id: 'm0', opbouw: [{ naam: 'chips naturel', gram: 40 }, { naam: '' }], kh: 21.4, eiwit: '2,6', vet: -1, kcal: '212,6', zeker: false }, { id: 'm9', kh: 1 }] }) + '\n```';
    expect(leesSchatting(antwoord, gevraagd)).toEqual({ m0: { koolhydraten: 21, eiwitten: 3, vetten: 0, energie: 213, zeker: false, opbouw: [{ naam: 'chips naturel', gram: 40 }] } });
    expect(jsonUit([{ type: 'text', text: '{"a":' }, { type: 'text', text: '1}' }])).toEqual({ a: 1 });
    expect(leesSchatting('geen json', gevraagd)).toBeNull();
  });

  test('mediaan en combineer: het middelste getal per macro, onzeker als ze ver uit elkaar liggen', () => {
    expect(mediaan([3, 1, 2])).toBe(2);
    expect(mediaan([1, 4])).toBe(2.5);
    const a = { m0: { koolhydraten: 40, eiwitten: 10, vetten: 12, energie: 300, zeker: true }, m1: { koolhydraten: 20, eiwitten: 5, vetten: 5, energie: 145, zeker: true } };
    const b = { m0: { koolhydraten: 44, eiwitten: 11, vetten: 13, energie: 330, zeker: true }, m1: { koolhydraten: 60, eiwitten: 5, vetten: 5, energie: 300, zeker: true } };
    const c = { m0: { koolhydraten: 90, eiwitten: 12, vetten: 14, energie: 520, zeker: true }, m1: { koolhydraten: 22, eiwitten: 6, vetten: 5, energie: 150, zeker: true } };
    const uit = combineer([a, b, c]);
    expect(uit.m0).toEqual({ koolhydraten: 44, eiwitten: 11, vetten: 13, energie: 330, zeker: false, modellen: 3 }); // 40 tot 90 g: te ver uit elkaar
    expect(combineer([a, { m0: { ...a.m0, koolhydraten: 42 } }]).m0).toMatchObject({ koolhydraten: 41, zeker: true, modellen: 2 });
    expect(combineer([{ m0: { ...a.m0, zeker: false } }, a]).m0.zeker).toBe(false);
    // ook de energie moet kloppen: 300 tegen 500 kcal is te ver uit elkaar
    expect(combineer([a, { m0: { ...a.m0, energie: 500 } }]).m0).toMatchObject({ energie: 400, zeker: false });
  });

  test('controleInhoud toont de inschattingen als A, B, C, zonder naam van een model', () => {
    const s1 = { m0: { koolhydraten: 1, eiwitten: 2, vetten: 3, energie: 39, zeker: true, opbouw: [{ naam: 'x', gram: 10 }] } };
    const inhoud = controleInhoud([{ id: 'm0', soort: 'ontbijt', tekst: 'x' }], [s1, s1]);
    expect(inhoud.inschattingen.map((x) => x.rekenaar)).toEqual(['A', 'B']);
    expect(inhoud.inschattingen[0].maaltijden).toEqual([{ id: 'm0', opbouw: [{ naam: 'x', gram: 10 }], kh: 1, eiwit: 2, vet: 3, kcal: 39 }]);
  });

  test('Over de dag: de tussendoortjes apart, de hoofdmaaltijden volgen het uur, anders de soort', () => {
    expect(MOMENTEN).toEqual(['ochtend', 'tussendoortje', 'middag', 'vieruurtje', 'avond', 'latesnack']);
    expect(dagdeelVanMaaltijd({ soort: 'vieruurtje', tijd: '16:30' })).toBe('vieruurtje');
    expect(dagdeelVanMaaltijd({ soort: 'vieruurtje', tijd: '17:15' })).toBe('vieruurtje');
    expect(dagdeelVanMaaltijd({ soort: 'latesnack', tijd: '23:40' })).toBe('latesnack');
    expect(dagdeelVanMaaltijd({ soort: 'avondmaal', tijd: '00:30' })).toBe('avond');
    expect(dagdeelVanMaaltijd({ soort: 'middagmaal', tijd: '17:30' })).toBe('avond');
    expect(dagdeelVanMaaltijd({ soort: 'tussendoortje', tijd: '10:15' })).toBe('tussendoortje');
    expect(dagdeelVanMaaltijd({ soort: 'ontbijt', tijd: '12:30' })).toBe('middag');
    expect(dagdeelVanMaaltijd({ soort: 'middagmaal', tijd: 'x' })).toBe('middag');
  });

  test('gram met duizendtallen en de tekst voor het verslag', () => {
    expect(opmaakGram(1458).replace(/\s/, ' ')).toBe('1.458 g');
    expect(opmaakGram(52).replace(/\s/, ' ')).toBe('52 g');
    expect(opmaakKcal(1850).replace(/\s/, ' ')).toBe('1.850 kcal');
    expect(macroTekst({ koolhydraten: 52, eiwitten: 14, vetten: 9, energie: 350 }, t).replace(/\s(?=g|kcal)/g, ' ')).toBe('Koolhydraten 52 g · Eiwitten 14 g · Vetten 9 g · Energie 350 kcal');
  });

  test('deelMacros en verdelingMacros: de extra cijfers in het blad', () => {
    expect(deelMacros({ koolhydraten: 206, eiwitten: 91, vetten: 63, energie: 1755 }, 5)).toEqual({ koolhydraten: 41, eiwitten: 18, vetten: 13, energie: 351 });
    expect(deelMacros(null, 5)).toBeNull();
    expect(deelMacros({ koolhydraten: 1, eiwitten: 1, vetten: 1 }, 0)).toBeNull();
    const v = verdelingMacros({ koolhydraten: 1, eiwitten: 1, vetten: 1 });
    expect(v.koolhydraten + v.eiwitten + v.vetten).toBe(100);
    expect(verdelingMacros({ koolhydraten: 206, eiwitten: 91, vetten: 63 })).toEqual({ koolhydraten: 57, eiwitten: 25, vetten: 18 });
    expect(verdelingMacros({ koolhydraten: 0, eiwitten: 0, vetten: 0 })).toBeNull();
    // in energie: 4 kcal per gram koolhydraten en eiwitten, 9 per gram vet
    expect(verdelingEnergie({ koolhydraten: 100, eiwitten: 50, vetten: 20 })).toEqual({ koolhydraten: 51, eiwitten: 26, vetten: 23 });
  });

  test('de demo geeft altijd dezelfde, geldige inschatting voor dezelfde tekst', () => {
    const a = demoMacros('middagmaal', 'pasta met kip');
    expect(a).toEqual(demoMacros('middagmaal', 'pasta met kip'));
    expect(macroWaarden(a)).toEqual(a);
    expect(a.koolhydraten).toBeGreaterThan(0);
    expect(a.energie).toBe(a.koolhydraten * 4 + a.eiwitten * 4 + a.vetten * 9);
  });
});

describe('de route POST /macros van de Worker', () => {
  const ORIGIN = 'https://bloei.voorbeeld.app';
  const vraag = { maaltijden: [{ id: 'm0', soort: 'tussendoortje', tekst: 'zakje chips' }] };
  const remSleutel = (ip) => ip;
  const verzoek = (lijf, { origin = ORIGIN, methode = 'POST', ip = '1.2.3.4' } = {}) =>
    new Request('https://dienst.voorbeeld.workers.dev/macros', {
      method: methode,
      headers: { 'content-type': 'application/json', ...(origin ? { Origin: origin } : {}), 'CF-Connecting-IP': ip },
      body: methode === 'POST' ? (typeof lijf === 'string' ? lijf : JSON.stringify(lijf)) : undefined,
    });
  const antwoordVan = (kh) => ({ response: JSON.stringify({ maaltijden: [{ id: 'm0', opbouw: [{ naam: 'chips', gram: 40 }], kh, eiwit: 3, vet: 13, kcal: 220, zeker: true }] }) });
  const env = (ai, extra = {}) => ({ TOEGELATEN_ORIGIN: ORIGIN, AI: ai, ...extra });
  const nu = Date.UTC(2026, 11, 16, 9, 30);
  beforeEach(() => wisMacrosRem());

  test('de standaard: drie gratis modellen van drie makers op Workers AI', () => {
    expect(modellenUit('')).toHaveLength(3);
    expect(modellenUit('').every((m) => m.startsWith('@cf/'))).toBe(true);
    expect(new Set(modellenUit('').map((m) => m.split('/')[1])).size).toBe(3);
    expect(modellenUit('@cf/a/b, @cf/c/d ,niet/goed')).toEqual(['@cf/a/b', '@cf/c/d']);
  });

  test('alleen de app zelf: een andere of ontbrekende Origin krijgt 403, een andere methode 405', async () => {
    let gevraagd = false;
    const ai = { run: async () => ((gevraagd = true), antwoordVan(1)) };
    expect((await macros(verzoek(vraag, { origin: 'https://ander.voorbeeld' }), env(ai), nu, remSleutel)).status).toBe(403);
    expect((await macros(verzoek(vraag, { origin: null }), env(ai), nu, remSleutel)).status).toBe(403);
    expect((await macros(verzoek(vraag, { methode: 'GET' }), env(ai), nu, remSleutel)).status).toBe(405);
    const voor = await macros(verzoek(vraag, { methode: 'OPTIONS' }), env(ai), nu, remSleutel);
    expect(voor.status).toBe(204);
    expect(voor.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(gevraagd).toBe(false);
  });

  test('een foute vraag: 400, en er gaat niets naar Workers AI', async () => {
    let gevraagd = false;
    const ai = { run: async () => ((gevraagd = true), antwoordVan(1)) };
    expect((await macros(verzoek({ maaltijden: 'x' }), env(ai), nu, remSleutel)).status).toBe(400);
    expect((await macros(verzoek('{niet', {}), env(ai), nu, remSleutel)).status).toBe(400);
    expect((await macros(verzoek({ maaltijden: [{ id: 'm0', soort: 'ontbijt', tekst: 'a'.repeat(50000) }] }), env(ai), nu, remSleutel)).status).toBe(413);
    expect(gevraagd).toBe(false);
  });

  test('zonder koppeling met Workers AI: onbereikbaar', async () => {
    const uit = await macros(verzoek(vraag), env(undefined), nu, remSleutel);
    expect(await uit.json()).toEqual({ onbereikbaar: true });
  });

  test('drie modellen schatten, controleren elkaar, en de mediaan telt', async () => {
    const vragen = [];
    const eerste = { '@cf/a/een': 20, '@cf/b/twee': 22, '@cf/c/drie': 60 };
    const controle = { '@cf/a/een': 21, '@cf/b/twee': 22, '@cf/c/drie': 24 };
    const ai = {
      run: async (model, invoer) => {
        vragen.push({ model, invoer });
        expect(invoer.max_tokens).toBeGreaterThan(0);
        const tweedeRonde = invoer.messages[0].content.startsWith('Je controleert');
        return antwoordVan((tweedeRonde ? controle : eerste)[model]);
      },
    };
    const uit = await macros(verzoek(vraag), env(ai, { MACROS_MODELLEN: '@cf/a/een,@cf/b/twee,@cf/c/drie' }), nu, remSleutel);
    expect(uit.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(uit.headers.get('Cache-Control')).toBe('no-store');
    const data = await uit.json();
    expect(vragen).toHaveLength(6);
    expect(JSON.parse(vragen[0].invoer.messages[1].content)).toEqual(vraag.maaltijden);
    // de controle ziet de drie eerste inschattingen, als A, B en C
    const controleLijf = JSON.parse(vragen.find((v) => v.invoer.messages[0].content.startsWith('Je controleert')).invoer.messages[1].content);
    expect(controleLijf.inschattingen.map((x) => x.maaltijden[0].kh)).toEqual([20, 22, 60]);
    expect(data.maaltijden.m0).toEqual({ koolhydraten: 22, eiwitten: 3, vetten: 13, energie: 220, zeker: true, modellen: 3 });
  });

  test('het antwoord in de vorm van OpenAI wordt ook gelezen', () => {
    expect(tekstUitAntwoord({ choices: [{ message: { content: '{"a":1}' } }] })).toBe('{"a":1}');
    expect(tekstUitAntwoord({ response: { a: 1 } })).toEqual({ a: 1 });
    expect(tekstUitAntwoord(null)).toBeNull();
  });

  test('valt een model weg, dan rekenen de andere twee; geeft geen enkel model iets bruikbaars, dan onbereikbaar', async () => {
    let n = 0;
    const twee = { run: async (model) => ((n += 1), model === '@cf/c/drie' ? Promise.reject(new Error('op')) : antwoordVan(30)) };
    const uit = await macros(verzoek(vraag), env(twee, { MACROS_MODELLEN: '@cf/a/een,@cf/b/twee,@cf/c/drie' }), nu, remSleutel);
    expect((await uit.json()).maaltijden.m0).toMatchObject({ koolhydraten: 30, modellen: 2 });
    expect(n).toBe(5); // drie in de eerste ronde, twee controles
    const niets = { run: async () => { throw new Error('de gratis hoeveelheid van vandaag is op'); } };
    expect(await (await macros(verzoek(vraag, { ip: '5.6.7.8' }), env(niets), nu, remSleutel)).json()).toEqual({ onbereikbaar: true });
  });

  test('de rem per IP: na het maximum per minuut 429 met Retry-After', async () => {
    const ai = { run: async () => antwoordVan(10) };
    for (let i = 0; i < MACROS_REM.perMinuut; i += 1) expect((await macros(verzoek(vraag), env(ai), nu, remSleutel)).status).toBe(200);
    const te = await macros(verzoek(vraag), env(ai), nu, remSleutel);
    expect(te.status).toBe(429);
    expect(Number(te.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect((await macros(verzoek(vraag, { ip: '9.9.9.9' }), env(ai), nu, remSleutel)).status).toBe(200);
  });
});
