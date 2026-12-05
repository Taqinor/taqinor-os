# Preuves P39 (calepinage L5) — 2026-12-05

Pile de revue (front 5251, API 8041, compte anon_admin). Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/P39/`.
Montage : les ids cités (1898, lead 1742) n'existent pas sur la pile ; cas reconstruits sur copies « Preuve-P39 » :
- calepinage 373 = copie du 5 (23 modules), onduleur Huawei 10 kW désigné, « Raccorder automatiquement » : 2 chaînes (11 + 12 modules), schéma conforme.
- calepinage 372 = copie du 9, simulée (job 441) pour le dossier technique et la tuile PVGIS.

| id | verdict | clauses vues | capture | reproduction / note |
|---|---|---|---|---|
| ACAL1606 | NON-JOUEE (partielle) | (2) sur 372 simulé, écran Résultats : aucune tuile « Écart avec PVGIS » affichée (tuiles : production, part de la consommation, pertes totales 25,5 %). (1) la perte envoyée à PVcalc n'est pas visible à l'écran. | `r1606_1.png`, `r1606.json` | La tuile n'apparaît pas sans comparaison PVGIS disponible (réseau sortant requis, un refus n'est pas une preuve). Ni preuve ni défaut. |
| ACAL1337 | PROUVEE partiel (2 chaînes seulement) | (1) traits du SVG colorés par chaîne (bleu / orange), (2) légende « Chaîne 1 · entrée 1 », « Chaîne 2 · entrée 2 » présente, (3) mêmes couleurs carte et PDF. Cas à 4 chaînes (« Chaîne 4 ») non atteignable : l'auto-câblage donne 2 ou 3 chaînes au plus. | `s1337_legende.png`, `s1337_carte_svg.png`, `s1301_1_blocs.png`, `s1337_pdf_page.png` | Observation : dans la vue détaillée la légende liste « Chaîne 2 » avant « Chaîne 1 ». |
| ACAL889 | PROUVEE | (1) PDF plan de pose : « Chaînes : 2 », une ligne par chaîne : « Chaîne 1 : 559 V à vide maxi à froid (4,18 °C, météo type du site) », « Chaîne 2 : 609,8 V … ». (2) consigne de sécurité société : absente du PDF ; je n'ai pas pu savoir si elle est saisie (réglages société non touchés). | `p889_clip.png`, `d_373_plan_pose_pdf.pdf` | Observation : « 559 V » sans décimale, « 609,8 V » avec. |
| ACAL1301 | PROUVEE, maquette PROCHE | (1) schéma centré, zoom ±, légende et cartouche lus des données servies ; (2) « Télécharger (PDF) » (18 359 o) et « DXF » (68 285 o, en-tête DXF valide) livrent les sorties existantes. Écarts avec `Schema.dc.html` : pas de rangée de légende en mm², pas d'étiquettes section/longueur de câble (aucun tracé), pas de parafoudre au coffret DC, pas de ligne de pied. | `s1301_1_blocs.png`, `s1301_maquette.png`, `s1301_out.pdf`, `s1301_out.dxf` | |
| ACAL885 | DEFAUT | (1) feuille « Vérification » : formules en texte (« Voc à froid = N × Voc × (1 + (β %/°C ÷ 100) × (Tmin − 25)) », ratio DC/AC) avec valeurs de la fiche : OK. (2) FAUX : recalcul à la main avec les valeurs affichées (N=11, Voc=48,5 V, β=-0,25 %/°C, Tmin=4,18 °C) = 561,3 V ; le tableur et l'écran donnent 559,0 V. Chaîne 2 (N=12) : 612,3 V à la main contre 609,8 V. Écart 2,3 à 2,5 V, hors des 0,1 V. β effectif ≈ -0,2296 %/°C, pas le -0,25 affiché. | `x885_verification.png`, `x885.txt`, `d_373_tableur_xlsx.xlsx` | Calepinage 373, Huawei 10 kW, Expert > Documents > tableur xlsx > feuille Vérification. |
| ACAL1028 | PROUVEE | (1) calepinage 5 sans onduleur désigné : croquis grisé « Croquis de principe, sans valeur : votre schéma s'affichera quand les champs ci-dessous seront remplis. » au-dessus de « Fiche technique incomplète » et de la liste des champs manquants. (2) fiche complète (373) : le vrai schéma remplace le croquis. L'option onduleur à fiche incomplète est désactivée dans le sélecteur, et compléter une fiche écrit au catalogue (interdit) : cas « incomplet » joué par l'absence d'onduleur. | `sch_5_1.png`, `s1301_1_blocs.png` | Observation : « Fiche technique incomplète » est trompeur quand la cause est « aucun onduleur désigné ». |
| ACAL1322 | DEFAUT | (2) clic UI « Composer le dossier technique » sur 372 (simulé) : après 170 s aucun fichier reçu, message « Le serveur n'a pas fini de préparer ce document en 2 minutes. Réessayez dans une minute… » ; aucune réponse du POST vue (clause 1 non mesurée, mais >60 s). Charge possible de la pile partagée (autres simulations). | `t1322_1_avant.png` (avant), `t1322.mjs` ; la capture d'après n'a pas été enregistrée (script interrompu par un arrêt de ma part, texte lu en DOM) | Rejouer : calepinage 372, Expert > Documents > Composer le dossier technique. Un seul essai : à rejouer hors charge. |

## ACAL1322
Un essai, 170 s, échec côté écran avec le message de délai. Verdict DEFAUT sous réserve de charge de la pile ; la capture d'après n'existe pas (preuve DOM seulement, donc faible).

## Autres observations
- Légende de chaînes du schéma détaillé en ordre inversé (Chaîne 2 puis Chaîne 1).
- Copie 9 : « Composer le dossier technique » désactivé (« simulation périmée »), cohérent.
- Huawei 5 kW sur 373 : conception non conforme (surintensité), schéma bloqué ; message présent.
- Les simulations restent en file derrière celles des autres relecteurs (job 441 en attente très longtemps).

## Objets créés
- Leads 1644 et 1645 (« Preuve-P39 … »).
- Calepinages 372 (copie du 9), 373 (copie du 5) ; 374 vu dans le balayage, non vérifié comme mien.
- Brouillon auto-enregistré sur 373 (onduleur Huawei 10 kW, 2 chaînes). Aucun devis envoyé, catalogue et réglages société intacts.
