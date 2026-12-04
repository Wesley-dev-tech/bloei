// Het ene ingangspunt van de demo: main.js laadt dit bestand alleen als DEMO waar is (dynamische import).
import { TEKSTEN } from '../teksten.js';
import { dt } from './teksten.js';

// De privacyverklaring (ui/privacy.js) krijgt in de demo bovenaan een zin dat de demo niets bewaart en met geen dienst verbindt. Alleen hier,
// in de demobundel: in de echte app staat die zin niet.
TEKSTEN.privacy.demo = dt('privacyDemo');

export { startBezoek } from './bezoek.js';
export { toonBalk } from './balk.js';
