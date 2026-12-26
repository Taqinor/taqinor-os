# Stock L5 — état de la campagne (à lire EN PREMIER pour reprendre, sur ce poste ou un autre)

Dernière écriture : 26/12/2026, fin du tour 0 (session cloud, branche `claude/hopeful-brahmagupta-kifkob`).
AUCUN code du produit n'a été touché : ce tour ne contient que de la recherche, un inventaire, une maquette et un contrat.

**Correction de Reda (26/12, en cours de session), mot pour mot** : « when you said i want it an l5 you were wrong i
wanted an l5 with multiple extra rounds of reasearch and enhancement before making the maquete ». Donc : plusieurs tours
de recherche ET d'amélioration AVANT la maquette. Les douze écrans de `maquettes/` sont un BROUILLON de travail (matière
à critiquer), pas la maquette ; rien n'est présenté à Reda comme « la maquette » avant la fin de ces tours.

**Ordre des tours** : recherche 1 et 2 (faits) → brouillon 0 des écrans (fait) → recherche 3 (huit sujets neufs,
`recherche/BRIEF-TOUR3.md`, R18 à R25) → amélioration 1 (le brouillon confronté à la recherche, écran par écran,
`amelioration/`) → recherche 4 (les questions que l'amélioration 1 laisse ouvertes) → amélioration 2 → maquette 1,
relecteur neuf, puis décisions D1 à D6 posées à Reda. Ensuite seulement, session NEUVE : quota, gel (K10), coque, écrans.

## Ce qui existe (tout dans `docs/audits/l5-stock/`)
- `contrat-de-sortie.md` : 17 critères (K1 à K17), 7 décisions de produit (D1 à D7).
- `inventaire/I1-serveur.md`, `I2-ecrans.md`, `I3-parcours-et-decisions.md` : l'ERP d'aujourd'hui. I3 §2 : 33 lignes
  « NE PAS CHANGER ». I1 §2 : les formules de quantité (plusieurs pour « Disponible » : à ramener à une, critère K15).
- `captures/avant-*.png` : les écrans d'aujourd'hui (bureau et téléphone), pour les paires avant / après.
- `recherche/R1…R17` : deux tours, environ 1 590 points. **Tous sont des résumés de moteur de recherche ; aucune page
  n'a été ouverte** (l'outil de lecture de pages échoue sur les sites autorisés). `SYNTHESE.md` les classe.
- `maquettes/` : 12 écrans. `sources/<Nom>.html` (ce qu'on édite), `construire.py` (fabrique `<Nom>.dc.html`),
  `capturer.cjs` (image + mesures), `canvas.py` (planche), `BRIEF-MAQUETTES.md` (règles et données d'exemple),
  `BRIEF-ECRANS.md` (le contenu demandé écran par écran), `RELECTURE-1.md` (relecture d'un relecteur neuf).
  Planche en ligne (privée, à Reda) : https://claude.ai/artifact/8gMb9MRLAxquYY6wq4k9sj

## Ce qui n'est PAS fait
- Aucune citation vérifiée sur une page ouverte ; aucun témoignage marocain ni d'installateur solaire.
- Avis de l'App Store (flux public d'Apple) : quelques centaines récoltés lentement, hors dépôt, non classés.
- Gel K10, coque, écrans, relecteurs sur le produit réel, CI : rien de cela n'a commencé.
- Quota hebdomadaire illisible en session cloud : à lire avant tout relecteur.

## Pièges rencontrés
- Les agents de type lecture seule ne peuvent pas écrire de fichier : trois rapports ont dû être recopiés à la main.
- Deux lanes qui partagent un dossier de brouillon s'écrasent : un sous-dossier par lane.
- Les jours de la semaine des données d'exemple ont été vérifiés par une commande (28/12/2026 = lundi).
- Surfaces à ne pas doubler : `/chantiers/materiel` appartient au module Chantiers (PR #1743 ouverte le touche).
- Tâches ouvertes voisines : ASTK265, ACHT1960, ACHT1984, ADNV38, ACAL464 (en attente), APOD61, APOD64, APOD72.
