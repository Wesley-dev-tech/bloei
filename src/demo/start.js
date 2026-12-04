// Het ene ingangspunt van de demo: main.js laadt dit bestand alleen als DEMO waar is (dynamische import).
import { TEKSTEN } from '../teksten.js';
import { dt } from './teksten.js';

// De regel over Profiel verwijderen is in de demo onwaar (de knop wist er niets), en de demo vraagt geen weer op (ze toont voorbeeldweer):
// alleen hier, in de demobundel, krijgen die twee regels de demotekst.
TEKSTEN.privacy.regel5 = dt('privacyRegel5');
TEKSTEN.privacy.regel6 = dt('privacyRegel6');
TEKSTEN.privacy.regel7 = dt('privacyRegel7');

export { startBezoek } from './bezoek.js';
export { toonBalk } from './balk.js';
