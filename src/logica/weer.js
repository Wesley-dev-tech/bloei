// Het weerbericht op Vandaag: de regels zonder netwerk en zonder locatie (dat doet data/weer.js). Pure functies.
// Eén externe dienst: Open-Meteo (open-meteo.com, CC BY 4.0), gratis voor niet-commercieel gebruik, zonder account en zonder cookies.
// Voor België rekent die dienst met het fijnmazige model van het KNMI (vakjes van ongeveer 2 km). Bloei stuurt alleen de plaats, precies
// zoals het toestel ze geeft (er wordt niets afgerond), en krijgt het weer van het vakje waar die plaats in valt.
// Er is geen naam van een gemeente meer (0.4.8 tot 0.5.6 toonden er een, die ernaast kon zitten): het weer heeft die naam niet nodig, en
// zonder naam valt de tweede dienst weg.

export const WEER_ORIGIN = 'https://api.open-meteo.com';
// De satellietmeting van dezelfde dienst (0.9.7, zie metSatelliet): hoeveel zon er echt op de plek viel.
export const SATELLIET_ORIGIN = 'https://satellite-api.open-meteo.com';

// Een breedte of lengte zoals ze in een vraag staat: het getal van het toestel, onveranderd. Alleen de schrijfwijze ligt vast (nooit
// met een exponent, wat een heel klein getal anders krijgt).
export const graad = (graden) => {
  const tekst = String(graden);
  return /e/i.test(tekst) ? graden.toFixed(15) : tekst;
};

const geldigePlek = (breedte, lengte) =>
  typeof breedte === 'number' && typeof lengte === 'number' && Number.isFinite(breedte) && Number.isFinite(lengte) && Math.abs(breedte) <= 90 && Math.abs(lengte) <= 180;

// ---- Hoe fijn de meting van het toestel is ----
// Een toestel zegt bij elke meting zelf hoe fijn ze is (de straal in meter). Het weer verschilt nauwelijks over een paar kilometer, dus
// een meting hoeft niet op de meter te kloppen. Wel geldt:
//   tot FIJN_M     dit is de plek: meteen gebruiken, er hoeft geen betere meer te komen;
//   tot GRENS_M    bruikbaar: Bloei luistert nog even naar een fijnere en neemt dan de beste; die plek wordt (afgerond) onthouden;
//   grover         een plek op tientallen kilometers: goed genoeg voor het weer van de streek, maar ze wordt niet onthouden.
export const FIJN_M = 1000;
export const GRENS_M = 20000;

// De straal van een meting in meter, of Infinity als het toestel er geen opgeeft.
export const straalVan = (meting) => (Number.isFinite(meting?.coords?.accuracy) && meting.coords.accuracy >= 0 ? meting.coords.accuracy : Infinity);
const heeftPlek = (meting) => geldigePlek(meting?.coords?.latitude, meting?.coords?.longitude);
export const isFijn = (meting) => heeftPlek(meting) && straalVan(meting) <= FIJN_M;
// Geeft het toestel geen straal op, dan weten we niet hoe fijn de meting is: ze is bruikbaar, maar nooit "fijn".
export const isBruikbaar = (meting) => heeftPlek(meting) && (straalVan(meting) <= GRENS_M || straalVan(meting) === Infinity);
// De beste van twee metingen: de fijnste; bij gelijk de nieuwste.
export const besteMeting = (beste, nieuw) => (!beste || straalVan(nieuw) <= straalVan(beste) ? nieuw : beste);

// ---- Zonder plek van het toestel ----
// Het weerbericht staat er altijd, ook als het toestel geen plek geeft (de locatie staat uit, een computer zonder locatiedienst). Dan
// rekent Bloei met de laatste plek die dit toestel gaf (data/weer.js bewaart ze afgerond, alleen op het toestel) en anders met de
// hoofdstad van de tijdzone van het toestel. De tijdzone kent het toestel zelf: daar gaat niets voor naar buiten.
const TIJDZONEPLEK = {
  'Europe/Brussels': [50.85, 4.35],
  'Europe/Amsterdam': [52.37, 4.9],
  'Europe/Luxembourg': [49.61, 6.13],
  'Europe/Paris': [48.86, 2.35],
  'Europe/Berlin': [52.52, 13.4],
  'Europe/London': [51.51, -0.13],
};
export const STANDAARDPLEK = TIJDZONEPLEK['Europe/Brussels'];
// plekVanTijdzone('Europe/Amsterdam') → [breedte, lengte]; een tijdzone die Bloei niet kent, of geen: Brussel.
export const plekVanTijdzone = (tijdzone) => TIJDZONEPLEK[tijdzone] ?? STANDAARDPLEK;
// Een plek zoals ze op het toestel bewaard wordt: afgerond op twee cijfers na de komma (ongeveer een kilometer), of null.
export const rondePlek = (breedte, lengte) => (geldigePlek(breedte, lengte) ? [Math.round(breedte * 100) / 100, Math.round(lengte * 100) / 100] : null);

// ---- Het weer ----
export const WEEKDAGEN = 7; // zoveel dagen toont de kaart: de zeven dagen na vandaag (0.6.4; vroeger vandaag en de zes dagen erna)
export const BEWAARDAGEN = 15; // zoveel dagen vraagt Bloei: zo staan er de zeven dagen na vandaag, ook met een weerbericht van een week oud
export const BEWAARUREN = 168;
export const KWARTIEREN = 16; // de komende vier uur per kwartier: daarmee weet Bloei op het kwartier wanneer er neerslag begint // de uren vanaf nu, per uur: daarmee kent Bloei het weer van "nu" ook als de dienst een tijd niet antwoordt

