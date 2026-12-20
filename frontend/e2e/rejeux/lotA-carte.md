# Lot A (toit et gestes de dessin) — carte des rejeux, acceptation ACAL1449

42 tâches cochées à rejouer (ACAL1400 à ACAL1448, ligne 1910 du plan) : 1 écartée, 29 automatisées (certaines en partie : voir la colonne clause), 5 capture à juger, 7 non automatisables (dont 3 contrats seuls portés par une autre tâche). Les scripts n'ont PAS été exécutés (pas de pile à l'écriture) : seuls `node --check` et `eslint` ont été passés.

## Scripts, dans l'ordre de lancement conseillé

Le fichier `lotA-outils.mjs` (outils locaux : mesure en texte, thème, sonde de carte, tracé à la souris) n'est pas un rejeu. Tous les scripts sont en fenêtre `bureau` (1440 x 900). Compte : le plan ne nomme aucun compte `rev_*` : prendre le compte de revue de la société du dossier (droit `calepinage_gerer`), sauf mention contraire.

| # | Script | Compte | Dossiers | Durée estimée | Écritures |
|---|---|---|---|---|---|
| 1 | `lotA-reprise-1943-bureau.mjs` | revue de la société du 1943 | `CALEPINAGE_REPRISE` (défaut 1943) | 1 min | aucune |
| 2 | `lotA-toit-1931-bureau.mjs` | revue de la société du 1931 | `CALEPINAGE_TOIT` (défaut 1931 ; le plan le décrit tantôt « 36 m² », « un pan », « deux pans » : la preuve ACAL1442 dit ce qu'elle lit) | 4 min | aucune (thème local remis en clair) |
| 3 | `lotA-schema-gabarits-bureau.mjs` | revue de la société du dossier | clé `sans_onduleur` (variable `CALEPINAGE_SCHEMA` : fiche technique INCOMPLÈTE), `CALEPINAGE_GABARIT` (pan tracé enregistré, société avec gabarit de souche 0,9 x 0,6 et bande nord 1,2 m ; réglage non fabricable) : sans défaut | 2 min | aucune |
| 4 | `lotA-villa-nador-bureau.mjs` | revue de la société du dossier | clé `villa_nador` (variable `CALEPINAGE_NADOR`) : calepinage enregistré avec module Jinko 710 W et 6 panneaux : sans défaut | 1,5 min | aucune (Effacer et tracé locaux) |
| 5 | `lotA-production-approbation-bureau.mjs` | relecteur DIFFÉRENT de l'auteur du 1934, avec droit d'approuver | `CALEPINAGE_PROD` (défaut 1953), `CALEPINAGE_APPROB` (défaut 1934) | 1,5 min | un « Refuser » sans motif (réponse 400, rien d'enregistré) |
| 6 | `lotA-devis-champ-sol-bureau.mjs` | revue de la société du dossier | clés `champ_sol_devise` (`CALEPINAGE_FERME_SOL`), `champ_sol_petit` (`CALEPINAGE_SOL_PETIT`), `champ_sol_non_composable` (`CALEPINAGE_NON_COMPOSABLE`), `conception_rapide` (`CALEPINAGE_RAPIDE`) ; `AVEC_DEVIS=1` pour les deux gestes qui créent un brouillon de devis | 2 min (4 avec `AVEC_DEVIS=1`) | brouillons de devis seulement sur `AVEC_DEVIS=1`, déclarés |
| 7 | `lotA-trace-neuf-bureau.mjs` | revue de la société du lead | clé `lead_neuf` (champ `lead` de la fiche ; variable `LEAD_SANS_CALEPINAGE`) ; `TOIT_FINAL=libre` (défaut) puis relancer avec `TOIT_FINAL=dimensions` | 5 min par lancement (deux lancements) | crée UN calepinage par lancement (brouillon déclaré) et l'enregistre |

Le script 7 en dernier : c'est le seul qui crée des données. Total d'un passage : environ 17 min (22 avec le second lancement du 7 et `AVEC_DEVIS=1`).

## Gestes manuels de l'orchestrateur entre deux lancements

- Réglage société `zones_types` (gabarit de souche 0,9 x 0,6 m ET bande nord 1,2 m) : à poser avant le script 3 (ACAL1432, ACAL1433). Les scripts n'écrivent jamais un réglage : le socle refuse d'ailleurs toute écriture sous `/parametres/` et `/calepinage/reglages`. L'état lu est écrit dans `texte_lu`.
- Changer de compte avant le script 5 : relecteur différent de l'auteur du 1934 (ACAL1424).
- Fournir un lead sans calepinage (script 7) ; relancer le script 7 avec `TOIT_FINAL=dimensions`.
- ACAL1419 : le dossier `conception_rapide` vient de la fabrique (ou de `CALEPINAGE_RAPIDE`) ; il ne doit JAMAIS avoir été enregistré à la main (un enregistrement par une personne repasse l'état à `complet`, le bandeau disparaît).
- ACAL1446 et ACAL1421 : retirés des scripts, voir leurs lignes (test unitaire).

## Tâches

| tâche | script | clause rejouée | dossier (défaut ou forme) | statut |
|---|---|---|---|---|
| ACAL1400 | aucun | contrat `pitchSource.mode='plat'` : plan « n/a — contrat seul », preuve à l'écran portée par ACAL1429 | n/a | non automatisable : contrat seul, voir ACAL1429 |
| ACAL1401 | aucun | drapeau `moduleChoisi` : contrat seul, preuve portée par ACAL1415 | n/a | non automatisable : contrat seul, voir ACAL1415 |
| ACAL1402 | aucun | contrat `surfaces_chiffrables[].chiffree` : preuve portée par ACAL1413 | n/a | non automatisable : contrat seul, voir ACAL1413 |
| ACAL1403 | aucun (lecture de #rp9-layout-undo/redo non faite) | glisser le coin bas droit de 78 px, Annuler à la souris, état avant/après de `rp9-layout-undo/redo` | 1931, Guidé | non automatisable : poignée d'angle sur la carte sans repère dans le DOM |
| ACAL1405 | 2 | date de photo 2026-06-21, source « page du fournisseur », « Hauteur saisie : 6,0 m (mesurée au télémètre) » relues en Expert | clé `photo_datee` (photo du 2026-06-21, source « page du fournisseur », hauteur 6 m mesurée) ; NON_PROUVE si absente | automatisée |
| ACAL1409 | 2 | lecture de `#rp9-objets-site` : une ligne « nom · dimensions · hauteur » (pose, Enregistrer, recharger NON rejoués : relire un dossier déjà enregistré) | clé `obstacles_relus` (défaut 1931) ; lecture par `textContent` de `#rp9-objets-site [data-objet]` (le `<details>` est fermé) | automatisée |
| ACAL1410 | 7 | Guidé : champ d'adresse 44 px + « Localiser », « Agadir » recentre la carte ; disparaît contour fermé (Expert inchangé non rejoué) | clé `lead_neuf` ; création par le champ « Lead » de `/calepinage/nouveau` (`?lead=` n'existe pas) | automatisée |
| ACAL1411 | 1 | `?onglet=reprise-visite` : bandeau « Comparaison à faire à la main », visite n° 48, 30° contre 22° | 1943 | automatisée |
| ACAL1412 | aucun | lead sans devis : tracer, enregistrer en champ au sol, Documents : 2 surfaces, phrase 56, Générer chiffre 56 | lead sans devis (Ferme Taroudant) | non automatisable : tracé + enregistrement + devis enchaînés, sans repère assez sûr |
| ACAL1413 | 6 | `GET` détail après DEV-202611-0004 : `surfaces_chiffrables[].chiffree` relevé | clé `champ_sol_devise` (`CALEPINAGE_FERME_SOL`) | automatisée |
| ACAL1414 | 6 | Documents rouvert en Guidé : une case cochée, « = 50 modules » (lecture du devis déjà généré) | clé `champ_sol_devise` (`CALEPINAGE_FERME_SOL`) | automatisée |
| ACAL1415 | 7 | module « à confirmer » puis choix, Enregistrer, recharger : « Module posé » (repère incertain : #rp9-pan-module-select) | lead sans calepinage | automatisée |
| ACAL1416 | 4 | Effacer puis tracé 300 x 220 px : module « Panneau Jinko 710W » inchangé, même kWc | `CALEPINAGE_NADOR` | automatisée |
| ACAL1418 | 5 | trois chiffres de production (Recommandation, Total, Année 1) = 4 636 kWh/an (repère incertain : carte Recommandation) | 1953 | automatisée |
| ACAL1419 | 6 | `etat_conception` rapide + bandeau « Conception rapide — à vérifier sur place » (la création reste manuelle) | clé `conception_rapide` (`CALEPINAGE_RAPIDE`) ; le FAIL du dernier passage vient d'un dossier dont l'état n'était pas `rapide` (cause NON confirmée sans pile) | automatisée |
| ACAL1420 | 7 | toit fermé à la main, Expert : surface de la ligne = surface de l'en-tête (repère incertain) | lead sans calepinage | automatisée |
| ACAL1421 | 2 | Expert : ligne `#rp9-image-source` « Image : fournisseur, résolution » (jeton Mapbox réel : orchestrateur) | n/a | test : apps/web/src/scripts/roofPro11/mapDraw.test.ts::ACAL1421 — ligne « Image : … » et pays de recherche (« `imagery` fourni : la ligne d’origine est créée, le pays filtre l’adresse » ; « ACAL1754 — le fournisseur CHOISI par la société nomme la ligne « Image : » » ; « sans `imagery` (avant ACAL1421 côté ERP) : aucune ligne, repli MA dit ») ; frontend/src/features/calepinage/atelier/useAtelierBoot.test.js::ACAL1421 — imagery passé à initRoofToolPro8 ; frontend/src/features/calepinage/atelier/coque/etapes/EtapeToit.test.jsx::ACAL1421 — la ligne d'origine de l'image est masquée au repos en Guidé, visible en Expert. Preuve retirée du script (la ligne n'existe qu'avec un réglage d'imagerie de société, non fabricable) |
| ACAL1422 | 7 | tracé 450 px : toit >= 40 % de la largeur de la carte, reste dans Plan ; toit par dimensions : « Toit créé : 12,4 × 8,6 m. » | lead sans calepinage | automatisée |
| ACAL1423 | 7 | Effacer : compte des `.maplibregl-marker` avant/après (la confirmation d'Effacer est un repère incertain) | lead sans calepinage | automatisée |
| ACAL1424 | 5 | « Refuser » sans motif : le message du serveur « Un refus d'approbation exige un motif : dites ce qui est à reprendre. » sous « Motif », une seule fois, pas de bandeau « à corriger » | 1934 ; lit « Un refus d'approbation exige un motif : dites ce qui est à reprendre. » sous `calx349-erreur-motif` | automatisée |
| ACAL1425 | 6 | onglet Terrain : surface reconnue après champ au sol enregistré (lecture, l'enregistrement n'est pas rejoué) | clé `champ_sol_petit` (`CALEPINAGE_SOL_PETIT`, repli `champ_sol_devise`) | automatisée |
| ACAL1427 | 3 | onglet Schéma, panneau Avancé : police >= 12 px, légende ; clair et sombre à côté de `Schema.dc.html` | clé `sans_onduleur` (`CALEPINAGE_SCHEMA`) | capture à juger (script corrigé : `?mode=expert&onglet=schema`, clé `sans_onduleur`) |
| ACAL1428 | 7 | toit par dimensions : Confirmer retire « À confirmer » ; enregistré/rechargé avec `TOIT_FINAL=dimensions` | lead sans calepinage | automatisée |
| ACAL1429 | 7 | tracé libre : « Toit plat — À confirmer », Confirmer, Enregistrer, recharger ; capture à côté de `Main.dc.html` | lead sans calepinage | capture à juger |
| ACAL1430 | 7 | verrouiller le premier pan (cadenas) ; la suppression est refusée par le socle (« Supprimer ») : geste du relecteur | lead sans calepinage, >= 2 pans | non automatisable : tentative de suppression interdite au socle, et « 2 pans » non piloté ; la preuve du cadenas reste NON_PROUVE si le pan n'est pas verrouillable. test : apps/web/src/scripts/roofPro11/zones.test.ts::ACAL1430 — après découpe en 2 pans : même nom partout ; zones.test.ts::pan verrouillé ⇒ motif nommant le pan (par son rang, ACAL1430) ; sinon null |
| ACAL1431 | 7 | « Pan existant », 2019 : « Existant 2019 » dans la liste et le tableau | lead sans calepinage | automatisée |
| ACAL1432 | 3 | « Poser une zone depuis ce gabarit » : bande 1,2 m côté nord (sommets relevés sur capture) | `CALEPINAGE_GABARIT` (réglage `zones_types` : non fabricable) | capture à juger (NON_PROUVE sans le réglage `zones_types`, non fabricable) ; test : apps/web/src/scripts/roofPro11/obstaclesUi.test.ts::ACAL1432 — gabarit bande nord 1,2 m : sommets au nord du pan, largeur 1,2 m |
| ACAL1433 | 3 | Expert : « Gabarit de votre société » ne parle que de la souche | `CALEPINAGE_GABARIT` (réglage `zones_types` : non fabricable) | automatisée (NON_PROUVE, plus FAIL, sans le réglage `zones_types`, non fabricable) ; test : apps/web/src/scripts/roofPro11/obstaclesUi.test.ts::ACAL1433 — gabarit de zone absent des refus d’obstacle ; motifs sans `longueur_m` |
| ACAL1434 | aucun | Réglages › Gabarits d'obstacle : enregistrer sans source, un seul message | n/a | non automatisable : écriture de réglage société refusée par le socle |
| ACAL1435 | 2 | « ? » ouvre `cal-raccourcis-aide`, « Ctrl + D », Échap ferme (Guidé puis Expert) | 1931 | automatisée |
| ACAL1436 | 2 | « Heure solaire de l'image » : « 10,5 » + Tab = « 10 h 30 », « abc » refusé | 1931 | automatisée |
| ACAL1437 | 6 | Expert : « Générer le devis » de la barre, requête vue (brouillon déclaré) | clé `champ_sol_petit` (repli `champ_sol_devise`), `AVEC_DEVIS=1` ; la demande est attendue sur la route `generer-devis` | automatisée |
| ACAL1438 | 2 | Guidé : glTF et Vidéo 10 s absents, Expert les montre sans rechargement, Guidé les retire | 1931 | automatisée |
| ACAL1440 | 6 | devis d'un champ au sol non composable : 409 et message français | clé `champ_sol_non_composable` (`CALEPINAGE_NON_COMPOSABLE`), `AVEC_DEVIS=1` | automatisée (NON_PROUVE tant que le dossier `champ_sol_non_composable` manque ou que `AVEC_DEVIS` n'est pas à 1) ; test : backend/django_core/apps/calepinage/tests/test_acal_generer_devis_portes.py::ModuleSubstitueSurfaceSansBaseTest |
| ACAL1441 | aucun | carte « Obstacle sélectionné » | 1931 | écartée (rejouée deux fois : `docs/audits/acceptation/ACAL/2026-12-18-7e84c1b46.md`, étape L37.ECRAN : « rejeu d'écran sur la pile de revue locale […], deux passages identiques, scénarios S6-1, T5, T3, T4, P3, P5b, P5c » ; T5 = ACAL1441 PASS aux deux passages dans `docs/audits/l5-calepinage/lot37/rejeu/resultats-B-1.json` et `-B-2.json`. Réserve : ce rejeu n'a mesuré qu'un thème, le plan dit aussi clair et sombre) |
| ACAL1442 | 2 | deux pans, Expert : boutons >= 44 px sans chevauchement ; étiquettes et clair/sombre sur capture | clé `toit_4_pans` (défaut 1931) ; FAIL conservé : boutons < 44 px nommés dans `texte_lu` (défaut produit candidat) | automatisée |
| ACAL1443 | 2 | champs de date de photo : bordure, fond, 44 px ; « Choisir un fichier » (onglet Plan importé) | 1931 | automatisée |
| ACAL1444 | 2 | Course du soleil : diagramme >= 200 px, police >= 12 px, axe 0/30/60/90 | 1931 | automatisée |
| ACAL1445 | 1, 2 | étape Toit 1440 x 900 clair et sombre à côté de `Main.dc.html` et `ToitSombre.dc.html` | 1931 puis 1943 | capture à juger |
| ACAL1446 | 2 | Détection du toit : zone de la case >= 44 x 44 (détection simulée par le relecteur) | n/a | test : frontend/src/features/calepinage/atelier/PanneauDetectionToit.test.jsx::chaque case proposée a une cible de 44 × 44 px qui la coche. Preuve retirée du script (la détection du toit exige une clé IA absente de la pile) |
| ACAL1447 | 2 | « hauteur du bâtiment : 6 m (mesurée au télémètre) », jamais « supposée » | clé `photo_datee` ; NON_PROUVE si absente | automatisée |
| ACAL1448 | 7 | `TOIT_FINAL=dimensions` : après Enregistrer/recharger, étape Panneaux ouverte sans rien choisir ; nombre posé et Recommandation relus (« 2 pans » non piloté) | lead sans calepinage (le plan cite le lead 800 MAD « F2-TOIT Villa Agadir ») | capture à juger |

## Repères incertains (à corriger sur la pile si un script s'arrête)

- Carte Recommandation (ACAL1416, 1418) : pas de `data-testid` relevé, lecture par texte.
- Confirmation d'Effacer (ACAL1423, 1416) : si c'est un `window.confirm`, le socle le refuse et le toit reste ; si c'est une boîte de dialogue, le script clique « Effacer/Confirmer/Oui/Continuer ».
- Largeur du toit (ACAL1422) lue dans `map.getSource('rp9-pans')._data` : interne à MapLibre.
- `#rp9-shade-hour` (ACAL1436), `#rp9-pan-module-select` (ACAL1415), sélecteur `?` du dialogue (ACAL1435) : identifiants lus dans le code, pas vérifiés à l'écran.
- Création du calepinage (script 7) : le paramètre `?lead=<id>` N'EXISTE PAS (`CalepinageNouveau.jsx` ne lit aucun paramètre d'adresse ; l'ancienne mention « lu dans le code » était fausse). Le script passe par l'onglet « Lead », la liste `#cal-nouveau-lead`, le champ de recherche, l'option du lead, puis « Créer le calepinage » (`POST /calepinage/calepinages/depuis-modele/`). Le nom du lead est lu dans la fiche de la fabrique ou par `GET /api/django/crm/leads/<id>/` (chemin non vérifié) ; le libellé exact de l'option est non vérifié.
- Route de l'enregistrement (`cal-enregistrer-calepinage`) : non identifiée dans `api/calepinage/*.js` ; les scripts attendent toute écriture non GET vers `/calepinage/calepinages/<id>/`.
- Bandeau de la conception rapide (ACAL1419) : son texte peut finir par ` (motif)` ; l'expression du script n'est pas ancrée en fin de phrase.

## Dossiers à fabriquer

Forme attendue dans `dossiers-fabriques.json` : `clé -> { "calepinage": <id>, "lead": <id ou { "id", "nom" }> }` (le script lit `calepinage`, et `lead` pour `lead_neuf`). Le fichier `fabrique-dossiers.mjs` n'existe pas dans ce lot : les formes ci-dessous sont celles que les scripts lisent. Une clé absente donne NON_PROUVE « dossier « clé » absent : lancer fabrique-dossiers.mjs », jamais un arrêt.

| clé | variable | forme | script |
|---|---|---|---|
| `lead_neuf` | `LEAD_SANS_CALEPINAGE` (id du lead) | lead SANS calepinage ; `lead` = id (ou `{ id, nom }`) | 7 |
| `obstacles_relus` | `CALEPINAGE_OBSTACLES` (défaut 1931) | calepinage enregistré avec au moins un obstacle de site posé | 2 |
| `photo_datee` | `CALEPINAGE_PHOTO` (sans défaut) | photo datée 2026-06-21, source « page du fournisseur », hauteur du bâtiment 6 m mesurée au télémètre | 2 |
| `toit_4_pans` | `CALEPINAGE_DEUX_PANS` (défaut 1931) | calepinage à au moins deux pans (ACAL1442) | 2 |
| `champ_sol_devise` (NOUVELLE) | `CALEPINAGE_FERME_SOL` | champ au sol de 50 modules dont le devis est DÉJÀ généré (une case cochée dans Documents) | 6 |
| `champ_sol_petit` | `CALEPINAGE_SOL_PETIT` | champ au sol avec contour enregistré (Terrain) ; repli sur `champ_sol_devise` | 6 |
| `champ_sol_non_composable` (NOUVELLE) | `CALEPINAGE_NON_COMPOSABLE` | champ au sol dont le module dessiné diffère de celui que la composition chiffre (409 `module_substitue`) ; à fabriquer seulement si le catalogue de la société le permet, sinon non fabricable | 6 |
| `conception_rapide` (NOUVELLE) | `CALEPINAGE_RAPIDE` | calepinage créé par « Devis automatique » puis « Concevoir en 3D », jamais enregistré par une personne (`etat_conception = rapide`) | 6 |
| `sans_onduleur` | `CALEPINAGE_SCHEMA` | fiche technique incomplète (onduleur à désigner : le serveur sert des champs `manquantes`) | 3 |
| `villa_nador` (NOUVELLE) | `CALEPINAGE_NADOR` | calepinage enregistré, module Jinko 710 W, 6 panneaux posés sur un toit tracé | 4 |
| `CALEPINAGE_GABARIT` (sans clé) | `CALEPINAGE_GABARIT` | non fabricable : exige le réglage de société `zones_types` (souche 0,9 x 0,6 et bande nord 1,2 m) | 3 |
| réglage d'imagerie de société | n/a | non fabricable : une ligne « Image : » n'existe qu'avec un réglage d'imagerie (ACAL1421, retiré) | n/a |

## Non vérifié

- Aucun script n'a été exécuté : pas de pile. Seuls `node --check` et `eslint` ont été passés.
- Le chemin `GET /api/django/crm/leads/<id>/` (nom du lead), le libellé exact de l'option du champ « Lead », la route de `cal-enregistrer-calepinage` et la route de génération du devis (`generer-devis|devis/generer`) ne sont pas vérifiés sur la pile.
- Le DOM réel des dossiers (`#rp9-objets-site [data-objet]`, `#rp9-shade-height-note`, `cal-conception-rapide`, `acal1028-croquis` en `mode=expert`) est lu dans le code, pas à l'écran.
- La cause du FAIL d'ACAL1419 est supposée (dossier non `rapide`) ; celle du NON_PROUVE d'ACAL1427 aussi (adresse sans `mode=expert`, ou fiche complète).
- Les verdicts ACAL1442 (FAIL) et ACAL1445 (capture à juger) restent à confirmer sur la pile : un FAIL est un défaut produit candidat, laissé tel quel.
- Les lignes `sonde18-bureau` (ACAL1410, 1424, 1437) ne sont pas dans ce lot.
