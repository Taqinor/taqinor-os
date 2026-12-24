# Réception, lot 3, tour 1 : PROCHE (lot 2 : PROCHE)

`/chantiers/reception?id=75` (CHT-202612-0008, Chraibi, Rabat, « Installé »), 1180×820, pile chl5, horloge du navigateur jeudi 24/12/2026 10:30.
Profils : rev_responsable, rev_directeur, rev_technicien. « Avant Installé » jugé sur le chantier 69 (« Planifié »). Captures : `preuve-1/Reception-*.png`, toutes regardées.

**Verdict.** L'écran a la composition de la maquette : en-tête, quatre temps sur une ligne, deux colonnes, zone de signature et bouton doré. Il n'est pas FIDÈLE :
la page ne prend pas la hauteur de la fenêtre (bande bleutée de 40 px, ou contenu coupé et inatteignable selon le chantier), et la colonne « Remis au client » n'a ni les mêmes lignes ni le bouton « Créer maintenant ».

## Écarts qui comptent
| n° | type | mesure | où |
|---|---|---|---|
| 1 | a | La page a la hauteur de son contenu, pas celle de la fenêtre : 780 px sur 820, d'où une **bande bleutée de 40 px** en bas (120 px en 1440×900) ; les cartes finissent à y = 764 contre 804. **Cause prouvée** : `align-self: flex-start` de la règle de base reste actif sur la page posée en `fixed`. Avec `align-self: stretch` injecté dans le navigateur : page 0 à 820, pied à 784, plus de bande, et la liste des pièces défile (376 visibles pour 567). | `71-reception.css`, `.chantiers-v2.ch-reception` (base et bloc `min-width: 961px`) |
| 2 | a | Même cause, effet inverse : sur le chantier 69 (Directeur) la page fait 898 px, coupée à 820. « Aucune autre réserve » (y 801 à 862) et « Aperçu du procès-verbal (PDF) » (822 à 866) sont hors fenêtre, et la molette n'y mène pas. Voir G1. | idem |
| 3 | a | « Remis au client » : 4 lignes et un tiroir « Autres pièces du dossier 1 sur 3 », contre 6 lignes. « Notice simple d'utilisation » et « Numéros de série » manquent (c). Lignes de 44 px contre 49. Une ligne grise en plus, coupée : « Garantie non renseignée : Panneau mono 550W, Onduleur hy… ». | colonne de droite |
| 4 | a | Le compteur dit « 1 sur 6 » mais **aucune case visible n'est cochée** : la pièce comptée (« Dossier réglementaire loi 82-21 · Non concerné ») est cachée dans le tiroir. | idem |
| 5 | a + c | Carte « Identifiants de l'application » sans « Créer maintenant » : 62 px de haut contre 90 environ. La ligne attend un geste que l'écran n'offre pas. | idem |
| 6 | a + c | En-tête : « mercredi 16 déc. » est la date de la POSE, sans étiquette, sous le titre « Réception » ; la maquette y met le jour de la réception. Le client lit une fausse date de réception. | en-tête |
| 7 | a | Réserve : « Lever » et « Retirer » (souligné comme un lien, dans un bouton) au lieu de « Modifier » ; carte de 97 px à deux réserves (108 à une seule, comme la maquette). « Ajouter » à la place de « Dicter ». | liste des réserves |
| 8 | a | Note sous le bouton : 13 px contre 14, et autre message. Maquette : ce que le client reçoit après signature et le solde. Réel : « Deux temps : le procès-verbal… · à facturer : Solde. » plus un lien PDF. | bas de la colonne de droite |

Écart mineur : « · 1 onduleur » en plus dans l'en-tête.

## Clés non servies (c)
- Durée de garantie des panneaux et de l'onduleur : aucune clé. Les lignes restent « à renseigner ».
- Date prévue de réception : aucune clé (`date_pose`, `date_pose_fin`, et `date_reception` à null).
- « Notice simple d'utilisation » et « Numéros de série 15 sur 15 » : aucune source.
- Création de l'accès à l'application, modification d'une réserve, note dictée sur une réserve du chantier : aucune route (rapport du constructeur).
- `reserves/` et `reception/` : 404 pour le Technicien sur les chantiers 68, 69 et 70, qu'il peut pourtant ouvrir (voir G2).

## Données semées (b), non comptées
Recette vide (carte de 114 px contre 240, étape 1 en cours, donc pas de pastille « en cours » sur les réserves), `garantie_installation_mois` et `civilite` à null (« Omar Chraibi » sans « M. »), aucune photo, échéance au 28 déc.,
file d'envoi vide (« 2 à envoyer » omis, normal). Les chantiers 76 et 77 sont « Réceptionné » sans acte signé : l'écran y propose encore « Faire signer la réception ».

## Sort des écarts du lot 2
| n° | sort | preuve |
|---|---|---|
| 1 (colonne gauche qui défile) | réglé sur 75 | « Aucune autre réserve » à y 683 à 744, visible ; hors fenêtre sur 69 (écart 2) |
| 2 (colonne droite, note coupée) | partiel | entière sur 75 ; coupée sur 69 et dès qu'on ouvre « Autres pièces » |
| 3 (880 px et bande bleutée) | partiel | document à 820, mais bande de 40 px |
| 4 (en-tête) | partiel | titre, équipe et « Tout est enregistré sur la tablette » bons ; la date est celle de la pose |
| 5 (forme des réserves) | réglé en grande part | carte bordée, place de photo de 80 px, responsable, échéance ; reste l'écart 7 |
| 6 (Remis au client) | partiel | garanties en tête, carte or ; restent les écarts 3 à 5 |
| 7 (étape 1 sur 3 lignes) | réglé | 4 temps, une ligne d'état chacun, 92 px |
| 8 (Photo, Dicter, recette) | partiel | Photo présent ; Dicter absent (c) ; recette vide (b) |

