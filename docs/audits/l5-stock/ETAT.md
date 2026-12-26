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

## Où on en est (26/12/2026, fin de la session 1)
Tours faits, dans l'ordre voulu par Reda (« plusieurs tours de recherche et d'amélioration AVANT la maquette ») :
recherche 1 et 2 (R1-R17, `SYNTHESE.md`) → brouillon 0 (12 écrans, `maquettes/brouillon-0/`, relecture `RELECTURE-1.md`)
→ recherche 3 (R18-R25, 786 points) → amélioration 1 (`amelioration/A1-*.md`) → recherche 4 (R26-R31, 349 points, un
verdict par question ouverte) → vérification du serveur par essais (`amelioration/V1-constats-serveur.md`) → 4 réponses de
Reda → amélioration 2 (`A2-DECISIONS.md`, cinq plans `A2-ecrans-*.md`, table de vérité `A2-HARMONISATION.md` qui PRIME)
→ maquette 1 : 18 planches (`maquettes/sources/`, `*.dc.html`, `captures/`), relecture neuve `maquettes/RELECTURE-2.md`.
Tous les points de recherche sont des RÉSUMÉS de moteur de recherche : aucune page n'a été ouverte.

Canevas privé de Reda (les 18 planches, version `1798248659-5a3f`) : https://claude.ai/artifact/8gMb9MRLAxquYY6wq4k9sj
(slug `3e2eaa77-292a-4cc9-8a7d-2feed86ed986` ; mise à jour : `python3 construire.py … && python3 canvas.py`, puis `publish_files` en mode patch,
fichiers sous `project/`). Relecture 2 : 23 constats, tous corrigés sauf la règle « cinq tailles de texte » (6 sur quatre planches).

## Décisions de Reda (26/12/2026) — voir `contrat-de-sortie.md` D4, D5, D8, D9, D10
Chargé dans la camionnette la veille (la camionnette est un lieu, seule la pose retire du stock) ; rôle Magasinier +
technicien limité à son chantier, sans prix ; quatre écrans en plus (Rendre, Charger, Numéro de série, Démarrage) ;
article à zéro : laisser passer, « à vérifier ».

## Ce qui n'est PAS fait
- Reda a APPROUVÉ la maquette 1 le 26/12/2026 (« Maquette approuvée ») : elle fait foi (D1). Aucun code n'est encore écrit.
- Questions encore ouvertes pour lui : réception conforme en 3 gestes (contrat : 2) ; le retour d'un technicien compte-t-il
  tout de suite et qui contrôle l'état ; le technicien compte-t-il sa camionnette ; « Promis » ou « Réservé ».
- États « à dessiner plus tard » listés dans chaque plan `A2-ecrans-*.md` (vide, erreur, sans réseau…) ; l'onglet « Plus »
  du téléphone n'a pas d'écran.
- `SYNTHESE.md` ne couvre que R1-R17 ; les tours 3 et 4 sont exploités dans A1 et A2, pas resynthétisés.
- Ensuite, dans une session NEUVE : quota, gel (K10), tâches au plan du propriétaire (le serveur d'abord : attendu par
  lieu, chargement = déplacement, « Disponible » unique, brouillons hors « En route »), coque, écrans, relecteurs.

## Pièges rencontrés
- Les agents de type lecture seule ne peuvent pas écrire de fichier : trois rapports ont dû être recopiés à la main.
- Deux lanes qui partagent un dossier de brouillon s'écrasent : un sous-dossier par lane.
- Les jours de la semaine des données d'exemple ont été vérifiés par une commande (28/12/2026 = lundi).
- Surfaces à ne pas doubler : `/chantiers/materiel` appartient au module Chantiers (PR #1743 ouverte le touche).
- Tâches ouvertes voisines : ASTK265, ACHT1960, ACHT1984, ADNV38, ACAL464 (en attente), APOD61, APOD64, APOD72.
