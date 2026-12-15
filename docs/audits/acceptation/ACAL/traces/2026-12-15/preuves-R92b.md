# Preuves R92b — ACAL1625, ACAL404, ACAL701, ACAL1280, ACAL1425, ACAL1549

Pile : front http://127.0.0.1:5251, API http://127.0.0.1:8041/api/django/, code servi `b41ddcea3` (dossier `code-b41ddcea3`), compte `anon_admin`. Relecteur R92b, 15/12/2026. Aucun enregistrement de calepinage, aucun envoi de devis, ni catalogue ni réglages écrits. Aucun montant, nom de client ni adresse consigné.
Remarque générale : les numéros de calepinage de la mission (381, 241, 1992, B2...) n'existent plus (la pile est une autre copie) ; équivalents cherchés par `GET /api/django/calepinage/calepinages/` (637 dossiers) — l'URL de la mission `ventes/calepinages/` n'existe pas : la bonne est `calepinage/calepinages/`.

## ACAL1625 — motif d'absence des pertes usuelles (API seule)
Geste : connexion `anon_admin` (cookie), `GET calepinage/calepinages/<id>/resultat/` sur 668 (« Preuve-R92a », simulé 06/12 14:50), 627, 608, 604, 602 (simulés 06/12 07:08-09:52) ; lecture de `cascade.plages`.
Lu (668) : `total: null`, `etapes: {}`, `motif_absence` = « aucune bande sourcée pour cette ligne : pages lues, sans bande applicable : <9 pages PVsyst> ; non lue (refus du site) : https://help-center.helioscope.com/hc/en-us/articles/8198852043027-Typical-Loss-Factors ». La page HelioScope n'apparaît PAS dans « pages lues » ; elle est sous « non lue (refus du site) ». Je l'ai moi-même rouverte : HTTP 403 (cohérent). Aucun chiffre sans page (`total` nul, `etapes` vide).
Lu (627, 608, 604, 602, simulés plus tôt le 06/12) : la même page HelioScope est rangée sous « pages lues, sans bande applicable » et il n'y a aucun « non lue (refus du site) » : le résultat stocké garde l'ancien motif tant que le dossier n'est pas re-simulé (le GET sert le résultat stocké). Aucun calepinage de la pile ne sert un motif vide.
`etapes` est vide : les étapes salissure / horizon / iam n'ont donc ni bande ni entrée ; leurs motifs sont dans `plages_usuelles.json::sans_bande` (voir ACAL701), pas dans le résultat servi.
Capture : sans écran (JSON : scratchpad `res668.json`, `res627.json`).
**Verdict : conforme** sur le résultat neuf (668). Observation : les résultats simulés avant la correction gardent « HelioScope lue » à l'API (anciens dossiers à re-simuler pour voir le texte corrigé).

