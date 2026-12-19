# Lot O1 — carte des rejeux (ACAL1900 à ACAL1949, acceptation ACAL1975)

Aucun script n'a été exécuté par son auteur : repères relus dans le code, jamais joués sur une pile. Le compte est donné par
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
- ACAL1911 : sur 2041, poser la stratégie « autoconsommation / secours » et les fenêtres [10-13] et [18-21] avant le script 4.
- ACAL1931 : sur 2040, avoir un état modifié puis enregistré avant le script 4.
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
| ACAL1900 | toit-lecture, ecritures | 5 cible / 16 modules relus ; jumeaux ; « Enregistrer » sans geste, empreinte identique | 2052 ; jumeaux par variable | automatisée |
| ACAL1901 | toit-gestes | glisser un coin de 78 px, annuler/rétablir relus sur la surface | 2045 (plat 10 x 7 m) | automatisée |
| ACAL1902 | toit-gestes | retraits 2 m contre 0,8 m sur un petit toit et sur 10 x 7 m | 2048 et 2045 | automatisée |
| ACAL1904 | — | — | — | écartée (rejouée deux fois : 2026-12-18-7e84c1b46 — « L37.ECRAN : rejeu d'écran sur la pile de revue locale …, deux passages identiques, scénarios S6-1, T5, T3, T4, P3, P5b, P5c », ACAL1904 listée dans L37.ECRAN) |
| ACAL1907 | carte | zoom et Localiser ≥ 44 px, pièces sombres en clair, panneau plein sur la carte | 1974, 1997, 2043 + calepinage neuf | capture à juger (aspect), mesures automatisées |
| ACAL1908 | demarrage-rapide | défilement forcé du contenu relu à 0 | aucun (page de réglages) | automatisée |
| ACAL1909 | ecritures | trois mois relus au rechargement, quatre au serveur | 2041 | automatisée |
| ACAL1910 | resultats-lecture | pertes lues à l'écran et dans le PDF | 2039 | capture à juger (page 21 du PDF) |
| ACAL1911 | resultats-lecture | batterie : stratégie et fenêtres relues | 2041 (état posé à la main) | automatisée |
| ACAL1912 | resultats-lecture | simulation 13 modules | 2039 | automatisée |
| ACAL1913 | resultats-gestes | 900 MAD/mois : ≈ 18,2 kWh/j avant et après une voiture | 2040 | automatisée |
| ACAL1914 | resultats-lecture | lecture des résultats sur deux dossiers | 2040 et 2039 | automatisée |
| ACAL1915 | resultats-lecture | export des chiffres relu | 2040 | automatisée |
| ACAL1916 | toit-gestes | confirmer la pente de deux pans, brouillon surveillé | 2062 | automatisée |
| ACAL1918 | toit-lecture | lecture du toit plat | 2045 | automatisée |
| ACAL1919 | toit-lecture | lecture visuelle du toit plat | 2045 | capture à juger |
| ACAL1920 | toit-lecture | dossier rouvert, relu identique | 2050 | automatisée |
| ACAL1922 | toit-gestes | toit plat à confirmer | 2051 | automatisée |
| ACAL1924 | toit-lecture | cotes affichées | 2057 | capture à juger |
| ACAL1925 | toit-lecture | pan et module, clair et sombre | 2063 | capture à juger (aspect), lecture automatisée |
| ACAL1926 | toit-gestes | « Effacer » puis garder/effacer | 2036 | automatisée |
| ACAL1927 | ecritures | POST layout/ : mois 13, unité inconnue, valeur négative -> 400 champ nommé | 2041 ; ECRITURE_API=1 | automatisée (opt-in, sinon NON_PROUVE) |
| ACAL1929 | resultats-lecture | CSV horaire (requête brute en GET) | 2040 | automatisée |
| ACAL1930 | resultats-lecture | lecture au bureau puis au téléphone | 2040 | automatisée (NON_PROUVE si le dossier est lié à un devis) |
| ACAL1931 | resultats-lecture | onglet Documents après modification enregistrée | 2040 (état posé à la main) | automatisée |
| ACAL1932 | resultats-lecture | lecture des résultats | 2040 | automatisée |
| ACAL1933 | resultats-lecture | lecture des résultats | 2040 | automatisée |
| ACAL1934 | demarrage-rapide, resultats-lecture | « 3 vides sur 4 » du volet Démarrage rapide ; volet des résultats | société ; 2043 | automatisée (état à poser à la main) |
| ACAL1936 | electrique | trois boutons « Régler » | 1969 | capture à juger |
| ACAL1937 | electrique | même compte au rail, à la pastille, à la ligne et au verdict | 1969 | automatisée |
| ACAL1938 | electrique | phrase « Cheminement & câbles » | 1969 (sans norme choisie) | automatisée |
| ACAL1939 | resultats-lecture | lecture du résultat | 2043 | capture à juger |
| ACAL1940 | resultats-lecture | lecture du résultat | 2043 | automatisée |
| ACAL1942 | carte | un seul aplat doré par écran (Toit, Expert > Pertes) | CAL_SANS_CONTOUR (calepinage sans toit tracé, sans défaut) | capture à juger (aspect), comptage automatisé |
| ACAL1944 | electrique | carte de l'étape Électrique | 1969, machine à GPU | capture à juger |
| ACAL1945 | toit-lecture | lecture visuelle du toit 10 x 7 | 2045 | capture à juger |
| ACAL1946 | resultats-gestes | « Générer le devis » -> « Devis DEV-… créé », question de taille ou refus nommé | lead lié SANS devis envoyé ; GENERER_DEVIS=1 | automatisée (opt-in, sinon NON_PROUVE) |
| ACAL1947 | — | survol d'un module en 3D | — | non automatisable : survol 3D, seul un test de rendu de l'infobulle existe |
| ACAL1948 | resultats-lecture | pertes relues | 2039 | automatisée |
| ACAL1949 | — | téléphone, mode avion, deux utilisateurs, retour réseau, idempotence | — | non automatisable : mode avion et deux utilisateurs absents du socle |
| ACAL1975 | (groupe ci-dessus) | acceptation de la ligne 1916 : n'a pas de rejeu propre ; elle se prononce sur l'ensemble des tâches du lot | — | non automatisable : tâche d'acceptation, sans clause à rejouer |

Compte : 40 tâches contrôlées, 1 écartée (ACAL1904), 2 non automatisables (ACAL1947, ACAL1949), 37 couvertes par un script, dont
10 avec une partie à juger sur capture ; ACAL1975 est la ligne d'acceptation (non comptée parmi les 40).