// Het adres van de vraag: alleen de plaats en wat Bloei wil weten.
//   van nu       temperatuur, gevoelstemperatuur, luchtvochtigheid, weercode, wind (snelheid, richting en windstoten), dag of nacht;
//   per uur      hetzelfde, voor de komende 168 uur;
//   per kwartier alleen de weercode, voor de komende vier uur (0.7.9): zo weet de kaart op het kwartier wanneer er neerslag begint.
//                kwartieren: false laat dat deel weg (het vangnet van data/weer.js als de dienst die vraag niet aanneemt);
//   per uur ook  (0.8.3) de kans op neerslag, de hoeveelheid en de sneeuw: de voorspelling per uur, voor de vakken Regen en Neerslag.
//                neerslagPerUur: false laat ook dat weg; samen met kwartieren: false is het precies de vraag van 0.7.8 (het vangnet);
//   per dag      vijftien dagen vanaf vandaag: het weerbeeld, de laagste en de hoogste temperatuur, de kans op neerslag en hoeveel er
//                verwacht wordt, de sterkste windstoot, zonsopgang en zonsondergang en de uv-index (daarvoor wil de dienst een tijdzone:
//                'auto' is die van de plaats).
const NU = 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day';
const UUR = NU + ',precipitation_probability,precipitation,snowfall';
export function weerAdres(breedte, lengte, { kwartieren = true, neerslagPerUur = true } = {}) {
  if (!geldigePlek(breedte, lengte)) return null;
  const dag = 'weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max,precipitation_sum,snowfall_sum,wind_gusts_10m_max,sunrise,sunset,uv_index_max';
  return `${WEER_ORIGIN}/v1/forecast?latitude=${graad(breedte)}&longitude=${graad(lengte)}&current=${NU}&hourly=${neerslagPerUur ? UUR : NU}&forecast_hours=${BEWAARUREN}${kwartieren ? `&minutely_15=weather_code&forecast_minutely_15=${KWARTIEREN}` : ''}&daily=${dag}&forecast_days=${BEWAARDAGEN}&timezone=auto`;
}

const getal = (w, laag, hoog) => (typeof w === 'number' && Number.isFinite(w) && w >= laag && w <= hoog ? w : null);
const heel = (w, laag, hoog) => (getal(w, laag, hoog) == null ? null : Math.round(w));
// Een hoeveelheid met één cijfer na de komma (0,4 mm blijft 0,4), of null.
const tiende = (w, hoog) => (getal(w, 0, hoog) == null ? null : Math.round(w * 10) / 10);
// Het uur uit een tijdstip van de dienst ('2026-11-25T08:14' → '08:14'), of null.
const uur = (tekst) => (typeof tekst === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(tekst) ? tekst.slice(11, 16) : null);
const weercode = (w) => (Number.isInteger(w) && w >= 0 && w <= 99 ? w : null);
// Het weer van één ogenblik (nu, of één uur): { code, temp, gevoel, vocht, wind, richting, stoot, dag }, of null zonder temperatuur of
// weercode. stoot: de windstoten in km per uur.
const ogenblik = (bron, i) => {
  const op = (veld) => (i == null ? bron?.[veld] : Array.isArray(bron?.[veld]) ? bron[veld][i] : undefined);
  const code = weercode(Number(op('weather_code')));
  const temp = getal(Number(op('temperature_2m')), -90, 60);
  if (code == null || temp == null || op('temperature_2m') == null) return null;
  return { code, temp: Math.round(temp), gevoel: heel(op('apparent_temperature'), -90, 60), vocht: heel(op('relative_humidity_2m'), 0, 100), wind: heel(op('wind_speed_10m'), 0, 400), richting: getal(op('wind_direction_10m'), 0, 360), stoot: heel(op('wind_gusts_10m'), 0, 400), dag: op('is_day') !== 0 };
};

// Het antwoord van de dienst → het weer zoals de kaart het toont, of null als het niet is wat Bloei verwacht (dan komt er geen weer).
//   nu:       code, temp, gevoel, vocht (luchtvochtigheid in procent), wind (km per uur), richting (graden, waar de wind vandaan komt),
//             stoot (windstoten in km per uur), dag (true overdag)
//   vandaag:  min, max, kans (procent), mm (verwachte neerslag), sneeuw (cm), zonOp, zonOnder ('UU:MM'), uv
//   dagen:    tot vijftien dagen vanaf vandaag: [{ datum: 'JJJJ-MM-DD', code, min, max, kans, mm, sneeuw, stootMax, zonOp, zonOnder, uv }]
//   uren:     tot 168 uur vanaf nu: [{ uur: 'JJJJ-MM-DDTUU:00', code, temp, gevoel, vocht, wind, richting, stoot, dag }]
// Ontbreekt een waarde, dan is ze null en toont de kaart een streepje.
export function leesAntwoord(json) {
  const nu = ogenblik(json?.current && typeof json.current === 'object' ? json.current : null, null);
  if (!nu) return null;
  const d = json.daily && typeof json.daily === 'object' ? json.daily : {};
  const op = (lijst, i) => (Array.isArray(lijst) ? lijst[i] : undefined);
  const dagVan = (i) => {
    let min = heel(op(d.temperature_2m_min, i), -90, 60);
    let max = heel(op(d.temperature_2m_max, i), -90, 60);
    if (min != null && max != null && min > max) [min, max] = [null, null];
    return {
      code: weercode(op(d.weather_code, i)),
      min,
      max,
      kans: heel(op(d.precipitation_probability_max, i), 0, 100),
      mm: tiende(op(d.precipitation_sum, i), 500),
      sneeuw: tiende(op(d.snowfall_sum, i), 300),
      stootMax: heel(op(d.wind_gusts_10m_max, i), 0, 400),
      zonOp: uur(op(d.sunrise, i)),
      zonOnder: uur(op(d.sunset, i)),
      uv: heel(op(d.uv_index_max, i), 0, 20),
    };
  };
  const datums = Array.isArray(d.time) ? d.time.filter((x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)).slice(0, BEWAARDAGEN) : [];
  const u = json.hourly && typeof json.hourly === 'object' ? json.hourly : {};
  const uren = (Array.isArray(u.time) ? u.time : [])
    .slice(0, BEWAARUREN)
    // Per uur ook de voorspelde neerslag (0.8.3): kans in procent, mm en cm sneeuw. De dienst geeft die voor het uur dat op dit tijdstip
    // afloopt (het cijfer bij 11:00 gaat over 10:00 tot 11:00), zie neerslagDitUur.
    .map((t, i) => (typeof t === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:00$/.test(t) ? { uur: t, ...ogenblik(u, i), kans: heel(op(u.precipitation_probability, i), 0, 100), mm: tiende(op(u.precipitation, i), 500), sneeuw: tiende(op(u.snowfall, i), 300) } : null))
    .filter((x) => x && x.code != null);
  const k = json.minutely_15 && typeof json.minutely_15 === 'object' ? json.minutely_15 : {};
  const kwartieren = (Array.isArray(k.time) ? k.time : [])
    .slice(0, KWARTIEREN)
    .map((t, i) => (typeof t === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:(00|15|30|45)$/.test(t) && weercode(op(k.weather_code, i)) != null ? { tijd: t, code: op(k.weather_code, i) } : null))
    .filter(Boolean);
  const { code: _code, ...vandaag } = dagVan(0);
  return { ...nu, ...vandaag, dagen: datums.map((datum, i) => ({ datum, ...dagVan(i) })), uren, kwartieren };
}

