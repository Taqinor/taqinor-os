# Lot 5 — fidélité, passe 2 (écran seulement)

Branche `lane/l5ch5-fidelite2`, partie de `f5f6169f2f`, puis `lane/l5ch5-ecrans` et
`dev-l5-chantiers-lot5` fusionnées dedans. Référence : le rapport du relecteur neuf (FID6)
et `docs/audits/l5-chantiers/maquettes/*.dc.html`. Aucun changement de serveur, aucune migration.
Le verdict FIDÈLE reste à rendre par un relecteur neuf.

## Ce qui a changé

| Écran | Changement | Commit |
|---|---|---|
| Aujourd'hui | Un seul nombre « à régler » : les chantiers que la liste nomme, dans la tuile et en tête de liste. « arrivée vers ». Le point à faire porte son nom. « Équipe Hamza » n'est plus répété. « 1er » dans les dates. | 8fe7883075 |
| Chantiers | « Commerce », « Industrie », « Pompage agricole » (mots d'écran, valeurs stockées inchangées). « Prêt à poser, date à fixer » en doré. « 14 / 14 » sur une pose datée. | ca3d859138 |
| Fiche | Message WhatsApp en doré. Deux photos puis « +7 ». La prochaine action reprend la phrase du message quand le fil en sert un. FID6-3 : quand Aujourd'hui dit la pose à déplacer, la fiche ne propose plus le rappel, elle dit de déplacer. | 2bfbcb0110 |
| Planning | « Deux chantiers le même jour » en toutes lettres. FID6-1 : panneau et grille lisent la même proposition. FID6-4 : plus de vide de 96 px en bas. Mesures de la maquette. | bd7ef5db9e, 39eac3beab |
| Réception | Textes décollés des filets. « Dicter », « Créer maintenant ». Les deux phrases sur ce que reçoit le client. FID6-5 : la réserve notée est amenée sous les yeux et sa phrase se lit au-dessus de la liste. | 86101b999f |
| Fin de journée | « Un mot pour demain » n'est plus recouvert (390 × 844). Le pied dit « retour demain » quand le serveur le dit. | 51119bad09 |

Chaque correction a son essai vitest, dans un fichier d'essais existant.
`ReceptionChantier.test.jsx` est à 1 998 lignes : au-delà de 2 000 le garde C20 refuse.
Le prochain essai de la Réception demandera de la place.

## Non changé, et pourquoi

- **Matériel** : vérifié, rien à corriger. La colonne de droite est à la place de la maquette ;
  la première rangée est plus haute parce que les noms sont entiers (décision du fondateur).
- **Aujourd'hui, « pas encore payées »** : contesté, gardé. Le serveur compte les tranches dues et non
  payées, « facturées ou non » (`synthese_chantiers.py`, `_tranches_dues`). Écrire « pas encore
  facturées » serait faux pour celles qui le sont. Champ manquant : le nombre d'étapes atteintes non facturées.
- **Page client, « Devis accepté »** : gardé. Le serveur écrit ce libellé exprès (`suivi_client.py`) : le
  PDF remis ne montre pas la signature. Aucune clé servie ne dit que le document est signé.
- **Page client, montant de l'acompte** : pas servi, et D-CHL5-47 (a) dit que les montants restent au portail.
- **Fin de journée, heure de retour** : la tournée ne sert que l'heure de départ du dépôt. Champ manquant :
  l'heure d'arrivée de demain chez ce client. Le pied écrit « Le client verra », pas « reçoit » : rien
  n'est envoyé tout seul (D-CHL5-4).

## Données que le serveur ne sert pas

| Écran | Ce que dit la maquette | Champ manquant |
|---|---|---|
| Chantiers | « Commerce » pour un hôtel | `industriel` couvre industrie et commerce : l'hôtel s'écrit « Industrie » |
| Chantiers | « Crochets : 3 demandés » | la quantité demandée par pièce |
| Fiche | « M. Bennani » | la civilité |
| Fiche | puissance de l'onduleur | présente dès que la fiche produit porte `ac_kw` ; vide au chantier 69 |
| Planning | pose sur deux jours avec le détail de chaque jour | le remède ne porte pas ce détail |
| Planning | état de commande d'une pose à placer | l'état de commande |

## Limites connues

- Planning : avec une quatrième ligne (personne seulement proposée), il reste 17 px à faire défiler
  dans la grille.
- Réception : la notice n'est pas une ligne (D-CHL5-45 b), la simulation montre donc cinq pièces ; la place
  de la sixième existe. Pendant la saisie d'une réserve, ses précisions serrent la liste (déjà le cas avant).
- « Dicter » est absent des navigateurs sans reconnaissance vocale ; « Créer maintenant » n'est là que
  si le serveur accepte ce geste de ce compte.

## À vérifier sur le produit réel

- Les mesures viennent d'un rendu local au navigateur avec des réponses simulées ou enregistrées, avant la
  dernière fusion. Rien n'a été rejoué sur la pile de revue.
- « Dicter » avec un vrai micro sur la tablette.
- La phrase dorée du message WhatsApp : aucune entrée de ce genre dans les données réelles vues.
