# Critique lot 25 (h) : `lot25/resultats-lisibles`, `lot25/rapport-formats`, enquête des chiffres doubles

Lecture seule. Dépôt `suspicious-pasteur-9b857a`, `git fetch -q origin` puis `git show`. Jugé contre le code des branches, pas contre les messages de commit.
Têtes lues : `origin/lot25/resultats-lisibles` = c61c016fa (d9f45dfac, 52194ca22, c61c016fa) ; `origin/lot25/rapport-formats` = c6f993ce2 (da8a44ee4, 74918b2f4, c6f993ce2).
Django absent de l'hôte : aucun test Django joué. Les tests de l'écran ont été joués (voir A).

## A. `lot25/resultats-lisibles`

Tests joués : `git archive` de la branche (frontend, apps/web/src, `contract_samples` et `data` du backend) dans le scratchpad, jonction vers `C:\dev\taqinor-nm-lot24\frontend\node_modules` (retirée ensuite par `cmd /c rmdir`), puis
`npx vitest run CartePostesPertes.test.jsx BandeauProvenanceProduction.test.jsx EtapeResultats.test.jsx PanneauProduction.test.jsx` donne `Test Files 4 passed (4)`, `Tests 302 passed (302)`.
(Un premier essai a échoué sur des fichiers absents de l'archive (`@rooflib`, `contract_samples` de ventes, `data/explications.json`). Ce n'était pas un défaut de la branche : tout est vert une fois ces fichiers ajoutés.)

