---
name: chantiers-decisions-l5
description: Campagne L5 du module Chantiers — la maquette de dix écrans fait foi (Reda, 19/12/2026) ; où vit le travail et ce qui reste à confirmer
metadata:
  type: project
---

Le 19/12/2026, Reda a approuvé la maquette du module Chantiers (« Maquette approved ») : les dix écrans de
`docs/audits/l5-chantiers/maquettes/` font foi pour ce module, comme la maquette v2 pour le calepinage. Même langage
visuel que le calepinage v2 (bleu nuit pour l'actif, un seul bouton doré par écran, papier chaud).

**Why:** Reda a demandé un L5 « modifié » : beaucoup plus de recherche sur ce que disent les utilisateurs d'outils
comparables, puis une maquette d'abord, avant tout code. La recherche (429 pages, 21 468 avis App Store comptés) dit
trois choses : la fiabilité passe avant les fonctions, « simple » est le mot des gens contents, le silence envers le
client est la plainte n° 1 des clients d'installateurs solaires.

**How to apply:**
- Avant de toucher un écran des chantiers, lire `docs/audits/l5-chantiers/ETAT.md` (point de reprise) et comparer à la
  maquette ; preuve d'un écran = capture à la même taille posée à côté, jugée par un relecteur neuf
  (`maquettes-comparer-avant-de-dire-construit.md`). La coque d'abord.
- Ce que la maquette fixe : cinq vues (Aujourd'hui, Chantiers, Planning, Matériel, Parc posé) et le reste sous
  « Plus », sans rien supprimer ; les sept étapes réelles avec les mêmes mots partout ; une seule « prochaine action »
  par chantier ; messages au client prêts à partir par WhatsApp à chaque changement ; trois photos choisies par le chef
  d'équipe et relues par le bureau ; l'argent sur la fiche (coût pour le Directeur seul, rien pour le technicien).
- Pris par défaut, À CONFIRMER par Reda : alerte « client sans nouvelle » à 7 jours ; suivi GPS continu éteint par
  défaut (une seule prise à l'arrivée).
- Lot 1 (19/12/2026) : dix écrans construits sur `dev-l5-chantiers-lot1`, pas encore sur `main` ; neuf PROCHE, « Ma
  journée » ÉLOIGNÉ ; reprise du lot 2 par `ETAT.md` et `PROMPT-SESSION-SUIVANTE.md`.
- Choix pris par l'ORCHESTRATEUR en l'absence de Reda, À CONFIRMER, réversibles (ce ne sont pas ses décisions) :
  `docs/audits/decisions.yml` D-CHL5-6 à 14 (retard = fin prévue sinon pose prévue passée ; fiche = dialogue
  plein cadre ; « Par étape » ; « Nouveau chantier » NON affiché, ce qui remplace le défaut du tour 0 ; initiale
  d'équipe = première lettre du nom sans « Équipe »…). D-CHL5-1 à 5 et 15 à 17 : questions ouvertes, tâches GATED.
- Les 48 comportements figés listés dans `docs/audits/l5-chantiers/inventaire/I3-parcours-et-decisions.md` §2 tiennent
  toujours ; la maquette ne les lève pas.
- Leçon de méthode : Capterra, G2 et Reddit sont fermés aux outils de recherche ; le flux public des avis de l'App
  Store répond sans limite. Vérifier par une commande les dates et les comptes des données d'exemple avant de lancer
  des lanes de maquette.

## Lot 2 (21-22/12/2026, PR #1719)
Données, restes du lot 1 et transverse construits (25 tâches cochées) ; une seule date de pose et une seule règle du
retard partout. Les dix écrans restent PROCHE de la maquette, aucun FIDÈLE : les onze tâches de fidélité restent
ouvertes. Questions ouvertes pour Reda : D-CHL5-21 à 25 (saut d'étape par le Directeur, acte émis par le technicien,
« à encaisser » avant la réception, promesse d'un message à chaque étape, nom d'un compte sans prénom ni nom).
Reprise : `docs/audits/l5-chantiers/ETAT.md` et `PROMPT-SESSION-SUIVANTE.md` (lot 3).