## Défauts de geste
| n° | gravité | gestes et constat | capture |
|---|---|---|---|
| G1 | haute | Responsable ou Directeur, chantier 75 : clic sur « Autres pièces du dossier ». La page passe à 1029 px et **« Faire signer la réception » sort de la fenêtre** (y 826 à 882). La molette ne bouge rien ; au clavier le bouton prend le focus mais reste invisible. Seule issue : replier le tiroir. Même cause que l'écart 1. | `geste-autres-pieces-molette`, `geste-autres-pieces-clavier` |
| G2 | haute | Technicien, chantiers 68, 69, 70 : `reserves/` et `reception/` répondent 404, et l'écran affirme en vert « 2 Réserves : Fait · aucune » et « Aucune réserve notée ». Il devrait dire qu'il n'a pas pu les lire. Sur ces trois chantiers la date et l'équipe manquent aussi. Sur le 73, tout répond. | `technicien-planifie`, `technicien-70` |
| G3 | moyenne | Directeur, chantier 69 : après « Annuler » au dialogue de passe-outre, le refus du serveur s'ajoute SOUS le lien PDF, hors de la fenêtre (page à 1016 px). À l'écran, rien ne semble s'être passé, et « Aucune autre réserve » descend à y 919. | `geste-directeur-apres-annuler` |
| G4 | moyenne | « Saisir les essais (fiche du chantier, onglet Jalons) » ouvre la fiche en haut, pas l'onglet Jalons (onglet actif : « Aperçu », replié). Il faut encore « Ouvrir les jalons ». Joué deux fois, même résultat. | `geste-saisir-essais` |
| G5 | moyenne | « Aucune autre réserve » : aucun effet visible. Le focus part vers les documents sans contour, l'étape 2 reste « 2 ouvertes ». | `geste-aucune-autre` |
| G6 | basse | Directeur avant « Installé » : la phrase « Vous pouvez la faire signer » est dans le même pavé rouge qu'un refus, au-dessus d'un bouton actif. | `directeur-planifie` |
| G7 | basse | Technicien, chantiers 69 et 70 : « Réception des travaux · Brouillon — le PDF porte la mention PROJET », jargon sans utilité pour lui. | `technicien-70` |

## Points demandés
- **(a) Avant « Installé » : OK.** Responsable : bouton et zone éteints, « La réception n'est pas encore possible : le chantier est à l'étape « Planifié ». Elle se fait avec le client une fois la pose terminée (étape « Installé »). »
  Directeur : bouton actif, « Continuer », le serveur répond 409 et « Passer outre en tant que directeur ? » s'ouvre ; annulé. L'acte 4 est resté « brouillon », `emis_le` null.
- **(b) Retirer : OK.** Motif vide refusé en mots clairs ; avec motif, 200. L'étape 2 passe à « 1 ouverte », « 1 réserve notée », et cela tient après rechargement. La réserve retirée n'a plus aucun bouton (« Retirée le 24 déc. par Responsable · motif : … »),
  mais **pour la lire il faut cliquer « 1 retirée »** : elle n'est pas visible d'emblée. Journal de la fiche : ligne « Réserve retirée (saisie par erreur) … par Responsable ».
  Fiche (vue d'ouverture), liste par étape et Aujourd'hui n'affichent **aucun compte de réserves, ni avant ni après** : rien n'y compte à tort, mais il n'y avait rien à décompter.
- **(c) Photo : bouton OK, envoi non vérifié.** Il ouvre le choix d'image ; dans la ligne d'ajout il devient « Photo prête ». Sur une réserve, l'envoi part (`POST records/attachments/`) ; je l'ai bloqué (écriture non permise), l'écran dit « Action impossible pour le moment. Réessayez. ».
- **(d) Technicien : OK pour la signature et les montants, retrait non prouvé.** Aucun « Retirer » à l'écran, mais aucun de ces chantiers n'affiche de réserve : l'absence du bouton n'est donc pas démontrée. Signature éteinte, aucun montant (chantiers 68, 69, 70, 73), PDF « Version sans montant ». Le 75 lui est fermé (404 dit clairement).

## Ce qui est bon et ne doit pas casser
Géométrie de l'en-tête et des quatre temps, zone de signature de 96 px, bouton doré de 56 px, dialogue de retrait avec motif, montant exact (24 300 DH, égal à la fiche), 390 px sans débordement horizontal, aucune erreur de console pour le Responsable et le Directeur à l'ouverture.

## Seule donnée changée sur la pile
Chantier 75, réserve 2 (« Étiquetage du tableau AC à compléter ») retirée, motif « Saisie en double (essai du relecteur) ». Tout le reste des écritures était bloqué, sauf la demande d'émission du 69, refusée par le serveur.

## À vérifier
- Réponse réelle du serveur et affichage de la vignette après l'envoi d'une photo.
- Technicien devant une réserve ouverte (absence de « Retirer ») et sur un chantier « Installé » : aucun ne lui est ouvert dans le semis (68, 69, 70 et 73 seulement).
- Compte de réserves dans l'onglet Jalons de la fiche : mes captures l'ont pris encore en chargement.
- Carte « vérifié ensemble » remplie (6 essais) et ses 240 px : semer une recette.
- Hors écran : la fiche du 75 dit « Équipe Youssef » dans le héros et « équipe à choisir » dans « Prêt à poser ? ».
