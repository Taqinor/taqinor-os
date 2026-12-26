# Stock L5 — état de la campagne (à lire EN PREMIER pour reprendre, sur ce poste ou un autre)

Dernière écriture : 26/12/2026, session 2 (lots 1 et 2, serveur).

## Reprendre ici
- **Lot 0** : fusionné le 26/12 (PR #1751) : gel K10 et tâches chez leurs propriétaires.
- **Lot 1, le serveur** (PR #1753, branche `claude/l5-stock-lot1`) : ASTK270 à 288 et 290. Fait foi pour les écrans :
  `ROUTES-SERVEUR.md` et `apps/stock/contract_samples/`. Relecture adverse faite, défauts corrigés avec leur test.
- **Lot 2, le serveur** (branche `claude/l5-stock-lot2`) : ASTK291 à 297, écrit, relu deux fois et corrigé.
- Une autre session construit la coque (fusionnée, PR #1750) et les écrans (`frontend/src`, ASTK300 à 334) : le serveur ne touche pas au
  front, le front ne touche pas au serveur.
- Ordre : lots 1 et 2 serveur, lot 3 coque, lot 4 un écran par tâche avec sa planche, lot 5 états, puis acceptation ASTK340.
- Migrations : ASTK270, 281, 282, 291, 292, 293, 296, 297. Droits : ASTK282, 283. ASTK291 et 292 attendent ACHT1960 (PR #1743 des
  Chantiers, même table des commandes).
- Déploiement : jamais par ces sessions, geste de Reda.

## Restes nommés du serveur (à planifier chez leurs propriétaires)
- Qui ne lit pas un RIB peut encore en saisir un non vide ; décocher « fournisseur » sur un tiers rendrait son RIB lisible (lu, non testé) ;
  les sous-traitants servent toujours téléphone, courriel et adresse à tout lecteur.
- « Ne plus prévenir » est ignoré par `apps/reporting/views.py`, `apps/reporting/reports.py` et `apps/automation/signals.py`.
- D'autres « disponible » hors du Stock : `installations/approvisionnement_lot`, `installations/field_services`, `ventes/views/bon_commande`.
- Demandes d'achat trop ouvertes au Technicien (il voit toutes celles de la société, avec le fournisseur suggéré).
- Un brouillon de réception avec plus de numéros que d'unités s'enregistre puis est refusé à la confirmation (test existant qui le fige).
- Imports faits depuis l'ancien écran : ni listés ni annulables ; un doublon de nom passe si la référence manque d'un seul côté.
- `generer-bcf-reappro` avec un fournisseur choisi met tous les besoins chez lui.
- Supprimer un chantier « En cours » encore chargé (passe-outre du directeur) perd le lien « à rendre » ; le stock reste juste.

## Écrans (session front, 26/12/2026)
« FIDÈLE » = capture à la taille de la planche, posée à côté d'elle, jugée par un relecteur NEUF (`banc/verdicts/`), sur les données simulées du banc.
Les écrans ont ensuite été joués contre un vrai serveur jetable (données de démo, bureau et téléphone émulé) : les gestes et le stock y sont exacts,
les défauts d'écran trouvés sont corrigés. Pas encore essayé : un vrai téléphone, une vraie caméra. Rien n'est déployé.

| Planche | État au 26/12 | Branche |
|---|---|---|
| Coque, Plus | fusionnées (PR #1750, #1754) | main |
| Main, Produits, Fiche, Achats, Mouvements, Inventaire, Numero, Demarrage | FIDÈLE | fusionnés le 26/12 (PR #1760) |
| TelAccueil, TelAccueilTech, TelProduit, TelCharger, TelRendre, TelComptage, TelNumero | FIDÈLE | fusionnés le 26/12 (PR #1760) |
| Reception, TelReception | FIDÈLE | `claude/l5-stock-ecrans-lot2`, après le lot serveur 2 (PR #1755) |
| Frise d'un numéro, échange de numéro, avancement du démarrage, `envoi` d'un bon, relances, pose du jour | construits, joués sur un vrai serveur | `claude/l5-stock-ecrans-lot2` |

Un écran ne se livre jamais avant le lot serveur cité : un champ ignoré en silence montrerait du faux.

**États particuliers** (ASTK330 à 334 : vide, en panne, sans réseau, sans le droit, déjà fait par un collègue, au-delà du disponible) : construits et relus,
`banc/verdicts/Etats.md`. Ce que le serveur ne sert pas ne s'affiche pas ; les principaux manques : qui a chargé ou reçu et quand, la raison d'une demande
refusée, « qui a commencé la réception et combien », l'annulation groupée d'un comptage appliqué, le bon à imprimer, l'accord sur une commande.

### Choix pris par la session front, sans question à Reda (réversibles)
- L'ancien catalogue complet reste ouvert à `/stock/catalogue` ; « Plus » y renvoie pour les outils non redessinés.
- Un geste gardé sans réseau ne repart plus tout seul après 23 h (le serveur oublie les clés à 24 h) : l'écran le dit.
- La déconnexion voulue vide les gestes gardés et les brouillons de l'appareil (règle déjà en place) ; une session expirée, non.
- Aucun prix d'achat n'est gardé sur l'appareil (Démarrage, Achats).
- Le magasinier entre par « Achats » sur les livraisons à recevoir.
- « Plus » ne montre que ce que le rôle peut ouvrir ; « Toutes les applications » s'ajoute à la planche, c'est la sortie du module.
- Une quantité choisie dans un brouillon d'achat ne grossit jamais seule : ce qui manque encore se propose par un geste (« Ajouter 3 »).
- Un brouillon de réception sans réseau reste sur l'appareil, un seul par commande ; il n'entre pas dans la file.
- Un courriel dont la réponse s'est perdue ne se renvoie qu'avec un accord explicite.
- Sur l'accueil, les poses du jour passent avant les livraisons.
- Relancer une réclamation ouvre WhatsApp avec un message prêt : l'écran ne dit jamais qu'il est parti. « Réglée » la ferme, après confirmation.
- Annuler un mouvement depuis la fiche montre d'abord le mouvement inverse.
- Un ancien lien vers une rubrique de « Plus » sans le droit dit « Réservé au gérant. »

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
- Reda a APPROUVÉ la maquette 1 le 26/12/2026 (« Maquette approuvée ») : elle fait foi (D1).
- Les quatre questions restantes sont tranchées par l'orchestrateur (contrat D11 à D14, réversibles) : Reda a dit de ne plus lui demander.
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
