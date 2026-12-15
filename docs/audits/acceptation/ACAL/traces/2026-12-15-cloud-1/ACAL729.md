# ACAL729 - trace joueur (pile 1)

Clause jouée (ÉCRAN) : l'info-bulle au survol d'un module du pan actif dit l'accès solaire annuel, la chaîne (quand servie) et l'ombrage.
Calepinage 42 (6 modules, 1 obstacle, chaîne servie « Chaîne 1 » visible sur la carte), mode expert, étape Panneaux, Déplacer les panneaux. Gestes : survol (souris posée) du module 1 puis du module 4.

Vu (ACAL729-mesures.json, ACAL729-survol-0.png, ACAL729-survol-3.png ; recadrage du 3 lu) :
- Module 1 : « Accès solaire 100 % (année entière) · chaîne 1 · Ombrage : 1,1 heure(s) sur 288 masquée(s) par une obstruction, dès février. »
- Module 4 : « Accès solaire 99 % (année entière) · chaîne 1 · Ombrage : 3,2 heure(s) sur 288 masquée(s) par une obstruction, dès février. » ; module survolé surligné, bulle lisible, pas de chevauchement.
- Les deux modules ont des valeurs différentes (100 / 99 %) : pas un chiffre figé. Cohérent avec la ligne « Ombrage par module ... de 1,1 à 6,1 heure(s) » du panneau.
Non joué : chaîne 2 (tous les modules de ce dossier sont en chaîne 1), module ombré à 82 %, absence de table servie (partie chaîne omise), module hors plan (rien) ; l'accès 100 % sans source d'ombrage (mutant) non rejouable ici (une obstruction existe).

Avis : TENU sur le rendu de l'info-bulle (accès + chaîne + ombrage) ; cas sans chaîne / sans source non joués.
Spec : scripts/zze1-ACAL729.spec.js
