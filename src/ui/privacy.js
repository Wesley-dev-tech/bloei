// De privacyverklaring van Bloei (0.9.3): een blad dat opengaat met de knop Privacy op de kaart Over (schermen/meer.js). Het vervangt de
// kaart Privacy die vroeger onder Algemeen stond. De teksten staan in teksten.js onder 'privacy'; elke zin moet waar zijn volgens de code.
// Opbouw: korte inleiding, dan per onderwerp een kopje en een of meer alinea's. Elke alinea is een volledig blok over de breedte (uitgevuld,
// zonder inspringing of opsommingsteken), en geen woord, mailadres of link breekt halverwege af (eigenaar, 4 december 2026).
import { h } from './dom.js';
import { blad, knop } from './componenten.js';
import { t, TEKSTEN } from '../teksten.js';
import { DEMO } from '../kern/demo.js';
import { scrolAanwijzing } from '../schermen/hulp.js';

const kop = (sleutel) => h('h3', { class: 'label privacyblad__kop' }, t('privacy.' + sleutel));
const alinea = (tekst) => h('p', { class: 'privacyblad__tekst' }, tekst);
const deel = (sleutelKop, ...inhoud) => h('section', { class: 'privacyblad__deel' }, kop(sleutelKop), ...inhoud);
// Een dienst: de naam als eigen regel in het vet, de uitleg eronder als gewone alinea.
const dienst = (naam) => h('div', { class: 'privacyblad__dienst' }, h('p', { class: 'privacyblad__naam' }, t('privacy.' + naam)), alinea(t('privacy.' + naam + 'Tekst')));
// Een zin met {naam} erin: dat stuk wordt het gegeven element (een link die niet afbreekt).
function metDelen(tekst, delen) {
  const stukken = tekst.split(/(\{[a-z]+\})/i).map((stuk) => {
    const m = stuk.match(/^\{([a-z]+)\}$/i);
    return m && delen[m[1]] ? delen[m[1]] : stuk;
  });
  return h('p', { class: 'privacyblad__tekst' }, ...stukken);
}
const link = (href, tekst) => h('a', { class: 'privacyblad__link', href, target: '_blank', rel: 'noopener noreferrer' }, tekst);

export function maakPrivacyBlad() {
  const demo = DEMO && typeof TEKSTEN.privacy.demo === 'string' ? TEKSTEN.privacy.demo : null; // alleen in de demo (demo/start.js)
  // De verklaring is lang: het blad houdt de vaste vorm van "Wat is er nieuw" (titel en Sluiten blijven staan) en de tekst schuift
  // binnenin, met dezelfde aanwijzing onderaan als elke lijst die binnenin schuift (schermen/hulp.js, scrolAanwijzing).
  const inhoud = h(
    'div',
    { class: 'stapel privacyblad', tabindex: '0', role: 'document', 'aria-label': t('privacy.titel') },
    h('p', { class: 't-klein t-gedempt privacyblad__datum' }, t('privacy.bijgewerkt')),
    demo ? h('p', { class: 'privacyblad__demo' }, demo) : null,
    alinea(t('privacy.inleiding')),
    deel('wieKop', metDelen(t('privacy.wie', { contact: t('privacy.contact') }), { mail: link('mailto:' + t('privacy.contactMail'), t('privacy.contactMail')) })),
    deel('toestelKop', alinea(t('privacy.toestel')), alinea(t('privacy.gezondheid'))),
    deel('dienstenKop', alinea(t('privacy.diensten')), dienst('app'), dienst('weer'), dienst('kmi'), dienst('klok'), dienst('macros'), dienst('herinneringen')),
    deel('grondKop', alinea(t('privacy.grondToestemming')), alinea(t('privacy.grondBelang'))),
    deel('verplichtKop', alinea(t('privacy.verplicht'))),
    deel('buitenKop', alinea(t('privacy.buiten'))),
    deel('bewaarKop', alinea(t('privacy.bewaarToestel')), alinea(t('privacy.bewaarPush')), alinea(t('privacy.bewaarMacros')), alinea(t('privacy.bewaarDiensten'))),
    deel('cookiesKop', alinea(t('privacy.cookies'))),
    deel('veiligKop', alinea(t('privacy.slot')), alinea(t('privacy.slotCode')), alinea(t('privacy.slotFout')), alinea(t('privacy.slotVergeten')), alinea(t('privacy.slotWissen')), alinea(t('privacy.veilig'))),
    deel('rechtenKop', alinea(t('privacy.rechten'))),
    deel(
      'klachtKop',
      metDelen(t('privacy.klacht'), {
        mail: link('mailto:' + t('privacy.klachtMail'), t('privacy.klachtMail')),
        site: link('https://www.gegevensbeschermingsautoriteit.be', t('privacy.klachtSite')),
      }),
    ),
    deel('wijzigKop', alinea(t('privacy.wijzig'))),
  );
  const b = blad({
    titel: t('privacy.titel'),
    familie: 'algemeen',
    inhoud: scrolAanwijzing(inhoud),
    acties: [knop(t('algemeen.sluiten'), { soort: 'primair', breed: true, opKlik: () => b.sluit() })],
  });
  b.classList.add('privacyblad__blad');
  return b;
}

export function openPrivacy() {
  maakPrivacyBlad().open();
}
