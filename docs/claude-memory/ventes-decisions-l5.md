# Ventes L5 : décisions du fondateur du 01/01/2027

Source : `docs/audits/l5-ventes/ETAT.md` et `docs/audits/l5-ventes/SYNTHESE.md`. Réponses données par Reda avec
l'outil de questions, le 01/01/2027.

- **D-VENTES-1, travail du matin.** Le suivi client reste dans la file du CRM, que l'équipe utilise déjà. Le module
  Ventes reçoit une courte page « à faire » pour l'argent et les devis oubliés ; elle remplace le cockpit des ventes et
  le tableau « Action requise ». Pas de deuxième file de relance client dans Ventes.
- **D-VENTES-2, fonctions jamais utilisées.** Les écrans dont les tables sont vides en production (listes de prix,
  remises volume, commissions, notes de débit, promesses de paiement, remises d'encaissement, mandats et les autres)
  passent sous une entrée « Plus » du menu. Rien n'est retiré, rien n'est à activer.
- **D-VENTES-3, vieux brouillons.** Un brouillon de devis non touché depuis 30 jours quitte la liste par défaut. Un
  filtre les montre de nouveau et une action par lot les range. Rien n'est supprimé.
- **D-VENTES-4, recherche des sessions cloud.** Quand l'environnement cloud par défaut ne peut pas ouvrir les pages
  web, la lecture se fait dans de nouvelles sessions de l'environnement « Research open web ».

Ce que la production a montré ce jour-là (90 jours, lecture seule) et qui fonde ces choix : les devis se font depuis la
fiche du lead, presque jamais depuis les écrans Ventes ; la facturation est presque inutilisée ; 143 brouillons ont
plus de 14 jours. Détail : `docs/audits/l5-ventes/usage-prod.md`.

Pas encore décidé par Reda (pris par la recommandation, réversibles) : motif de refus facultatif ; acceptation saisie
par l'équipe dite comme telle ; CPQ et Marketing non restaurés.
