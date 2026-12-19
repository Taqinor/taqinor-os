# Carte du lot D (documents, parcours, liste) : rejeu de l'acceptation ACAL1757

44 tâches cochées (ACAL1700 à ACAL1753), 1 écartée, 7 scripts, 51 preuves. Un passage complet : environ 13 minutes
(sans compter les connexions). Les scripts n'ont pas été lancés : ils sont écrits sans pile, sur le code réel (rien n'a été exécuté en direct).

Comptes : la ligne ACAL1757 du plan nomme `rev_docs`, `rev_b4`, `rev_parcours`, `rev_couture`. Les scripts ne contiennent
aucun identifiant : le compte vient de `COMPTE` / `MOT_DE_PASSE`. Rapprochement proposé (à confirmer par l'orchestrateur) :
documents -> `rev_docs`, expert -> `rev_b4`, parcours guidé et bannière -> `rev_parcours`, écritures -> `rev_parcours` / `rev_couture`.

## Scripts, dans l'ordre de lancement recommandé

| N° | Script | Compte | Fenêtre | Dossiers (défaut) | Durée | Écrit ? |
|---|---|---|---|---|---|---|
| 1 | `lotD-pdf-api-bureau.mjs` | documents | bureau | 1945, 1952, 1979, 1948, 1946, 1936, 1976, 2025 ; 1700 : `CALEPINAGE_SOL_MODULE_SUBSTITUE` (forme : champ au sol dont le module dessiné diffère du catalogue, sans numéro) | 2 min | non (un POST attendu en 409, déclaré en brouillon s'il réussit) |
| 2 | `lotD-documents-etape-bureau.mjs` | documents | bureau | 1945, 1952, 1947, 1936 | 1 min | non (clics « Régler » = navigation) |
| 3 | `lotD-atelier-1899-bureau.mjs` | parcours | bureau | 1899 (`LEAD_NOM_ATTENDU` facultatif) | 2 min | non (« ? », « Personnaliser », bouton d'étape : états locaux) |
| 4 | `lotD-expert-bureau.mjs` | expert | bureau | 1974, 2018, 1977 | 2 min | non |
| 5 | `lotD-reglages-liste-bureau.mjs` | documents | bureau | `CALEPINAGE_MODULES_VIDES` (forme : 148 panneaux posés, `modules[]` vide, sans numéro) ; 1708 : `CALEPINAGE_PREMIER_JOUR` (forme : dossier d'une société vierge à 4 panneaux) | 1 min | non |
| 6 | `lotD-telephone.mjs` | parcours | 390x844 tactile | `CALEPINAGE_GPS_CORRIGE` (forme : lead à GPS corrigé, bannière « Recentrer… » affichée, sans numéro) | 30 s | non |
| 7 | `lotD-ecritures-bureau.mjs` | parcours / couture | bureau | 1899, 1980, 1974, 2026, 1921 | 4 min | oui : lancer avec `ECRITURES=oui`, EN DERNIER |

Outil commun : `lotD-outils.mjs` (téléchargement GET de PDF, texte et coordonnées par `pdftotext`, rendu PNG par `pdftoppm`,
sonde des « ? »). Il faut `pdftotext` et `pdftoppm` (poppler) sur la machine du rejeu ; sans eux les preuves PDF restent NON_PROUVE.
Le script 5 demande `@axe-core/playwright` (présent dans `frontend/node_modules`).

## Gestes manuels de l'orchestrateur

- ACAL1715 : basculer le mode météo de la société à TMY dans les réglages (le script ne fait que le lire), puis lancer le script 7 avec `ETAT_METEO=tmy`. Avec `ETAT_METEO=pluriannuel` la preuve reste NON_PROUVE (témoin).
- ACAL1704 : sur le calepinage 1899, désigner un panneau et un onduleur dont la fiche est incomplète avant le script 3 (sinon la ligne lue dit autre chose et la preuve reste NON_PROUVE).
- ACAL1711 : le cas 409 « marge commerciale » demande de changer un réglage de fixation : geste manuel, non scripté (le script prouve le cas 200).
- ACAL1708 : relancer le script 5 avec le compte d'une société vierge et `CALEPINAGE_PREMIER_JOUR`.
- ACAL1700, 1745, 1749 : donner la variable de dossier (formes ci-dessus).
- Entre deux passages du script 7, rien à défaire : les variantes créées sont listées en fin de passage (« brouillons »).

## Tâche écartée

ACAL1706 : enregistrement `docs/audits/acceptation/ACAL/2026-12-18-7e84c1b46.md`, étape `L37.ECRAN`, qui liste ACAL1706 : « rejeu d'écran sur la pile de revue locale (copie anonymisée, code du lot 35), deux passages identiques, scénarios S6-1, T5, T3, T4, P3, P5b, P5c ». Réserve : les deux passages ne sont pas nommés un à un ; à décider par l'orchestrateur s'il veut tout de même la rejouer.

## Tâches

| Tâche | Script | Clause rejouée | Dossier (défaut ou forme) | Statut |
|---|---|---|---|---|
| ACAL1700 | 1 | POST generer-devis refusé en 409 `module_substitue`, clés = contrat | forme : champ au sol dont le module dessiné diffère du catalogue | automatisée |
| ACAL1701 | 1 | rapport PDF : « Productible spécifique » en « borne haute — N pertes non renseignées », >= 9 pt | 1945 | automatisée |
| ACAL1702 | 1 + 2 | carte du rapport grisée avec motif, ou PDF page 3 sans « Production non simulée » | 1952 | automatisée |
| ACAL1703 | 2 | trois clics « Régler » (obstacles, matériel, pertes) et leur destination | 1945 | automatisée |
| ACAL1704 | 3 | lignes « Fiche incomplète : Vmp » et « Non calculé : fiche du module incomplète » | 1899 | automatisée (précondition manuelle) |
| ACAL1706 | - | - | - | écartée (rejouée deux fois : 2026-12-18-7e84c1b46.md) |
| ACAL1707 | 7 | « 2 pans » puis Enregistrer : Panneaux garde ses panneaux | 1899 | automatisée (repère incertain : tuile « 2 pans ») |
| ACAL1708 | 5 | « Voir les valeurs » mène au démarrage rapide | forme : société vierge, 4 panneaux | automatisée (compte à part) |
| ACAL1710 | 7 | variantes par module sans rendement dans `result` | 1980 | automatisée |
| ACAL1711 | 1 | plan de pose 200 avec « Marge d'échafaudage en hauteur » | 1979 | automatisée (cas 409 manuel) |
| ACAL1712 | 1 | cotes 2,27 m / 0,11 m, jamais « -0,00 » ; étiquettes sur leur rive | 1948, 1946 | capture à juger (texte lu automatiquement, position des étiquettes à l'oeil) |
| ACAL1714 | 7 | variantes puis rail « Documents » : panneau dans la vue | 1974 | automatisée |
| ACAL1715 | 7 | mode météo TMY : Production sans « la chaîne ne peut pas démarrer » | 2026 | automatisée (réglage manuel, `ETAT_METEO`) |
| ACAL1716 | 1 | rapport sans simulation, pages 3 et 15 sans clés techniques | 1952 | automatisée |
| ACAL1717 | 1 | x max de chaque mot <= largeur de la feuille, plans de pose et de câblage | 1948, 1979 | automatisée |
| ACAL1718 | 1 | poteaux P1 à P12 lus, >= 9 pt ; décalage 1,5 mm au symbole | 1979 | capture à juger (présence et taille lues, décalage à l'oeil) |
| ACAL1722 | 1 | encart « Fixation de ce pan » sans « illisible sur le document » | 1979 | automatisée |
| ACAL1723 | 1 + 2 | schéma : réponse HTTP du PDF (statut, type, taille) ; aperçu et téléchargement de la carte | 1936 | automatisée |
| ACAL1724 | 2 | note de calcul : « Conception enregistrée — il manque le calcul : lancez la simulation » | 1947 | automatisée |
| ACAL1725 | 2 | pas de défilement interne, groupes à 0 point repliés | 1945 | automatisée |
| ACAL1727 | 3 | « Étape 4 sur 5 », bouton doré, « Étape 5 sur 5 » | 1899 | automatisée |
| ACAL1728 | 3 | « ? » par chiffre (Entrée, Espace), « Personnaliser la disposition » | 1899 | automatisée (repères incertains : zone des « ? », Annuler / Rétablir) |
| ACAL1729 | 3 | Tab jusqu'au « ? » de « Pentes et faces confirmées », Entrée, Échap | 1899 | automatisée |
| ACAL1730 | 3 | titre = nom du lead, 16 px gras, sous-titre dessous, guidé et expert | 1899 | automatisée (nom du lead via `LEAD_NOM_ATTENDU`) |
| ACAL1731 | 3 | étape quittée = étape retrouvée | 1899 | automatisée |
| ACAL1735 | 7 | « Confirmer » la pente, « Prêt à envoyer ? » sans « jamais confirmée » | 1899 | automatisée |
| ACAL1736 | 5 | table « arrêts / Uc-Uv » lisible, source « Saisie », sans JSON brut | page de réglages | automatisée (repère incertain : table calx69 contenant « Uc ») |
| ACAL1737 | 3 | phrase « Réglages simulation › Site & imagerie » et clic vers `#site` | 1899 | automatisée (repère incertain : onglet qui porte la phrase, 6 essayés) |
| ACAL1738 | 7 | cadre « Confirmer et générer » : phrase une fois (jamais de confirmation) | 1921 | automatisée |
| ACAL1739 | 3 | panneau Inclinaison : 22° seul, pas de « Recommandé 29° » | 1899 | automatisée (repère incertain : panneau lu dans toute la coque) |
| ACAL1740 | 3 | « Fiches incomplètes » en français | 1899 | automatisée |
| ACAL1741 | 4 | « ? » du P90 « n'est pas publiée : raison », « ? » dégradation | 2018 | automatisée (repère incertain : détails statistiques) |
| ACAL1742 | 4 | « ? » de l'horizon : « 25 ans » | 1977 | automatisée (repère incertain : « ? » de l'horizon) |
| ACAL1743 | 4 | omissions « Cheminements de câble — » | 2018 | automatisée |
| ACAL1744 | 1 | rapport : mois en lettres, origine lisible, sans « layout » | 1976, 2025 | automatisée |
| ACAL1745 | 6 | bannière GPS à 390 px : sans chevauchement, >= 44 px, en colonne | forme : lead à GPS corrigé | automatisée (repère incertain : noms des deux boutons) |
| ACAL1746 | 4 | quatre cartes sur deux lignes de deux | 1974 | automatisée (cartes mesurées, relecteur sur la capture) |
| ACAL1747 | 5 | liste en chargement, thème clair, axe `color-contrast` sur `main` | liste | automatisée (compteur « 0 projet » à juger sur la capture) |
| ACAL1748 | - | - | - | non automatisable : la preuve est un rejeu en CI nocturne (« n/a ») |
| ACAL1749 | 5 | jamais « 0,00 kWc », étape Panneaux et liste | forme : 148 panneaux, `modules[]` vide | automatisée |
| ACAL1750 | 5 | `client_apercu` = { id, nom } sans `ville` | liste (API) | automatisée |
| ACAL1751 | - | - | - | non automatisable : commande serveur en production, jamais lancée ici |
| ACAL1752 | - | - | - | non automatisable : toit plat 10 x 7 dessiné à la main avec obstacle (dessin au canvas jugé à l'oeil) |
| ACAL1753 | - | - | - | non automatisable : toit plat dessiné au canvas et table de retraits de la société (réglage manuel) ; captures avant / après à juger |

Totaux : 44 cochées ; 1 écartée ; 37 automatisées (dont 8 avec un repère incertain et 4 avec une précondition ou un réglage manuel) ;
2 à juger sur capture ; 4 non automatisables.

## Ce que la base `_commun.mjs` ne fournit pas

`api()` ne lit que du JSON : les PDF passent par `lotD-outils.mjs` (`page.request.get`). Le filtre d'écritures du socle ne couvre que les
requêtes de la page : un `page.request.post` (ACAL1700) le contourne, d'où la déclaration explicite des brouillons.
