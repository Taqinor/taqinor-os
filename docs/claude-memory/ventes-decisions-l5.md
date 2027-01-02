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

Décidé par Reda le même jour, sur les maquettes (`docs/audits/l5-ventes/maquettes/`, branche `l5-ventes/maquettes`) :

- **D-VENTES-5, refus.** Le motif du refus est facultatif. Il est proposé d'abord, en une touche, avec « je ne sais
  pas ». Jamais un champ obligatoire.
- **D-VENTES-6, accord saisi par l'équipe.** On demande comment le client a dit oui (WhatsApp, papier, appel) et une
  photo si on l'a ; la photo ne bloque jamais. Le devis dit alors « accord saisi par l'équipe », pas « signé par le
  client ».
- **D-VENTES-7, ouverture d'un document.** Un devis ou une facture s'ouvre de côté depuis la liste, la liste reste
  visible.

Pas encore décidé par Reda (pris par la recommandation, réversible) : CPQ et Marketing non restaurés.

## D-VENTES-8 à 10 (Reda, 01/01/2027, réponses au poste)
- **D-VENTES-8** — la page « À faire » garde un groupe « Chantiers à facturer » (chantier terminé, facture finale non émise). « Refusés sans motif » disparaît : le motif de refus est facultatif (D-VENTES-5).
- **D-VENTES-9** — « Avoirs » et « Import relevé bancaire » passent sous « Plus ». Rien n'est retiré.
- **D-VENTES-10** — CPQ et Marketing restent parqués, hors menu. Rien n'est supprimé.
- **D-VENTES-11** (Reda, 02/01/2027 : « Use today's catalogue ») — un devis envoyé ré-enregistré dont l'étude est recalculée prend le catalogue DU JOUR (fiche batterie comprise), pas les valeurs de l'envoi. Comportement actuel gardé ; un écart de quelques dirhams d'économie après une fiche modifiée n'est pas un défaut.
- **D-VENTES-12** (Reda, 02/01/2027 : « Fix all four now », réponse au poste) — les quatre défauts de la liste des factures déjà en production se corrigent dans la campagne : impression de plus de 100 lignes, factures qui restent cochées hors de l'écran, Excel sans filtres ni montants, vue enregistrée qui oublie recherche et tri.
- **D-VENTES-13** (Reda, 02/01/2027 : « Keep both, explain », réponse au poste) — la liste des factures et la balance âgée gardent chacune leur « reste » ; chaque écran dit en une phrase ce qu'il compte et laisse de côté, l'écart détaillé avec les montants réels (retenues de garantie, factures exclues des relances, factures contestées). Ne jamais aligner les deux calculs.
