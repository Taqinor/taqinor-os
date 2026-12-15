> Simulation sur faux PVGIS : chiffres sans valeur

# ACAL1501 reprise (cal 38 / lead 37, toit plat 10x7, 6 panneaux, facture 1200, cheminée 3 m, enregistré)
Script : e2e/acceptation/zzPR-1501.spec.js ; JSON : ACAL1501r.json ; captures ACAL1501r_*

- VU (JSON) : juste après enregistrement, puce "Simulation en cours…" avec "conception 6 818 kWh / an", reco-prod "6 818 kWh/an".
- VU (JSON + capture ACAL1501r_2_puce_sans_recharge.png ouverte) : environ 10 s plus tard, sans recharger, la pastille passe à "Production la première année 3 899 kWh" (6 panneaux, 4,26 kWc).
- VU (JSON) : après rechargement et à +15 s, pastille = 3 899 : même valeur dans les trois états. Attente de "Simulation à jour" ≈ 10 s.
- VU (JSON) : #rp9-reco-prod reste "6 818 kWh/an" sans rechargement, puis "3 899 kWh/an · simulation" après rechargement. Élément périmé tant qu'on ne recharge pas (non vu sur capture ouverte, à vérifier si visible).
- VU (capture ACAL1501r_5_ombres.png ouverte) : Résultats, bandeau "Production de la conception : 7 954 kWh par an … conception du lead 4,97 kWc (7 panneaux) — votre pose 4,26 kWc (6 panneaux)" ; carte 3 899 kWh, 915 kWh/kWc ; pertes 18,2 %.
- ÉCART : "Du soleil au réseau", ligne "Ombres proches : non compté — déjà compté : horizon du site ; déjà compté : aucun obstacle saisi ; non calculé : ombre par panneau…" alors qu'une cheminée de 3 m est enregistrée (vérifié en base : zone z1, obstacle obs-1 cheminee heightM 3). Le motif "aucun obstacle saisi" est faux pour l'utilisateur, et l'ombre de la cheminée n'est pas comptée.
- Non mesuré : carte "L'ombre de la cheminée retire ≈ 4 %" dans Panneaux.
- POSTE : la valeur 1 883 kWh (météo/ombre réelles) non rejouée.
