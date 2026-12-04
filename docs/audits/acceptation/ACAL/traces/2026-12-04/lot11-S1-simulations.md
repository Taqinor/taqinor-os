# Lot 11 — S1 : simulations (mesure + preuves)

Pile servie : commit 21439813e. Calepinages à moi : copies du calepinage 1 (1 pan, 16 panneaux Canadian 710 W, Huawei 10 kW), numéros 97, 100, 102 (leads 1360 et suivants). Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/lot11/S1/`. Aucun devis envoyé, aucun réglage ni catalogue touché.

## Partie 1 — mesure des simulations (réglage société inchangé : météo pluriannuelle, fenêtre 2014-2023 vue à l'écran ; un seul bouton « Lancer la simulation », pas de variante « standard » distincte)

| Essai | Calepinage | Clic → résultat à l'écran | Durée de la tâche (log celery) | Issue | État conteneurs |
|---|---|---|---|---|---|
| A1 | 97 | 127 s | 120,5 s | ÉCHEC « La simulation a dépassé le temps alloué (2 minutes) : relancez-la ; si cela se reproduit, réduisez la « Fenêtre … » (SoftTimeLimitExceeded, coincé dans une lecture SSL de pvgis_serie._appeler après « NASA POWER : comparaison omise… plus de 30 s pour 10 années » à ~108 s) | django 0-114 % CPU 900 Mo/1,66 Go ; celery 100 % d'un cœur, 290 → 840 Mo/2,2 Go |
| A2 | 97 | résultat présent (mon détecteur de fin était mal réglé : TIMEOUT 411 s du SCRIPT, capture A2_apres.png montre « PRODUCTION ANNUELLE (P50) 17 770 kWh ») | 111,4 s | SUCCÈS | idem, celery jusqu'à 233 % CPU |
| A3 | 100 | 182 s (message d'échec affiché ~60 s APRÈS la fin serveur à 120,1 s) | 120,1 s | ÉCHEC, même message. Chevauche des simulations de L11b (#99, 19:53-19:58, la dernière finie 14 s avant la mienne) | idem |
| A4 | 102 | 120 s | 114,0 s | SUCCÈS « Production annuelle (P50) 17 770 kWh » (NASA POWER « injoignable (URLError) » à ~80 s, comparaison omise) | host CPU 100 % pendant tout l'essai |

2 pans : NON jouée (pas fait ; épuisé par les essais de 2 minutes chacun). Simulation « pluriannuelle » séparée : l'écran n'en propose pas (le mode vient du réglage société).
Mesures hors produit (conteneur django, sans toucher au produit) : PVGIS seriescalc 1 an = 1,6 à 2,4 s ; 2005-2020 = 11-14 s ; 2005-2023 = 29 s ; NASA POWER 10 ans = 3,8 à 7 s, mais une résolution DNS a échoué une fois (« No address associated with hostname », 4 s).
CPU de l'hôte (Win32_Processor) : 100 % à chaque relevé pendant A4 ; 8 CPU logiques partagés avec les autres sessions.

Défaut d'affichage constaté (produit) : à l'échec, la ligne d'erreur arrive ~60 s après la fin réelle de la tâche (A3) et la progression reste figée à « 3 % » pendant les 120 s.

**Conclusion : les deux. La durée normale du produit sur cette pile (111-114 s pour 16 panneaux, 1 pan) est collée au plafond de 120 s : 2 essais sur 4 échouent à 120 s, et L11b n'a eu qu'un effet partiel (A1 a échoué sans autre simulation en cours) ; l'hôte à 100 % de CPU et des appels externes lents (NASA POWER, lecture PVGIS) font basculer du bon côté ou de l'autre. Mes mesures ont pu souffrir de L11b seulement pour A3 (simulations de L11b juste avant) et de la charge générale de l'hôte pour tous.**

## Partie 2 — preuves

| ID | verdict | ce qui a été vu | parcours / preuve |
|---|---|---|---|
| ACAL1933 | NON-JOUEE (partielle) | Tuile : « Écart avec PVGIS + 5,1 % — Même site, mêmes panneaux, sans la perte par faible éclairement, que PVGIS compte » : plus de « à pertes système égales », étape omise nommée. Mais la chaleur n'est PAS omise ici (thermique calculée −5,3 %) ; la clause « chaleur omise » exige une fiche sans NOCT/Uc = modifier le catalogue (interdit) | P2_resultats_guide.png ; res_102.json `validation.pertes_totales` : `egales:false`, `omises_vs_pvgis:[niveau_irradiance]` |
| ACAL1674 | NON-JOUEE (moitié « sans bandes » vue seulement) | Sans bandes : diodes dans `etapes_omises` avec motif (sous-chaînes / accès par bande manquant) ; `a_renseigner.etapes_a_compter` = 21 (12 comptées) ; diodes absente de `non_localisables`. Moitié « avec bandes » (22 / appliquée) non jouée : pas de moyen propre de poser des bandes | res_102.json (cascade.a_renseigner, etapes_omises) |
| ACAL1914 | NON-JOUEE (partielle) | Étape Panneaux après simulation : carte « Production la première année 17770 kWh » = P50 servi, plus d'estimation de pose seule. Mais elle ne « cite » pas la simulation, et le cas « panneaux non raccordés gonflent l'estimation » non obtenu (16/16 raccordés). Résultat non incomplet au sens strict | P2_panneaux.png |
| ACAL1959 | NON-JOUEE | Simulation mixte de deux marques non jouée (changer la marque d'un pan : trop coûteux avec des simulations de 2 min ; temps épuisé) | — |
| ACAL1934 | NON-JOUEE | Ligne « Chaleur des panneaux — Aucune valeur pour votre société » absente : la chaleur est calculée avec la table société posée sur la pile ; « Démarrage rapide » compte des réglages mais la condition de la tâche (table sans ligne « south ») n'existe pas sans modifier les réglages société (interdit) | P2.json (texte Résultats guidé/expert sans « Aucune valeur pour votre société ») |
| ACAL1939 | NON-JOUEE | Le compte « N pertes » / bouton « Voir les étapes » n'apparaît pas : avant simulation 5 lignes sans « et K autres » ; après simulation `a_renseigner.lignes` = [] (seul « Voir les 26 étapes », autre composant). Condition non obtenue | P3_res_guide.png, P3.json (voir=0) |
