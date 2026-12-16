// POST /macros (Bloei 0.9.6, eigenaar 16 december 2026): de macro's en de energie van maaltijden, berekend door drie gratis AI-modellen van
// drie makers op Workers AI (gpt-oss van OpenAI, Gemma van Google, Llama van Meta) die elkaar controleren; per waarde telt de mediaan
// (src/logica/macros.js, berekenMacros). Zo staat alles in deze ene Worker: er is geen sleutel of token nodig, de koppeling "AI" in
// wrangler.toml geeft toegang, binnen de gratis hoeveelheid van Workers AI (10.000 neurons per dag). Cloudflare bewaart de vragen niet
// en traint er niet op.
// De app stuurt per maaltijd alleen een betekenisloos nummer, de soort en de tekst (geen datum, naam of tijd). Hier wordt niets bewaard
// en niets gelogd. Alleen de app zelf (TOEGELATEN_ORIGIN) mag vragen, met een eigen rem per IP in het geheugen.
// Lukt het niet (geen koppeling, de gratis hoeveelheid van de dag is op, geen enkel model antwoordt), dan 200 met {"onbereikbaar":true}:
// de app toont dan gewoon geen getallen en vraagt het later opnieuw.
import { MODELLEN, berekenMacros, controleerVraag, tekstUitAntwoord } from '../../src/logica/macros.js';

export const MACROS_MAX_BODY = 40000; // bytes: dertig maaltijden van hoogstens 600 tekens, met ruimte voor letters met accenten
const MAX_UIT = 3000; // tokens per antwoord: genoeg voor dertig maaltijden, en een grens voor de gratis hoeveelheid
// De rem: per IP (per /64 bij IPv6) hoogstens zoveel vragen per minuut en per uur. Een maand die voor het eerst opengaat, kost een paar vragen.
export const MACROS_REM = { perMinuut: 12, perUur: 120 };
const MAX_IPS = 2000;
const rem = new Map();
export function wisMacrosRem() {
  rem.clear();
}

const KOPPEN = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'" };
const cors = (origin) => ({
  ...KOPPEN,
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
  'Access-Control-Expose-Headers': 'Retry-After',
  Vary: 'Origin',
});
const json = (status, data, koppen) => new Response(JSON.stringify(data), { status, headers: { ...koppen, 'Content-Type': 'application/json; charset=utf-8' } });

function geremd(sleutel, nu) {
  const minuut = Math.floor(nu / 60000);
  const uur = Math.floor(nu / 3600000);
  let r = rem.get(sleutel);
  if (!r || r.uur !== uur) r = { uur, nUur: 0, minuut, nMin: 0 };
  if (r.minuut !== minuut) Object.assign(r, { minuut, nMin: 0 });
  if (r.nUur >= MACROS_REM.perUur) return 3600 - Math.floor((nu % 3600000) / 1000);
  if (r.nMin >= MACROS_REM.perMinuut) return 60 - Math.floor((nu % 60000) / 1000);
  r.nMin += 1;
  r.nUur += 1;
  rem.delete(sleutel);
  rem.set(sleutel, r);
  while (rem.size > MAX_IPS) rem.delete(rem.keys().next().value);
  return 0;
}

async function leesJson(verzoek) {
  if (Number(verzoek.headers.get('Content-Length') ?? 0) > MACROS_MAX_BODY) return { fout: 'te-groot' };
  const tekst = await verzoek.text();
  if (new TextEncoder().encode(tekst).byteLength > MACROS_MAX_BODY) return { fout: 'te-groot' };
  try {
    return { json: JSON.parse(tekst) };
  } catch {
    return { fout: 'ongeldig' };
  }
}

export function modellenUit(waarde) {
  const lijst = String(waarde ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter((x) => /^@(cf|hf)\/[a-z0-9-]+\/[a-zA-Z0-9._:-]+$/.test(x));
  return (lijst.length ? lijst : MODELLEN).slice(0, 3);
}

// remSleutel: dezelfde sleutel per IP als de rest van de Worker (index.js, remSleutelGeheugen).
export async function macros(verzoek, env, nu, remSleutel) {
  const origin = verzoek.headers.get('Origin');
  if (!['POST', 'OPTIONS'].includes(verzoek.method)) return json(405, { fout: 'methode' }, KOPPEN);
  if (!env.TOEGELATEN_ORIGIN || origin !== env.TOEGELATEN_ORIGIN) return json(403, { fout: 'verboden' }, KOPPEN);
  const koppen = cors(origin);
  if (verzoek.method === 'OPTIONS') return new Response(null, { status: 204, headers: koppen });
  const wacht = geremd(remSleutel(verzoek.headers.get('CF-Connecting-IP') || 'onbekend'), nu);
  if (wacht) return json(429, { fout: 'later' }, { ...koppen, 'Retry-After': String(wacht) });
  const lijf = await leesJson(verzoek);
  if (lijf.fout) return json(lijf.fout === 'te-groot' ? 413 : 400, { fout: lijf.fout }, koppen);
  const maaltijden = controleerVraag(lijf.json);
  if (!maaltijden) return json(400, { fout: 'vraag' }, koppen);
  if (!env.AI?.run) return json(200, { onbereikbaar: true }, koppen);
  const vraag = async (opdracht, inhoud, model) =>
    tekstUitAntwoord(
      await env.AI.run(model, {
        messages: [
          { role: 'system', content: opdracht },
          { role: 'user', content: JSON.stringify(inhoud) },
        ],
        temperature: 0,
        max_tokens: MAX_UIT,
      }),
    );
  try {
    const uitkomst = await berekenMacros(maaltijden, vraag, modellenUit(env.MACROS_MODELLEN));
    return json(200, uitkomst ? { maaltijden: uitkomst } : { onbereikbaar: true }, koppen);
  } catch {
    return json(200, { onbereikbaar: true }, koppen);
  }
}
