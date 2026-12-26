# Lot 5 — fermeture des écarts de fidélité (écran seulement)

Branche `lane/l5ch5-fidelite`. Référence : `maquettes/captures/`. Rien n'a été
vérifié sur le produit réel : tests vitest, et pour les lignes de la Réception une
page statique mesurée au navigateur.

## Ce qui a changé

| Écran | Changement | Commit |
|---|---|---|
| Réception | La précision et « cochée le… » tiennent sur une seule ligne : rangée de 48 px, rien de coupé. Sans réseau, la réserve et sa photo sont mises en file, listées « À envoyer », comptées dans « N à envoyer ». | 71cc0c9eb4 |
| Planning | Titre du conflit à 17 px ; « Proposé ici » raccourci. | 193ec62b49 |
| Fiche | La carte du client finit à la hauteur de la maquette. | 955a148d99 |
| Aujourd'hui | « Rien d'autre ne demande votre attention » ne s'affiche plus tant que des lignes attendent plus bas. | 11966b92a3 |
| Tous les chantiers | Un type hors liste s'écrit avec sa majuscule (« Commercial »). | 94da3c83d5 |

## Non changé, et pourquoi

- **Fiche, « pas encore de réponse » en gris** : l'ambre est déjà codé pour le genre
  `message_client` (`FilChantier.jsx`). La simulation de la relecture servait le genre
  `message`. Aucun message client n'est servi aujourd'hui (`fil_chantier.py`).
- **Page du client, « Bonjour » seul** : c'est la règle écrite du contrat
  `chantier_suivi_client.json` (entreprise sans `contact_nom` : `appel` nul, la page
  écrit « Bonjour »). La changer demande une décision et une règle serveur.
- **Planning, « : pas encore commandé »** : le serveur ne sert pas l'état de commande
  pour une pose à placer. Il faut un champ serveur.
- **Planning, 7 colonnes** : règle voulue du serveur (7e jour seulement quand le
  dimanche porte une carte).
- **Matériel, noms longs** : noms du catalogue ; les couper cacherait ce qui manque.
- **Sur le toit, noms de photos sur 2 lignes** : choix déjà fait à une relecture
  précédente (jamais coupé, « avant » et « après » se distinguent).
- **Ma journée, mode serré** : voulu pour garder « À charger » visible quand il y a
  plus que dans la maquette ; dans la simulation, ce sont les lignes « disponibilité
  à renseigner » qui le déclenchent. La répétition de ces mots est figée par un test.
- **Réception, « Étanchéité » et « Production visible »** : demandent une migration.

## À vérifier sur le produit réel

- Réception sans réseau sur une vraie tablette, puis retour du réseau. La route des
  réserves n'a pas de clé d'idempotence : l'envoi relit la liste avant de créer, un
  doublon reste possible si la réponse se perd au mauvais moment.
- Les hauteurs (Fiche, Planning) : calculées, pas recapturées.

## Questions pour le fondateur

Présents à l'écran, absents des maquettes, laissés en place :

1. « Noter l'appel » (Fiche) ?
2. « N à régler » dans la phrase d'Aujourd'hui ?
3. La ligne « À encaisser » d'Aujourd'hui, déjà dite par la carte ?
4. « Voir les essais », « Générer le pack de remise », « Voir le procès-verbal »
   (Réception) ?

Et : une entreprise sans personne de contact doit-elle lire le nom de la société
après « Bonjour » ?
