# Vérification des preuves en direct, lot 22-b (`a-juger-01.txt`, 13 tâches), 2026-12-05

Je suis un vérificateur indépendant et je travaille en lecture seule. Le texte de chaque tâche vient de `docs/plans/PLAN_AUDIT_CALEPINAGE.md`. J'ai lu chaque tâche ligne par ligne, puis sa trace dans `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-*.md`.

Calendrier. Les traces ont été jouées entre le 2026-12-04 22:48 et le 2026-12-05 01:05 UTC. Pour chaque fichier cité, j'ai lu `git log --since=2026-12-04T22:00` et le diff jusqu'à HEAD. Règle du brief : une trace jouée avant le commit qui corrige la tâche ne prouve pas cette correction.

Décisions appliquées : D-ACAL-183, et les décisions du fondateur du 06/12 (b) et (c). Je n'ai lancé aucun test, ni Docker, ni la pile, ni une base de test.

Captures que j'ai ouvertes moi-même (`C:/dev/taqinor-pile-revue/tmp/preuves/`) :
- `P2/j1f_a_documents_ombriere.png`, `P2/j1f_b_documents_recharge.png`, `P2/j1g_a_annule_carte.png`, `P2/j3_b_contour.png` ;
- `P3/j5_2_obstacles.png`, `P3/j4_a_avant_confirmer.png` ;
- `P5/k7_1332.png`.

## Défaut bloquant

**ACAL1612 : régression introduite par ed2a06b99 (2026-12-05 04:13, après toutes les traces).** À HEAD, l'atelier n'affiche plus aucun écart entre l'estimation et le P50.
- Ce que fait le code. `apps/web/src/scripts/roofPro11/affichageErp.ts::texteSimulation` lit désormais `chiffrage.simulation.ecart_pct`. Quand cette clé manque, le texte se tait.
- Ce que sert l'hôte. Le seul hôte, `frontend/src/features/calepinage/atelier/simulationFraiche.js::chiffrageAvecSimulation` (appelé par `ToitureDesign.jsx`), sert `simulation: { p50_kwh, a_jour: true, duree? }`. Il ne sert pas `ecart_pct`.
- Recherches faites :
  - Grep `ecart_pct` sur `frontend/src` et `apps/web/src/scripts` : aucun producteur de `simulation.ecart_pct` ;
  - Grep `ecart_pct` sur `views/` : 0 ;
  - seul `zones.test.ts` l. 1473 injecte `ecart_pct: 3` à la main. Le test passe donc sur un contrat qu'aucun hôte ne sert.
- Ce qui est attendu. La tâche demande « simulation : 5 131 kWh/an (écart − 15 %) », c'est-à-dire l'écart entre l'estimation de l'atelier et le P50. La docstring de ed2a06b99 dit au contraire « (P50 − devis) / devis » : ce n'est pas la même grandeur.

## Verdicts

