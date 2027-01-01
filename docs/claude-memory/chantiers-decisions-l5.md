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

## Lot 3 (23-25/12/2026, PR #1725)
Les dix écrans repris jusqu'à la maquette : sept FIDÈLE (Sur le toit, Ma journée, Matériel, Tous les chantiers, Fiche,
Aujourd'hui, Fin de journée), trois PROCHE (Réception, Page du client, Planning). Fusion par la PR #1725 le 25/12/2026, NON déployée par Claude (geste de Reda). 48 tâches cochées, 42 prouvées en direct ; ACHT1508, 1533 et 1908 laissées ouvertes ; le rejeu final laisse deux écarts au lot 4 (pack de remise offert puis refusé à l'Admin Ventes ; position envoyée après la fin de journée) et un défaut déjà en production : le compte rendu remis au client dit « posé » du matériel non validé.
Reprise : `docs/audits/l5-chantiers/ETAT.md`.

### Règle du fondateur (24/12/2026)
**Le Technicien lit tous les textes ; seul un montant est remplacé par « [montant réservé au bureau] ».** Les dates,
références, quantités et téléphones restent lisibles (ACHT1909, `core/montants_ecrits.py`, `core/texte_libre.py`).

**How to apply:** ne jamais cacher un texte entier au Technicien pour cacher un prix ; masquer à la lecture, sans changer
le texte enregistré ; sur un document qui peut partir chez le client, jamais la mention interne.

### Réponses de Reda des 23 et 24/12 (`lot3/DECISIONS-2312.md`)
- D-CHL5-6 à 11 et 14 confirmés (le 11 remplacé en partie le 24/12, voir plus bas) ; « Nouveau chantier » non affiché.
- Le Directeur saute des étapes par « Passer outre » avec ligne au journal ; les autres gardent un pas à la fois.
- Le Technicien émet un acte sans montant ; le bordereau de remise lui reste caché.
- Atteindre l'étape marque le jalon (« Matériel commandé » : tranche matériel ; « Installé » : tranche pose).
- Pas de promesse « Nous vous écrivons à chaque étape ».
- Nom d'un compte : prénom et nom, sinon courriel, sinon « un membre de l'équipe » ; identifiant au journal seulement.
- PV de réception refusé avant « Installé » (le Directeur passe outre) ; « Matériel commandé » exige un bon envoyé.
- Construire : indisponibilités d'équipe, météo à risque (bureau seul), confirmation de la date par le client, trois
  photos sans envoi automatique, « client sans nouvelle » à 7 jours.
- Le technicien de l'intervention peut noter ; lien du rapport au bureau ; lien expiré sans marque ; pages « Plus » en
  plein cadre.
- Retirer une réserve saisie par erreur : avec trace, bureau avant signature du PV, Directeur seul après.
- Gel K10 : seul l'orchestrateur recale les attentes changées par une décision, chacune nommée.
- Bureau seul pour valider, annuler et redater une intervention.
- « À encaisser » : toute tranche exigible et non payée (remplace « acompte et solde »).
- La signature du bon de livraison ne fige que le bon de livraison.
- Tranche due à « Installé » : la mise en service si elle existe, sinon rien.
- Continuer les tours jusqu'à FIDÈLE ou jusqu'à un écart qui demande Reda, puis une seule fusion.
- Lot 4, D-CHL5-30 : rouvrir un chantier clôturé passe par le dialogue commun (`lot4/DECISIONS-2412.md`).

### Choix pris par l'orchestrateur SANS demander — À CONFIRMER par Reda
1. Le suivi GPS s'arrête quand la journée du technicien est terminée (`lot3/DECISIONS-2312.md` ; voir D-CHL5-54).
2. Qui voit un arrêt dans sa journée y fait les gestes de terrain : élargissement d'écriture, question restée sans
   réponse (`lot3/rapports/srv-syntheses.md`).
3. L'acompte est exigible dès qu'un chantier non clôturé a un devis accepté ; un brouillon de facture compte comme non
   payé (même fichier).
4. « À encaisser » se déduit aussi du statut ; devis accepté seulement, rien pour un chantier annulé ; au réceptionné, tout
   le reste à payer, retenue comprise (même fichier).
5. Le Directeur peut reculer de plusieurs étapes (`contrat-de-sortie.md`), avec motif obligatoire.
6. Le Technicien ne redate plus par l'agenda (`lot3/rapports/srv-regles.md`).
7. « Aujourd'hui » garde la hauteur de la fenêtre, l'argent dû tient en une ligne (`lot3/rapports/aujourdhui.md`).
8. Compte rendu par lien public : prénom seul ; section « Accès au site » retirée (`lot3/rapports/srv-terrain.md`).
9. « Rapport d'intervention » SAV remis au client : jamais la mention interne (même fichier).
Les questions D-CHL5-40 à 62 restent ouvertes (`docs/audits/decisions.yml`).
- 24-25/12 : aperçu d'une photo par la session du bureau ; mémo du bureau sans montant supprimable par le Technicien avec trace ; les deux sortes de documents sur la page du client ; motif de passe-outre facultatif mais tracé ; 82-21 manquant : prévenir ; météo de la ville sans GPS ; mémo vocal à montant : « Son réservé au bureau ».

