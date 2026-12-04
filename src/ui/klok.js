// De klok naast de datum onder de begroeting op Vandaag (data/klok.js): uren, minuten en seconden, in de tijdzone van het toestel.
// Ze verspringt precies op de seconde. Een puntje scheidt ze van de datum, zoals de puntjes in de weerregel. De cijfers zijn even breed
// (tabular-nums, scherm-vandaag.css): zo schuift er niets als de seconden verspringen.
// Voor een schermlezer leest de klok niet elke seconde voor: ze staat er als gewone tekst, met de tijd in uren en minuten als label.
// Vooraan staat een klokicoon dat leeft, zoals de weerbeelden (stijl/beweging.css): de grote wijzer tikt mee met de seconden van de klok
// ernaast (elke seconde een stap, met een kleine veer) en de kleine wijzer staat op het uur van nu. Wie minder beweging vraagt, krijgt
// het stilstaande icoon.
// klok() -> { el, stop() }: stop haalt de timer weg als Vandaag dichtgaat.
import { h } from './dom.js';
import { icoon } from './iconen.js';
import { magBewegen } from './beweging.js';
import { nuMs } from '../data/klok.js';
import { klokTekst, tijdzoneVanToestel, totVolgendeSeconde } from '../logica/klok.js';
import { luister } from '../kern/bus.js';

export function klok() {
  const tijd = h('time', { class: 'begroeting__klok' });
  const beeld = icoon('klok', { stijl: 'eigen', grootte: 16, klasse: 'begroeting__klokicoon icoon--tikt' });
  const wijzer = beeld.querySelector?.('.k-wijzer');
  const uur = beeld.querySelector?.('.k-uur');
  const el = h('span', { class: 'begroeting__tijd' }, h('span', { class: 'begroeting__punt', 'aria-hidden': 'true' }), beeld, tijd);
  let timer = null;
  let vorige = '';
  let graden = null; // de stand van de grote wijzer, opgeteld: van 59 naar 0 tikt hij verder rond in plaats van terug te draaien
  const wijzers = (tekst) => {
    if (!wijzer || !uur || !magBewegen()) return;
    const [u, m, sec] = tekst.split(':').map(Number);
    const doel = sec * 6;
    if (graden == null) {
      wijzer.style.transition = 'none'; // de eerste stand meteen, zonder veer
      graden = doel;
      requestAnimationFrame(() => (wijzer.style.transition = ''));
    } else {
      graden += (((doel - graden) % 360) + 360) % 360;
    }
    wijzer.style.transform = `rotate(${graden}deg)`;
    uur.style.transform = `rotate(${(u % 12) * 30 + m / 2}deg)`;
  };
  const teken = () => {
    const ms = nuMs();
    const tekst = klokTekst(ms, tijdzoneVanToestel()); // elke seconde opnieuw: verandert de tijdzone van het toestel, dan loopt de klok mee
    if (tekst !== vorige) {
      wijzers(tekst);
      tijd.textContent = tekst;
      tijd.setAttribute('datetime', new Date(ms).toISOString());
      if (tekst.slice(0, 5) !== vorige.slice(0, 5)) tijd.setAttribute('aria-label', tekst.slice(0, 5));
      vorige = tekst;
    }
    timer = setTimeout(teken, totVolgendeSeconde(ms));
  };
  teken();
  // Gelijkt de klok af met de dienst, dan meteen de juiste seconde (niet pas bij de volgende tik).
  const stopLuister = luister('klok:afgelijkt', () => {
    clearTimeout(timer);
    teken();
  });
  return {
    el,
    stop() {
      clearTimeout(timer);
      stopLuister();
    },
  };
}
