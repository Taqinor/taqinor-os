# T6 — étape 0 : préparation de la simulation (faux PVGIS)
> Simulation sur faux PVGIS (fixtures du dépôt) : chiffres sans valeur
- Pile : front 4175 / API 8002. Scripts : `scripts/zzcloud-T6prep1|A|B|C|D.spec.js`, `T6probe1`. JSON : `T6prepD.json`.
## Ce qui a été fait par l'écran
1. Réglages : Démarrage rapide > « Remplir les 16 réglages vides » ; Réglages : mode météo = pluriannuel, fenêtre 2020-2020, source Réglage société > « Enregistrer » → « Réglages enregistrés. » (`T6prep_1_reglages_enregistres.png`).
2. Toit 12 × 8 « Créer le toit », inclinaison 20°, module Jinko 710W (repave à 18 panneaux · 12,78 kWc), enregistré.
3. Guidé > Électrique > Onduleur : « Onduleur réseau Huawei 10kW Triphasé » ; horizon : « Récupérer depuis PVGIS » (49 points) puis « Enregistrer le profil » → « Profil d'horizon enregistré — la simulation affichée est périmée : relancez-la… ».
4. Résultats > Production : la simulation s'est exécutée (« Simulation en cours… » puis bouton « Recalculer », 21 s) et publie 23 540 kWh, base pvgis fenêtre 2020-2020 (`T6prep_10_apres_simuler.png`). Elle est donc PUBLIÉE avec le faux.
## État préparé par l'API (admission)
Lead 165 et calepinage 161 (zones vides, Casablanca) créés par `creerCal` (API), faute de chemin écran court ; Id dans `T6-cal-id.txt`.
## Refus « lat illisible (reçu : None) » à 22°
Rejoué une fois à l'écran : inclinaison portée à 22° (non enregistré : bouton « Modifications non enregistrées », Recalculer relit la pose enregistrée → mêmes 23 540 kWh, `T6_22deg_refus.png`) puis enregistrée (`T6_22deg_enregistre.png`) : la simulation passe, aucun refus, MÊME production 23 540 kWh qu'à 20°. Le refus n'a donc pas été reproduit ; production identique à 20° et 22° = le faux rejoue la fixture sans tenir compte de l'angle (artefact du faux, pas un défaut produit). Le `fichier:ligne` qui lève « lat illisible » n'a pas été trouvé (grep backend sans résultat) : NON VÉRIFIÉ.
## Observations d'écran
- Après modification d'inclinaison non enregistrée, l'écran garde 23 540 kWh sans mention « périmée » (à vérifier : seul le bandeau « Modifications non enregistrées » prévient).
- Bandeau « BROUILLON D'UN AUTRE POSTE… Reprendre le brouillon du 17:49 » après mon propre enregistrement (même compte, même navigateur) : trompeur (capture `T6_22deg_enregistre.png`).
- 409 en console au chargement du calepinage, non expliqué ; « La pièce jointe désignée comme plan de fond n'est pas rattachée… » après enregistrement.
- Inclinaison finale du 161 : 22° (non remise à 20°).