// ---- De zon van nu, gemeten door de satelliet (eigenaar 16 december 2026, 0.9.7) ----
// Een weermodel kan zich vergissen in lage bewolking: dan staat er "bewolkt" terwijl de zon schijnt. Overdag kijkt Bloei daarom naar de
// satellietmeting van Open-Meteo (dezelfde dienst, gratis): op de plek van het toestel (een vakje van ongeveer 2 km), om de tien
// minuten, met ongeveer twintig minuten vertraging. De meting zegt hoeveel seconden van elke tien minuten de zon scheen (de
// zonneschijnduur zoals de WMO ze telt). Bloei bepaalt zelf geen grenzen: de zon in procent wordt bewolking volgens de tabel van
// MeteoSwiss (de Zwitserse weerdienst), die zon en bewolking in achtsten (okta) aan elkaar koppelt:
//   80 tot 100% zon   0 tot 2 okta   zonnig          (code 0)
//   50 tot 80% zon    3 okta         vrij zonnig     (code 1)
//   20 tot 50% zon    4 tot 6 okta   half bewolkt    (code 2)
//   0 tot 20% zon     7 tot 8 okta   bewolkt         (code 3)
// Bloei neemt de laatste meting, zonder te middelen. De satelliet beslist alleen over zon en wolken: zegt het weermodel regen, sneeuw,
// mist, onweer of iets anders dan zon en wolken (code 0 tot 3), dan blijft dat het weerbeeld. 's Nachts, bij een zon die te laag staat
// om zonneschijn te meten (ZON_HOOGTE_MIN), of zonder verse meting (SATELLIET_OUD_MS) blijft het weermodel. Wat de satelliet niet geeft,
// verandert dus niets: het weer staat er altijd.
export const SATELLIET_OUD_MS = 60 * 60 * 1000; // een meting die ouder is, telt niet meer
export const ZON_HOOGTE_MIN = 5; // graden boven de horizon: lager meet de satelliet geen zonneschijn, ook niet bij een heldere hemel
const ZON_EN_WOLKEN = [0, 1, 2, 3];

// Het adres van de vraag: alleen de plaats. De tijden komen in UTC (GMT), zodat het toestel ze zonder tijdzone kan lezen.
export function satellietAdres(breedte, lengte) {
  if (!geldigePlek(breedte, lengte)) return null;
  return `${SATELLIET_ORIGIN}/v1/archive?latitude=${graad(breedte)}&longitude=${graad(lengte)}&hourly=sunshine_duration&models=satellite_radiation_seamless&temporal_resolution=native&past_hours=2&forecast_hours=1&timezone=GMT`;
}

// Het antwoord van de satelliet → de laatste meting: { tijd (ms, het einde van de meting), zon (0 tot 1: het deel van die minuten met
// zon) }, of null. De dienst zet de zonneschijn bij het einde van de minuten waarover ze gaat (zoals bij de neerslag per uur).
export function leesSatelliet(json) {
  const u = json?.hourly && typeof json.hourly === 'object' ? json.hourly : {};
  const tijden = Array.isArray(u.time) ? u.time : [];
  const zon = Array.isArray(u.sunshine_duration) ? u.sunshine_duration : [];
  const ms = (t) => (typeof t === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t) ? Date.parse(t + 'Z') : NaN);
  for (let i = tijden.length - 1; i >= 1; i -= 1) {
    const eind = ms(tijden[i]);
    const stap = (eind - ms(tijden[i - 1])) / 1000; // de lengte van de meting in seconden (tien minuten, of een kwartier)
    const s = zon[i];
    if (!Number.isFinite(eind) || !(stap > 0 && stap <= 3600) || typeof s !== 'number' || !Number.isFinite(s) || s < 0) continue;
    return { tijd: eind, zon: Math.min(1, s / stap) };
  }
  return null;
}

// De zon in procent → de weercode volgens de tabel van MeteoSwiss (zie boven).
export const zonNaarCode = (zon) => (zon >= 0.8 ? 0 : zon >= 0.5 ? 1 : zon >= 0.2 ? 2 : 3);

