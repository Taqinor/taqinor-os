# Lot 26 — défauts R100 (session cloud)

Branche `cloud/lot26-defauts-r100`, partie de `origin/dev-lot26` (c704d456). Six commits, un par point.
Aucune PR, aucune coche, rien dans `docs/plans/`. Aucun golden, `contract_samples`, instantané ni liste
d'exceptions modifié. Non touchés (pris ailleurs) : ACAL1608, F1, F2, F3, ACAL2074.

## Bilan

| Point | Commit | Ce qui change | Test nommé (module existant) | Rouge vu | Mutant |
|---|---|---|---|---|---|
| ACAL1706 / F7 | 340cc9bd | Les cotes tapées à « Créer le toit » (Longueur, Largeur) sont rangées dans le document (`cotesToit`, avec l'empreinte du tracé) et reviennent à la réouverture ; elles ne reviennent pas si le tracé a été modifié depuis. | `apps/web/tests/userJourneyPro11.test.ts` « ACAL1706 … » | `expected null to deeply equal { longueur: '12,4', largeur: '8,6' }` | rouge |
| ACAL1719 / F6 | 33d71d5f | Plan de pose : les numéros de module sont dessinés après toutes les flèches, sur un fond ; le retour en diagonale ne les cache plus. Le plan de câblage garde sa flèche. | `test_cal211_plan_pose.py::NumerosLisiblesSousLesFlechesTest` | 9 échecs, dont « le numero 11 est sous la fleche » | rouge |
| ACAL1644 | 19f21739 | La case « Il y a un groupe sur le site » passe par le composant commun de case à cocher (cible de 44 px, comme « hors réseau »). | `atelier/PanneauBatterie.test.jsx` | oui | rouge |
| ACAL1655 | fe04b9d2 | Motifs des étapes (neige, ombrage proche, horizon, niveau d'irradiance, auxiliaires, qualité de module, LID) : une phrase courte, sans majuscule d'insistance ni mot de développeur. | `test_calx161_salissure.py`, `test_calx162_niveau_irradiance.py`, `test_calx175_auxiliaires.py`, `test_calx156_etape_horizon.py`, `test_calx157_etape_ombrage.py`, `test_calx166_lid.py` | 6 échecs à la lane, 10 à 11 chez le juge | rouge |
| F5 | 98f39dbc | Carte sans consommation : « L'autoconsommation n'est pas calculée : saisissez la consommation, ou relancez la simulation si elle l'est déjà. » | `test_calx190_autoconsommation.py` | oui | rouge |
| F4 | 03e2b834 | Refus des fenêtres de décharge : « Ajoutez au moins une fenêtre de décharge (les heures où la batterie rend son énergie). » ; le bandeau nomme « Fenêtres de décharge » ; chaque fenêtre porte son titre « Fenêtre N » (D-ACAL-228). | `test_acal_batterie_declaration.py`, `atelier/PanneauBatterie.test.jsx` | oui | rouge |

## Contrôles sur la branche pliée

- `flake8 --isolated --max-line-length=120` sur le Python touché : propre.
- `eslint` sur les fichiers d'écran touchés : propre.
- Django, les 11 modules de test touchés plus `test_calx196_golden` : 385 tests, OK.
- vitest (`frontend` : calepinage et ventes ; `apps/web` : outil du toit et `tests`) : voir « Contrôles d'écran » en fin de fichier.

## À savoir avant de plier

1. **Golden en retard sur le texte, non modifié.** `tests/golden_simulation/cascade_pluriannuelle_casablanca.json`
   porte encore les anciennes phrases de motif (neige, etc.). Son test (`test_calx196_golden`) ne compare pas
   `motif_omission` et reste vert. Le régénérer est un geste de l'orchestrateur.
2. **Assertions réalignées dans des tests ordinaires** (pas des goldens) : `test_calx156_etape_horizon.py` ne cherche
   plus « userhorizon » ni la date « 21/09/2026 » dans le motif, puisque le motif ne les dit plus ; `PanneauBatterie.test.jsx`
   ne cherche plus `size-5`, qui épinglait la case trop petite. À relire.
3. **ACAL1644 : la largeur réelle de 44 px n'est pas mesurée à l'écran** (jsdom ne met pas en page). Le composant
   commun est celui de la case voisine ; si la mesure sur la pile donne moins, c'est une règle `min-width` à ajouter
   dans `01-base.css`.
4. **ACAL1706 : `cotesToit` est une clé nouvelle du document de l'outil**, et trois lignes de `roof-tool-pro11.ts`
   sont touchées. L'aller-retour est prouvé par la session de l'outil (`userJourneyPro11`), pas par un enregistrement
   HTTP réel dans l'ERP.
5. **Restes d'ACAL1655, non faits** : l'étape 11 dit encore « Une donnée manque. » (il faut un intitulé dans
   `services/rapport/champs_lisibles.py::INTITULES_CHEMINS`, hors des fichiers de la lane) ; des majuscules
   d'insistance restent dans des *mentions* (batterie, bifacial, mismatch d'ombrage, indisponibilité) ; les motifs
   salissure et MPPT restent longs ; le motif d'horizon sans profil cite encore le chemin `horizon.points`.

## Instructions sans correctif (lecture du code c704d456, aucun objet de production relu)

### Calepinage 690 : en-tête « 5 kW », Documents « 10 kW »

- **En-tête** : `electrique.py::resoudre_materiel` prend l'onduleur saisi à l'étape Électrique, sinon celui de la
  conception du lead (dimensionnée sur la facture), sans regarder le nombre de panneaux posés.
- **« Le devis portera »** : `devis_apercu.py` compose à blanc avec `devis.py::_onduleur_designe`, qui ne rend rien
  sans onduleur saisi ; `composition_residentielle.py::choisir_onduleur` choisit alors d'après la pose réelle.
- **Lequel est retenu** : celui de « Le devis portera ». « Générer le devis » passe par la même composition : l'aperçu dit vrai.
- **Défaut : oui**, deux sources pour l'onduleur d'un même projet (plans et schéma d'un côté, devis de l'autre),
  sans un mot à l'écran. Gravité probable S2.
- **Plus petite correction** : `devis_apercu.py::_ecarts` signale aussi l'onduleur venu de la conception du lead quand
  la composition en pose un autre. Aligner `resoudre_materiel` change l'étape Électrique et le schéma : décision du fondateur.
- Non vérifié : que 690 n'a aucun onduleur saisi (déduit de l'écran décrit).