## ACAL404 — profil de départ (données), relecture des URL
Geste : `profil_depart.json` du code servi (16 `valeurs`, 60 `sans_source` = 76 lignes) ; récupération réelle de chacune des 20 URL (réseau public, sans clé, script Python) ; pour chaque phrase citée entre « », recherche mot pour mot dans le texte de la page ; PDF lus par `pdftotext`.
Registre : le registre des paramètres compte 64 clés + 12 clés de lestage = 76 ; les 76 lignes du fichier le couvrent exactement, chaque clé UNE fois, aucun manquant ni en trop. Conforme.
Une ligne par entrée (clé | URL | valeur fichier | lu | verdict) :
- b0_iam | pvsyst …/array-incidence-loss-iam.html | 0,05 | « measurements on real crystalline modules indicate a value of bo = 0.05 » présent | conforme
- modele_iam | même page | fresnel | « Fresnel model (recommended with default coefficients) » présent | conforme
- regle_qualite_module | …/module-quality-losses.html | quart_pvsyst | « PVsyst uses one-quarter of the difference between these values » présent | conforme
- mismatch_fabricant_pct | …/array-mismatch-losses/index.html | 2 % | « PVsyst considers a maximum default value of 2%, for classic strings length » présent | conforme
- thermique_par_pose | …/u-value-measurement.html | libre Uc 29 / Uv 0 ; dos isolé Uc 15 / Uv 0 | Uc = 29, Uv = 0 ; « fully insulated backside … divided by 2 : Uc = 15 », « semi-int… » présents ; l'unité de Uv est « Ws/m³K » sur la page, « W/m³sK » dans le fichier | conforme (unité de Uv à signaler, écart d'écriture)
- albedo_mensuel | …/albedo-usual-coefficients.html | 0,2 | « The usual value is 0.2 (default in PVsyst) » présent | conforme
- bifacial_mismatch_arriere_pct | …/bifacial-systems/index.html | 10 % | « it is set to 10% by default and can be changed by the user » présent | conforme
- resolution_minutes | JRC PVGIS API non interactive | 60 | « Hourly radiation » et « First year of the output of hourly averages » présents | conforme
- tolerance_polystring_acceptable_pct / _bloquante_pct | help.valentin-software.com polystring-connection | 4 % / 10 % | « differ by more than 4% … tolerance range », « more than 10% … blocking range » présents | conforme (x2)
- seuil_bas_dc_ac | …/configuration-check/ | 1,0 | « As a rule, it should not be smaller than 100% » présent | conforme
- lid_par_techno | …/lid-loss.html | perc 1,5 / topcon 1 / hjt 1 / inconnue 1,5 | page : « typically ranges from 1% to 3% (or more) », « suggested default is 2% » ; taiyangnews : LID médian TOPCon 0,4 %, PERC 0,6 %, HJT 0,7 %, LeTID HJT 0,4 % — chiffres cités conformes. Les valeurs retenues (1,5 / 1) sont « SUPPOSÉES », dites telles dans le fichier | conforme (valeur supposée déclarée)
- indisponibilite_forfait_pct | osti.gov/biblio/2318550 | 2 % | « 1 128 systèmes », disponibilité médiane 0,99 et P90 0,95 présents ; le « 2 % à 7,3 jours (PVsyst 6.02), 3 % PVWatts v5 » est cité sans URL : non relisible depuis l'URL donnée | conforme pour ce qui est relisible ; reste non relu (voir écarts)
- ohmique_dc_conception_pct / ohmique_ac_conception_pct | f1atb.fr UTE C 15-712-1 (PDF) | 1,5 % / 1 % | PDF : « chute de tension maximale … partie courant continu … 3 % » (11.2) ; « 3 % … Il est recommandé de limiter cette chute de tension à 1 % » (11.3) présents ; « 2 % PVWatts, Solargis, 1,5 % PVsyst 6.02 » sans URL : non relisible | conforme pour l'UTE
- salissure_mensuelle_pct | elib.dlr.de/189135/ | 3 % | la page donne 1,95 % PV avec nettoyage mensuel (Maroc semi-aride) : conforme ; le PDF Abraim 2026 donne 5,8 % (site minier marocain) : conforme ; « Benguerir » n'est écrit ni sur la page ni dans le PDF lus (écart de détail) ; « 3,0 % PVsyst 6.02 (Sandia SAND2013-3880P) » et « 2 % PVWatts v5 » sans URL : non relisibles | 3 % = valeur supposée déclarée (D-ACAL-82), pas lue sur l'URL
Aucun écart non signalé sur les phrases entre « » (toutes retrouvées, 15 sur 15).
sans_source : 60 motifs relus un à un (fenetre_annees … lest_coin_kg_par_module) : tous disent pourquoi aucune valeur n'est proposée (réglage société, page non lue, hôte refusé) ; aucune valeur inventée. Les pages « refusées » citées : HelioScope (je confirme 403 de mon côté) ; Aurora, OpenSolar, HelioScope TMY non rouvertes (hors liste d'URL de valeurs) : non relues.
Capture : sans écran.
**Verdict : conforme**, avec trois écarts de détail à ne pas taire : unité de Uv (« W/m³sK » vs « Ws/m³K »), « Benguerir » non lisible sur la page citée, et des repères (PVsyst 6.02 / SAND2013-3880P / PVWatts) cités dans les références sans URL donc non relus.

## ACAL701 — plages usuelles (données), relecture des URL
Geste : `plages_usuelles.json` (1 bande, 24 `sans_bande`) ; pages rouvertes par script (mêmes pages PVsyst que ci-dessus + HelioScope).
Bande `lid` (1,0 ; 3,0 %, `perc` seulement) | …/lid-loss.html, date_lecture 2026-11-26 | citation « LID loss is related to wafer manufacturing quality and typically ranges from 1% to 3% (or more). » retrouvée mot pour mot sur la page | conforme.
sans_bande, une ligne par étape : horizon, ombrage_proche, acces_module, ombrage_diffus, inter_rangees, bifacial, iam, spectral, neige, niveau_irradiance, mismatch_ombrage, diodes, mppt, onduleur, ecretage, transformateur, auxiliaires : motif commun « aucune page … n'imprime une bande ; PVsyst ne publie aucune valeur chiffrée ; HelioScope refuse (403) » ; page index PVsyst relue : aucun pourcentage imprimé (conforme) ; HelioScope : 403 de mon côté aussi (conforme).
salissure : « less than 1% » et « less than 2% » présents sur la page soiling-loss (conforme). thermique : « about −0,2 to −0,4 %/°C » présent (conforme). qualite_module : règle « one-quarter » présente. mismatch_fabricant : plafond 2 % présent. ohmique_dc : « default initial value of 1.5% (at STC) » présent. ohmique_ac et indisponibilite : aucun pourcentage sur ces pages (0 trouvé) : conforme.
Noms d'étapes : les 25 étapes du fichier sont toutes dans `chaine_pertes.py::ORDRE_ETAPES` ; aucun doublon.
Écart relevé : `ORDRE_ETAPES` compte 26 étapes ; **`optimiseur` n'a ni bande ni entrée `sans_bande` motivée** (le test ne vérifie que `len(etapes) <= len(ORDRE_ETAPES)`). Donc « chaque étape sans bande est motivée » est faux pour `optimiseur`.
Capture : sans écran.
**Verdict : défaut mineur** (clause « chaque étape sans bande est motivée » : `optimiseur` sans motif). Le reste est conforme.

