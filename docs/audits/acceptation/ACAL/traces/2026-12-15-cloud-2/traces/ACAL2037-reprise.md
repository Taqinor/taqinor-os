# ACAL2037 — reprise : cas incomplet + cas complet
> Simulation sur faux PVGIS : chiffres sans valeur
- Pile 2, 1440x900, Expert. Cal 41 (complet) et cal 42 (incomplet) : toit plat 14x9, 11 panneaux, créés par moi (API). Incomplétude fabriquée PAR L'ÉCRAN : /calepinage/reglages, ligne « Salissure, mois par mois », valeur + source + référence vidées, « Enregistrer » (« Réglages enregistrés. », relu vide après rechargement). Cause lue dans le code : `salissure` ∈ SOCLE_PHYSIQUE (chaine_pertes.py l.1282) omise ⇒ socle_manquant = ['salissure']. Réglage RESTAURÉ ensuite par l'écran (valeur 3, source texte, référence d'origine).
- Scripts : zzPV-2037a (complet), b (vider), c (incomplet), d (cadrage), e (rapport), f (restaurer). JSON : ACAL2037r_*.json
## VU
1. COMPLET (cal 41, réglages pleins) : P50 7 143 kWh, PERTES TOTALES 16,7 %, aucune mention « borne haute », aucun « plafond », testid acal52-mention absent (JSON). Capture ACAL2037r_complet_1_production (ouverte).
2. INCOMPLET (cal 42, salissure vide) :
 - carte P50 : « 7 347 kWh » + « borne haute — 1 perte non renseignée » (ACAL2037r_incomplet_1_production).
 - onglet Pertes : encadré « borne haute — 1 perte non renseignée » / « Parmi elles, celles qui bloquent P75, P90 et P95 : » / puce « salissure » (ACAL2037r_incomplet_2_pertes) ; mention = 1, liste = 1 ⇒ clause serveur « N = longueur de socle_manquant » tenue à l'écran.
 - Résultats, carte sombre : « Plafond » « C'est un plafond : 11 pertes ne sont pas encore comptées. Le chiffre réel sera plus bas. » (ACAL2037r_incomplet_3_plafond, cadrée) ⇒ N = 11 ≠ 1 : DEUX COMPTES DIFFÉRENTS dans la même étape Résultats (1 sur la carte P50, 11 sur la carte Plafond), et la carte voisine « Pour un résultat complet » en dit un troisième : « 2 à renseigner » (Poussière sur les panneaux, Lumière faible) + « et 9 autres pertes pas encore comptées ».
 - Rapport d'étude (Documents > Télécharger, 25 pages, ACAL2037r_rapport_etude.pdf, pdftotext l.56 et l.60) : « borne haute — 1 perte non renseignée » ; P90 et PR : « non publié — Pertes non renseignées (salissure) : la valeur serait une borne haute fausse — non publiée. » ⇒ 1 = 1 avec l'écran. Aucun « plafond » dans le rapport.
 - Onglet Documents : « Estimation rapide… (borne haute — 1 perte non renseignée) » aussi.
## Écarts
- Compte double (1 vs 11 vs 2+9) dans une même étape ; le 11 compte aussi des étapes « omise » non liées à une saisie (ombres, neige…) : un utilisateur qui lit « 1 perte non renseignée » puis « 11 pertes » hésite. (S3)
- « Parmi elles, celles qui bloquent… » suivi de 1 seule puce : phrase « parmi » fausse pour 1 élément (déjà noté par le juge, S4).
- Le 4e script (Documents) : le panneau reste en squelette ~3 s après ouverture ; sans gravité.
## Console : 403 tuiles, 409 (comme p1).