### « Créer le toit » remplit tout le toit pendant « calcul en cours »

- Tant que la conception du lead se calcule, l'ERP ne sert aucune cible (`devis_retenu.py::cible_de_la_conception`).
  L'outil calcule alors le besoin sur la facture saisie dans l'outil (vide), trouve 0, et pose tout ce qui tient.
- Le rattrapage existe mais est étroit (`EtapePanneaux.jsx`, l. 328-342) : il faut que l'étape Panneaux ait été
  ouverte pendant le calcul. L'étape Toit n'en a pas.
- « Générer le devis » n'est pas retenu pendant le calcul (`devis.py::_garde_taille` ne pose aucune question sans
  cible) ; une fois la conception rangée, la même pose déclenche la question de taille.
- **Défaut : oui**, gravité probable S2 (devis du toit entier sans question).
- **Plus petite correction** : `_garde_taille` demande `confirmation_taille` quand la cible porte le motif
  « conception en cours » ; ensuite remonter le rattrapage à la coque.
- Non rejoué à l'écran ; aucun test exécuté pour cette instruction.

## Contrôles d'écran

- `frontend`, `src/features/calepinage` et `src/pages/ventes` : 274 fichiers, 4 552 tests verts.
- `apps/web`, `src/scripts/roofPro11` et `tests/userJourneyPro11.test.ts` : 62 fichiers, 2 142 tests verts.
- `apps/web/tests` en entier : 18 échecs dans `seo-dist.test.ts` et `seo-pages.test.ts` (tests du site public construit, sans lien avec les fichiers touchés ; non comparés à la base).

## Relecture

**Juge neuf (opus), sur 75d47d06 : PRÊTE, aucun point bloquant.** Il a revu rouge sans correctif chacun des tests nommés, jugé légitimes les assertions réalignées, vérifié que `cotesToit` passe par le serveur sans rendre la simulation périmée (clé hors de l'empreinte, schéma ouvert) et que le plan de câblage est inchangé ; 463 tests serveur, 86 d'écran et 2 142 de l'outil du toit verts. Facultatif, laissé en l'état : un fond de numéro pourrait cacher une cote dans un cas de repli ; un message voisin dit encore « fenêtres de decharge » sans accent ; un nom de test (`calx141`) ne correspond plus à son assertion.

## Limites

- Base locale créée sans rejouer les migrations ; pas de CI (aucune PR) ; aucun rejeu à l'écran de ces six points.
- La session cloud n'a pas pu écrire à l'orchestrateur (envoi refusé) : ce rapport et la branche poussée tiennent lieu de message.
