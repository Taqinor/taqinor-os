# Preuves P41 — Batterie, Résultats (relecteur v2, 2026-12-05, version finale)

Pile de revue (front 5251, API 8041), compte anon_admin, Chromium 1440 x 900, thème clair. Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/P41/` (chemins `.png` cités ci-dessous relatifs à ce dossier).

## Montage
- Les ids 1997 et 2041 n'existent pas sur la pile (ids 1 à 381). Aucun calepinage simulé de la pile ne portait de batterie.
- Lead id 1654. Calepinage 381 = duplication (API, montage) du 355 (6 panneaux), batterie du stock Dyness 10 kWh (produit 1073, lu, aucune écriture catalogue).
- Société en météo pluriannuelle 2014-2023 (lu, aucune écriture aux réglages).
- Les changements de stratégie, appareils, fenêtres et lancements ont été faits par l'interface (boutons « Enregistrer et relancer »). Exceptions API signalées explicitement.
- Durée des jobs de cette reprise : environ 2 min chacun (ex. job 472). Aucun job > 20 min cette reprise. Observation datée antérieure : jobs 440 à 446 restés en file plus de 30 min.

## ACAL1911 (stratégie et fenêtres ignorées)
- Cas autoconso + fenêtres saisies (montage API des fenêtres) : `c1_heures.png` (stratégie Autoconsommation, 94,7 %, 7992 h) et `c1_avert.png` : « Les fenêtres de charge et de décharge saisies pilotent la stratégie de décalage, pas « autoconso » : elles sont ignorées, la batterie est simulée sans elles. » Verdict : PROUVEE (formulation différente de la mission, sens identique).
- Cas Secours par l'interface : `m8_tuiles.png` (groupe « Secours (backup) · 90 % », autonomie 93,3 %, avertissement « Réserve de secours déduite de 1 appareil(s)… »). Avec la réserve manquante : `k2_resultat.png` (bloc omis, motif « La stratégie de secours exige une réserve SAISIE… »). Aucun avertissement « fenêtres ignorées » en Secours par l'interface : l'écran n'envoie pas les fenêtres quand la stratégie est Secours (script `p1.mjs` : après décalage puis retour à Secours, la liste d'avertissements ne contient que la réserve). Un POST API (montage, job 472) avec Secours + fenêtres a abouti ; la lecture API des avertissements ne montre pas d'avertissement de fenêtres dans les 900 premiers caractères lus. Sans capture. Verdict : cas Secours + fenêtres NON-JOUEE (inatteignable par l'interface, API non recevable comme preuve).

## ACAL1604 (heures sans import ≤ 8760)
- `c1_heures.png` : 7992 h ; `f1_heures_sans_import.png` : « 7 992,3 heures de l'année » ; `m8_tuiles.png` (Secours) ; Décalage 4560 h (lu API, capture `m9_soc.png` montre la ligne du groupe). Toutes ≤ 8760. Verdict : PROUVEE pour la borne en réseau. Partie hors-réseau (heures défaillantes) : NON-JOUEE (simulation supplémentaire non lancée).

## ACAL970
- Clause 1 (« Par pan ») : `e1_parpan.png` : colonnes Pan | Modules | kWc | P50 | P75 | P90 | PR | kWh/kWc bien séparées, ligne Zone 1 · 6 · 4,29 · 7 580 / 7 349 / 7 140 kWh · 78,6 % · 1 767,0. Séparation PROUVEE. Partie « — » : non vue (aucune valeur absente). Observation : « Zone 1 » et « 7 580 kWh » passent sur deux lignes.
- Clause 2 : `a970_batterie_declaration.png` : listes Stratégie et Couplage stylées comme les champs, case « hors réseau » stylée. PROUVEE.

## ACAL875 (« ? »)
- `f1_capacite_utile.png` : « La batterie peut rendre 9,22 kWh par cycle : c'est la part réellement utilisable… ». `f1_heures_sans_import.png` : « Pendant 7 992,3 heures de l'année, le foyer ne prend rien au réseau… ». 12 « ? » sur les tuiles (`c1_heures.png`). PROUVEE pour ces deux. « Jours d'autonomie » et « horizon retenu » (Économie) : NON-JOUEE.

## ACAL788 (réserve et appareils)
- `h1_appareil_saisi.png` : appareil Frigo 0,2 / 0,6 kW x1, durée 4 h, « Remplacée par les appareils » sous la réserve. `m8_reserve.png` : « Réserve déduite : 0,8 kWh pour 1 appareils pendant 4 h », « Frigo : tient 4 h ». `m8_tuiles.png` : avertissement de réserve déduite. PROUVEE. Défaut de forme : « 1 appareils » (accord).

## ACAL792 (fenêtres décalage)
- `n1_fenetres_saisies.png` : charge 10→14 à 80 %, décharge 18→22. `n1_chevauchement.png` : refus « Cette fenêtre recouvre une fenêtre de charge précédente (heures [12, 13]) : une heure ne suit qu'une seule consigne. » Résultat décalage : `m9_soc.png` (« Décalage horaire · 1526 kWh · 90 % »). PROUVEE.

## ACAL447 (courbe d'état de charge)
- `m9_soc.png` / `m9_soc_courbe.png` : section « État de charge de la batterie » avec sélecteur « Mars » et le seul motif « La série calculée porte 87648 points… publiée agrégée au jour » ; pas de courbe horaire (météo pluriannuelle, réglage société non modifiable). La phrase attendue « courbe horaire indisponible : série agrégée au jour » n'est pas à l'écran. Verdict : courbe NON-JOUEE ; état dégradé DEFAUT (libellé attendu absent).

## Tableau final
| Tâche | Verdict |
|---|---|
| ACAL1911 | autoconso PROUVEE ; Secours + fenêtres NON-JOUEE |
| ACAL1604 | PROUVEE (borne en réseau) ; hors-réseau NON-JOUEE |
| ACAL970 | clause 2 PROUVEE ; clause 1 PROUVEE (séparation), « — » non vu |
| ACAL875 | PROUVEE (2 bulles) ; autonomie / horizon NON-JOUEE |
| ACAL788 | PROUVEE |
| ACAL447 | courbe NON-JOUEE ; DEFAUT sur le libellé de l'état dégradé |
| ACAL792 | PROUVEE |

## Autres observations
- « Verdict non rendu » affiche des clés brutes (`batterie_seuil_nuits_pct`, `batterie_seuil_jours_pleine_pct`) : `c1_heures.png`.
- Cellules collées « 9 kWhAutoconsommation » : `c1_avert.png`.
- « 1 appareils » : `m8_reserve.png`.
- Tuile « 9 kWh » vs bulle 9,22 kWh.
- Enregistrer une nouvelle stratégie perd les appareils et fenêtres saisis précédemment.
- Erreurs 403 en console à chaque parcours.

## Objets créés
Lead 1654, calepinage 381, jobs 445, 446 et ceux des relances (dont 472). Aucune écriture catalogue ni réglages, aucun devis.
