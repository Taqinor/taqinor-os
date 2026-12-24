# Tour 6 : « Aujourd'hui » (accueil du module Chantiers, 1440 x 900)

Pile chl5, le 24/12/2026 de 11:03 à 11:16. Code servi : 3d3e6c5a8 (marque de la pile ; les trois fichiers de l'écran sont identiques à la tête du dépôt ; le contenu du serveur est déduit du journal de construction).
Profils : demo_admin, rev_directeur, rev_responsable, rev_adminventes, rev_technicien, rev_technicien2, rev_commercial.
Captures : `lot3/preuve-6/Aujourdhui-*.png`. Maquette au-dessus, réel dessous : `Aujourdhui-cote-a-cote.png`.
D'autres relecteurs déplaçaient des poses en même temps (Riad Fassi le 25 puis le 26, Hôtel Al Kasbah replanifié à 11:12) : les chiffres de deux captures peuvent différer pour cette raison.

## Verdict : PROCHE

La forme est celle de la maquette : cartes, panneaux, rail et boutons tombent au même endroit.
Le seul point majeur du tour 5 (WhatsApp sans destinataire) est réglé.
Ce qui empêche FIDÈLE : deux points moyens de contenu, et la règle « Prêts à poser » d'un chantier complet mais sans date.

## Sort des points du tour 5 : 8 RÉGLÉ, 1 PARTIEL, 0 NON FAIT, 0 RÉGRESSION

| Point | Sort | Ce qui a été vu |
|---|---|---|
| AU4-2 WhatsApp sans destinataire | RÉGLÉ | Omar Tazi, Riad Fassi, Ferme Aït Lahcen, Villa El Amrani, Boulangerie Nour, Maison Sans Nouvelle : le lien servi porte un numéro, le message porte le montant de l'acompte (`dlg-*.png`). Lien lu, jamais ouvert |
| AU4-8 le compte ne nomme pas tout | RÉGLÉ | « 15 dont 10 à l'heure, 4 à régler et 1 en retard » : 10 + 4 + 1 = 15. Après le déplacement de Kasbah : 11 + 4 + 0 = 15 |
| AU4-10 « prêt » ici et au Planning | **PARTIEL** | Aujourd'hui les deux écrans disent la même chose : 0 prêt ici et sur Chantiers, aucune carte « Prête » au Planning. Mais Villa Idrissi attend désormais son dossier réseau : le cas du tour 5 (complet, sans date) n'existe plus dans la pile, il n'a pas pu être rejoué. Voir point 3 |
| AU4-16 « Commander les manques » muet | RÉGLÉ | « Préparation… » et bouton inactif dès le premier relevé (35 ms), jusqu'au dialogue |
| AU4-17 sortie de la réception | RÉGLÉ | Échap, flèche et retour du navigateur ramènent à l'accueil (Directeur et Admin Ventes) |
| AU5-1 bandeau de refus de l'Admin Ventes au Planning | RÉGLÉ | Aucun message, aucun refus du serveur sur ce trajet (`planning-rev_adminventes.png`) |
| AU5-2 ligne sans bouton (Admin Ventes) | RÉGLÉ | Toutes ses lignes ont un bouton. La ligne d'origine (« client pas encore confirmé ») n'existe plus dans la pile |
| AU5-3 Riad Fassi sur trois lignes | RÉGLÉ | Deux lignes : le conflit, puis acompte et matériel ensemble ; « 2 articles manquent » dit une fois |
| AU5-4 cinquième carte coupée | RÉGLÉ | Cinq cartes, dont « 8 points à faire », entières (`argent-rev_directeur.png`) |

Points déjà réglés au tour 5 : revus, tenus (AU4-1, 3, 4, 6, 7, 9, 11, 12, 14, 15), sauf **AU4-5, qui se rouvre avec un autre chantier** (point 1). AU4-13 : plus de cas.

## Ce qui sépare de FIDÈLE, liste exacte

### Majeur
Aucun.

### Moyens
1. **AU6-1. Youssef Bennani est « à régler » partout, sauf dans « À régler maintenant ».** **Fermable par le code.**
   Vu : sur Chantiers et sur sa fiche, triangle rouge « Pose lun. 28 déc., dossier réseau à renseigner », prochaine action « Renseigner le dossier réseau » (`chantiers-rev_directeur.png`, `fiche69-rev_directeur.png`). Sur l'accueil, aucune ligne ne le dit ; il n'y est que dans l'argent et dans les 7 jours (`reel-rev_directeur.png`).
   La carte noire annonce « 4 à régler ». Les quatre chantiers rouges du tableau, hors retard, sont Omar Tazi, Riad Fassi, Ferme Aït Lahcen et Bennani : le quatrième ne se trouve pas dans la liste.
   Attendu : une ligne rouge « Pose prévue le 28 déc., dossier réseau à renseigner » avec « Ouvrir la fiche ». Effet : la pose de dans quatre jours a un blocage que l'accueil tait.
2. **AU6-2. Le technicien ne voit pas son vrai programme.** **Fermable par le code.**
   Vu avec Hamza Chef (rev_technicien), à la même minute : son Planning montre Omar Tazi aujourd'hui, Riad Fassi samedi (pose) et dimanche (raccordement) (`planning-rev_technicien.png`). Son accueil ne montre ni Omar Tazi dans « Sur le terrain », ni Riad Fassi dans « Les 7 prochains jours » ; dimanche n'existe pas (`reel2-rev_technicien.png`).
   Pire, samedi il lit « Usine Atlas Plast, jour 4 (à déplacer) », alors que le bureau lit « Riad Fassi, pose (à déplacer) » : l'accueil lui désigne le mauvais chantier.
   Attendu : les mêmes sorties que son Planning, et le même chantier à déplacer que le bureau.
3. **AU4-10, reste. Un chantier complet mais sans date est-il « prêt à poser » ?** **Demande une décision de Reda.**
   La maquette dit oui (« 1 chantier. Villa Idrissi : matériel complet, acompte reçu, date à fixer »). Le Planning appelle ce chantier « Prête ». Par lecture du code, non vu à l'écran : l'accueil ne compte que les chantiers qui ont aussi date, équipe et accord du client ; il redirait donc « 0 » en face de « Prête » dès que le dossier d'Idrissi sera en règle.

### Forme
4. **AU6-3. Client opposé : le bouton est proposé, le refus n'arrive qu'après l'appui.** **Fermable par le code.** Villa Opposée, « Voir le détail » : « Demander l'acompte » comme pour les autres ; après l'appui, « Contact refusé : la personne a demandé à ne plus être contactée » prend sa place, sans lien (`opposee-fin-rev_directeur.png`). Attendu : le motif d'emblée.
5. **AU6-4. Pied de « Prêts à poser » inexact.** **Fermable par le code.** « 9 à poser, un point manque à chacun : acompte, matériel, date, client… » : Villa Idrissi en a deux (dossier, date), Riad Fassi quatre ; et le dossier réseau, qui manque aux quatre fiches ouvertes parmi les neuf, n'est pas nommé. Trois lignes au lieu de deux dans la maquette.

Non comptés : « Nouveau chantier » absent (D-CHL5-12), « Livraison du matériel » due dès « Matériel commandé » (D-CHL5-23), « payées » au lieu de « facturées » (AU4-3), données de la pile.

## Tâche ACHT1402 : TENUE À L'ÉCRAN pour les écarts qu'elle nomme

- Titre du dialogue décollé du bord, « Replanifier la pose » quand une date existe, « Donner des nouvelles » en vrai dialogue (vu pour la première fois, `dlg-SansNouvelle-rev_directeur.png`), carte noire de 500 px, frise sur une ligne, « Voir le planning », titre de l'onglet.
- Plus de « déc.. » sur l'accueil, libellés courts sur une ligne, compte complet.
- « Fixer la réception » reste un lien vers l'écran de réception : gardé, raison écrite dans le fichier.
- Réserve : prise au mot (« PROCHE sans écart nommé »), elle attend encore les points 1 à 5 ; aucun n'est dans sa liste.

## Contre-vérifications demandées

| Point | Résultat |
|---|---|
| Admin Ventes | OK : page entière, montants, un bouton par ligne, Planning sans message |
| « Demander l'acompte » avec destinataire | OK : 5 chantiers sur 5 essayés par le Directeur ; dialogue revu avec le Responsable |
| Chantier 81, client opposé | OK : le serveur refuse (409), aucun dialogue, aucun lien, motif lisible ; mais voir point 4 |
| « Aucun numéro de contact » | NON VÉRIFIÉ : tous les chantiers de la pile ont un numéro |
| « N dont… » nomme tout | OK |
| « prêt » comme au Planning | PARTIEL : voir point 3 |

## Ce qui est bon et ne doit pas être cassé

- 18 tranches, somme refaite = 1 384 420 DH = la carte, pour admin, directeur, responsable et Admin Ventes.
- Technicien : aucun montant à l'écran ni dans les réponses du serveur relevées.
- Rouges avant ambres, une ligne par conflit, deux conflits ici et deux au Planning.
- « Commander les manques » montre les deux articles et ne prépare que des brouillons.
- Client sans nouvelle : 9 jours ici et sur la carte Chantiers.
- Recherche Ctrl K, retours depuis fiche et Planning, aucune erreur de console sur l'accueil, page sans défilement.

## À vérifier (non prouvé)

- « Commander les manques » : 10,3 s, 11,7 s puis 8,0 s avant le dialogue (4,7 à 5,7 s au tour 5). La lecture du matériel prend tout ce temps (7,5 à 11,6 s). La pile servait plusieurs relecteurs : à remesurer au calme.
- « Replanifier et prévenir » (Kasbah) : champ de date encore vide sur la capture (`replanifier-rev_directeur.png`), alors qu'il était rempli au tour 5. Peut-être seulement lent à se remplir ; plus rejouable, le chantier a été replanifié par un autre.
- « En route · arrivée vers 09:00 » encore affiché après 11:00, sans dire que l'heure est passée : peut venir des données de départ.

## Hors de cet écran, à transmettre

- Fiche de Villa Opposée : « Appeler » et « WhatsApp » restent des liens actifs, sans un mot sur l'opposition (`fiche81-rev_directeur.png`).
- Planning : « À placer, prêts à poser, sans date » est écrit au-dessus de chantiers qui attendent tous quelque chose (`planning-rev_adminventes.png`).
- Fiche ouverte par l'Admin Ventes : la confirmation de date est refusée (403), sans effet visible.

## Non essayé

Envoi WhatsApp, création des bons, enregistrement d'une date, signature : interdits ou à trop d'effet. Bandeau météo, client sans numéro, chantier complet sans date, liste vide d'un directeur : aucun cas dans la pile.
Commercial : l'accueil lui répond « Accès refusé (403) », comme au tour 5 ; non compté.

## Ce que j'ai changé dans la base

Rien. Connexions seulement ; chaque dialogue fermé par Échap. Ni commande, ni date, ni message, ni signature. Aucun fichier du produit modifié.
