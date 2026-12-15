# Rejeux à l'écran — session cloud « écran 1 » (calepinage, lot 25)

Session cloud du 15/12/2026. Code joué : `origin/dev-lot25` 2909ce1b8b, sur une pile de démonstration (`seed_demo` + `seed_catalogue`, base créée par `migrate --run-syncdb`, faux S3, Chromium seul, **faux PVGIS** : aucun chiffre de production n'a de valeur). Aucune tâche cochée, aucune PR, aucune fusion, aucun code produit modifié.
Liste : les tâches classées `ÉCRAN` dans `verdicts-cloud-ecrans-a.md` et `verdicts-cloud-outil-toit.md`, moins celles déjà prises par `tri-demo.md` (ACAL1193, 1508, 1643, 1644). Les tâches de la zone outil-toit dont le verdict des tests est composé (« + ÉCRAN ») ne sont jouées que pour leur clause d'écran : leur reste (test à écrire, texte, défaut) demeure.
Chaque verdict est rendu par un vérificateur neuf sur les captures, contre le texte entier ; détail clause par clause dans `docs/audits/acceptation/ACAL/traces/2026-12-15-cloud-1/verdicts/verdicts-P<n>.md`, traces et captures dans le même dossier.

## Totaux (16 jugées sur 59)

| verdict | nombre |
|---|---|
| AVEC TEST NOMMÉ | 3 |
| NON COCHABLE | 8 |
| DÉFAUT | 2 |
| POSTE | 3 |
| EN ATTENTE | 43 |

## Défauts (à part)

| id | entrée | attendu | vu |
|---|---|---|---|
| ACAL384 | `calepinage-visuel.spec.js` avec `--update-snapshots` sur dev-lot25 | « chaque écran a sa capture de référence » (8 bases) | 1 base sur 8 se pose (`calepinage-liste-clair`) ; la spec attend `cal-rail-onglets`, caché en Guidé ; `cal-onglet-panneau` est en `display: contents` (boîte 0 × 0, la capture expire) ; la base atelier obtenue est un aplat magenta |
| ACAL1301 | calepinage sans norme électrique choisie, `?onglet=schema`, 1440 × 900, clair et sombre | « le schéma occupe le centre (jamais coupé) » | le lien « Le côté réseau n'est pas encore dimensionné : choisissez la norme électrique dans les régla… » passe sous la carte Onduleur et sa fin est coupée (`SchemaUnifilairePanel.jsx::SchemaEnBlocs`, un `<text>` sans retour à la ligne) ; captures `ACAL1301-clair-schema.png`, `-sombre-schema.png` |

### Constats hors liste, vus en passant

- Fiche du calepinage dans le panneau latéral de l'étape Documents, 1280 × 720 (vu en jouant ACAL432, `FicheCalepinage.jsx`, grille `sm:grid-cols-3`) : « Responsable » déborde sur « Créé par », trois « demo_admin » superposés. À attribuer.
- Écran de connexion : quand le serveur rend une erreur 500 (base saturée ici), l'écran affiche « Identifiants incorrects » avec des identifiants justes ; attendu : un message d'erreur serveur. Vu une fois, non rejoué.
- Onglet Batterie, 1440 de large : « Enregistrer » et « Lancer la simulation » mesurent environ 32 px de haut (hors lettre d'ACAL792).
- État « carte indisponible » seulement (réseau fermé ici) : la pastille « Fond non affiché… » recouvre au téléphone la bande de chiffres, les boutons de zoom et le haut du contour (`ACAL1807-1`, `ACAL1807-2`, `ACAL1809-tel-1`) ; au bureau son texte touche le bord droit de la capsule.

## Verdicts

| id | zone | verdict des tests | paquet | verdict | clause, test nommé, ou geste au poste |
|---|---|---|---|---|---|
| ACAL384 | ecrans-a | ÉCRAN | P1 | DÉFAUT | Défaut de la spec, pas de l'écran : voir « Défauts ». |
| ACAL385 | ecrans-a | ÉCRAN | P1 | NON COCHABLE | Le cliquet fonctionne, mais la base committée (34 contrôles / 4 tailles / 7 cibles) est périmée face aux 38 / 6 / 8 mesurés : spec rouge tant que la base n'est pas relevée, diff lu. |
| ACAL423 | ecrans-a | ÉCRAN | P1 | NON COCHABLE | 390 × 844 : pas de défilement horizontal, aucune cible sous 44 px ; mais 4 touches sur 16 seulement aboutissent (la carte passée en plein écran couvre les suivantes). À rejouer en touchant « Plein écran » en dernier ; cas iPhone/WebKit = POSTE. |
| ACAL432 | ecrans-a | ÉCRAN | P1 | AVEC TEST NOMMÉ | Fiche et « Générer le devis » montrés en clair et en sombre, refus « Approbation » nommé. `frontend/src/features/calepinage/langageVisuel.test.mjs::ACAL479 : aucune classe héritée du site public, nulle part, sans exception` ; `BoutonDevis.test.jsx::refus 400 {approbation} : le bandeau dit « Approbation »`. |
| ACAL792 | ecrans-a | ÉCRAN | P1 | NON COCHABLE | Montrés : 3 fenêtres au plus, refus du recouvrement sous la fenêtre fautive, corps posté. Manquent : un enregistrement réussi de « 10 h–14 h à 80 % » et la preuve PA2.5 (relancer, lire l'état de charge visé). |
| ACAL521 | ecrans-a | ÉCRAN | P1 | POSTE | Exige WebKit (iPhone) : geste écrit dans `verdicts/verdicts-P1.md`. En Chromium émulé le refus de permission passe ; les 12 visées ne s'enregistrent pas (« Conception illisible », base saturée pendant le rejeu : reprise prévue). |
| ACAL970 | ecrans-a | ÉCRAN | P1 | NON COCHABLE | État non simulé conforme (colonnes séparées, « — », listes de l'ERP, libellé cliquable). État simulé et batterie déclarée non atteints (reprise prévue). |
| ACAL1028 | ecrans-a | ÉCRAN | P1 | NON COCHABLE | Le croquis de la fiche incomplète n'a jamais été atteint (les captures montrent le vrai schéma) : état de données à fabriquer. Fiche complète et « sans toit » conformes. |
| ACAL1275 | ecrans-a | ÉCRAN | P2 | AVEC TEST NOMMÉ | 390 px : la question « Confirmer et générer » est entière, sans toast ni défilement horizontal. `frontend/src/pages/ventes/ToitureDesign.calepinage.test.jsx::ACAL1275…` (l.207) porte « conception inchangée » et le toast d'Enregistrer. |
| ACAL1301 | ecrans-a | ÉCRAN | P2 | DÉFAUT | Voir « Défauts ». Le reste est montré (blocs, zoom, légende, cartouche, note bleue, PDF et DXF). |
| ACAL1336 | ecrans-a | ÉCRAN | P2 | AVEC TEST NOMMÉ | Contours dessinés et « Aucun aperçu » montrés en clair et en sombre. Le cas « image servie » repose sur `CalepinageList.test.jsx::ACAL1336…` (l.597). |
| ACAL1801 | ecrans-a | ÉCRAN | P2 | NON COCHABLE | Mesures de la coque tenues (bandeau 56, rail 76, panneau 384, pièces opaques). Manquent : l'état B2, des captures claires Toit et Électrique propres (polluées par la panne de pile), la planche Main (à rejouer). |
| ACAL1804 | ecrans-a | ÉCRAN | P2 | NON COCHABLE | Pièces conformes à Toit et Panneaux. Manquent : boutons 44 × 44 mesurés, barre d'outils d'Électrique, Électrique en clair propre, planche Main. |
| ACAL1806 | ecrans-a | ÉCRAN | P2 | NON COCHABLE | 14 planches écrites à la taille native ; Main et ToitSombre prises sur un écran non chargé (reprise en cours) ; le test utilisateur de la partie 2 reste dû. |
| ACAL1807 | ecrans-a | ÉCRAN | P2 | POSTE | Exige WebKit iPhone 13. Chromium tactile : carte visible 366 px, tiroir 96 px, poignée qui bascule ; non montrés : l'état 2004, la bande sur une ligne, le menu de 44 px. |
| ACAL1809 | ecrans-a | ÉCRAN | P2 | POSTE | Exige WebKit iPhone 13. Chromium : bon bouton selon le pointeur, 44 px de haut, ouvre /releve ou /client ; compte de contrôles non comparé à la base. |
| ACAL1826 | ecrans-a | ÉCRAN | P3 | EN ATTENTE |  |
| ACAL1827 | ecrans-a | ÉCRAN | P3 | EN ATTENTE |  |
| ACAL1833 | ecrans-a | ÉCRAN | P3 | EN ATTENTE |  |
| ACAL1834 | ecrans-a | ÉCRAN | P3 | EN ATTENTE |  |
| ACAL1835 | ecrans-a | ÉCRAN | P3 | EN ATTENTE |  |
| ACAL1836 | ecrans-a | ÉCRAN | P3 | EN ATTENTE |  |
| ACAL1837 | ecrans-a | ÉCRAN | P3 | EN ATTENTE |  |
| ACAL1838 | ecrans-a | ÉCRAN | P3 | EN ATTENTE |  |
| ACAL1840 | ecrans-a | ÉCRAN | P4 | EN ATTENTE |  |
| ACAL1617 | ecrans-a | ÉCRAN | P4 | EN ATTENTE |  |
| ACAL1725 | ecrans-a | ÉCRAN | P4 | EN ATTENTE |  |
| ACAL1906 | ecrans-a | ÉCRAN | P4 | EN ATTENTE |  |
| ACAL1908 | ecrans-a | ÉCRAN | P4 | EN ATTENTE |  |
| ACAL1958 | ecrans-a | ÉCRAN | P4 | EN ATTENTE |  |
| ACAL1986 | ecrans-a | ÉCRAN | P4 | EN ATTENTE |  |
| ACAL1427 | ecrans-a | ÉCRAN | P4 | EN ATTENTE |  |
| ACAL1442 | ecrans-a | ÉCRAN | P5 | EN ATTENTE |  |
| ACAL1443 | ecrans-a | ÉCRAN | P5 | EN ATTENTE |  |
| ACAL1445 | ecrans-a | ÉCRAN | P5 | EN ATTENTE |  |
| ACAL1547 | ecrans-a | ÉCRAN | P5 | EN ATTENTE |  |
| ACAL1651 | ecrans-a | ÉCRAN | P5 | EN ATTENTE |  |
| ACAL1205 | ecrans-a | ÉCRAN | P5 | EN ATTENTE |  |
| ACAL1211 | ecrans-a | ÉCRAN | P5 | EN ATTENTE |  |
| ACAL1222 | ecrans-a | ÉCRAN | P5 | EN ATTENTE |  |
| ACAL1270 | ecrans-a | ÉCRAN | P6 | EN ATTENTE |  |
| ACAL1276 | ecrans-a | ÉCRAN | P6 | EN ATTENTE |  |
| ACAL891 | outil-toit | DÉFAUT | P6 | EN ATTENTE |  |
| ACAL533 | outil-toit | TEST À ÉCRIRE | P6 | EN ATTENTE |  |
| ACAL551 | outil-toit | TEST À ÉCRIRE | P6 | EN ATTENTE |  |
| ACAL579 | outil-toit | TEXTE | P6 | EN ATTENTE |  |
| ACAL584 | outil-toit | TEST À ÉCRIRE | P6 | EN ATTENTE |  |
| ACAL729 | outil-toit | TEST À ÉCRIRE | P6 | EN ATTENTE |  |
| ACAL815 | outil-toit | ÉCRAN | P7 | EN ATTENTE |  |
| ACAL821 | outil-toit | TEST À ÉCRIRE + ÉCRAN | P7 | EN ATTENTE |  |
| ACAL865 | outil-toit | TEXTE + ÉCRAN | P7 | EN ATTENTE |  |
| ACAL1408 | outil-toit | ÉCRAN | P7 | EN ATTENTE |  |
| ACAL1820 | outil-toit | ÉCRAN | P7 | EN ATTENTE |  |
| ACAL1921 | outil-toit | ÉCRAN | P7 | EN ATTENTE |  |
| ACAL1944 | outil-toit | ÉCRAN | P7 | EN ATTENTE |  |
| ACAL1984 | outil-toit | ÉCRAN | P7 | EN ATTENTE |  |
| ACAL2042 | outil-toit | ÉCRAN | P7 | EN ATTENTE |  |
| ACAL2069 | outil-toit | TEST À ÉCRIRE | P7 | EN ATTENTE |  |
| ACAL2081 | outil-toit | TEST À ÉCRIRE | P7 | EN ATTENTE |  |
