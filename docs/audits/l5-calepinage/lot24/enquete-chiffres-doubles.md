# Enquête — chiffres doubles sur l'écran Expert du 601 (53 / 55 % ; 17 971 / 17 970 / 17 858 kWh)

Lecture seule, aucun correctif appliqué. Code lu sur la branche `lot25/rapport-formats` (départ `lot24/simulation-resynchro`). Pièces : `captures-R87/X_601.json` (texte DOM), `captures-R87/1617_601_production_parpan.png` (vue), `verdicts-R87.md`.
Règle : « établi » = lu dans le code ou vu dans une pièce ; « hypothèse » = vraisemblable, à confirmer par la lecture d'un champ servi nommé plus bas.

## A. « De la consommation » : 53 % et 55 %

Deux grandeurs de même nom, deux champs servis.

| chiffre | où | d'où | établi |
|---|---|---|---|
| 53 % | tuile « De la consommation » de l'étape Résultats | `frontend/src/features/calepinage/production/TuilesResultat.jsx::Consommation` lit `resultat.autoconsommation.taux_couverture` ; le serveur le pose dans `backend/django_core/apps/calepinage/services/etapes/autoconsommation.py::_publier` | oui |
| 55 % | carte « Recommandation » de l'atelier, et `PuceResume` | `apps/web/src/scripts/roofPro11/affichageErp.ts::couvertureServie` lit `chiffrage.couverture_pct`, servi par `backend/django_core/apps/ventes/domain/chiffrage_conception.py::_depuis_conception` (`_pct(table['couverture'])`, 1 décimale) depuis la CONCEPTION rangée du lead (`ventes/conception/valeurs.py::_bilan`) ; peint par `optimizer.ts` (`rp9-reco-cover`, `Math.round`) et `EtapePanneaux.jsx::PuceResume` | oui |

Même définition (énergie autoconsommée / consommation) : ce ne sont ni deux grandeurs mal étiquetées, ni un arrondi (un `Math.round` ne fait pas 2 points). Le serveur prévoit qu'ils soient égaux : quand `taux_de_la_conception` (`etapes/autoconsommation.py`) trouve la conception du lead pour la même pose, `_publier` remplace `taux_couverture` par celui de la conception (`taux_source: 'conception'`). Ils ne diffèrent donc que si :
1. `taux_source == 'pose'` : aucune conception complète lue à la simulation ; la tuile garde le bilan propre de la simulation ; ou
2. `taux_source == 'conception'` mais FIGÉ : `simulation.py` (`CLE_TAUX_CONCEPTION: taux_de_la_conception(calepinage)`, vers l.799) lit la conception AU MOMENT de la simulation ; la conception a ensuite été recalculée, et `chiffrage` relit la nouvelle valeur.

Hypothèse la plus étayée : le cas 2. Indice : la production de la conception a changé entre deux captures de la même trace (17 858 puis 17 970, voir B), donc la conception du 601 a été recalculée après la simulation. Pour trancher : lire `resultat.autoconsommation.taux_source` et `.definition`, et la version de la conception ; version différente => cas 2. `simulation_perimee` (`calepinage/selectors.py` ~l.684) ne compare pas la version de conception du taux : une simulation « à jour » peut porter un taux de conception périmé.

Double calcul réel ? Non (une seule formule), mais deux LECTURES à deux instants de la même valeur, sans contrôle de version entre elles.

Plus petit correctif (un seul des deux) :
- front : dans l'atelier (`affichageErp.ts::couvertureServie`), quand la simulation est à jour, afficher `autoconsommation.taux_couverture` (même champ que la tuile Résultats) ; la conception ne sert qu'en l'absence de simulation. Un champ, un chiffre.
- ou serveur : marquer la simulation périmée quand la version de la conception diffère de celle du taux rangé (le bandeau « à refaire » existe déjà).

## B. Première année : 17 971, 17 970, ~17 858 kWh/an

| chiffre | où | d'où | établi |
|---|---|---|---|
| 17 971 | Résultats « PRODUCTION ANNUELLE (P50) » ; tableau « Par pan » ; Total de l'atelier (« · simulation ») | `resultat.production.total.p50_kwh` (`services/agregation_electrique.py`), lu par `frontend/src/features/calepinage/atelier/coque/etapes/panneaux/sources.js::productionPubliee` et par `affichageErp.ts::p50ADate` / `productionSansServie` | oui |
| 17 970 | carte atelier « PRODUCTION », « Année 1 ~… », ligne « Densité maximale » (capture 1617) | `chiffrage.production_annuelle_kwh` = production de la CONCEPTION rangée (`ventes/domain/chiffrage_conception.py::_depuis_conception`, `ventes/conception/valeurs.py::_bilan` -> `etude_horaire.annuel.production_kwh`), lu par `affichageErp.ts::productionServie`, peint par `optimizer.ts` (`rp9-reco-prod`) et `texteBandeCarte` | oui |
| ~17 858 | mêmes emplacements dans `X_601.json` | même champ `chiffrage.production_annuelle_kwh`, autre état de la conception | emplacement établi ; cause (conception recalculée entre deux captures) = hypothèse |

Lecture :
- 17 858 -> 17 970 : la même case, deux états de la conception du lead. Ce n'est pas un arrondi (0,6 %) mais un recalcul. À confirmer par `chiffrage.production_annuelle_kwh.source` dans les deux états.
- 17 970 / 17 971 : 1 kWh (0,006 %). Deux chemins sur la même pose : conception (`etude_horaire`, `production_annuelle_kwh` arrondi à 2 décimales, `ventes/etude_horaire.py` ~l.1747, puis arrondi écran) et simulation du calepinage (P50). Vraisemblablement un écart d'arrondi/de chaîne entre deux moteurs ; NON établi (il faut les deux valeurs non arrondies, toutes deux servies).
- Étiquette suspecte : sous la carte, « (production estimée — table par latitude) » reste affiché à côté d'un chiffre SERVI (conception). C'est l'étiquette de l'estimation du navigateur, pas du chiffre montré. Établi par le texte de `X_601.json` ; chemin de peinture (`optimizer.ts`) non relu en détail.
- Observation voisine : le Total de `X_601.json` dit « 27 x 710 W · 19,17 kWc · 17 971 kWh/an · simulation », or 17 971 est le P50 de 16 panneaux / 11,36 kWc (tableau « Par pan »). `affichageErp.ts::texteTotalProduction` retombe sur `productionSansServie` -> `p50ADate`, qui ne vérifie pas le kWc, alors que `productionServie` / `couvertureServie` le font. Non confirmé à l'écran.

Plus petit correctif :
- front : une fonction unique dans `affichageErp.ts` qui rend le P50 de la simulation (si à jour ET au même kWc) AVANT `chiffrage.production_annuelle_kwh` ; carte, Année 1, « Densité maximale » et Total la lisent toutes. Un champ, un chiffre.
- front : `p50ADate` ne vaut que pour le kWc de la simulation (même contrôle que `productionServie`).
- front : l'étiquette « table par latitude » ne se montre que si le chiffre est l'estimation du navigateur.
- serveur, si l'on veut que conception et simulation ne divergent jamais : comparer leur version/horodatage à la lecture (voir A).

## À confirmer sur la pile (non fait ici)
Relire les JSON servis du 601 : `autoconsommation.taux_source` + `definition`, `taux_couverture`, `production.total.p50_kwh`, `chiffrage.production_annuelle_kwh.{valeur,source}`, `chiffrage.couverture_pct`, `chiffrage.kwc`. Aucun de ces champs n'est dans les pièces de la trace (seul le texte du DOM l'est).
