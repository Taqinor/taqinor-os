# Prompt de la session suivante — Chantiers L5, lot 1 (à coller tel quel)

go L5 — module Chantiers, reprise. Lis d'abord `docs/audits/l5-chantiers/ETAT.md`, puis `contrat-de-sortie.md`,
`SYNTHESE.md`, `maquettes/CORRECTIONS-1.md` et `inventaire/I3-parcours-et-decisions.md` §2. La maquette de
`docs/audits/l5-chantiers/maquettes/` est approuvée par Reda (19/12/2026) et fait foi. Le tour 0 est fait : ne
refais ni la recherche ni l'inventaire.

Ce lot, dans cet ordre, une seule fusion à la fin :
1. Repères : `git fetch`, quota hebdomadaire (s'il est lisible), claims sur `docs/plans/PLAN_AUDIT_CHANTIERS.md` et
   `PLAN_AUDIT_TRANSVERSE.md`, lecture de la dernière CI de `main` contre le périmètre (quel job lit le module).
2. **Gel (K10)**, une lane, AVANT tout code : tests de caractérisation des étapes, des gardes et de leurs refus, des
   effets de chaque étape (stock, parc, rappels de facture, jalons publiés), et des cinq contrats JSON nommés au
   contrat ; enregistrés sur le commit intact, verrouillés en CI.
3. **Contrats d'abord, seuls sur `main`** (PACT10) pour les moitiés serveur neuves : écran du matin, matériel de tous
   les chantiers, argent de la fiche, fil du chantier. Avant d'écrire du serveur neuf, vérifier une à une les 99
   méthodes sans écran de `inventaire/I1-serveur.md` §6 : plusieurs servent déjà ces écrans.
4. **Tâches** dans le plan du propriétaire, format v3 : la COQUE d'abord (bandeau, rail à cinq vues, cartes, frise
   des sept étapes, « prochaine action »), puis UN écran par tâche jugeable face à sa maquette, dans l'ordre : Fiche,
   Tous les chantiers, Aujourd'hui, Matériel, Planning, puis les quatre écrans de téléphone, puis la Réception.
5. Construire la coque et la Fiche (les deux premiers jugements de fidélité), lanes légères, au plus 5 tâches par
   agent ; preuve de chaque écran = capture à la taille de la maquette posée à côté, verdict d'un relecteur neuf.

Règles propres à cette campagne : rien n'est supprimé (les écrans rares passent sous « Plus ») ; les 48 comportements
figés tiennent ; le Directeur n'est jamais bloqué ; un chiffre sans donnée dit « à renseigner » ; trois points pris par
défaut restent à confirmer par Reda (7 jours, suivi continu éteint, « Nouveau chantier » pour le Directeur).
Les tours de relecteurs sur le produit réel et WebKit demandent le poste avec la pile de revue.
