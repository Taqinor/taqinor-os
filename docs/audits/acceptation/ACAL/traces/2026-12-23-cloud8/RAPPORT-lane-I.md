# Lane I (cloud8), pile B : rapport final

Aucun commit, rien coché, aucun fichier produit modifié. Seul fichier de repo écrit, hors captures : `/home/user/taqinor-os/frontend/e2e/acceptation/acal19.spec.js` (non suivi).

eslint : `npx eslint e2e/acceptation/acal19.spec.js` sort sans message, `eslint=0`.

Les rejeux ont été faits parcours par parcours (`-g`), pas en une exécution du fichier entier après les dernières modifications. 700 et 792 viennent de run9, 813 de run3, 815 de run5, 935 de run12. Fidélité visuelle aux maquettes non jugée.

## Tableau

| Parcours (P76.) | Tâche | Verdict | Clause affirmée | Preuve |
|---|---|---|---|---|
| resultat-incomplet | ACAL700 | DÉFAUT | « au plus », liste et « Renseigner », écran complet après saisie ; ouverture du champ rouge | `✘  2 … P76.resultat-incomplet — ACAL700 (56.1s)` |
| a-completer | ACAL935 | DÉFAUT sur « même phrase » (décision écrite, à arbitrer) | mêmes mots, jamais « indéterminé » ni « conforme » ; nombres différents | `✘  2 … P76.a-completer — ACAL935 (1.3m)` |
| fenetres-batterie | ACAL792 | PARTIEL | fenêtres persistées, recouvrement refusé | `✓  4 … P76.fenetres-batterie — ACAL792 (33.6s)` |
| optimiser-mois | ACAL813 | PARTIEL | 13 choix, phrase de juillet | `✓  5 … P76.optimiser-mois — ACAL813 (32.4s)` |
| pompage-reservoir | ACAL815 | PARTIEL (réserve étroite) | deux cartes, champ à remplir | `✓  3 … P76.pompage-reservoir — ACAL815 (23.9s)` |
| spec calepinage-mesures-ecran | ACAL385 | PROUVÉE | mesures ≤ base, échec au-dessus | `✓  2 … ACAL385: mesures de l’atelier ≤ base committée (43.3s)` |

## ACAL700 : DÉFAUT
- Rouge (seule la dernière assertion) : `Expected substring: "id=pf-ft-tcpmax"` / `Received string: "INPUT id=pf-nom name=null libellé=Nom*"`.
- Promis : « Renseigner » ouvre `cible` par `ouvrirChamp.js`. Vu : `/stock?produit=455` ouvre la fiche avec le focus sur « Nom », alors que la cible servie porte `champ: temp_coeff_pmax_pct_c`.
- Fichiers et symboles : `frontend/src/features/calepinage/production/ResultatIncomplet.jsx::ficheDuPanneau` et `frontend/src/features/calepinage/production/lienManque.js` l.21 perdent `cible.champ` ; `frontend/src/pages/stock/StockList.jsx` l.1066-1074 ouvre avec `setChampInitial(null)`, alors que `ProduitForm` accepte `champInitial`.
- Affirmé et vert : « au plus », aucun P90/P75, « Ce qui est déjà sûr », « Pour un résultat complet », un « Renseigner » par ligne (44 px), lien `/calepinage/reglages`. Après saisie du γ (-0.29) et re-simulation du même calepinage, `complete: true`, « Mois par mois », plus de carte. Résultat périmé et résultat complet : pas de carte.
- Écart de texte : l'écran dit « 1 perte manquante », la tâche dit « n pertes ne sont pas encore comptées ».
- Non affirmé : « n étapes sur N » (« 10 étapes sur 21 » vu à la capture), les raisons en mots simples (vue pour la fiche seulement), la règle « Conforme » du raccordement et « Ombres proches » (« à renseigner » vu), la note sur les années basses au mot près.
- Non joué : « société neuve liste les trois réglages » et l'exemple à 3 lignes (ici 1 comptée et 1 facultative).
- Captures regardées : bureau, carte, renseigner, apres-saisie, telephone. Au téléphone la capture s'arrête à « Ce qui est déjà sûr » : la liste n'y est pas vue.

