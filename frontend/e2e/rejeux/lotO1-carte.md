# Lot O1 — carte des rejeux (ACAL1900 à ACAL1949, acceptation ACAL1975)

Aucun script n'a été exécuté par son auteur : repères relus dans le code, jamais joués sur une pile. Reprise REJEUX 50 : aucun `waitForTimeout`, aucun `page.request.post|put|patch` direct (écritures par `ecrireApi`), `SANS_ECRITURE=1` l'emporte sur `ECRITURE_API` et `GENERER_DEVIS`. Le compte est donné par
`COMPTE` / `MOT_DE_PASSE` (compte de revue que nomment les lignes du plan, parcours PA2.x ; PA3 pour le lead au devis déjà envoyé,
qu'on ne rejoue pas). Aucun envoi, aucune acceptation, aucune signature, aucun réglage de société modifié.

## Scripts, ordre conseillé, durée estimée d'un passage

| # | script | taille | dossiers (variable : défaut) | durée estimée |
|---|--------|--------|------------------------------|---------------|
| 1 | `lotO1-toit-lecture-bureau.mjs` | bureau | CAL_CIBLE5_16 : 2052 ; CAL_PLAT_10X7 : 2045 ; CAL_ROUVERT : 2050 ; CAL_COTES : 2057 ; CAL_PAN_MODULE : 2063 ; CAL_JUMEAU_60 et CAL_JUMEAU_27 : sans défaut (facultatifs) | 3 min |
| 2 | `lotO1-carte-bureau.mjs` | bureau, clair puis sombre | CAL_CARTE_A : 1974 ; CAL_CARTE_B : 1997 ; CAL_CARTE_C : 2043 ; CAL_NEUF (calepinage neuf) et CAL_SANS_CONTOUR (calepinage sans toit tracé) : sans défaut, facultatifs | 4 min |
| 3 | `lotO1-electrique-bureau.mjs` | bureau | CAL_ELEC : 1969 | 2 min |
| 4 | `lotO1-resultats-lecture-bureau.mjs` | bureau, puis téléphone pour ACAL1930 | CAL_SIM_13 : 2039 ; CAL_DEVIS_900 : 2040 ; CAL_HORS_RESEAU : 2041 ; CAL_SANS_ONDULEUR : 2043 | 6 min |
| 5 | `lotO1-demarrage-rapide-bureau.mjs` | bureau | aucun (réglage de société, lecture seule) | 1 min |
| 6 | `lotO1-toit-gestes-bureau.mjs` | bureau | CAL_DEUX_PANS : 2062 ; CAL_PLAT_A_CONFIRMER : 2051 ; CAL_PETIT_3X15 : 2048 ; CAL_PLAT_10X7 : 2045 ; CAL_A_EFFACER : 2036 | 4 min |
| 7 | `lotO1-resultats-gestes-bureau.mjs` | bureau | CAL_DEVIS_900 : 2040 ; CAL_AVEC_LEAD : 2047 (seulement avec GENERER_DEVIS=1) | 2 min |
| 8 | `lotO1-ecritures-bureau.mjs` (EN DERNIER) | bureau | CAL_CIBLE5_16 : 2052 ; CAL_HORS_RESEAU : 2041 ; ECRITURE_API=1 pour ACAL1927 | 2 min |

`lotO1-aide.mjs` est un utilitaire local (pas un rejeu). Un passage complet : environ 24 min, 44 preuves écrites.
Ordre : lecture d'abord (1 à 5), gestes locaux ensuite (6, 7), écritures en dernier (8). Les scripts 6 et 8 laissent des brouillons
déclarés par `brouillon()` (jamais supprimés par le script).

## Gestes manuels de l'orchestrateur (hors scripts)

- Régénérer une fois `calepinage-mesures-ecran.baseline.json` (hors de ma part du travail).
- ACAL1911 et ACAL1931 : plus de geste manuel, les états sont désormais demandés comme dossiers à fabriquer (clés `batterie_fenetres_autoconso`, `modifie_puis_enregistre`, voir plus bas).
- ACAL1934 : l'état « 3 réglages vides sur 4 » du volet Démarrage rapide est un état de société, posé à la main (jamais par script).
- ACAL1946 : `GENERER_DEVIS=1` seulement avec un dossier lié à un lead SANS devis déjà envoyé (CAL_AVEC_LEAD) ; le script refuse un dossier qui montre « envoyé ».
- ACAL1927 : `ECRITURE_API=1` (trois POST refusés par le serveur, rien ne doit être écrit).
- ACAL1942 : CAL_SANS_CONTOUR doit nommer un calepinage sans toit tracé ; ACAL1907 : CAL_NEUF un calepinage neuf (sans GPS).
- ACAL1944 : à jouer sur une machine à GPU (carte WebGL réelle).
- Thème sombre : posé par les scripts dans le stockage local de la page (`taqinor-theme`), pas dans un réglage de société.
- Réglage de société lu (jamais modifié) : un état météo pluriannuel se pose à la main si une ligne le demande.

## Repères incertains (à vérifier au premier passage)

`#rp9-area-value` (surface du toit) ; `.layout-content` sur la page plein écran Démarrage rapide ; comptes rail / pastille / ligne /
bouton « Régler » de ACAL1936 et ACAL1937 ; `cal-batterie-panel` ; parent de `.cal-res-tuile-label` ; bouton d'outil « Sélection » ;
titre « Détail des pertes et réglages » ; libellé « Module du pan » ; état ouvert de `#rp9-cons-*` ; nommage de `cal-pertes-panel`.

## Statuts par tâche (40 tâches du fichier d'entrée)

| tâche | script | clause rejouée | dossier (défaut ou forme) | statut |
|-------|--------|----------------|---------------------------|--------|
| ACAL1900 | toit-lecture, ecritures | 5 cible / 16 modules relus ; jumeaux ; « Enregistrer » sans geste, empreinte identique | 2052 ; clés `jumeau_27_panneaux`, `jumeau_60_panneaux` | automatisée (jumeaux : NON_PROUVE « donnée absente » sans les clés ; « Enregistrer » sous `ecriture`, NON_PROUVE si SANS_ECRITURE=1) |
| ACAL1901 | toit-gestes | glisser un coin de 78 px, annuler/rétablir relus sur la surface | 2045 (plat 10 x 7 m) | automatisée |
| ACAL1902 | toit-gestes | retraits 2 m contre 0,8 m sur un petit toit et sur 10 x 7 m | 2048 et 2045 | automatisée |
| ACAL1904 | — | — | — | écartée (rejouée deux fois : 2026-12-18-7e84c1b46 — « L37.ECRAN : rejeu d'écran sur la pile de revue locale …, deux passages identiques, scénarios S6-1, T5, T3, T4, P3, P5b, P5c », ACAL1904 listée dans L37.ECRAN) |
| ACAL1907 | carte | zoom et Localiser ≥ 44 px, pièces sombres en clair, panneau plein sur la carte | 1974, 1997, 2043 + clé `lead_neuf` | capture à juger (aspect), mesures automatisées ; le script ne conclut FAIL que sur « barre sombre résiduelle » (critère déduit du code, non vérifié sur pile) |
| ACAL1908 | demarrage-rapide | défilement forcé du contenu relu à 0 | aucun (page de réglages) | automatisée |
| ACAL1909 | ecritures | trois mois relus au rechargement, quatre au serveur | 2041 | automatisée sous `ecriture` (le quatrième mois est prouvé par la lecture serveur après enregistrement ; NON_PROUVE si SANS_ECRITURE=1) ; test : AUCUN TROUVÉ de nom exact (seul un commentaire `ACAL1909` dans `apps/web/src/scripts/roofPro11/consommationMois.test.ts`) |
| ACAL1910 | resultats-lecture | onglet Pertes simulé : module nommé Canadian, jamais Jinko (PDF page 21 à juger) | 2039 | capture à juger (page 21 du PDF) ; test : backend/django_core/apps/calepinage/tests/test_acal_module_par_pan.py::test_acal1910_la_planche_imprime_le_nom_du_module_pose |
| ACAL1911 | resultats-lecture | stratégie autoconsommation ou secours avec fenêtres : avertissement « fenêtres … ignorées » | 2041 ou clé `batterie_fenetres_autoconso` | automatisée (NON_PROUVE « donnée absente » si l'état n'est pas posé) |
| ACAL1912 | resultats-lecture | 4 panneaux non raccordés à un onduleur : phrase servie visible et première des avertissements | 2039 | automatisée |
| ACAL1913 | resultats-gestes | 900 MAD/mois : ≈ 18,2 kWh/j avant et après une voiture | clé `facture_900_mad` (défaut 2040) | automatisée (NON_PROUVE « donnée absente » si le lead n'a pas de facture de 900 MAD/mois) |
| ACAL1914 | resultats-lecture | la carte Production cite la simulation (5 906 kWh sur 2040, 14 620 kWh sur 2039) | 2040 et 2039 | automatisée |
| ACAL1915 | resultats-lecture | dossier lié à un devis : lecture de la mention de devis | 2040 | automatisée |
| ACAL1916 | toit-gestes | confirmer la pente de deux pans, brouillon surveillé | 2062 | automatisée |
| ACAL1918 | toit-lecture | Comparer les poses : aucune ligne en double | 2045 | automatisée |
| ACAL1919 | toit-lecture | la ligne « Recommandé » porte le nombre de panneaux posé | 2045 | capture à juger |
| ACAL1920 | toit-lecture | calepinage rouvert : la barre d'enregistrement ne dit rien à tort | 2050 | automatisée |
| ACAL1922 | toit-gestes | toit plat à confirmer | 2051 | automatisée |
| ACAL1924 | toit-lecture | outil Sélection sur le toit : quatre cotes lisibles | 2057 | capture à juger |
| ACAL1925 | toit-lecture | pan et module, clair et sombre | 2063 | capture à juger (aspect), lecture automatisée |
| ACAL1926 | toit-gestes | « Effacer » puis garder/effacer | 2036 | automatisée |
| ACAL1927 | ecritures | POST layout/ : mois 13, unité inconnue, valeur négative -> 400 champ nommé | 2041 ; ECRITURE_API=1 | automatisée via `ecrireApi` (opt-in, sinon NON_PROUVE ; l'en-tête If-Match passe par `setExtraHTTPHeaders` du contexte, non vérifié que `page.request` l'hérite) ; test : AUCUN TROUVÉ |
| ACAL1929 | resultats-lecture | CSV horaire (requête brute en GET) | 2040 | automatisée |
| ACAL1930 | resultats-lecture | lecture au bureau puis au téléphone | 2040 | automatisée (NON_PROUVE si le dossier est lié à un devis) |
| ACAL1931 | resultats-lecture | Documents : cinq cartes, les indisponibles disent leur motif | clé `modifie_puis_enregistre` (défaut 2040) | automatisée |
| ACAL1932 | resultats-lecture | hors réseau : « le groupe ne démarre jamais : seuil de démarrage sous la veille » à côté de « 0 h » | clé `hors_reseau_groupe_sous_veille` (défaut 2041) | automatisée |
| ACAL1933 | resultats-lecture | tuile « Écart avec PVGIS » : « sans la chaleur des panneaux, que PVGIS compte », pas « à pertes système égales » | 2040 | automatisée |
| ACAL1934 | demarrage-rapide, resultats-lecture | « 3 vides sur 4 » du volet Démarrage rapide ; volet des résultats | société ; 2043 | NON_PROUVE, non fabricable (état d'une table de société, jamais posé par script) ; test : frontend/src/features/calepinage/atelier/coque/etapes/EtapeResultats.test.jsx::« ACAL1934 — un réglage rempli mais illisible dit sa cause servie… » |
| ACAL1936 | electrique | trois boutons « Régler » | 1969 | capture à juger |
| ACAL1937 | electrique | même compte au rail, à la pastille, à la ligne et au verdict | 1969 | automatisée (script corrigé : le verdict est lu sur l'onglet `verdict-electrique`) |
| ACAL1938 | electrique | phrase « Cheminement & câbles » | 1969 (sans norme choisie) | automatisée |
| ACAL1939 | resultats-lecture | « Voir les étapes » du compte « N pertes » : le détail tient dans la fenêtre 1440 x 900 | 2043 | capture à juger |
| ACAL1940 | resultats-lecture | sans onduleur : « Réglage de la puissance de l'onduleur … » | 2043 | automatisée |
| ACAL1942 | carte | un seul aplat doré par écran (Toit, Expert > Pertes) | CAL_SANS_CONTOUR (calepinage sans toit tracé, sans défaut) | capture à juger (aspect), comptage automatisé |
| ACAL1944 | electrique | carte de l'étape Électrique | 1969, machine à GPU | capture à juger (3D, GPU) ; test : apps/web/src/scripts/roofPro11/electrique3d.test.ts::« ACAL1944 — chaîne servie ⇒ étiquette « Chaîne n » et pastille « Onduleur » » et apps/web/src/scripts/roofPro11/scene3d.test.ts::« ACAL1944 — quatre modules en une chaîne… » |
| ACAL1945 | toit-lecture | lecture visuelle du toit 10 x 7 | 2045 | capture à juger |
| ACAL1946 | resultats-gestes | « Générer le devis » -> « Devis DEV-… créé », question de taille ou refus nommé | clé `lead_lie_sans_devis_envoye` (défaut 2047) ; GENERER_DEVIS=1 | automatisée sous `ecriture` (opt-in ; NON_PROUVE si SANS_ECRITURE=1) ; crée un devis brouillon, déclaré par `brouillon()` |
| ACAL1947 | — | survol d'un module en 3D | — | non automatisable : survol 3D ; test : apps/web/src/scripts/roofPro11/shadingUi.test.ts::« ACAL1947 — info-bulle d’un module d’un pan au libellé ≠ identifiant » |
| ACAL1948 | resultats-lecture | ligne « Reflet sur la vitre » dépliée : « Entrée » en phrase (modèle, table IAM) | 2039 (ou 2291 pour la ligne IAM) | automatisée (script corrigé) |
| ACAL1949 | — | téléphone, mode avion, deux utilisateurs, retour réseau, idempotence | — | non automatisable : mode avion et deux utilisateurs absents du socle ; test : frontend/src/features/calepinage/__tests__/photo_site_televersement.test.jsx::« revue ACAL1949 (point 4) — une photo gardée appartient à SON utilisateur » |
| ACAL1975 | (groupe ci-dessus) | acceptation de la ligne 1916 : n'a pas de rejeu propre ; elle se prononce sur l'ensemble des tâches du lot | — | non automatisable : tâche d'acceptation, sans clause à rejouer |

Compte : 40 tâches contrôlées, 1 écartée (ACAL1904), 2 non automatisables (ACAL1947, ACAL1949), 37 couvertes par un script, dont
10 avec une partie à juger sur capture ; ACAL1975 est la ligne d'acceptation (non comptée parmi les 40).

## Dossiers à fabriquer

Forme exacte demandée, clé par clé (snake_case, pas de numéro de calepinage dans le plan : l'orchestrateur fabrique puis lit l'identifiant). Les clés « réutilisées » existent déjà dans le catalogue du socle ; leur forme est rappelée seulement quand ce lot en exige une précise.

Nouvelles clés :
- `hors_reseau_sans_facture` (variable CAL_HORS_RESEAU, défaut 2041) : calepinage hors réseau, sans facture ni consommation saisie ; sert ACAL1927 (écriture) et ACAL1909.
- `jumeau_27_panneaux` (variable CAL_JUMEAU_27, sans défaut) : calepinage dont le plan de pose compte exactement 27 panneaux, jumeau d'un autre calepinage du même toit ; ACAL1900.
- `jumeau_60_panneaux` (variable CAL_JUMEAU_60, sans défaut) : même forme avec 60 panneaux ; ACAL1900.
- `calepinage_sans_toit` (variable CAL_SANS_CONTOUR, sans défaut) : calepinage sans aucun toit tracé ; ACAL1942.
- `lie_devis_900_mad` (défaut 2040) : calepinage simulé dont le lead est lié à un devis, facture 900 MAD/mois ; ACAL1915.
- `modifie_puis_enregistre` (défaut 2040) : calepinage simulé, modifié à l'écran puis enregistré (état propre, sans brouillon en attente) ; ACAL1931.
- `hors_reseau_groupe_sous_veille` (défaut 2041) : calepinage hors réseau dont le groupe électrogène a un seuil de démarrage inférieur à la veille de l'installation ; ACAL1932.
- `batterie_fenetres_autoconso` (défaut 2041) : calepinage avec batterie, stratégie « autoconsommation » (ou secours) ET deux fenêtres de charge [10-13] et [18-21] posées ; ACAL1911.
- `facture_900_mad` (variable CAL_DEVIS_900, défaut 2040) : calepinage dont le lead a une facture de 900 MAD/mois ; ACAL1913.
- `lead_lie_sans_devis_envoye` (variable CAL_AVEC_LEAD, défaut 2047) : calepinage lié à un lead SANS devis envoyé, de taille chiffrable ; ACAL1946 (avec GENERER_DEVIS=1).

Clés réutilisées : `toit_plein_20` (2052 pour ACAL1900/1927 ; ATTENTION, réutilisée aussi pour CAL_ELEC 1969 : réutilisation discutable, un calepinage électrique dédié serait plus sûr), `toit_3x1_5` (2048), `toit_10x7` (2045), `non_raccordes` (2039), `sans_onduleur` (2043), `lead_neuf` (calepinage neuf, sans GPS).

Non fabricables (réglage ou table de société, jamais posés par script) : ACAL1934 (état « 3 réglages vides sur 4 » du volet Démarrage rapide et état de la table de société des résultats) ; l'état météo pluriannuel qu'une ligne pourrait demander.

## Non vérifié

- Aucun script n'a été joué sur une pile : toutes les corrections viennent de la lecture du code.
- ACAL1927 : l'en-tête If-Match est posé par `page.context().setExtraHTTPHeaders` ; que `page.request` l'hérite n'est pas vérifié. Correctif propre, hors de ce lot : `ecrireApi` de `_commun.mjs` accepterait un paramètre `entetes`.
- ACAL1907 : le seuil « barre sombre résiduelle » est une hypothèse.
- ACAL1910 : la page 21 du PDF est à juger par un relecteur ; ACAL1924, 1925, 1936, 1944, 1945, 1919, 1939 : captures à juger.
- ACAL1936 et ACAL1944 : repères et rendu 3D (GPU) non vérifiés.
- ACAL1934 : NON_PROUVE, état de société non fabricable.
- Pas de preuve de mesure de temps : les durées estimées plus haut sont des estimations.
