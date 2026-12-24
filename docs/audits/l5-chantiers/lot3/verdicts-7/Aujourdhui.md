# Tour 7 : « Aujourd'hui » (accueil du module Chantiers, 1440 x 900)

Pile chl5, le 24/12/2026 de 12:30 à 12:53. Code servi : ff56ad77f (journal de construction ; fichiers de l'écran identiques à la tête du dépôt).
Profils : demo_admin, rev_directeur, rev_responsable, rev_adminventes, rev_technicien, rev_technicien2, rev_commercial.
Captures : `lot3/preuve-7/Aujourdhui-*.png`. Maquette au-dessus, réel dessous : `Aujourdhui-cote-a-cote.png`.
D'autres relecteurs agissaient en même temps (Riad Fassi le 26, le 25, puis le 26 ; Équipe Hamza rentrée au dépôt entre 12:43 et 12:44 ; Villa Idrissi placée au 30 déc. avant 12:48) : les chiffres de deux captures peuvent différer pour cette raison.

## Verdict : PROCHE

La forme est celle de la maquette, aucun bloc n'est déplacé de plus de 4 px sur les mesures relevées.
Aucun majeur. Cinq points moyens empêchent FIDÈLE : deux du tour 6 non faits ou à moitié faits, la règle « prêt », un point revenu, un nouveau.

## Sort des points du tour 6 : 1 RÉGLÉ, 2 PARTIEL, 2 NON FAIT

| Point | Sort | Ce qui a été vu |
|---|---|---|
| AU6-1 Bennani sans ligne | **NON FAIT** | Voir point 1. Un deuxième chantier est dans le même cas |
| AU6-2 programme du technicien | **PARTIEL** | Plus de « (à déplacer) » : réglé. Omar Tazi et Riad Fassi manquent toujours : voir point 2 |
| AU4-10 « prêt » ici et au Planning | **NON FAIT**, et maintenant visible | Voir point 3 |
| AU6-3 client opposé (81) | **PARTIEL** | Bouton désactivé avec le motif écrit dessous, sans appui (`re-opposee.png`), mais seulement au bout de 6 secondes : voir point 6 |
| AU6-4 pied de « Prêts à poser » | RÉGLÉ | « 9 à poser, aucun n'a tout : acompte, matériel, dossier réseau, date et équipe, accord du client » ; 4 + 2 + 3 = 9 |

Points réglés au tour 6, revus : AU4-2, 4-8, 4-16, AU5-2, 5-3, 5-4 tenus. AU4-17 : la réception s'ouvre, le retour n'a pas été rejoué.
**AU5-1 : RÉGRESSION** (point 4).

## Ce qui sépare de FIDÈLE, liste exacte

### Majeur
Aucun.

### Moyens
1. **AU6-1. Un chantier « à régler » n'est pas dans « À régler maintenant ».** **Fermable par le code (serveur).**
   Youssef Bennani : triangle rouge « Pose lun. 28 déc., dossier réseau à renseigner » sur Chantiers et sur sa fiche (`chantiers-rev_directeur.png`, `fiche69-rev_directeur.png`). Aucune ligne sur l'accueil, quel que soit le profil du bureau (`reel-rev_directeur.png`).
   À 12:48, Villa Idrissi, placée au 30 décembre, devient rouge pour la même raison (`re-chantiers.png`) : la carte noire passe de « 4 à régler » à « 5 à régler », la liste ne bouge pas (`re-equipes.png`). Deux des cinq chantiers annoncés sont introuvables.
   Attendu : « Pose prévue le 28 déc., dossier réseau à renseigner », avec « Ouvrir la fiche ».
2. **AU6-2, reste. Le technicien ne voit pas tout son programme.** **Fermable par le code (serveur).**
   Hamza Chef, à 12:39. Son Planning : Omar Tazi aujourd'hui, Riad Fassi vendredi (pose) et dimanche (raccordement) (`planning-rev_technicien.png`). « Ma journée » : « Aujourd'hui · Omar Tazi », « Demain · Riad Fassi » (`ma-journee-rev_technicien.png`).
   Son accueil : seulement l'Usine Atlas aujourd'hui, vendredi et samedi ; pas de dimanche (`reel2-rev_technicien.png`). La même page lui signale pourtant deux conflits avec Omar Tazi et Riad Fassi.
3. **AU4-10. « Prêt » n'a pas le même sens ici et au Planning.** **Demande une décision de Reda sur la règle, puis se ferme par le code.**
   À 12:35, accueil « 0 chantier » et filtre « Prêts à poser 0 » ; au Planning, « Villa Idrissi, Prête : matériel et acompte en règle » (`planning-rev_directeur.png`) ; sur sa fiche, « 2 sur 4 », dossier réseau à renseigner (`fiche71-rev_directeur.png`). La maquette compte ce chantier comme prêt, date à fixer.
4. **AU5-1, revenu. Admin Ventes : « Accès réservé aux rôles du module. » sur le Planning ouvert depuis l'accueil.** **Fermable par le code.**
   Deux messages l'un sur l'autre, trois fois sur trois (`planning-rev_adminventes.png`, `re-planning-adminventes.png`). Le Planning s'ouvre pourtant en entier. Deux lectures refusées (403) : les interventions des chantiers 68 et 70. Le défaut est sur le Planning, mais trois lignes de cet accueil y envoient ce profil.
5. **AU7-1 (nouveau). La page dit deux choses contraires d'une équipe rentrée.** **Fermable par le code (écran).**
   Carte « Équipes sorties » : « Équipe Hamza : pas encore en route ». Panneau du milieu, même instant : « Équipe Hamza, Rentré au dépôt » (`re-equipes.png` ; revu avec le Directeur et l'Admin Ventes).
   Effet : chaque soir, on lit que l'équipe n'est jamais partie. Attendu : « Équipe Hamza : rentrée au dépôt ».

### Forme
6. **AU6-3, reste.** Villa Opposée : « Demander l'acompte » reste actif environ 6 secondes après « Voir le détail », puis se désactive et la ligne passe de 65 à environ 120 px. **Fermable par le code** : servir le refus avec la liste, ou garder le bouton en attente.
7. **AU7-2 (nouveau).** Dans « Voir le détail », sept boutons changent de nom sous les yeux, un par un, de « Ouvrir la fiche » à « Facturer sur la fiche », entre 1,3 et 3,6 secondes. **Fermable par le code.**
8. **AU7-3.** À 12:48 : « En route · arrivée prévue à 09:00 », sans dire que l'heure est passée (`re-equipes.png`). **Fermable par le code.** Signalé sans être compté au tour 6 ; l'heure vient des données de départ, le silence sur le retard vient de l'écran.
9. Pied de « Prêts à poser » et, dès qu'une équipe est rentrée, de « Équipes sorties » : trois lignes contre deux dans la maquette. **Fermable par le code** (textes plus courts).

Non comptés : « Nouveau chantier » absent (D-CHL5-12), « Livraison du matériel » due dès « Matériel commandé » (D-CHL5-23), « payées » au lieu de « facturées », données de la pile.

## Tâche ACHT1402 : TENUE À L'ÉCRAN pour les écarts qu'elle nomme

Titre du dialogue décollé du bord, « Replanifier la pose » avec la date remplie, « Donner des nouvelles » en dialogue, carte noire de 500 px, frise sur une ligne, « Voir le planning », titre de l'onglet, plus de « déc.. ».
Réserve : prise au mot (« PROCHE sans écart nommé »), elle attend encore les points 1 à 9.

## Contre-vérifications demandées

| Point | Résultat |
|---|---|
| (a) Bennani a sa ligne | NON |
| (b) Accueil du technicien comme son Planning | NON pour les chantiers manquants ; OUI pour « à déplacer », disparu |
| (c) Chantier 81 désactivé d'entrée, motif lisible | EN PARTIE : motif lisible, mais après 6 secondes |
| (d) Pied de « Prêts à poser » juste | OUI |
| Page ouverte pour l'Admin Ventes | OUI, avec montants et un geste par ligne |
| « Demander l'acompte » avec destinataire | OUI : 5 chantiers, Directeur ; le lien servi porte un numéro et le bon montant. Lien lu, jamais ouvert |
| « Aucun numéro de contact » | NON VÉRIFIÉ : aucun client sans numéro rencontré |

## Ce qui est bon et ne doit pas être cassé

- 18 tranches, somme refaite = 1 384 420 DH = la carte.
- Le compte de la carte noire tombe juste : 10 + 4 + 1, puis 9 + 5 + 1 = 15.
- Aucun montant chez le technicien.
- Rouges avant ambres ; « (à déplacer) » sur Riad Fassi côté bureau, comme la maquette.
- « Commander les manques » : deux articles, brouillons seulement.
- « Donner des nouvelles » dit qu'ouvrir WhatsApp écrit au journal ; « Replanifier » dit que le client n'est pas prévenu seul.
- Fiche de Villa Opposée : « Appeler » et « WhatsApp » désactivés avec le motif (manquait au tour 6).
- Page sans défilement, aucune erreur de console à l'ouverture de l'accueil.

## À vérifier (non prouvé)

- « Commander les manques » : 8,1 s avant le dialogue (un seul relevé, pile partagée).
- Échap depuis une fiche encore en chargement : sans effet pendant les premières secondes, puis ramène bien à l'accueil.
- Ctrl K pressé avant la fin du chargement de l'accueil : ouvre la recherche générale, restée sur « Recherche… » 9 secondes ; une fois l'accueil chargé, le bon champ répond tout de suite.

## Non essayé

Envoi WhatsApp, création des bons, enregistrement d'une date, signature : interdits ou à trop d'effet. Bandeau météo de l'accueil, client sans numéro : aucun cas.
Commercial : « Accès refusé (403) », comme aux tours 5 et 6 ; non compté.

## Ce que j'ai changé dans la base

Aucune donnée métier. Chaque dialogue fermé par Échap ; ni commande, ni date, ni message, ni signature.
Envois automatiques de l'application pendant mes sessions : 3 signalements techniques (`reporting/problemes-client`, Directeur), 1 mesure d'usage et 1 enregistrement d'appareil (Commercial), plus les connexions.
