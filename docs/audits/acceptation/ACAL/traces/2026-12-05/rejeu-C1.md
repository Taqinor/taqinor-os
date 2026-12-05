# Rejeu C1 — corrections du lot 18 du calepinage (pile de revue, front 5251, main 555d628df) — 2026-12-05

Compte anon_admin, Playwright 1440x900 (390x844 pour le point 4). Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/C1/`.
Aucun devis envoyé, aucun catalogue ni réglage société modifié, aucun enregistrement de calepinage (les gestes « vrai changement » restent en brouillon local).

| # | Point | Verdict |
|---|---|---|
| 1 | Pose écrasée | PROUVÉE |
| 2 | Faux brouillon | PROUVÉE |
| 3 | Cartes « Production visée » | PROUVÉE |
| 4 | Téléphone 390 | PROUVÉE |
| 5 | Pan verrouillé | PROUVÉE (curseurs de pente/azimut) — voir observation sur le curseur d'inclinaison des panneaux |
| 6 | Unité après « valeur non publiée » | PROUVÉE sur les phrases atteintes ; unités kVA/mm²/°C/heures/jours NON atteintes |

## 1. Pose écrasée — PROUVÉE
Dossiers : calepinages 429 (30 posés enregistrés, recommandé affiché 6) et 430 (30 posés enregistrés, recommandé 4). Aucun geste sur le nombre.
- 429 Guidé : Panneaux ouvert, lu à 1 s, 5 s, 9 s : « 30 panneaux · 21,45 kWc », « Recommandé 6 panneaux » affiché à côté, pas de « Modifications non enregistrées ». Après rechargement : 30 (captures `p1_429_Guidé_panneaux_9s.png`, `p1_429_Guidé_reload.png`).
- 429 Expert : après rechargement « 30 panneaux · 21,45 kWc · Enregistré à 12:16 » (`p1_429_Expert_reload.png`). Relu avec attente longue (script `a1b.mjs`, 43 s sur l'étape Panneaux) : 30 à chaque lecture, recommandé 6 à côté, rechargement : 30, aucun bandeau (`ACAL_1_429_c1_fin.png`, `ACAL_1_429_c1_reload.png`).
- 430 Guidé : 30 au bout de 9 s, après rechargement 30 « Enregistré à 12:20 » (`p1_430_Guidé_reload.png`). 430 Expert : idem, recommandé « 4 panneaux » dans la carte « Couvre le besoin », posé resté 30 (`p1_430_Expert_reload.png`).
- Non discriminants (posé = recommandé) : 427 (4/4), 428 (6/6) : joués, sans valeur de preuve.
- Non reproduit : l'essai de l'ancien relecteur (`ACAL_1_429.out`) voyait « 6 panneaux · Modifications non enregistrées » à 24 s sur 429 ; sur cinq lectures miennes (dont 43 s d'attente) le posé reste 30. À garder en tête (il dit peut-être un état antérieur à l'accès au code du lot 18), non vu ici.

## 2. Faux brouillon — PROUVÉE
Calepinage 430, Guidé, aucun geste, navigation Toit > Panneaux > Électrique > Résultats > Documents > Panneaux > Toit (3,5 s par étape) puis 8 s d'attente puis rechargement (script `p2.mjs`, captures `p2_430_*.png`) :
- à chaque lecture : `modif` faux (pas de « Modifications non enregistrées »), 0 bouton « Enregistrer le calepinage », pas de bandeau « Reprendre le brouillon », en-tête « Enregistré à 12:20 », « 30 panneaux · 21,45 kWc ».
- Vrai changement : clic « Retirer un panneau » : en-tête « 29 panneaux · 20,74 kWc », « Modifications non enregistrées » + bouton « Enregistrer le calepinage » présents (`p2_430_apres_retrait.png`).
- Aussi vérifié sur 429 (RELOAD bandeau : false) et sur les rechargements du point 1.
Note : après ce vrai changement, un rechargement immédiat (9 s) n'a pas encore montré de bandeau ; un brouillon « d'un autre poste » du serveur est apparu plus tard sur 430 (visible sur `p4_atelier_430.png`, brouillon de 15:36 créé par mon propre geste) : normal, ce n'est pas le point jugé.

## 3. Cartes « Production visée » — PROUVÉE
- Clic « Couvre le besoin » (430, Expert > Panneaux, `p3.mjs`) : texte de la carte « Estimation (module de référence 720 Wc) : 4 panneaux · 2,86 kWc · 4 392 kWh/an — 4 panneaux suffisent (estimation : 101 % du besoin) » ; après le clic, en-tête passe de « 30 panneaux » à « 4 panneaux · 2,86 kWc » (`p3_430_avant.png`, `p3_430_apres.png`) : le clic pose SON nombre.
- « (estimation) » : 430 sans production servie ni simulée, cible saisie 3 000 puis 9 000 kWh/an : « 4 panneaux donnent 3 879 kWh/an (estimation). » et « 9 panneaux donnent 9 883 kWh/an (estimation). ». 425 avec production servie (6 689 kWh/an), cible 9 000 : « 5 panneaux donnent 11 148 kWh/an. » SANS « (estimation) » (`p3c_430_9000.png`, `p3c_425_9000.png`).
- Limite : sur 425 le clic sur « Couvre le besoin » n'a pas pu être joué (la carte n'existe pas pour ce lead, une seule carte « Densité maximale » est affichée) ; le clic est donc prouvé sur 430 seulement.

## 4. Téléphone 390x844 — PROUVÉE
Mesures DOM (`p4.mjs`) : liste `/calepinage` : scrollWidth 390 = clientWidth 390, aucun élément débordant (`p4_liste.png` : en-tête « Calepinages 438 projets », recherche et deux icônes, tout dans l'écran). Atelier 430 : 390 = 390, seul débordement mesuré : le bandeau « Imagerie satellite indisponible » (bord droit à 474 px), le bandeau est un message flottant coupé à droite, visible sur `p4_atelier_430.png` (barre de l'atelier, elle, ne déborde pas). Atelier pompage 250 : 390 = 390, aucun débordement ; le panneau « Lead de pompage : l'atelier pose les panneaux… Pose : 13 panneaux · 9,30 kWc / Créer le devis agricole / Préparer les documents » est lisible (`p4_atelier_250.png`).

## 5. Pan verrouillé — PROUVÉE
Calepinage 430, Expert > Toit, « Toit en pente / tuiles », bouton « Verrouiller Zone 1 » (devient « Verrouillé », aria-pressed true), puis clic sur le curseur « PENTE FINE » (rp9-pitch-range) et sur celui de la face (rp9-facing-range) : message « Zone 1 verrouillée — déverrouillez-la d'abord. » affiché sous la carte, curseurs remis à 22 et 180, 30 panneaux inchangés (`p5f_rp9-pitch-range.png`, script `p5e.mjs`).

## 6. Phrases d'explication — PROUVÉE sur les phrases atteintes
Scan de toutes les bulles « ? » (132 ouvertures sur 430, 143 sur 425, étapes Toit, Panneaux, chaque onglet d'Électrique, Résultats, Documents ; script `p6.mjs`). Six phrases « valeur non publiée » lues sur 430 (Cheminement & câbles, Raccordement réseau), toutes suivies d'un point ou d'une virgule, aucune unité orpheline (« valeur non publiée. Un câble de plus grosse… », « …point de livraison : valeur non publiée, à comparer à la limite… », « …valeur non publiée. Comparez-la à la puissance… »). Sur 425 aucune phrase « non publiée ». NON atteint à l'écran : les unités kVA, mm², °C, heures, jours (aucune bulle de la pile ne portait cette valeur absente). Les unités V/A/kW/% ne sont pas citées dans la liste du lot : non jugées.

## Autres observations (sans verdict)
- Curseur « INCLINAISON FINE » des panneaux (toit plat, rp9-tilt-range) : sur une zone verrouillée il bouge (5 puis 29) sans message de refus ni blocage (`p5_*`, `p5e.mjs` première version). Si le verrou doit couvrir ce curseur, c'est un défaut ; à décider.
- Sur téléphone, le bandeau « Brouillon d'un autre poste » occupe près de la moitié de l'écran sur 430 et 250 (`p4_atelier_430.png`).
- Erreurs console 403 « Failed to load resource » à chaque ouverture (imagerie), constatées sur tous les parcours.
- Plusieurs ouvertures en parallèle ralentissent fortement la pile (certaines lectures à 1 s/5 s vides avant chargement).

## Objets créés
Aucun lead ni calepinage créé. Un brouillon serveur est resté sur le calepinage 430 (mon geste « Retirer un panneau »). Aucune écriture catalogue ni réglage société.