// Hoe hoog de zon staat, in graden boven de horizon, op een plek en een ogenblik (de formules van NOAA, tot op een paar tienden van
// een graad: genoeg om te weten of de zon boven ZON_HOOGTE_MIN staat).
export function zonHoogte(breedte, lengte, ogenblik) {
  const rad = Math.PI / 180;
  const dagen = ogenblik / 86400000 + 2440587.5 - 2451545; // dagen sinds 1 januari 2000, 12:00 UTC
  const g = (357.529 + 0.98560028 * dagen) * rad;
  const q = 280.459 + 0.98564736 * dagen;
  const lambda = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const e = (23.439 - 0.00000036 * dagen) * rad;
  const declinatie = Math.asin(Math.sin(e) * Math.sin(lambda));
  const rechteKlimming = Math.atan2(Math.cos(e) * Math.sin(lambda), Math.cos(lambda));
  const sterrentijd = (280.46061837 + 360.98564736629 * dagen + lengte) * rad;
  const uurhoek = sterrentijd - rechteKlimming;
  const b = breedte * rad;
  return Math.asin(Math.sin(b) * Math.sin(declinatie) + Math.cos(b) * Math.cos(declinatie) * Math.cos(uurhoek)) / rad;
}

// Het weer van nu (leesAntwoord) met de zon van de satelliet erin: de weercode van de satelliet, of het weer zoals het was.
//   meting   wat leesSatelliet gaf (of null)
//   plek     [breedte, lengte] van de vraag; nu: het ogenblik van nu (ms)
// Erbij staat satelliet: { zon, tijd } als de satelliet het weerbeeld gaf (alleen voor de tests en het bewaarde weerbericht).
export function metSatelliet(weer, meting, plek, nu = Date.now()) {
  if (!weer || !ZON_EN_WOLKEN.includes(weer.code) || weer.dag === false || !meting || !Array.isArray(plek)) return weer;
  if (!Number.isFinite(meting.tijd) || !Number.isFinite(meting.zon) || nu - meting.tijd > SATELLIET_OUD_MS || meting.tijd - nu > 15 * 60 * 1000) return weer;
  const [breedte, lengte] = plek;
  if (!geldigePlek(breedte, lengte)) return weer;
  // De zon moet hoog genoeg staan tijdens de meting (tien minuten voor het einde) en nu.
  if (zonHoogte(breedte, lengte, meting.tijd - 10 * 60 * 1000) < ZON_HOOGTE_MIN || zonHoogte(breedte, lengte, nu) < ZON_HOOGTE_MIN) return weer;
  return { ...weer, code: zonNaarCode(meting.zon), satelliet: { zon: Math.round(meting.zon * 100) / 100, tijd: meting.tijd } };
}

// Het bewaarde weerbericht, voor nu: wat de dienst eerder voorspelde voor dit uur, voor vandaag en voor de zeven dagen erna.
//   weer   wat leesAntwoord gaf (met dagen en uren), bewaard op het toestel
//   nu     het ogenblik van nu, in de tijd van het toestel
// Geeft het weer zoals de kaart het toont, of null als het bewaarde weerbericht daarvoor te oud is (dit uur staat er niet meer in, of er
// is geen volle week vooruit meer). Zo staat het weer er ook als de dienst een tijd niet antwoordt: het is dan de voorspelling van toen.
export function weerVoorNu(weer, nu = new Date()) {
  if (!weer || !Array.isArray(weer.dagen) || !Array.isArray(weer.uren)) return null;
  const p = (n) => String(n).padStart(2, '0');
  const vandaag = `${nu.getFullYear()}-${p(nu.getMonth() + 1)}-${p(nu.getDate())}`;
  const i = weer.dagen.findIndex((d) => d?.datum === vandaag);
  const ditUur = weer.uren.find((x) => x?.uur === `${vandaag}T${p(nu.getHours())}:00`);
  if (i < 0 || !ditUur || weer.dagen.length - i < WEEKDAGEN + 1) return null;
  const dagen = weer.dagen.slice(i, i + WEEKDAGEN + 1); // vandaag en de zeven dagen erna
  const { datum: _datum, code: _code, ...vanVandaag } = dagen[0];
  const { uur: _uur, ...vanNu } = ditUur;
  // De uren en kwartieren die nog komen gaan mee: daarmee weet de kaart welke neerslag er volgt en wanneer (volgendeNeerslag).
  const vanaf = weer.uren.indexOf(ditUur);
  // Bovenaan blijven kans, mm en sneeuw die van de dag (vanVandaag); die van het uur staan in de uren zelf (neerslagDitUur).
  const { kans: _kans, mm: _mm, sneeuw: _sneeuw, ...ogenblikNu } = vanNu;
  return { ...ogenblikNu, ...vanVandaag, dagen, uren: weer.uren.slice(vanaf, vanaf + 48), kwartieren: Array.isArray(weer.kwartieren) ? weer.kwartieren : [] };
}

