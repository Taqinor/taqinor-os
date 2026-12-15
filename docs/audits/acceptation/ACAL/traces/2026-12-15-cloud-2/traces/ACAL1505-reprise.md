# ACAL1505 — reprise : cohérence « % du besoin » avec la carte de couverture
> Simulation sur faux PVGIS : chiffres sans valeur (seule la cohérence entre deux endroits se juge)
- Pile 2, 1440 × 900, Expert (Guidé relu aussi). Objet : calepinage 35 / lead 34 (facture hiver et été 1 200 MAD, toit plat 10 × 7, 8 panneaux, API). Attente du calcul de conception du lead : 60 s ; bandeau « Calcul de la conception du lead en cours » absent à la lecture (JSON `bandeau_guide`/`bandeau_expert` false) ; #rp9-reco-prod = « 9 091 kWh/an » (plus « au prochain enregistrement »).
- Scripts : zzPR-1505.spec.js, zzPR-1505b.spec.js ; JSON : ACAL1505r.json, ACAL1505rb.json
## Geste manquant joué
- Après la fin du calcul : Panneaux, lire la carte de couverture, puis « Comparer les poses » et lire la ligne de la même pose.
- VU carte (capture ACAL1505r_3_carte_couverture.png ouverte ; JSON carteHtml) : « Plein sud 30° · paysage », 8 panneaux, 5,68 kWc, « 9 091 kWh/an PRODUCTION », « 51 % DE LA CONSOMMATION », « 8 322 MAD/an », « Facture du lead : 1 200 MAD/mois », « 8 posés / 6 cible (Factures du lead) », carte « Couvre le besoin : 9 panneaux suffisent (estimation : 111 % du besoin) à 30°, paysage ».
- VU tableau (capture ACAL1505r_4_ligne_0_plein_sud.png ouverte ; JSON row) : « 30° · plein sud · paysage ✓ Recommandé — 8 panneaux — 5,7 kWc — 8 723 kWh/an — 98 % ». Cette ligne est la MÊME configuration que la carte (30° plein sud paysage, 8 panneaux).
- Pose réelle (plat 0°) : lignes « 0° · plein sud · paysage — 7 725 kWh — 87 % » (JSON lignes) ; la carte « Densité maximale (plein sud) » dit 7 725 kWh/an pour la même pose.
## Écarts vus (entrée, attendu, vu)
- Attendu (tâche) : « % du besoin » cohérent avec la carte. Vu : pour 8 panneaux 30° plein sud, la carte donne 51 % de la consommation et 9 091 kWh/an, le tableau 98 % du besoin et 8 723 kWh/an. Deux pourcentages (51 % / 98 %) et deux kWh (9 091 / 8 723) pour la même configuration, sur le même écran, sans mot qui explique la différence (« consommation » vs « besoin »). Le 111 % de « 9 panneaux suffisent » est cohérent avec 98 % × 9/8, pas avec 51 %. Un commercial qui lit 51 % puis 98 % ne sait pas lequel donner au client.
- Pas de 0 % dans le tableau (rejoué : 205 lignes, de 98 % à 35 % en première lecture, voir ACAL1505.json).
## Non joué
- Maquette Panneaux.dc.html : non comparée.
## Console
- non relevée dans ce script.