| tâche | verdict | preuve (trace, capture, test) | reste (geste ou défaut) |
|---|---|---|---|
| ACAL1965 | **sans réserve** | preuves-P2.md. `j1f_a_documents_ombriere.png` : « SURFACES CHIFFRABLES Ombrière 1 — 24 modules », une seule ligne. `j1f_b_documents_recharge.png` : identique après rechargement. `j1g_a_annule_carte.png` : « Action annulée. », le pan de 8 panneaux revient. Après la trace, `poseSurfaces.ts` l. 619 (`genre !== 'facade' && retirerPanDeTrace`) est inchangé. fdfd20e4b ne corrige pas la tâche : il change le libellé par genre (`prochainRang`, rang 1 inchangé pour la première surface) et la visibilité de la fenêtre. | rien |
| ACAL1446 | **sans réserve** | preuves-P3.md. `j5_2_obstacles.png` : deux obstacles proposés, avec des cases dessinées comme avant. Mesure DOM de la trace (`j5.json`) : case 20 × 20, enveloppe 44 × 44. Un clic à 2 px des coins haut-gauche et bas-droit coche puis décoche la case. La détection simulée est hors périmètre selon la tâche. `PanneauDetectionToit.jsx` n'a pas changé depuis la trace (git log vide). | rien. Je n'ai pas ouvert `j5.json` : la mesure est celle de la trace. |
| ACAL1924 | **sans réserve** | preuves-P3.md. `j4_a_avant_confirmer.png` : toit plat 12,4 × 8,1 en Plan, outil Sélection. On lit « 12,4 m / 8,1 m / 8,1 m / 12,4 m », une seule fois par bord, au milieu des arêtes, sur des pastilles blanches, sans « m » orphelin. `cotesAretes.ts` n'a pas changé depuis la trace. Le jeu a été fait sur le calepinage 171 et non sur 2057, mais avec la même forme et les mêmes cotes. | rien (voir la remarque OPTIONNELLE sur le « test utilisateur ») |
| ACAL1332 | **sans réserve** | preuves-P5.md. `k7_1332.png` : sous « Autres contrôles », la ligne « Facture ou taille souhaitée renseignée — Renseignée ». À HEAD, `services/pret_a_envoyer.py::controle_taille_sans_facture` l. 992 a le même libellé. 460fa8c1d, postérieur, ne change que le détail en kWc. | rien |
| ACAL1253 | non cochable | preuves-L9.md. Le jeu a été fait sur le calepinage 80, pas sur 9. Après la trace, 6940aaa1a (2026-12-05 22:59, D-ACAL-205) a modifié `services/variantes.py::_resultat_de_la_copie` : une copie de copie garde l'onduleur « repris ». La trace ne couvre donc pas cette correction. Le serveur ne sert pas la provenance « copie de l'original ». | Rejouer : copier une copie, GET de l'export de la copie (`saisies.onduleur_repris`, provenance), puis simuler et comparer le P50 à celui de l'original. Il faut aussi amender le texte de la tâche selon D-ACAL-205 (« celui de la copie s'il convient »). |
| ACAL1642 | non cochable | preuves-P1.md. L'état désactivé du bouton « Affecter » avant la proposition n'a pas été lu. Code à HEAD : `AffectationChaines.jsx` l. 579 `aProposition` et l. 869 `disabled={… !aProposition …}`, inchangés. | Remettre 8 × Non, marquer exactement 3, lire `isDisabled` avant (vrai) et après (faux), avec une capture de chaque état. |
| ACAL1415 | non cochable | preuves-P2.md (calepinage 200). « à confirmer » n'a jamais été relu après l'enregistrement puis le rechargement d'un pan que personne n'a touché. `moduleChoisi` n'a pas été lu. | Rejouer : enregistrer, recharger, lire « à confirmer » sur le pan non touché, puis le module choisi. |
| ACAL1425 | non cochable | preuves-P2.md (190/191, `j3_b_contour.png` ouvert). La trace précède e850dc0f0 (2026-12-05 09:04, « ACAL1425 : cotes du terrain exactes pour un contour tracé centré »), qui modifie `surfacePose.js::saisieDepuisSurface`. Or `ModeTerrain.jsx` l. 280 dit toujours « Largeur et profondeur ne s'appliquent pas à un contour tracé », alors que ces champs sont maintenant remplis. | Rejouer sur HEAD : lire les valeurs de largeur et de profondeur affichées pour un contour tracé (vérifier qu'elles ne contredisent pas la phrase), et relire `roof_layout` avant et après pour confirmer qu'il n'est pas réécrit. |
| ACAL1523 | non cochable | preuves-P2.md (calepinage 199). La disposition enregistrée n'a jamais été relue. ddd236655 (2026-12-05 01:34, « ACAL1523 : champs chassis… remplis à l'hydratation ») est postérieur à la trace. | GET `roof_layout` : lire `zones[0].chassis` et l'espacement tiré de `panels[].cy`, vérifier que les champs sont remplis après rechargement, capturer la note. |
| ACAL1612 | non cochable (défaut) | preuves-P3.md (calepinage 102, `j9_duree.png`, `j9_total.png`). La clause 1 a été vue sur un code antérieur à 5c4c23dd6 (01:04, `phraseDansLaDuree`). La clause 2 est partielle dans la trace elle-même (« écart non vu »). Sur preuves-RJc.md : `git merge-base --is-ancestor ed2a06b99 c5ea98c4e` répond not-contains. | Défaut bloquant ci-dessus. Il faut corriger le relais de l'écart (estimation contre P50), puis rejouer sur un calepinage simulé dont la facture est connue. |
| ACAL1948 | non cochable | preuves-P5.md. Seule l'entrée servie comme objet a été vue (`j4_reflet_deplie.png`, non ouvert par moi). Le test `DiagrammePertes.test.jsx::'ACAL1948 : la ligne « Reflet sur la vitre » dépliée dit l'entrée servie en objet, en phrase'` ne couvre que l'objet. Or `etapes/inter_rangees.py` l. 181 et 204 servent une entrée sous forme de chaîne (`'zones[].geometry'`), et `CascadePertesLignes.jsx::entreeEnPhrase` la rend telle quelle. | Déplier « inter-rangées » sur un calepinage où cette étape est appliquée, et lire l'entrée affichée. Aucun test ne nomme ce cas. |
| ACAL1636 | non cochable | preuves-P6.md. La clause 2 (fichier horizontal) n'a pas été jouée. Le diff de `rapport/site.py` depuis la trace ne touche pas `_transposition`. | POST `meteo-fichier/` avec un EPW horizontal, simuler, puis vérifier que la p. 4 du rapport nomme le modèle de transposition. |
| ACAL1931 | non cochable | preuves-P8.md. Le rafraîchissement de l'heure sans rechargement n'a pas été joué. `ColonneDocuments.jsx` et `PanneauDocuments.jsx` ont changé après la trace (33be1b8ee, 0c5da35dc, c1fec1bdf). | Geste de lot12-n : enregistrer sans recharger et lire l'heure « Faits à partir de la version enregistrée à … » avant puis après. |

Décompte : 4 sans réserve (1965, 1446, 1924, 1332), 0 avec test nommé, 9 non cochables, dont 1 avec un défaut (1612). Aucune tâche n'est périmée.

## Non couvert
- Captures que je n'ai pas ouvertes : `P2/j1g_b_documents.png` (1965), `P5/j4_reflet_deplie.png` (1948), `P6/r186_p4.png` (1636), `P3/j5.json` (1446, mesure reprise de la trace).
- Aucun test n'a été exécuté. Les assertions citées ont été lues, pas jouées.
- ACAL1253 : je n'ai pas vérifié que `services/devis.py::_onduleur_designe` applique « s'il convient ».

## OPTIONNEL
- ACAL1948 : l'entrée `zones[].geometry` est un code interne affiché tel quel à l'écran.
- ACAL1924 : l'étiquette BLOCKED du plan mentionne un « test utilisateur de la partie 2 ». Ce n'est pas une clause du Then, et je ne l'ai pas compté.
- ACAL1612 : la docstring de `texteSimulation` décrit (P50 − devis) / devis, alors que la tâche demande l'écart entre l'estimation de l'atelier et le P50. Ce sont deux grandeurs distinctes : il faut en choisir une avant la correction.

COCHABLES: ACAL1965=preuves-P2.md ACAL1446=preuves-P3.md ACAL1924=preuves-P3.md ACAL1332=preuves-P5.md