// ---- Vooruit kijken (zoals de weer-app van Apple): een vak toont nooit iets wat al voorbij is ----
// Alles hieronder rekent met de klok van het toestel en met wat de dienst al gaf: er gaat geen extra vraag voor naar buiten.
const p2 = (n) => String(n).padStart(2, '0');
const dagSleutel = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const minuutSleutel = (d) => `${dagSleutel(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
export const VOORUIT_UREN = 24; // zo ver kijkt de verwachting: komt er binnen 24 uur geen neerslag, dan staat er niets naast "Voelt als"

// De eerstvolgende zonsopgang of zonsondergang ('zonOp' of 'zonOnder'): 'UU:MM'. Zodra die van vandaag bereikt is, die van morgen.
export function volgendeZon(weer, veld, nu = new Date()) {
  const sleutel = minuutSleutel(nu);
  for (const d of Array.isArray(weer?.dagen) ? weer.dagen : []) if (d?.datum && d[veld] && `${d.datum}T${d[veld]}` > sleutel) return d[veld];
  return weer?.[veld] ?? null;
}

// De neerslag die volgt (eigenaar 29 november 2026: alleen de weerbeelden met neerslag, zoals regen, sneeuw, buien, ijzel en onweer): het
// eerste ogenblik in de komende 24 uur waarop een weerbeeld met neerslag begint. { naam, om: 'JJJJ-MM-DDTUU:MM', minuten }, of null als er
// geen neerslag komt of de dienst geen uren gaf. naam is de naam van dat weerbeeld (weerBeeld, TEKSTEN.weer): lichteRegen, sneeuw, ...
//   het is droog         de eerste neerslag die komt: "Lichte regen over 1 u"
//   er valt al neerslag  het eerste andere weerbeeld met neerslag: van Regen naar "Lichte regen over 45 min"; houdt de neerslag op, dan
//                        de eerstvolgende die daarna begint
// Droge weerbeelden (zon, wolken, mist, storm, vorst) komen er nooit te staan. Geen eigen grenzen: alleen de weercode van de dienst.
// Eerst per kwartier (de komende vier uur), daarna per uur.
const isNeerslag = (code) => REGEN.includes(code) || SNEEUW.includes(code) || ONWEER.includes(code);
export function volgendeNeerslag(weer, nu = new Date()) {
  if (!weer || !Number.isFinite(weer.code) || !Array.isArray(weer.uren) || !weer.uren.length) return null;
  const nuMs = nu.getTime();
  const ms = (tekst) => new Date(tekst).getTime();
  const kwartieren = (Array.isArray(weer.kwartieren) ? weer.kwartieren : []).filter((x) => ms(x.tijd) > nuMs).map((x) => ({ tijd: x.tijd, code: x.code }));
  const na = kwartieren.length ? ms(kwartieren.at(-1).tijd) + 15 * 60000 : nuMs;
  const uren = weer.uren.filter((x) => ms(x.uur) >= na && ms(x.uur) > nuMs && ms(x.uur) <= nuMs + VOORUIT_UREN * 3600000).map((x) => ({ tijd: x.uur, code: x.code }));
  let vorige = weerBeeld({ code: weer.code })?.naam; // het weerbeeld net voor deze stap: eerst dat van nu
  for (const stap of [...kwartieren, ...uren]) {
    const naam = weerBeeld({ code: stap.code })?.naam;
    if (naam && isNeerslag(stap.code) && naam !== vorige) return { naam, om: stap.tijd, minuten: Math.round((ms(stap.tijd) - nuMs) / 60000) };
    vorige = naam ?? vorige;
  }
  return null;
}
// Dezelfde verwachting als korte tekst voor de kaart: { sleutel, naam, aantal?, uur? } (TEKSTEN.weer.verwacht.<sleutel>), of null.
// Binnen het uur in minuten (op vijf afgerond), een vol aantal uren tot zes uur als "over 2 u", en anders het uur van de klok.
export function verwachtingTekst(v, nu = new Date()) {
  if (!v) return null;
  const vijf = Math.max(5, Math.round(v.minuten / 5) * 5);
  if (vijf < 60) return { sleutel: 'overMin', naam: v.naam, aantal: vijf };
  if (vijf % 60 === 0 && vijf <= 6 * 60) return { sleutel: 'overUur', naam: v.naam, aantal: vijf / 60 };
  return { sleutel: v.om.slice(0, 10) === dagSleutel(nu) ? 'om' : 'omMorgen', naam: v.naam, uur: v.om.slice(11, 16) };
}

// De voorspelde neerslag van het lopende uur (eigenaar 30 november 2026): { kans, mm, sneeuw }, of null zonder cijfers van de dienst.
// De dienst geeft per uur "de kans en de hoeveelheid van het voorbije uur": het cijfer bij 11:00 gaat over 10:00 tot 11:00. Om 10:20
// is dat dus het cijfer bij 11:00. Klokslag 11:00 hoort al bij het volgende uur. Er wordt niets opgeteld of afgeteld: het is het
// cijfer van de dienst zelf, en het verspringt elk uur.
export function neerslagDitUur(weer, nu = new Date()) {
  const eind = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate(), nu.getHours() + 1);
  const sleutel = `${dagSleutel(eind)}T${p2(eind.getHours())}:00`;
  const u = (Array.isArray(weer?.uren) ? weer.uren : []).find((x) => x?.uur === sleutel);
  if (!u || (!Number.isFinite(u.kans) && !Number.isFinite(u.mm))) return null;
  return { kans: Number.isFinite(u.kans) ? u.kans : null, mm: Number.isFinite(u.mm) ? u.mm : null, sneeuw: Number.isFinite(u.sneeuw) ? u.sneeuw : null };
}

// De vakken van de kaart die met de klok meegaan: { zonOp, zonOnder, uv, verwachting, kans, mm, sneeuw, perUur }.
//   zonOp, zonOnder   de eerstvolgende (volgendeZon): zodra die van vandaag bereikt is, die van morgen
//   uv                de uv-index van vandaag; is de zon onder, dan die van morgen
//   verwachting       welke neerslag er volgt en wanneer (volgendeNeerslag)
//   kans, mm, sneeuw  de voorspelling van het lopende uur (neerslagDitUur); perUur: true. Gaf de dienst geen cijfers per uur (het
//                     vangnet, een bewaard weerbericht van voor 0.8.3), dan de voorspelling van de dag; perUur: false.
// Er wordt nooit afgeteld wat er al gevallen is (eigenaar 29 november 2026).
export function vooruit(weer, nu = new Date()) {
  if (!weer) return null;
  const vandaag = dagSleutel(nu);
  const dagen = Array.isArray(weer.dagen) ? weer.dagen : [];
  const d = dagen.findIndex((x) => x?.datum === vandaag);
  const onder = d >= 0 && dagen[d].zonOnder ? `${vandaag}T${dagen[d].zonOnder}` : null;
  const uv = onder && minuutSleutel(nu) >= onder ? (dagen[d + 1]?.uv ?? weer.uv ?? null) : (weer.uv ?? null);
  const uur = neerslagDitUur(weer, nu);
  const neerslag = uur ? { ...uur, perUur: true } : { kans: weer.kans ?? null, mm: weer.mm ?? null, sneeuw: weer.sneeuw ?? null, perUur: false };
  return { zonOp: volgendeZon(weer, 'zonOp', nu), zonOnder: volgendeZon(weer, 'zonOnder', nu), uv, verwachting: volgendeNeerslag(weer, nu), ...neerslag };
}

// De windkracht op de schaal van Beaufort (0 tot 12) bij een windsnelheid in km per uur, of null.
const BEAUFORT = [1, 5, 11, 19, 28, 38, 49, 61, 74, 88, 102, 117];
export function windkracht(kmu) {
  if (!Number.isFinite(kmu) || kmu < 0) return null;
  const kracht = BEAUFORT.findIndex((grens) => kmu <= grens);
  return kracht === -1 ? 12 : kracht;
}

// De windrichting in letters (waar de wind vandaan komt), of null: N, NO, O, ZO, Z, ZW, W, NW.
const STREKEN = ['N', 'NO', 'O', 'ZO', 'Z', 'ZW', 'W', 'NW'];
export function windrichting(graden) {
  if (!Number.isFinite(graden) || graden < 0 || graden > 360) return null;
  return STREKEN[Math.round(graden / 45) % 8];
}

// De uv-index in een woord (TEKSTEN.weer.uv<Woord>), of null: laag tot 2, matig tot 5, hoog tot 7, zeer hoog tot 10, daarboven extreem.
export function uvWoord(uv) {
  if (!Number.isFinite(uv) || uv < 0) return null;
  return uv <= 2 ? 'uvLaag' : uv <= 5 ? 'uvMatig' : uv <= 7 ? 'uvHoog' : uv <= 10 ? 'uvZeerHoog' : 'uvExtreem';
}

// Het weerbeeld: het icoon en de naam (TEKSTEN.weer) bij een weercode van de WMO, zoals Open-Meteo ze geeft.
// Open-Meteo is de maatstaf: waar de dienst zwaar meldt (65, 75, 82, 86, 97, 99), zegt de naam dat ook. Lichte en matige vormen
// van hetzelfde weer delen soms een korte naam (motregen, ijzel, mist).
// 's Nachts een maan in plaats van een zon (alleen voor het weer van nu; een dag in de week is altijd overdag).
//
// De iconen zijn eigen tekeningen (src/iconen/eigen/weer-*.svg), allemaal in een stijl: wolk, zon en maan in lijnen, en gevuld wat
// er valt. Elk weerbeeld heeft zijn eigen icoon, geen twee namen delen er een (tests/logica/weer.test.js). Licht, gewoon en zwaar
// verschillen in wat er valt: een druppel, drie druppels of slagregen; een, drie of vijf vlokken; twee of vier hagelstenen.
// Bij buien staat de zon of de maan achter de wolk.
const BEELD = {
  0: ['eigen/weer-zonnig', 'zonnig'], 1: ['eigen/weer-vrij-zonnig', 'vrijZonnig'], 2: ['eigen/weer-half-bewolkt', 'halfBewolkt'], 3: ['eigen/weer-bewolkt', 'bewolkt'],
  45: ['eigen/weer-mist', 'mist'], 48: ['eigen/weer-mist', 'mist'],
  51: ['eigen/weer-motregen', 'motregen'], 53: ['eigen/weer-motregen', 'motregen'], 55: ['eigen/weer-motregen', 'motregen'],
  56: ['eigen/weer-ijzel', 'ijzel'], 57: ['eigen/weer-ijzel', 'ijzel'], 66: ['eigen/weer-ijzel', 'ijzel'], 67: ['eigen/weer-ijzel', 'ijzel'],
  61: ['eigen/weer-regen-licht', 'lichteRegen'], 63: ['eigen/weer-regen', 'regen'], 65: ['eigen/weer-regen-zwaar', 'zwareRegen'],
  71: ['eigen/weer-sneeuw-licht', 'lichteSneeuw'], 73: ['eigen/weer-sneeuw', 'sneeuw'], 75: ['eigen/weer-sneeuw-zwaar', 'zwareSneeuw'], 77: ['eigen/weer-sneeuw', 'sneeuw'],
  80: ['eigen/weer-buien-licht', 'lichteBuien'], 81: ['eigen/weer-buien', 'buien'], 82: ['eigen/weer-buien-zwaar', 'zwareBuien'],
  85: ['eigen/weer-sneeuwbuien', 'sneeuwbuien'], 86: ['eigen/weer-sneeuwbuien-zwaar', 'zwareSneeuwbuien'],
  // Onweer: 95 onweer, 97 zwaar onweer. 96 en 99 (onweer met lichte of zware hagel) geven alleen de modellen die hagel voorspellen;
  // alle andere melden 95 en 97 (open-meteo.com/en/docs, de tabel met weercodes).
  95: ['eigen/weer-onweer', 'onweer'], 96: ['eigen/weer-onweer-hagel', 'onweerHagel'], 97: ['eigen/weer-onweer-zwaar', 'zwaarOnweer'], 99: ['eigen/weer-onweer-hagel-zwaar', 'onweerZwareHagel'],
};
// Het icoon voor een weercode die Bloei niet kent, en voor de kaart zolang het weer er nog niet is.
export const WEERICOON_ONBEKEND = 'eigen/weer-bewolkt';
export const WEERICOON_WACHT = 'eigen/weer-half-bewolkt';
// 's Nachts: de maan in plaats van de zon.
const NACHT = {
  'eigen/weer-zonnig': 'eigen/weer-helder',
  'eigen/weer-vrij-zonnig': 'eigen/weer-vrij-helder',
  'eigen/weer-half-bewolkt': 'eigen/weer-half-bewolkt-nacht',
  'eigen/weer-buien-licht': 'eigen/weer-buien-licht-nacht',
  'eigen/weer-buien': 'eigen/weer-buien-nacht',
  'eigen/weer-buien-zwaar': 'eigen/weer-buien-zwaar-nacht',
  'eigen/weer-sneeuwbuien': 'eigen/weer-sneeuwbuien-nacht',
  'eigen/weer-sneeuwbuien-zwaar': 'eigen/weer-sneeuwbuien-zwaar-nacht',
};
const NACHTNAAM = { zonnig: 'helder', vrijZonnig: 'vrijHelder' };
// Storm en vorst hebben geen weercode. Bloei leest ze uit de windstoten en de temperatuur van de dienst, met de grens van het KMI waar
// er een is: storm vanaf windstoten van 80 km per uur (code geel voor wind), vorst vanaf -5 graden. Alleen bij droog weer: valt er
// neerslag of onweert het, dan blijft dat het weerbeeld (de waarschuwing van het KMI zegt dan wel dat het ook stormt of vriest).
export const STORM_KMU = 80;
export const VORST_GRADEN = -5;
const DROOG = [0, 1, 2, 3, 45, 48];
const STORM = ['eigen/weer-storm', 'storm']; // windvlagen; het vak Wind op de kaart houdt zijn eigen icoon
const VORST = ['eigen/weer-vorst', 'vorst']; // een ijskristal: geen thermometer (die staat in de kop van de kaart)
export const WEERNAMEN = [...new Set([...Object.values(BEELD).map((b) => b[1]), ...Object.values(NACHTNAAM), STORM[1], VORST[1]])];
export const WEERICONEN = [...new Set([...Object.values(BEELD).map((b) => b[0]), ...Object.values(NACHT), STORM[0], VORST[0]])];

// weerBeeld({ code, dag?, stoot?, temp? }) → { icoon, naam }, of null zonder weercode. Een code die Bloei niet kent, is gewoon bewolkt.
// stoot: de windstoten in km per uur; temp: de temperatuur (voor een dag in de week: de hoogste van die dag).
export function weerBeeld(weer) {
  if (!weer || !Number.isFinite(weer.code)) return null;
  if (DROOG.includes(weer.code)) {
    if (Number.isFinite(weer.stoot) && weer.stoot >= STORM_KMU) return { icoon: STORM[0], naam: STORM[1] };
    if (Number.isFinite(weer.temp) && weer.temp <= VORST_GRADEN && weer.code !== 45 && weer.code !== 48) return { icoon: VORST[0], naam: VORST[1] };
  }
  const [icoon, naam] = BEELD[weer.code] ?? [WEERICOON_ONBEKEND, 'bewolkt'];
  const nacht = weer.dag === false;
  return { icoon: nacht ? (NACHT[icoon] ?? icoon) : icoon, naam: nacht ? (NACHTNAAM[naam] ?? naam) : naam };
}

// De groep zinnen van de motivator die bij het weer van nu hoort (TEKSTEN.motivatie, logica/motivatie.js), of null als er niets over te
// zeggen valt (een zachte nacht zonder regen). Open-Meteo is de maatstaf: het weer zelf leest de zin alleen uit de weercode, zonder eigen
// grenzen op wind, regen of sneeuw. Eerst het zware weer zoals de dienst het meldt, waarbij de zin ook raad geeft (WEER_EXTREEM): zwaar
// onweer, zware sneeuw, ijzel, zware regen, en een hittegolf. Daarna het gewone weer, het opvallendste eerst: onweer en sneeuw, hitte en
// vorst, regen en mist, en pas daarna een warme dag, zon, kou of een grijze lucht. Voor warm en koud bestaat geen weercode: daar telt
// de temperatuur van de dienst.
const ONWEER = [95, 96, 97, 99];
const ZWAAR_ONWEER = [97, 99]; // wat Open-Meteo zelf zwaar noemt: zwaar onweer (97) en onweer met zware hagel (99)
const SNEEUW = [71, 73, 75, 77, 85, 86];
const ZWARE_SNEEUW = [75, 86]; // zware sneeuw en zware sneeuwbuien
const REGEN = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82];
const ZWARE_REGEN = [65, 82]; // zware regen en zware buien
const IJZEL = [56, 57, 66, 67];
const MIST = [45, 48];
const HELDER = [0, 1];
const BEWOLKT = [2, 3];
export const HEET_GRADEN = 27; // vanaf hier geeft de zin raad: drinken, schaduw, koel blijven, zorgen voor jezelf
export const WARM_GRADEN = 25; // een zomerse dag
// Een hittegolf zoals het KMI ze telt (vijf dagen na elkaar minstens 25 graden, waarvan drie minstens 30), gelezen in de verwachting:
// vandaag en de vier dagen erna. Wat voorbij is, kent Bloei niet; een warme dag zonder zo'n verwachting krijgt de zinnen van weerHeet.
export function isHittegolf(weer) {
  const dagen = Array.isArray(weer?.dagen) ? weer.dagen.slice(0, 5) : [];
  if (dagen.length < 5 || !dagen.every((d) => Number.isFinite(d?.max) && d.max >= 25)) return false;
  return dagen.filter((d) => d.max >= 30).length >= 3;
}
export function weerSoort(weer) {
  if (!weer || !Number.isFinite(weer.code) || !Number.isFinite(weer.temp)) return null;
  const { code, temp, dag = true } = weer;
  // Zwaar weer, zoals de weerdienst het meldt: de zin geeft raad.
  if (ZWAAR_ONWEER.includes(code)) return 'weerZwaarOnweer';
  if (ZWARE_SNEEUW.includes(code)) return 'weerSneeuwval';
  if (IJZEL.includes(code)) return 'weerIjzel';
  if (ZWARE_REGEN.includes(code)) return 'weerStortregen';
  // Gewoon weer.
  if (ONWEER.includes(code)) return 'weerOnweer';
  if (SNEEUW.includes(code)) return 'weerSneeuw';
  if (isHittegolf(weer)) return 'weerHittegolf';
  if (temp >= HEET_GRADEN) return 'weerHeet';
  if (temp <= 0) return 'weerVorst';
  if (REGEN.includes(code)) return 'weerRegen';
  if (MIST.includes(code)) return 'weerMist';
  if (temp >= WARM_GRADEN) return 'weerWarm';
  if (HELDER.includes(code) && dag !== false) return 'weerZon';
  if (temp <= 7) return 'weerKoud';
  if (BEWOLKT.includes(code) && dag !== false) return 'weerGrijs';
  return null;
}
// De groepen waarbij de zin raad geeft: het extreme weer en een hete dag.
export const WEER_EXTREEM = ['weerZwaarOnweer', 'weerSneeuwval', 'weerIjzel', 'weerStortregen', 'weerHittegolf'];
// Alle weergroepen, voor de tests.
export const WEERGROEPEN = [...WEER_EXTREEM, 'weerOnweer', 'weerSneeuw', 'weerHeet', 'weerVorst', 'weerRegen', 'weerMist', 'weerWarm', 'weerZon', 'weerKoud', 'weerGrijs'];

// De demo verbindt met geen enkele dienst (BESLISSING 364) en vraagt geen locatie: ze krijgt voorbeeldweer dat bij de maand past, vast
// per dag, met een week erbij. Sinds 0.7.9 ook met de uren van drie dagen en met zon op en zon onder per dag, zodat de demo net als de
// echte kaart vooruit kijkt (vooruit): een natte dag is vandaag de hele dag nat en loopt uit tot 6 uur 's ochtends; op een latere natte
// dag valt de neerslag tussen 9 en 14 uur.
export function voorbeeldWeer(datumSleutel) {
  const [jaar, maand, dagNr] = String(datumSleutel).split('-').map((x) => Number(x) || 1);
  const winter = [{ code: 3, temp: 4, kans: 30, mm: 0.3 }, { code: 61, temp: 6, kans: 90, mm: 6 }, { code: 0, temp: 2, kans: 5, mm: 0 }, { code: 71, temp: -1, kans: 80, mm: 3, sneeuw: 2 }, { code: 2, temp: 5, kans: 15, mm: 0 }, { code: 80, temp: 7, kans: 70, mm: 4 }, { code: 45, temp: 3, kans: 20, mm: 0 }];
  const tussen = [{ code: 61, temp: 11, kans: 85, mm: 5 }, { code: 3, temp: 12, kans: 35, mm: 0.4 }, { code: 0, temp: 14, kans: 5, mm: 0 }, { code: 45, temp: 8, kans: 20, mm: 0 }, { code: 2, temp: 13, kans: 15, mm: 0 }, { code: 80, temp: 10, kans: 70, mm: 4 }, { code: 1, temp: 15, kans: 10, mm: 0 }];
  const zomer = [{ code: 0, temp: 23, kans: 0, mm: 0 }, { code: 2, temp: 20, kans: 15, mm: 0 }, { code: 0, temp: 29, kans: 5, mm: 0 }, { code: 80, temp: 18, kans: 70, mm: 4 }, { code: 1, temp: 24, kans: 5, mm: 0 }, { code: 95, temp: 22, kans: 80, mm: 9 }, { code: 3, temp: 19, kans: 30, mm: 0.5 }];
  const koud = [12, 1, 2].includes(maand);
  const warm = [6, 7, 8].includes(maand);
  const lijst = koud ? winter : warm ? zomer : tussen;
  const sleutel = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const klok = (minuten) => `${String(Math.floor(minuten / 60)).padStart(2, '0')}:${String(minuten % 60).padStart(2, '0')}`;
  const [op, onder, uv] = koud ? [8 * 60 + 20, 16 * 60 + 45, 1] : warm ? [5 * 60 + 40, 21 * 60 + 50, 7] : [7 * 60 + 10, 19 * 60 + 20, 3];
  const dagen = Array.from({ length: WEEKDAGEN + 1 }, (_, i) => {
    const w = lijst[(dagNr + i) % lijst.length];
    return { datum: sleutel(new Date(jaar, maand - 1, dagNr + i, 12)), code: w.code, min: w.temp - 4, max: w.temp + 2, kans: w.kans, mm: w.mm, zonOp: klok(op + i), zonOnder: klok(onder - i), uv };
  });
  const nu = lijst[dagNr % lijst.length];
  // De uren van vandaag en de twee dagen erna.
  const nat = isNeerslag;
  const uren = [];
  for (let i = 0; i < 3; i += 1) {
    const w = lijst[(dagNr + i) % lijst.length];
    const gisteren = i > 0 ? lijst[(dagNr + i - 1) % lijst.length] : null;
    const uitloop = i === 1 && nat(gisteren.code); // de natte dag van vandaag loopt uit tot 6 uur
    for (let u = 0; u < 24; u += 1) {
      const valt = nat(w.code) && (i === 0 || (u >= 9 && u < 14));
      const loopt = uitloop && u < 6;
      const bron = loopt && !valt ? gisteren : w;
      const natUur = valt || loopt;
      uren.push({
        uur: `${dagen[i].datum}T${String(u).padStart(2, '0')}:00`,
        code: natUur ? bron.code : nat(w.code) ? 3 : w.code,
        temp: w.temp, gevoel: w.temp - 2, vocht: Math.min(95, 60 + Math.round(w.kans / 3)), wind: 12, richting: 225, stoot: null, dag: u * 60 >= op + i && u * 60 < onder - i,
        // de voorspelling van dit uur (0.8.3): in een nat uur de kans van die dag en een deel van wat er valt, anders bijna niets
        kans: natUur ? bron.kans : Math.min(w.kans, 10),
        mm: natUur ? Math.max(0.1, Math.round((bron.mm / (i === 0 && valt ? 12 : 5)) * 10) / 10) : 0,
        sneeuw: natUur && bron.sneeuw ? Math.max(0.1, Math.round((bron.sneeuw / (i === 0 && valt ? 12 : 5)) * 10) / 10) : 0,
      });
    }
  }
  return {
    code: nu.code, temp: nu.temp, gevoel: nu.temp - 2, vocht: Math.min(95, 60 + Math.round(nu.kans / 3)), wind: 12, richting: 225, dag: true,
    min: dagen[0].min, max: dagen[0].max, kans: nu.kans, mm: nu.mm, sneeuw: nu.sneeuw ?? 0,
    zonOp: klok(op), zonOnder: klok(onder), uv,
    dagen,
    uren,
    kwartieren: [],
  };
}