## ACAL1425 — onglet Terrain relit un champ enregistré depuis un contour tracé
Objets : la pile ne contient pas le champ « 183 m², 50 modules » de la mission ; équivalent trouvé en parcourant les 110 derniers `layout/` : calepinage 609 (« Preuve-R43 … (copie) », objet d'un AUTRE relecteur, lu SANS écrire), surface `sol-1` « Champ au sol 1 », `vertices` présents (contour tracé), 166 m², 715 Wc. (Création de mon propre dossier : refusée par le système de permissions, voir « Non jouable ».)
Gestes : connexion `anon_admin` ; `GET calepinage/calepinages/609/layout/` (copie `C:/dev/taqinor-pile-revue/tmp/preuves/R92b/layout_avant_609.json`, 9571 octets) ; ouverture `http://127.0.0.1:5251/calepinage/609?onglet=terrain` en 1440 × 900 ; défilement du panneau ; relecture `layout/` à la sortie.
Lu : « Champ enregistré — contour tracé, 166 m². Largeur et profondeur ne s’appliquent pas à un contour tracé. » ; champs « LARGEUR DU TERRAIN » et « PROFONDEUR DU TERRAIN » VIDES (aucune cote inventée) ; « Lire la pente du relief » actif (isEnabled = vrai) ; surface « Champ au sol 1 » listée ; « 40 modules posés (moteur) », « 40 tables », « 2,4 m pas inter-rangées (mesuré sur le plan) », « 28,60 kWc ».
`roof_layout` relu après ouverture : texte identique octet pour octet (comparaison de chaîne vraie) ; aucune requête d'écriture de calepinage émise (seulement des POST de télémétrie `tracker-usage`, `ce-navigateur`, `vitals`).
Captures : `captures-R92b/1425-terrain-609.png`, `1425-terrain-609-b-contour.png`, `1425-terrain-609-c-resultats.png`.
Contradictions visibles dans le même panneau (hors clauses de la mission, à signaler) : (1) « 2,4 m — pas inter-rangées (mesuré sur le plan) » ET, quelques lignes plus bas, « pas inter-rangées non mesurable (moins de deux rangées posées) » ; (2) « taux d'occupation non calculable (surface du terrain manquante) » alors que « contour tracé, 166 m² » est affiché juste au-dessus ; (3) l'onglet Terrain s'ouvre sous « Étape 1 sur 5 · Le toit » avec les puces Plat / 2 pans / 4 pans en dessous (le contexte « toit » reste affiché).
**Verdict : conforme** pour les clauses de la mission (phrase, champs sans contradiction, bouton relief actif, layout non réécrit) ; la clause « enregistrer » n'a pas été jouée (voir non jouable). Les contradictions (1) et (2) sont des DÉFAUTS à l'écran.

## ACAL1280 — pièces partagées de la coque : cibles, focus, tailles, deux thèmes
Objet : calepinage 609, lecture seule, 1440 × 900, `colorScheme` clair puis sombre (Playwright), onglets Toit / Panneaux / Électrique / Résultats / Terrain. Mesures brutes : `C:/dev/taqinor-pile-revue/tmp/preuves/R92b/t1280.json` (clair) et `t1280d.json` (sombre). Aucune écriture de calepinage (POST de télémétrie seulement).
Mesures (boîte du bouton, px, largeur × hauteur ; identiques en clair et en sombre) :
- bascule « Guidé / Expert » 62 × 32 et 67 × 32 ; bascule grande « Plan / 3D » 53 × 38 et 44 × 38 ; bouton d'appel en pied (or) 340 × 52 ; bouton marine « Générer le devis » 140 × 40, « Confirmer » 166 × 44 ; indicateurs (non cliquables) 49 de haut ; pastille 12 × 12.
- extension de zone cliquable `::before` : bascule −6/−6 px (32 + 12 = 44), grande −3/−3 (38 + 6 = 44), marine −2/−2 (40 + 4 = 44) : la zone atteint 44 px de haut UNIQUEMENT par un pseudo-élément invisible, calculée d'après le style, je n'ai pas cliqué à la limite pour le vérifier.
- tailles de texte relevées : 13 px (bascules), 14 px (indicateurs, marine), 15 px (bouton or). Les échelles 12 / 14 / 16 / 20 / 28 / 40 : 13 px et 15 px n'en font pas partie.
- focus au Tab (40 appuis, clair) : chaque arrêt porte un contour plein 2 px `rgb(35,66,181)` (Calepinages, Guidé, Expert, Montrer au client, Générer le devis, rail Toit à Avancé, boutons carte, champs, « Poser les panneaux »). Un arrêt sans contour : un conteneur « Calepinages / Preuve-R43… » (outline none 3 px) arrêt de Tab sur un élément qui n'est pas un bouton. En sombre : contours non remesurés (seul le clair l'a été).
- pastille : `tabIndex = -1`, absente de l'ordre de Tab : conforme. Indicateurs et cartes : `tabIndex = -1`.
- Entrée / Espace (sombre) : focus sur « Expert » + Espace → `Expert:true` ; focus sur « Guidé » + Entrée → `Guidé:true` : conforme.
- couleurs : toutes lues en `rgb(...)` calculées (thème clair 12,19,53 sur fond blanc ; sombre 243,245,251 sur 12,19,53) ; la lecture « aucune couleur littérale » dans la CSS n'a pas été faite (hors du rôle).
- tuile de choix `.cal-tuile` : 0 occurrence visible sur Toit, Panneaux, Électrique, Résultats, Terrain de 609 : NON-JOUEE pour cette pièce.
Captures : `captures-R92b/1280-clair-*.png`, `1280-sombre-defaut.png`, `-toit`, `-panneaux`, `-electrique`, `-resultats`, `-activation`.
**Verdict : DEFAUT (mineur)** : boîtes de 32 / 38 / 40 px de haut, sous 44 px (la zone atteint 44 px seulement grâce à un `::before` non vérifié au clic) ; tailles 13 et 15 px hors de l'échelle annoncée. Conformes : focus visible, pastille non focalisable, Entrée / Espace. Tuile : non jouée ; anneau de focus en sombre : non remesuré.

