# ACAL853 : relecteur F (lot 94)

Front servi : `index-DmZDltba.js` (tête `11b58598fb`), 28/12/2026, de 08:08 à 08:35 UTC environ. Chromium, 1440 × 900, ERP d'essai. Dossier à moi : 1226. Lus sans rien enregistrer : 1139, 992.

| Clause | Verdict | Mesure |
|---|---|---|
| 1. Un seul pan : « Recommandation » et « Total » affichent le même nombre | TENUE | 1139 (12 × 710 W) : « 11 531 kWh/an · simulation » aux deux cartes, deux passages. 1226, pan à 20° (6 × 715 W) : « 6 744 kWh/an · estimation » aux deux, deux passages, et encore après rechargement. |
| 2. Deux pans : le Total est la somme des zones, la zone active y entre avec le nombre de sa carte | TENUE | 992 : Total « 14 877 kWh/an · simulation » = 8 678 (Zone 1, 7 panneaux) + 6 199 (Zone 2, 5 panneaux). La carte montre bien 8 678 ou 6 199 selon la zone choisie. Deux passages. |
| 3. Rien de contradictoire quand le nombre manque | TENUE | 1226, deux pans (18 + 21) : « — » aux deux cartes, « simulation à refaire » sur la première. Deux passages. |
| 4. Un test rejoue les 182 modules de T1-S1-005 | NON JOUÉE par moi | Le test existe (`apps/web/tests/estimatorRuntimePro10Pro11.test.ts`, ligne 2163). Son résultat est à lire dans l'intégration continue. |

Captures : `L93F-853b-1139-p1-*`, `L93F-853b-1139-p2-*`, `L93F-853c-992-total-p0`, `L93F-853b-992-p2-*`, `L93F-853b-pente20-relu-p1-*` et `p2-*`, `L93F-853b-deux-pente20-relu-p1-*` et `p2-*`.

## Constats hors clause

- **L93F-11 (moyen)** — dossier 1226, 39 panneaux de 715 W : l'en-tête dit « 27,89 kWc » et la carte « Total » « 27,88 kWc », sur le même écran. Sous le Total s'écrit alors « Production et économie calculées pour la conception du lead : 27,89 kWc — votre pose en compte 27,88 kWc. » : un écart d'arrondi présenté comme une vraie différence. Attendu : 27,89 partout et pas de message. Deux passages, captures `L93F-853b-deux-pente20-relu-p1-total.png` et `p2-total.png`.
- **L93F-12 (mineur)** — le bandeau « Brouillon non enregistré » occupe 228 px de haut : son texte est serré dans une colonne de 220 px, sur onze lignes. Le toit et le panneau de droite perdent un quart de l'écran. Mêmes captures.

COCHABLE : OUI (le test des 182 modules est à lire en intégration continue)