## ACAL935 : DÉFAUT sur la clause littérale
- Rouge : `Expected substring: "À compléter : 5 points"` / `Received string: "Verdict du serveur : À compléter : 3 points"`.
- Cadre du devis : « À compléter : 5 points (toutes les étapes) ». Résumé (bureau et téléphone) : 3 points.
- Décision écrite : le commit 02b77c0646 (« la carte dit que son total couvre toutes les étapes ») rend l'écart voulu (total du rail contre points électriques). Symboles : `frontend/src/features/calepinage/BoutonDevis.jsx::titreCarte` et `electrique/etatVerdict.js`. À trancher : réaligner la tâche ou le produit.
- Affirmé et vert : « À compléter : N points » au cadre et au résumé ; ni « indéterminé » ni « conforme » dans la carte et le panneau.
- Écarts : la preuve demande « sans matériel », j'ai désigné module et onduleur ; le verdict n'apparaît qu'avec une affectation manuelle (8 modules, non enregistrée) ; le cadre observé est `cal-devis-etat`, le titre `cal-devis-indetermine` n'a pas été joué.
- Captures regardées : devis, affectation, telephone.
- Après run12 j'ai retiré de la spec une lecture de journal vide (`[P76 935 état électrique servi] {}`) ; eslint repassé, pas rejouée.

## ACAL792 : PARTIEL
- Affirmé : persistance [10..13] à 80 % et [18..21], relue après rechargement ; recouvrement refusé sous la fenêtre 2 (409 déclaré) ; 3 fenêtres de charge au plus ; part et plafond vides avec « Vide = aucune borne. » ; aucun texte < 12 px ni cible < 44 px dans le bloc des fenêtres.
- Corps envoyé journalisé, conforme à la tâche (`heures_charge` et `heures_decharge` à `null`), sans assertion dessus.
- Clauses non jouées : « relancer, lire l'état de charge visé » ; saisie puis enregistrement de la part et du plafond ; maximum de 3 côté décharge.
- Captures regardées : bureau, telephone, recouvrement, pointe.
- Vu une fois en run8, non diagnostiqué : après réouverture téléphone puis bureau, en-tête « 16 panneaux … enregistré : 8 panneaux — Modifications non enregistrées ».

## ACAL813 : PARTIEL
- Affirmé : 13 choix ; « 15° orienté sud-est (150°) pour juillet, 35° orienté sud (180°) pour l’année : + 21 kWh en juillet ».
- Clauses non tenues ou non jouées : « champ au sol » (joué sur un toit à 15°, que la tâche met hors périmètre) ; « épingle l'inclinaison et l'azimut » (message : « L’azimut de 150° n’a pas pu être appliqué … Seule l’inclinaison de 15° est appliquée ») ; liste ≥ 44 px non mesurée ; « Toute l'année » inchangé non rejoué.
- Captures regardées : applique, telephone.

## ACAL815 : PARTIEL (réserve étroite)
- Affirmé : réservoir 30 m³, direct 6,0 m³/h contre 3,7 avec réservoir ; sans heures, « Non calculé … à remplir : Heures par jour où l’on tire l’eau » ; champ de 44 px ; cartes empilées, sans débordement.
- Seule réserve : le « 2,4 » de l'exemple du contrat n'est pas reproduit en direct (PVGIS bouchonné). La preuve en direct demandée (deux débits différents) est jouée.
- Captures regardées : atelier, page, telephone, sans-saisie.

## ACAL385 : PROUVÉE
- Mesuré : `{"carte_disponible":false,"controles_visibles":34,"tailles_texte_distinctes":7,"cibles_sous_44px":7,"gestes_lead_production":7}`.
- Cliquet : sur une copie à base abaissée, `✘` avec « tailles_texte_distinctes : 7 dépasse la base 6 » et « gestes_lead_production : 7 dépasse la base 6 ». Base du repo intacte.
- La base est mesurée sans carte. Le fichier complet n'a été joué qu'en partie (tests 1 à 14 verts, puis j'ai arrêté mon propre processus).

## Écarts au brief
Panneau cloné sans γ, variante et pompe créées par service/ORM, matériel désigné par ORM, document modifié en base pour le cas périmé, clic « Confirmer et générer » (conception du lead pas encore calculée). Le proxy a refusé `power.larc.nasa.gov:443` en 403 pendant les exécutions ; non contourné.

## Données restées en base (erp_dby)
Après purge de 1 lead, 1 calepinage et 7 clients `cloud8-I`, et de 3 leads et 3 calepinages `ACAL385`, le compte des leads, calepinages et clients portant ces préfixes est 0 (produits `cloud8-I` : 0 au contrôle). Devis et produits supprimés par la spec (`restes []`). Les réglages société `mode_meteo=pluriannuel` et `fenetre_annees=2020-2020` restent (référence `cloud8-E`, posés par une autre lane).

## Non vérifié, à regarder
Sur l'écran complet après saisie (700), « Le futur devis annoncerait : 10 518 kWh/an » égale l'ancienne borne haute alors que la simulation donne 9 245. Coïncidence ou valeur en cache : non diagnostiqué.

## Fichiers
Captures : `/home/user/taqinor-os/docs/audits/acceptation/ACAL/captures/P76-ACAL*.png`. Journaux : `/tmp/claude-0/s/596478613946/scratchpad/laneI/`. Les captures ACAL1641, 2035 et 2052 modifiées dans `git status` ne viennent pas de ma spec.
