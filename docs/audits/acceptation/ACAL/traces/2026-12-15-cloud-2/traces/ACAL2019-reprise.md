# ACAL2019 — reprise : « Recalculer », mêmes chiffres partout
> Simulation sur faux PVGIS : chiffres sans valeur
Pile 1, 1440x900. Objet fabriqué à l'écran : cal 71 / lead 70 (toit 12x8 créé à l'atelier, 18 panneaux Jinko, Deye 15 kW, facture 20 000 MAD), après déplacement + Enregistrer (reprise 1987). Script zzPW-2019.spec.js ; JSON PW2019.json.
## VU
- « Recalculer » (étape Résultats) : POST .../calepinages/71/simuler/ ; résultat 11 757 kWh/an (identique à avant le clic) ; Résultats, Panneaux et en-tête concordent : « 18 panneaux · 12,78 kWc · P50 11 757 kWh/an (simulation) ». Capture ACAL2019r_1_resultats.png.
- Fiche du lead /crm/leads/70 (ACAL2019r_2_fiche.png, ouverte) : « Sans batterie 88 panneaux · 62,48 kWc · 98 221 kWh/an », « Avec batterie 84 panneaux · 59,64 kWc · 93 757 kWh/an », « Recalculé le 15/12 à 20 h 08 : recalcul demandé ». L'atelier l'écrit aussi : « Conception du lead (59,64 kWc) : 93 757 kWh/an — production standard de la ville ».
- Vue client (« Montrer au client ») : scène 3D, « La vue 3D se prépare… », aucun chiffre de production lu en 5 s (ACAL2019r_3_client.png, ouverte) : comparaison avec la vue client NON faite.
## Écart / conclusion
- Production Résultats (11 757) ≠ fiche lead (98 221 / 93 757) sur un objet fabriqué à l'écran : la conception du lead ne reprend jamais la pose de l'atelier (88 panneaux pour un toit de 18). Avec facture 800 MAD : 4 et 6 panneaux. « Recalculer » ne rapproche rien. Même constat sur les cals 63-70 (PWfiches*.json). Clause « même production » : NON tenue à l'écran, ou non atteignable sans pose marquée à la main hors interface (poseManuelle non posable ici : déplacement de panneau enregistré sans effet sur le lead).
