# ACAL700 : relecteur F (lot 94)

Front servi : `index-DmZDltba.js` (tête `11b58598fb`), 28/12/2026, de 08:30 à 09:05 UTC. Chromium, 1440 × 900, ERP d'essai. Dossiers lus sans rien enregistrer : 984, 752, 907 (résultats incomplets), 737 (complet). Chacun joué deux fois.

| Clause | Verdict | Mesure |
|---|---|---|
| 1. Héros « Production la première année · au plus » | TENUE | 984 : « 12 856 kWh », pastille « Plafond ». 752 : 19 060 kWh. 907 : 8 570 kWh. |
| 2. Phrase « C'est un plafond… » | TENUE au singulier | « C'est un plafond : 1 perte n'est pas encore comptée. Le chiffre réel sera plus bas. » Pluriel NON JOUÉ : aucun résultat de la copie n'a deux pertes manquantes (203 résultats relus). |
| 3. « n étapes sur N » | TENUE | 984 : « 9 étapes sur 10 », hors 12 facultatives vides. |
| 4. Liste « Pour un résultat complet » : raison en clair et bouton qui ouvre le champ | **NON TENUE** | 984 : tenue (« Choisir le panneau », 156 × 44 px, ouvre le choix du panneau). 752 et 907 : voir L93F-9. Ligne facultative de 752 : voir L93F-10. |
| 5. « Démarrage rapide » | TENUE | « Saisir mes mesures » ouvre `/calepinage/reglages`, bloc « Démarrage rapide » visible en haut. |
| 6. « Ce qui est déjà sûr » | TENUE | 984 : Panneaux 12, Puissance 8,52 kWc, Raccordement « à renseigner », Ombres proches « à compter ». « Conforme » NON JOUÉ : aucun de ces dossiers n'a l'étape électrique faite. |
| 7. Note sur les années basses et l'indice de performance | TENUE | 984 : « S'affiche dès que le résultat est complet ». |
| 8. Résultat complet : aucun de ces blocs | TENUE | 737 : « 11 531 kWh », aucun bloc. |
| 9. Accord avec la maquette | TENUE | Même disposition et mêmes tailles (héros 540 × 340, carte de droite 760 px). |
| 10. Après saisie et nouveau calcul, l'écran complet apparaît | NON JOUÉE | Demande une nouvelle simulation : PVGIS est en panne jusqu'au 4 janvier. |

Le défaut de la fiche `L92P-ACAL700` sur l'ouverture du champ est corrigé pour un champ simple : l'adresse de « Coefficient de température Pmax » ouvre la fiche avec le curseur dans la case, encadrée et visible. Deux passages.

## Constats

### L93F-9 — important — l'unique ligne à remplir ne dit ni ce qui manque ni quoi faire

Dossiers 752 et 907, étape Résultats, « Pour un résultat complet », ligne « 1 Chaleur des panneaux ».
Vu : la raison est « Perte manquante, dans le détail du calcul » et le bouton est « Voir les étapes », pas « Renseigner ». Il descend au tableau « Détail des pertes et réglages », où rien d'affiché à l'arrivée ne dit quelle valeur donner ni où. Sur 907, ce tableau chargeait encore 5 s après le clic.
La vraie raison est pourtant déjà dans le résultat enregistré, relue par l'API pour 752 et 907 : « La météo ne donne pas la température de l'air (relancez la simulation ou déposez un fichier météo) ».
Attendu : cette raison sur la ligne, avec un bouton qui y mène (« Relancer la simulation » ou « Déposer un fichier météo »).
Deux passages par dossier, captures `L93F-700-752-g2`, `L93F-700-752-etapes-p1`, `L93F-700-907-etapes-p2`.

### L93F-10 — moyen — « Renseigner » ouvre la fiche du panneau en haut, le bloc demandé est 2 659 px plus bas

Dossier 752, ligne facultative « Lumière faible — Absent de la fiche du panneau : Rendement selon l'éclairement ».
Vu : « Renseigner » ouvre la fiche du panneau sur « Nom, SKU ». Le bloc « Courbe rendement / irradiance » est à y = 2 659 px, hors de l'écran, sans curseur ni cadre.
Attendu : la fiche s'ouvre sur ce bloc, encadré, comme pour « Coefficient de température Pmax ».
Un clic sur le bouton, puis deux ouvertures de la même adresse : même résultat. Capture `L93F-700-752-g2-bouton1`.

Reste dû après correction, bloqué hors code : la clause 10 (PVGIS, 4 janvier) ; le pluriel et la raison « Aucune valeur pour votre société » (demandent une société aux réglages vides).

COCHABLE : NON — À CORRIGER : étape Résultats, liste « Pour un résultat complet » ; attendu : chaque ligne dit sa raison en clair et son bouton mène à ce qui la règle ; vu : 752 et 907, « Chaleur des panneaux — Perte manquante, dans le détail du calcul » avec « Voir les étapes » (L93F-9), et 752, « Lumière faible », « Renseigner » ouvre la fiche avec le bloc demandé 2 659 px plus bas (L93F-10).
