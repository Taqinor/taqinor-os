# Preuves R98 — rejeu M5 (pile 5251/8041, code f7a50050b, anon_admin, LECTURE SEULE)
Captures : R98/. Scripts : C:\dev\taqinor-pile-revue\tmp\preuves\R98 (lib, liste, scan*, k, c, m5a, m5b, m5c .mjs). Chromium 1440 x 900, clair. Aucun enregistrement : `modifie_le` relevé avant/après chaque visite (663, 662, 679 : identique).
Parcours 2 (ACAL1813, 1815, 1819, 1982, 1824) : tous déjà dans M8, donc NON JOUÉS ici (consigne). WebKit présent (webkit-2311/2388), non utilisé.
Repérage : 124 calepinages lus (GET resultat) ; aucun n'a de groupe ni de batterie hors réseau (`hors_reseau.groupe` et `.banque` vides partout, scan3 partiel : 42 premiers relus finement, scan2 sur 124 par motif tronqué : à vérifier pour le reste).

## ACAL1914 — carte « Production » de l'étape Panneaux
- Geste : 663 puis 662, étape Panneaux, attendre la fin de « Calcul en cours », lire la carte ; puis étape Résultats.
- Vu : 663 : carte « Production la première année 915 kWh » = Résultats 915 kWh (q663_panneaux.png, p663_resultats.png). 662 (16 posés, 4 non raccordés) : carte « Production la première année 12 266 kWh » = Résultats 12 266 ; Résultats dit « Production comptée sur 12 des 16 panneaux posés (8,52 kWc sur 11,36 kWc) » (q662_panneaux.png, p662_resultats.png).
- Mesure : serveur `panneaux_non_raccordes` = 4 modules, carte = production servie, plus l'estimation navigateur.
- Réserve visible : la carte 662 affiche « Panneaux 16 · Puissance 11,36 kWc » à côté de 12 266 kWh sans dire que 4 panneaux ne sont pas comptés (la phrase n'est que sur Résultats). Une première lecture de 663 pendant le calcul disait « Calcul en cours » puis « ≈ 15 % ».
- Non joué : cas « résultat incomplet » (`complete` faux), aucun ne s'est présenté ; texte « simulation : … borne haute » non vu.

## ACAL1932 — groupe qui ne démarre jamais
- Geste : scan GET de tous les calepinages.
- Vu : aucun calepinage hors réseau (motif « n'est pas déclaré hors réseau » / groupe nul). NON JOUÉ (montage = écriture).

## ACAL1933 — « à pertes système égales »
- Geste : 663, Résultats ; serveur 604 et 663.
- Vu : tuile « Écart avec PVGIS − 1,7 % — Même site, mêmes panneaux, sans la perte par faible éclairement, que PVGIS compte » (p663_resultats.png). Aucune mention « à pertes système égales ». Serveur : `pertes_totales.omises_vs_pvgis = [niveau_irradiance]`, `egales` faux (663, 604).
- Non joué : cas « chaleur omise » (fiche sans NOCT/Uc) : aucun calepinage ne l'a.

## ACAL1934 — « Chaleur des panneaux : aucune valeur pour votre société »
- Vu : serveur sert `reglage_societe` avec `uc_w_m2k: 29` (profil de départ) sur les calepinages ; aucune ligne « Chaleur des panneaux » à régler observée (663 et 662 : chaleur calculée). NON JOUÉ (cas non atteint sans écrire les réglages).

## ACAL1939 — « Voir les étapes » du compte « N pertes »
- Vu : 679 (non simulé) : « Pour un résultat complet » = 7 lignes, aucun « N pertes » ni « Voir les étapes » (p679_resultats_full.png). Seul lien : « Voir les 26 étapes » (carte cascade, autre fonction). NON JOUÉ.

## ACAL1940 — aucun onduleur désigné
- Geste : 679 (30 panneaux, onduleur non désigné, non simulé), Résultats.
- Vu : ligne 2 « À compléter : l'onduleur ? Choisissez-le dans « Matériel électrique » (étape Électrique). » avec « Renseigner » (p679_resultats_full.png). Ni « Réglage de la puissance de l'onduleur » ni « Absent de la fiche du panneau ». La ligne de la clause (« aucun onduleur désigné » + « Désigner ») n'existe pas sous cette forme ici ; le sens y est (renvoi vers l'étape Électrique), mais le bouton dit « Renseigner », pas « Désigner ». À trancher par le relecteur : clause lue à la lettre = NON constatée.

## ACAL1959 — fiche du module posé (backend)
- NON JOUÉ à l'écran (clause de simulation, aucune simulation permise). À prouver par `test_calx166_lid.py` etc.

## Tentative non aboutie
- Expert > Production de 679 via `?mode=expert&onglet=production` : la page rend l'onglet Toit (m5c, x679_production.png) ; rien lu de Production. Non exploité.
