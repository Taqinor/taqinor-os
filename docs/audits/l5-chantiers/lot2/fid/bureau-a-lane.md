# Lot 2 — lane fid-bureau-a (Tous les chantiers, Aujourd'hui, Matériel)

Branche `lane/l5ch2-fid-bureau-a`, base `origin/dev-l5-chantiers-lot2` (a1a1555a12).
Source des écarts : `docs/audits/l5-chantiers/lot1/verdicts/<Écran>-T2.md`.
Aucune capture dans cette lane (pas de navigateur) : les captures sont faites par l'orchestrateur.

## ACHT1400 — « Tous les chantiers » (maquette `Chantiers`) — commits ae0d5cb9c7, 53a24464a3

| Écart nommé | Ce qui a changé | Reste ouvert, et pourquoi |
|---|---|---|
| Compteurs de colonne qui ignorent le filtre ou la recherche | `KanbanView.jsx::comptesAffiches`, `VueParEtape` (prop `restreint`, titre « N affichés sur M en cours ») ; `InstallationsPage.jsx` passe `restreint` | Avec un filtre actif, le « DH à encaisser » par colonne est retiré : le serveur ne le sert que sans filtre (rien d'inventé) |
| Sélecteur de vue (maquette : Par étape / Liste / Carte) | `KanbanView.jsx::VUES`, `IconeEtape` | La vue Carte est omise : le contrat ne sert aucune coordonnée (clé manquante : latitude et longitude du chantier) |
| Point vert « tout va bien » absent | `63-tous-les-chantiers.css` : `--ok` renommé `--tout_va_bien` (la clé que sert `carte_chantier.py`) | — |
| Mention « Tout est à jour · HH:MM » dans l'en-tête | `InstallationsPage.jsx` (`chargeA`, `heureFr`), `63-*.css::.cte-ajour` | — |
| Placeholder de recherche promettant les numéros de série | `InstallationsPage.jsx` : « Client, ville ou référence » | La recherche par numéro de série n'est pas servie (clé manquante) |
| Titre d'onglet | `InstallationsPage.jsx` : `useDocumentTitle('Chantiers — Tous les chantiers')` | — |
| Champ de recherche de l'en-tête | `63-*.css::.ch-entete__champ input { align-self: stretch }` | Cette règle touche l'en-tête partagé des autres écrans chantiers-v2 : à vérifier sur les captures |
| N4 « client à confirmer » | Contesté : artefact de l'outil de capture (capturer.mjs étale le libellé de l'exemple du contrat) ; `carte_chantier.py` ne l'écrit jamais | — |
| « Nouveau chantier » | Non construit | Sous garde (GATED, ACHT1905) |
| Ctrl K, badge Matériel du rail | Non touchés | Ctrl K reste la palette globale ; le badge appartient à la coque, hors de cette lane |

## ACHT1402 — « Aujourd'hui » (maquette `Main`) — commit 18683bd322

| Écart nommé | Ce qui a changé | Reste ouvert, et pourquoi |
|---|---|---|
| N4 : largeurs des blocs, étapes de la frise coupées | `64-aujourdhui.css::.ch-auj__encours`, `.ch-auj__chiffre`, `.ch-auj__etape` (nowrap, min-content) | — |
| T1-7 : lien d'action souligné, couleur | `64-*.css::.ch-auj__lien-action` (plus de soulignement) | Le bleu de la maquette (#1f4fd8) n'a pas de jeton : clé manquante `--ch-lien`. La couleur reste `--ch-texte-1` |
| T1-8 : titre d'onglet | `AujourdhuiChantiers.jsx` : `useDocumentTitle("Chantiers — Aujourd'hui")` | — |
| N1 : recherche, Ctrl K, « à jour » | Déjà fait avant cette lane | — |
| N2 : marge du titre du dialogue ; N5 : titre « Replanifier » | Non touchés | `GestePlanifier` vit dans `pages/installations/PlanificationPage.jsx` (Planning, hors du périmètre) |
| N3 : « Fixer la réception » et « Donner des nouvelles » mènent seulement à la fiche | Non touchés | Un vrai geste demande `fiche/` ou Réception (hors du périmètre) |
| « Nouveau chantier » | Non construit | Sous garde (GATED, ACHT1905) |

## ACHT1403 — « Matériel » (maquette `Materiel`) — commit 9760da50e3

| Écart nommé | Ce qui a changé | Reste ouvert, et pourquoi |
|---|---|---|
| N2 : lignes élidées par « … » | `65-materiel.css` : `.mat-ligne__texte a`, `> div span` et `p` passent à la ligne (plus de nowrap ni d'ellipsis) | — |
| N3 : la phrase « Liste limitée à … » au-dessus des comptes (et 31 px de défilement en plus) | `MaterielChantiers.jsx::MaterielChantiers` : la phrase est déplacée dans la section « Par chantier » | — |
| N6 : sous-titre de la liste non filtré par la recherche | `MaterielChantiers.jsx::MaterielChantiers` : « N à venir, M sur le chantier, selon la recherche » | — |
| Titre d'onglet | `useDocumentTitle('Chantiers — Matériel')` | — |
| N4 : « Voir la demande », « Donner des nouvelles », « Liste de chargement » | Non touchés | Aucune liste de chargement par chantier n'est servie (clé manquante) ; un vrai geste demande `fiche/` |
| N5 : dialogue « Planifier » | Non touché | Planning, hors du périmètre |
| N1 : 403 pour le technicien | Déjà corrigé (34de63ad82) | — |
| Ctrl K | Non touché | Matériel a sa propre recherche |

## Clés manquantes (à servir ou à créer avant de pouvoir afficher)

- Jeton `--ch-lien` (bleu des liens de la maquette, #1f4fd8).
- Latitude et longitude du chantier (vue Carte).
- Recherche par numéro de série.
- Liste de chargement par chantier (Matériel).
