# Lot 5 — fidélité, passe 3 (écran seulement)

Branche `lane/l5ch5-fidelite3`, partie de `0c166bebdc` (`dev-l5-chantiers-lot5`). Référence : le rapport du
relecteur neuf (FID7) et `docs/audits/l5-chantiers/maquettes/*.dc.html`. Aucun changement de serveur, aucune
migration. Le verdict FIDÈLE reste à rendre par un relecteur neuf.

## Ce qui a changé

| Écran | Changement | Commit |
|---|---|---|
| Chantiers | « Crochets 3 demandés » sur la carte, lu sur les demandes d'achat soumises. « à commander » en gris. | d43bb5bcf9 |
| Matériel | Date en toutes lettres jusqu'à six jours. Qui a demandé, et quand. | f7715f74f9 |
| Planning | La proposition dit pourquoi (météo et matériel servis). « Reprise », « électricité », « Réception ». Triangle de retard. | 0d9b0c6fb3 |
| Fiche | Bandeau de 188 px. Le fil dit « Pose planifiée : … » et « accepté par … · vendu par … ». | f706761cad |
| Réception | « Panneaux fixés et alignés · 14 panneaux, structure contrôlée », « photo ajoutée le … à … », « 1 notée », pièce cochée sur une ligne. Garantie absente : « à saisir dans Stock ». | f68be16bc9 |
| Ma journée | La carte garde 212 px quand la charge tient sur deux lignes : « À faire » et « Ensuite » à la hauteur de la maquette. | 897b4aa690 |
| Page du client | « Confirmer cette date ». « Matériel commandé · reçu le … ». À 360 px, le pied ne couvre plus la ligne de l'acompte. | 3daa645cc4 |
| Aujourd'hui | « Client sans nouvelle depuis N jours (attente de livraison). » quand la page Matériel compte ce chantier parmi ceux qui attendent une livraison. | 4fce71239a |
| Sur le toit | « EPI, consignation, balisage ». « 216 panneaux » si le total ne compte que des panneaux, « panneaux et onduleurs » avec des onduleurs, « appareils » sinon ou si la liste n'est pas lue. Hors réseau, plus de message par-dessus les étapes 4 et 5. | 1a1bba5b2f |
| Fin de journée | « 3 photos partiront dès qu'il y a du réseau. » quand la file ne contient que des photos. « Au total : 148 sur 216, séries relevées ». | d56d56e571 |

Chaque correction a son essai vitest, dans un fichier d'essais existant.

## Non changé, et pourquoi

- **Aujourd'hui, « Rien d'autre ne demande votre attention. »** : contesté. L'écran l'écrit déjà quand c'est
  vrai (`toutEstDit`). Il se tait quand un point connu n'a pas de ligne : une pose attend la réponse du
  client, une pose est à déplacer, un chantier compté « à régler » n'est pas listé. L'exemple du contrat est
  dans ce cas (Villa Bennani attend la réponse du client). L'écrire toujours serait faux ; des essais gardent cette règle.
- **Matériel, « bandeau 12 px plus haut »** : pas retrouvé. Le titre « Par chantier » est à la même hauteur
  dans les deux ; seul un nom de client plus long agrandit la ligne.
- **Sur le toit, « Photo ajoutée. »** : gardé. Seul le message hors réseau est retiré ; un refus reste dit.

## Points [décision], laissés tels quels

- Aujourd'hui : le conflit d'équipe a sa ligne au lieu d'être fondu dans celle du Riad Fassi.
- Matériel : la ligne « Dossier réseau (loi 82-21)… » agrandit la ligne ; « Préparer la commande (2 articles) »
  quand le troisième attend une décision.
- Planning : la promesse « Le client sera prévenu. » ; les ajouts (calendrier sur chaque carte, « Retirer » sur
  les absences, « Valider », « Autres vues », « Conflit » en légende, « * météo de la ville », mode d'emploi en deux lignes).
- Fiche : l'état « Pose mer. 23 déc., client à confirmer » au lieu de « À l'heure ».
- Réception : « 0,8 Ω · Conforme » au lieu de « valeur notée sur le procès-verbal » ; les liens « Voir les
  essais », « Générer le pack de remise », « Voir le procès-verbal ».
- Ma journée : le repère « Suivi actif » ; hors ligne, « données de 09:30 » remplace la date.
- Page du client : « Garanties et notices : remises le jour de la réception » (D-CHL5-48, toute la ligne).

## Données que le serveur ne sert pas

| Écran | Ce que dit la maquette | Ce qui manque |
|---|---|---|
| Chantiers | commerce et industrie distincts | `industriel` couvre les deux |
| Planning | la raison précise d'un remède (charge, distance) | le remède ne la porte pas ; la météo n'existe que pour les villes et jours avec des travaux |
| Fiche | puissance de l'onduleur | vide au chantier du semis |
| Fiche | l'équipe dans l'entrée « pose planifiée » | l'entrée du fil ne la porte pas ; au semis, « Matériel commandé → Planifié » a un détail vide |
| Réception | « fini à 11:52 », « relevés à 11:40 » | `CommissioningRecord.date_modification` existe, `CommissioningRecordSerializer` ne la sert pas ; `date_essai` n'a pas d'heure |
| Réception | panneaux regardés avec le client | rien ne l'enregistre |
| Fin de journée | « 148 sur 216 posés » | aucun compte total de panneaux posés ; les séries comptent aussi les onduleurs |
| Fin de journée | heure de retour de demain chez le client | la tournée ne sert que le départ du dépôt |
| Page du client | montant de l'acompte | pas servi (D-CHL5-47 a) |

Données du semis : pas de météo sur la pile de relecture, garanties non saisies, « Bonjour » sans nom aux
chantiers 73 et 74, conseiller vide, aucun essai saisi.

## Vérifié, et pas vérifié

- Vu au navigateur, en local, réponses simulées : Ma journée (390 × 844), Page du client (390 × 844 et 360 × 740),
  Sur le toit (390 × 844 : sous-titre de la Sécurité et ligne des séries sur une seule ligne).
- Jamais vus rendus : Chantiers, Matériel, Planning, Fiche (188 px calculés, sans essai de mesure), Réception,
  Aujourd'hui, Fin de journée. Seuls les essais vitest les couvrent.
- Rien n'a été rejoué sur la pile de revue ni avec le serveur réel.