| commit | verdict | preuve | reste |
|---|---|---|---|
| d9f45dfac (R87 D2, ACAL1654) | ok | `CartePostesPertes.jsx::Poste` l.20 : `[...new Set(omises.map((e) => e.motif_omission).filter(Boolean))]`, puis `motifs.join(' ')` l.41. Le `Set` compare la chaîne entière, donc deux motifs DISTINCTS restent tous les deux, dans l'ordre servi : le test `« motifs distincts : tous gardés, dans l'ordre servi »` attend `${OMBRE} ${AUTRE}` pour [OMBRE, AUTRE, OMBRE]. Mutant : sans le `Set`, `texte.split(OMBRE)` aurait 3 morceaux et le test 1 échouerait. Pareils : `CarteFluxEnergie.jsx` l.25 dédoublonnait déjà. `DuSoleilAuReseau` (Guidé, même fichier) n'écrit que `p.cause` et jamais les motifs bruts, et `LimitesConnues.jsx` écrit une ligne par étape, avec son libellé. Aucun autre appelant à reprendre. | Capture Expert du 601 à refaire au rejeu (non faite). |
| 52194ca22 (R87 D5, σ) | ok au texte de la tâche, avec une réserve | `BandeauProvenanceProduction.jsx::IncertitudeSigma` : `px-3` sur chaque `th`/`td` (12 px de chaque côté), `min-w-[10rem]` sur Composante, Référence en `block max-w-[14rem] truncate` avec `title`, et un conteneur `overflow-x-auto`. Le « Fini quand » de D5 dit en toutes lettres « repliée ou tronquée avec le texte entier au survol » : c'est rempli. | RÉSERVE (contestation demandée) : au téléphone et au clavier, la Référence tronquée ne se lit pas. Le `span` n'est pas focalisable, un `title` n'apparaît ni au toucher ni au focus, et le défilement horizontal ne montre rien de plus, puisque c'est `max-w` qui coupe le texte et pas la largeur de la carte. Un lecteur d'écran lit bien le texte entier (le DOM le garde). Ce n'est pas un défaut au sens du texte de D5 ; si l'on veut la Référence lisible partout, il faut un `<details>` ou un retour à la ligne (`break-words`) au lieu de `truncate`. Non mesuré : « Composante sur 2 lignes au plus » (aucune capture, aucune mesure). |
| c61c016fa (R86 D4, pied) | ok pour le défaut (« deux colonnes collées »), maquette v2 non atteinte (divergence plus ancienne que ce commit) | `54-etape-resultats.css` `.cal-res-pied-ligne` : `flex-direction: column; justify-content: center; align-items: flex-start; gap: 4px`. Le DOM réel (`PiedResultats.jsx` l.50-58) a deux enfants : le texte de `phrase` et le `span` du motif. Le lien reste DANS le `span`, donc il n'est pas cassé en colonnes. Le test lit le vrai CSS dans jsdom (`flexDirection === 'column'`) mais monte un faux `span`, pas `PiedResultats`. C'est admissible, puisque seul le CSS a changé. | Maquette v2 (`maquettes-v2/Resultats.dc.html` l.217-233) : la rangée du bas est « Ce que ce résultat suppose » (titre et sous-titre en colonne, écart de 3 px) avec des pastilles et « Voir les sources », plus le bouton or. « Année basse … / Dans 25 ans … » y sont des pastilles du héros (l.97-99), pas du pied. Le pied du code s'écarte donc de la maquette par son CONTENU. Cet écart existait avant ce commit et il est déjà suivi (R87 D3/D9). L'empilement reprend la typographie de la maquette (colonne, petit écart) et n'aggrave rien. |

## B. `lot25/rapport-formats`

- da8a44ee4 (revert de 6876e0cf2, ACAL1666) : déjà-présent dans `origin/dev-lot24` par 48262eb9c, un revert équivalent. `git diff --stat origin/dev-lot24 origin/lot25/rapport-formats -- ventes/conception/moteur.py ventes/tests/test_classification_parite.py` ne rend rien : la fusion ne change pas ces deux fichiers.
- 74918b2f4 (R87 D6) : **ok**.
  - Expression : `rapport/__init__.py::_NOMBRE_A_POINT = (?<![\d.])(\d+)\.(\d+)(?!\d)(?!\.\d)`, appliquée UNIQUEMENT dans `rapport/hors_reseau.py::html_de_section` aux `mentions` et à `motif_quantiles`. `git grep texte_aux_nombres_lisibles` ne trouve pas d'autre appelant.
  - Textes réellement servis, tous énumérés (`services/hors_reseau.py`, `mentions.append` l.105-118, 272-279, 371-376, 494 ; `services/etapes/hors_reseau.py` l.260 et l.383) : `({rendement} %)`, `MENTION_SEUILS` (`:g`), `MENTION_ARRET` (`pas n°{pas}`, un entier), `MENTION_CONSOMMATION_JOURNALIERE`, `MOTIF_QUANTILES` et des phrases fixes. Aucune référence produit, norme, version, date, adresse, coordonnée ni nom de modèle n'y entre. `MENTION_BANQUE_MOIS_CHARGE` ne va pas au PDF : `git grep "['mention']"` sur `rapport/hors_reseau.py` ne rend rien.
  - Joué hors Django, script `scratchpad/h/scripts/jouer.py`, qui extrait les vraies fonctions et les vrais gabarits de la branche par `ast` :
    - `(98.0 %)` donne `(98 %)` en fr et en en. `(92.5 %)` donne `(92,5 %)` en fr et reste `(92.5 %)` en en.
    - `recharge d'entretien 12.5 %` donne `12,5 %` en fr.
    - Consommation : `(61 237,2 kWh sur 3 652 jour(s))` en fr (espaces fines U+202F), `(61,237.2 kWh sur 3,652 jour(s))` en en ; `(4 kWh sur 1 jour(s))`.
    - `MOTIF_QUANTILES`, `MENTION_ARRET` et `pas n°8760` sortent identiques. `61 237,2` (déjà en français) n'est pas reformaté. `1.2.3`, `15.12.2026`, `NF C 15-100` et `1e-05` restent intacts.
  - Pièges (aucun n'est servi aujourd'hui, voir FACULTATIF) : `firmware v2.0` donne `v2`, `Hi-MO 5.0` donne `Hi-MO 5`, `IEC 62548.1` donne `62 548,1` (en : `62,548.1`), `anglais 61,237.2` donne `61,237,2` en fr. `5.12`, `PVGIS 5.2`, `33.5731, -7.5898` et `section 4.2` prennent une virgule en fr.
  - `_bloc_generique` : il n'est appelé que par `_section_generique`, c'est-à-dire pour une section SANS rédacteur. D'après `contract_samples/rapport_etude.json` (17 codes) et `MODULES_DE_SECTION` (16 rédacteurs), seule `garde` n'a pas de rédacteur, et ses `entrees_exigees` sont `[]`. **Aucune section imprimée ne change aujourd'hui.** Changement latent : un `float` s'écrirait avec une virgule, `None` en « — », un booléen en oui/non, une liste ou un dict imbriqué en JSON au lieu du `repr` Python.
  - Golden ou test qui figerait l'ancienne écriture : `git grep` de `rendement aller-retour publié (`, `jour(s))`, `kWh sur [0-9]`, `_bloc_generique`, `class="generique"` dans les tests, `contract_samples` et `frontend/src` ne trouve que les deux tests ajoutés. Le test existant `test_hors_reseau_imprime_defaillance_pire_mois_et_banque` attend `'Mention servie du bloc.'` et `'Aucun quantile P75/P90 hors réseau.'`, qui ne contiennent aucun nombre à point. Rien n'est affaibli.
  - NON VÉRIFIÉ : les deux tests Django (`test_acal_formats_mentions_et_jours_en_francais`, `test_acal_liste_generique_formatee_par_la_langue`) n'ont pas tourné. Leurs chaînes attendues sont celles que j'ai obtenues hors Django pour les mentions ; `<td class="valeur">2</td>` (`_banque`) et le `\d\.\d` sur toute la section n'ont pas été rejoués. La CI tranche. La même mention « 98.0 % » servie à l'ÉCRAN n'est pas couverte par ce commit (D6 ne porte que sur le PDF).