## ACAL1549 — Saisies électriques : proposition de températures avec NOCT de fiche
Objet : calepinage 1992 absent ; équivalent 609 (module « produit-1165 », 715 Wc), lecture seule.
Catalogue (lecture seule) : `GET stock/fiches-techniques/` = 109 fiches, AUCUNE n'a `noct_c` renseigné (fiche 274 du produit 1165, 256 du 1070, 271 du 1071 : `noct_c` vide). Écrire un NOCT n'est pas permis : la branche « Proposée — à confirmer : … °C / … °C (TMY + NOCT de la fiche) » + bouton « Utiliser ces températures » est **NON-JOUEE** (aucun module de la pile n'a de NOCT).
Branche sans NOCT, jouée : `/calepinage/609`, bascule « Expert », rail « Avancé », entrée « Saisies électriques », 1440 × 900. Écran (texte recopié, rubrique SITE) : « Température du site non établie : saisissez-la. » ; champs « Température minimale du site (°C) » et « maximale » vides ; bouton « Utiliser ces températures » : 0 occurrence (comptée). Comportement voulu : conforme.
Requête observée à l'ouverture : `POST calepinage/calepinages/609/evaluer-electrique/` (calcul, aucun enregistrement du calepinage ; `layout` non écrit par moi). Capture : `captures-R92b/1549-609.png`.
**Verdict : branche sans NOCT conforme ; branche avec NOCT NON-JOUEE (aucun NOCT au catalogue).** Remarque de forme : en mode Expert la colonne « Saisies électriques » s'ouvre étroite, le texte d'aide se coupe en lignes courtes (voir capture) : gêne de lecture mineure.

## Autres observations
- Bannière « BROUILLON D'UN AUTRE POSTE … Reprendre le brouillon du 08:29 / Effacer ce brouillon » affichée en tête de 609 à chaque ouverture : jamais cliquée.
- Connexion Playwright : 2 fois sur 6 la session est tombée sur l'écran de connexion (401 sur les premières requêtes) : rejouée, passée ; non attribué au produit (comptes partagés entre relecteurs).
- Console : seulement des « Failed to load resource … 403 » (ressource non identifiée, probablement HelioScope / tuiles externes), constants sur toutes les pages.

## Objets créés
- Lead 1944 « Preuve-R92b 15-12 » (Casablanca), créé par `POST crm/leads/`, sans calepinage. Je n'ai créé AUCUN calepinage : la copie de 609 (`dupliquer`) et le repère GPS du lead (`PATCH crm/leads/1944/`) ont été REFUSÉS par le système de permissions, je ne les ai pas contournés.
- Aucun enregistrement de calepinage, aucun devis, aucun catalogue ni réglage modifié.
