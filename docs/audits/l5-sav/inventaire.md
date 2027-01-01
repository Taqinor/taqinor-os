# Inventaire du module SAV (tour 0 du L5, 01/01/2027)

Régime : **EXISTANT · L5 · `origin/main@6376250dd`**. `docs/plans/PLAN_AUDIT_SAV.md` : 252 tâches cochées, 0 ouverte.
Tout ce qui suit vient de la lecture du code. Rien n'a été essayé à l'écran, la production n'a pas été lue.

Le détail est dans le dossier `inventaire/` :

| Fichier | Contenu |
|---|---|
| `inventaire/I0-ci.md` | Ce que la CI lit du SAV : tests serveur (lots `backend-tests-shard`), tests de page (vitest). `frontend/e2e/sav.spec.js` ne contient qu'un `test.fixme` : aucun parcours SAV n'est rejoué de bout en bout |
| `inventaire/I1-serveur.md` | Carte serveur : modèles, machine d'états, points d'entrée, tâches planifiées, 15 points à vérifier |
| `inventaire/I2-ecrans.md` | Carte des écrans : 13 pages ERP et 2 pages publiques, ce qu'on y voit et ce qu'on y fait, états vides et erreurs, téléphone |
| `inventaire/I3-parcours.md` | Les 3 gestes principaux, comptés clic par clic |
| `inventaire/V1-constats-verifies.md` | Contre-vérification par un agent neuf des 22 constats : 19 confirmés, 2 partiels, 1 faux |
| `inventaire/V2-constats-i3.md` | Contre-vérification des constats de parcours restés sur une seule lecture (voir `ETAT.md` pour son état) |

## Périmètre
- Dans la campagne : `backend/django_core/apps/sav`, `frontend/src/pages/sav`, `frontend/src/features/sav`,
  `frontend/src/components/sav`, `frontend/src/api/savApi*`.
- Hors campagne : `frontend/src/pages/interventions` (module Chantiers), `apps/monitoring`.

## La carte en bref
- **Serveur.** Le ticket (`Ticket`) porte client, chantier, équipement, technicien, priorité, type, échéance et
  retard (`sla_due_at`, `sla_breach`), couverture, canal d'ouverture. Autour : fil d'activité, pièces posées et
  retirées, prêt d'appareil, réclamation de garantie chez le fournisseur, contrat d'entretien et ses visites, alarmes
  d'onduleur, base de connaissances, problèmes communs à plusieurs tickets, note de satisfaction.
  États du ticket : nouveau → planifié → en cours → résolu → clôturé, avec retours possibles.
  Deux fichiers sont au plafond de taille et ne peuvent plus grossir : `views.py` (4 119 lignes) et `services.py` (2 843).
- **Écrans.** `/sav/cockpit`, `/sav` (table, kanban, calendrier, fiche du ticket), équipements, contrats,
  réclamations de garantie, alarmes, base de connaissances, problèmes, action requise, rapport SLA, paramètres ;
  pages publiques `/suivi/:token` (suivi par le client) et `/e/:token` (signaler une panne par le QR de l'appareil).
  La page des tickets fait 2 131 lignes.

## Les trois gestes principaux et leur coût (lecture du code)

| Geste | Coût aujourd'hui | Ce qui coûte |
|---|---|---|
| G1. Un client appelle : ouvrir un ticket | 3 champs, 4 clics, 1 fenêtre ; puis 6 clics de plus pour la priorité et le technicien | Il faut rouvrir le ticket pour le finir ; le chantier « à rattacher plus tard » ne se rattache pas depuis la fiche |
| G2. Le matin : trouver les retards, affecter, dater | 9 à 10 clics par ticket | Pas de vue « en retard » ; la décision est au fond de la fiche ; la date de tournée ne se pose pas dans la fiche |
| G3. Clôturer après l'intervention | 6 champs à remplir, 5 préremplis, 18 clics, 1 fenêtre | Plusieurs boutons séparés ; la case « Envoyer l'enquête » n'envoie rien ; le devis de réparation oublie des pièces |

Ces comptes n'ont pas été chronométrés : le poste les rejoue sur l'ERP d'essai (`contrat-de-sortie.md`, K6).

## Constats vérifiés (V1) et ce qu'ils sont devenus
- 11 constats prouvables par la CI : 7 corrigés dans le lot 1 (PR 1823), voir `ETAT.md`.
- 7 constats qui changent l'écran : portés par les exigences de `SYNTHESE.md`, à prouver à l'écran par le poste.
- 2 constats qui demandent une décision du fondateur et 1 qui demande un champ nouveau : `decisions-a-poser.md`.
- 1 constat faux (n° 10), abandonné.