## C. Enquête `enquete-chiffres-doubles.md` (c6f993ce2)

Pièce : `captures-R87/X_601.json`, lu par script. Sur le même écran, j'y ai trouvé :
- « 27 × 710 W PANNEAUX 19,17 kWc PUISSANCE 17 971 kWh/an · simulation » (Total de l'atelier) ;
- « Zone 1 16 11,36 17 971 kWh » (Par pan) ;
- « PRODUCTION ANNUELLE (P50) 17 971 kWh … 11,36 kWc … DE LA CONSOMMATION 53 % » ;
- « 11,36 kWc … 16 × 710 W … 17 858 kWh/an PRODUCTION 55 % DE LA CONSOMMATION … au dernier enregistrement » ;
- « Année 1 ~17 858 kWh/an » ;
- « (production estimée — table par latitude) ».

1. **« 19,17 kWc · 17 971 kWh/an · simulation » : cause CONFIRMÉE par lecture.** Le chemin :
   - `apps/web/src/scripts/roofPro11/zones.ts` l.609 appelle `texteTotalProduction(total.annualKwh, kwcTotal, …)`, avec `kwcTotal` calculé sur les zones dessinées (27 × 0,71 = 19,17).
   - Dans `affichageErp.ts::texteTotalProduction` (l.193-200), `productionServie(chiffrage, 19,17)` vaut `null`, puisque `chiffrage.kwc` = 11,36 et que `memeTaille` échoue. Le code retombe alors sur `productionSansServie`, puis sur `p50ADate` (l.228-231).
   - `p50ADate` ne regarde que `simulation.a_jour` et `p50_kwh`, sans le kWc ni la part raccordée.
   - `chiffrage.simulation` n'a d'ailleurs pas de kWc : `simulationFraiche.js::chiffrageAvecSimulation` (l.36-38) ne pose que `{p50_kwh, a_jour: true, duree}`, alors que le serveur sert `production.kwc` (lu par `ResultatHeros.jsx` l.43, « Puissance installée »).

   Résultat : le P50 de 11,36 kWc est affiché à côté de 19,17 kWc. Mêmes lecteurs aveugles au kWc : `texteBandeCarte` l.167 (Année 1), `texteSimulation` l.258, `optimizer.ts` l.1776 (`etatCarte`).
   NON établi : pourquoi le Total compte 27 panneaux alors que le calepinage enregistré en a 16 (« proposition (27) » dans le même DOM). C'est un défaut voisin, à part.
2. **53 % / 55 % : mécanisme confirmé, cas du 601 non tranché.**
   - 53 % : `TuilesResultat.jsx` l.90 lit `autoconsommation.taux_couverture`. Celui-ci est remplacé par le taux de la conception dans `etapes/autoconsommation.py::_publier` (l.488-495) quand `taux_de_la_conception` est servi et que la conception a la même taille que la pose.
   - 55 % : `affichageErp.ts::couvertureServie` (l.234-237) lit `chiffrage.couverture_pct`, qui vient de `ventes/domain/chiffrage_conception.py` l.77 (`_valeur(table, 'couverture')`).
   - Le taux de conception est figé à la simulation : `simulation.py` l.799 `CLE_TAUX_CONCEPTION: taux_de_la_conception(calepinage)`.
   - `simulation.py::empreinte_simulation` (l.573-660) n'inclut NI ce taux NI la version de la conception : une conception recalculée ne périme pas la simulation. Je confirme par lecture le constat de l'enquête (qui cite `selectors.py` ~l.684 ; la fraîcheur se joue en fait sur cette empreinte).

   Lequel des deux cas (`taux_source` à `pose` ou à `conception` figée) s'applique au 601 : NON établi, `resultat.autoconsommation.taux_source` et `definition` ne figurent dans aucune pièce. L'enquête oublie un troisième état, `autre_installation` (l.494). Il est exclu ici, la conception et la pose ayant toutes deux 11,36 kWc.
3. **17 971 / 17 970 / 17 858.**
   - 17 971 est le P50 de la simulation.
   - 17 858 et 17 970 sont `chiffrage.production_annuelle_kwh` (la conception), lu par `productionServie`. Pour 17 858, l'emplacement est confirmé dans `X_601.json` ; 17 970 vient d'une autre capture (1617), que je n'ai pas rouverte.
   - Le passage de 17 858 à 17 970 entre deux captures est un recalcul de la conception : c'est l'hypothèse de l'enquête, que je ne vérifie pas.
   - Sur un même écran, 17 858 (carte, conception) et 17 971 (Résultats et Total, simulation) cohabitent par construction : deux moteurs, deux étiquettes. Choisir lequel prime est une DÉCISION de produit (le devis lit la conception), pas un correctif certain.
   - Je n'ai pas relu « table par latitude » dans `optimizer.ts`.

### Plus petit correctif CERTAIN, prêt pour une lane
« ACAL — [nom masqué], Total « Toutes les zones » : « 19,17 kWc · 17 971 kWh/an · simulation » montre le P50 d'une pose de 11,36 kWc à côté d'une autre puissance.
Fichiers :
- `frontend/src/features/calepinage/atelier/simulationFraiche.js::useSimulationEtDuree` et `::chiffrageAvecSimulation` : relayer `kwc = resultat.production.kwc` dans `simulation`.
- `frontend/src/pages/ventes/ToitureDesign.jsx` l.576 : passer ce kWc.
- `apps/web/src/scripts/roofPro11/affichageErp.ts::p50ADate(chiffrage, kwc)` : `null` si `!memeTaille(simulation.kwc, kwc)`. Ses appelants doivent passer leur kWc : `productionSansServie` l.223, `texteBandeCarte` l.167, `texteSimulation` l.258, `optimizer.ts` l.1776.

Fini quand :
- `affichageErp.test.ts` vérifie que P50 servi à 11,36 kWc avec un Total à 19,17 kWc donne la raison « au prochain enregistrement » et pas 17 971 ;
- au même kWc, le P50 est gardé ;
- mutant : sans le contrôle, le test échoue ;
- une capture du 601 Expert le montre. »

Pour 53/55 %, il faut d'abord un geste de preuve, pas encore un correctif : relire `GET resultat/` du 601 (`autoconsommation.taux_source`, `definition`, version) et `chiffrage.couverture_pct`. Si le cas « conception figée » se confirme, le correctif serveur minimal est de faire entrer `taux_de_la_conception(calepinage)` (taux et version) dans `simulation.py::empreinte_simulation`. Son coût (périmer la simulation à chaque recalcul de la conception) est à décider avant de le confier.

## FACULTATIF (hors justesse)
- `rapport/__init__.py::texte_aux_nombres_lisibles` porte un nom général et réécrit TOUT nombre à point : sur des pièges, `v2.0` donne `v2`, `Hi-MO 5.0` donne `Hi-MO 5`, `IEC 62548.1` donne `62 548,1`, et `61,237.2` donne `61,237,2` en fr. Aucun texte servi aujourd'hui n'est touché. Une docstring « mentions numériques composées par le calcul seulement » ou un test-garde éviterait qu'un futur appelant l'applique à une désignation de matériel.
- `PiedResultats.jsx` l.54 : une fois empilé, le motif de durée commence par « · » sur sa propre ligne. Le séparateur n'a plus d'utilité en colonne.
- σ : la Référence tronquée n'est lisible ni au toucher ni au clavier (voir A).

## Non couvert
Tests Django (absents de l'hôte). Captures du 601 après correction. Capture 1617 non rouverte (17 970). « table par latitude » (`optimizer.ts`). Cause du « 27 panneaux » du Total.

A REPRENDRE: AUCUN
