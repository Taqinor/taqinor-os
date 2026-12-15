# ACAL1606 — reprise : note du rapport d'étude (PDF) + tuile, sur un calepinage fabriqué
> Simulation sur faux PVGIS : chiffres sans valeur
- Pile 3, 1440 x 900. Calepinage 17 « PT1606 » fabriqué à l'écran (recette zz2-T6prepA : toit 12 x 8 créé, 20°, Jinko 710 W, 18 panneaux 12,78 kWc, onduleur Huawei, Casablanca, enregistré, Résultats > Recalculer). RIEN posé par le shell. Script : e2e/acceptation/zzPT-1606.spec.js ; JSON : ACAL1606r_a.json, ACAL1606r.json
## Joué
1. Tuile « Écart avec PVGIS » telle que servie : ABSENTE (count 0, note acal854 vide ; ACAL1606r_1_resultats.png ouverte). Le bloc validation natif dit « aucune production » : pas d'écart calculé, donc ni tuile ni mention « à pertes système égales ».
2. Rapport d'étude : Documents > Aperçu (s'ouvre en blob:, capture ACAL1606r_3_apercu.png) puis Télécharger : ACAL1606r_rapport.pdf, 25 pages, pages rendues ACAL1606r_pdf-01..25.png. Pages portant la comparaison avec PVGIS ouvertes : p.3 (ACAL1606r_p03-03.png) et p.21 (ACAL1606r_p21-21.png).
   - p.3 Synthèse, ligne « Écart avec PVGIS » : « non calculé — La réponse PVGIS fournie ne porte aucune production : ni une donnée (seriescalc sous pvcalculation=1), ni une donnée (PVcalc). Aucun écart n'est mesuré. »
   - p.21 « Note de validation » : tableau des écarts moteur/PVcalc/pvlib (Casablanca 8,19 ; Marrakech 10,63 ; Oujda 9,49 ; Agadir 8,34), puis « Cette étude : La réponse PVGIS fournie ne porte aucune production : ni une donnée (seriescalc sous pvcalculation=1), ni une donnée (PVcalc). Aucun écart n'est mesuré. »
   - La mention « à pertes système égales » ne figure nulle part dans le PDF ici (pas d'écart calculé) ; le « +17,3 % » non plus.
## Écart vu
- Texte du PDF « ni une donnée (seriescalc…), ni une donnée (PVcalc) » : formulation tronquée/répétée (« donnée » deux fois) par rapport au motif de l'écran (« outputs.hourly[].P » / « outputs.monthly.fixed[].E_m »). Lisible mais vague pour un lecteur.
## POSTE
- « +17,3 % disparu » sur calepinage 1898 : POSTE (PVGIS réel). Geste : simuler le 1898, lire la tuile puis p.3 et p.21 du rapport.
- Le rendu de la note avec écart calculé (« à pertes système égales ») dans le PDF n'est pas jouable ici (faux PVGIS sans production).
