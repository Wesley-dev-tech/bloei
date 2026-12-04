// De tijd van nu voor de klok op Vandaag (src/data/klok.js), op hetzelfde adres als de app: /api/tijd.
// Een functie van Vercel: ze geeft alleen de tijd van de server terug, in ms sinds 1970 (UTC). De klok van de server loopt gelijk met de
// atoomtijd. Er komt niets binnen, er wordt niets bewaard of gelogd, en er komt geen andere dienst bij (eigenaar, 4 december 2026: geen
// dienst waarvan niet bekend is wie hem beheert of waar hij staat; de GDPR). Het antwoord mag nergens bewaard worden: elke vraag krijgt de
// tijd van dat moment.
// Lokaal (vite dev en vite preview) beantwoordt vite.config.js hetzelfde adres met dezelfde functie (tijdAntwoord).

const KOP = { 'Cache-Control': 'no-store, max-age=0' };

// Het antwoord voor /api/tijd: { status, kop, tekst }.
export function tijdAntwoord(nu = Date.now()) {
  return { status: 200, kop: KOP, tekst: JSON.stringify({ utc: nu }) };
}

export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.statusCode = 405;
    return res.end();
  }
  const { status, kop, tekst } = tijdAntwoord();
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  for (const [naam, waarde] of Object.entries(kop)) res.setHeader(naam, waarde);
  return res.end(tekst);
}