**Lot 4 (25/12/2026, PR #1735, non déployé).** Périmètre gelé par Reda le 25/12 : 81 tâches cochées, 33 ouvertes avec leur raison. Réponses de Reda des 24 et 25/12 : D-CHL5-63 à 72 (`docs/audits/decisions.yml`), dont « il faut juste cacher les prix, rien d'autre » (le Technicien lit tous les textes, seul un montant est masqué) et le Directeur seul lit coût, prix d'achat et marge à l'écran, jamais dans un document. Décidé mais pas construit : fermer les deux détours du rôle « Directeur » (brouillon sur `lane/l5ch5-detours-directeur`). Leçon du lot : corriger tous les défauts mineurs de chaque revue a rouvert quatre fois le rejeu (pile rebâtie, CI relancée) ; geler le périmètre dès le « bon pour fusion ». Reprise : `docs/audits/l5-chantiers/ETAT.md`.

**Lot 5 (26/12/2026, PR #1743, non déployé).** Fin de la campagne pour tout ce qui ne dépend pas de Reda : 320 tâches, 293 cochées à preuve, 27 ouvertes avec leur raison (liste et motifs dans `docs/audits/l5-chantiers/ETAT.md`). Dix écrans : 6 FIDÈLE, 4 PROCHE (Aujourd'hui, Planning, Fiche, Réception), chacun séparé de sa maquette par au moins un écart qui demande une décision de Reda. P1 à P7 et les cinq profils PASS en un rejeu d'un relecteur neuf. Décisions appliquées au lot 5 : D-CHL5-73 à 83 (`docs/audits/decisions.yml`). Règles nées du lot : un client opposé au contact n'a plus de numéro servi par le module, mais « Appeler » et « WhatsApp » restent à l'écran, éteints, avec la raison ; le chiffre d'affaires de la société n'est servi qu'à qui lit les montants de vente sur toute la société (le Technicien ne lit aucun montant, le Commercial garde ses chiffres) ; un technicien voit un conflit d'équipe qui le touche sans que l'autre chantier soit nommé. Attend Reda : ACHT1920 (réglages de prix servis au Commercial), ACHT1922, ACHT1947, APOD21, l'accès d'urgence (ASEC97), les écarts de fidélité.

**Lot 6 (27/12/2026, PR #1764, non déployé).** Campagne finie : 320 tâches, 314 cochées à preuve, 6 ouvertes avec leur raison (`docs/audits/l5-chantiers/ETAT.md`). Décisions du 26/12 : D-CHL5-84 à 91 ; D-CHL5-87 (tous les documents suivent vers le nouveau client) remplace D-CHL5-66. Règles nées du lot : sur un chantier rien n'est détruit (corbeille des pièces, y compris `supprimer-releve`) ; la réception ne se dit jamais au client sans PV signé ; le bureau dépose le dossier as-built d'un chantier existant et saisit statut et référence du dossier 82-21 lié (la Réception n'est plus une impasse) ; le dernier Directeur n'est jamais rétrogradé ; le PDF du compte rendu retire un montant SANS mention interne (il est remis au client). Attend Reda : nombre nu sans monnaie et « DH nn » seul dans le détecteur de montants, client d'un chantier corrigeable seulement après clôture, Administrateur qui peut désactiver un Directeur, retrait d'une photo portée par un PV signé. Piège vu : `frontend` de `main` ne se construit pas sous Windows (`Journal.jsx` / `journal.js` du stock).

**Réponses du 27/12/2026 (D-CHL5-92 à 98, rien de construit).** Nombre nu sans monnaie masqué au Technicien (« 12K », grands nombres, pourcentages) sauf mot de matériel voisin ; « DH 63 » seul reste masqué ; le client d'un chantier se corrige à tout statut ; le super-administrateur compte TOUJOURS pour un Directeur (pouvoirs et protection) ; une photo portée par un PV signé ne se retire que par le passe-outre du Directeur ; le dossier 82-21 ne compte qu'à partir de « Déposé » ; le client lit « Installé » tant que le PV n'est pas signé. APOD5 rejouée sur `main` le 27/12 : non close (deux défauts en partie restants, C-APOD-004 côté page client et C-APOD-008 côté échéancier ; seize sondes à réécrire), détail dans `docs/audits/l5-chantiers/ETAT.md`.

**Clôture (01/01/2027).** ACHT1940 et ACHT2025 rejouées en direct sur la pile de revue (données semées, l'ERP réel n'en ayant pas) et cochées : 320 tâches sur 320. La corbeille de la photo et du mémo est en ligne.

**Après le lot 7 (28/12/2026).** D-CHL5-100 à 103 : le retrait d'une photo de chantier reste au Directeur et à l'Administrateur ; la photo d'intervention et le mémo vocal partent à la corbeille commune, rien n'est détruit (construit, prouvé en direct) ; Admin Ventes reste en lecture seule sur la fiche ; les quatre tâches ouvertes se vérifient en lecture seule sur l'ERP réel après le deploy de Reda. Reda veut UNE seule PR finale, pas une PR par réponse. Deploy du 28/12 (main cccf3be69b, demandé par Reda) : lots 6 et 7 en ligne ; ACHT1921 et ACHT1932 cochées sur l'ERP réel : 320 tâches, 318 cochées, 2 ouvertes faute de donnée en production (ACHT1940 météo du Planning, ACHT2025 noms au portail). La corbeille de la photo et du mémo attend le deploy suivant.

**Lot 7 (27/12/2026, PR #1787, non déployé).** D-CHL5-92 à 98 construites ; APOD5 et ACHT1922 cochées : 320 tâches, 316 cochées à preuve, 4 ouvertes (non jouables sur la pile : ACHT1921, 1932, 1940, 2025). Deux détections de montants : STRICTE pour les documents (inchangée), LARGE pour le lecteur sans droit sur les prix, écrans et PDF qu'il ouvre lui-même ; le contexte technique doit TOUCHER le nombre. Le super-utilisateur a les droits du Directeur partout. Limites dites dans `docs/audits/l5-chantiers/ETAT.md` (phrases recollées sur une ligne sur-masquées, aperçu du changement de client incomplet pour quelques documents).
