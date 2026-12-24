# Fiche du chantier — verdict du tour 6 : PROCHE

Pile http://127.0.0.1:5261, code servi `3d3e6c5a8` (attendu `3d3e6c5a89`), horloge figée au jeudi 24/12/2026 10:30, 1440×900 puis 390×844. Profils demo_admin, rev_directeur, rev_responsable, rev_technicien, rev_technicien2, rev_commercial, rev_adminventes. Chantiers 69 à 82. Captures : `../preuve-6/Fiche-*.png`.

**En trois lignes.** La forme tient au gabarit (69 à 1440 : 2,5 px d'écart au plus) et presque tout le tour 5 est réglé, dont « Acompte reçu », sans régression.
Un point majeur bloque : la fiche d'un client qui a demandé à ne plus être contacté (81) offre « Appeler » et « WhatsApp » actifs, sans un mot.
Trois points moyens bloquent aussi : « Renseigner le dossier réseau » sans bouton, le menu « … » hors de l'écran au téléphone, la réserve illisible pour le Technicien. Tout est fermable par le code.

## Ce qui sépare de FIDÈLE (liste exacte)

| Id | Gravité | Ce qu'on voit | Attendu | Qui ferme |
|---|---|---|---|---|
| T6-1 | **majeur (bloque)** | 81 (contact refusé) : « Appeler » (tel:) et « WhatsApp » (wa.me) actifs, aucune raison écrite, et la prochaine action dit « Demander l'acompte ». Vu par admin, directeur, responsable, Admin Ventes, à 1440 et 390 | aucun lien de contact, et une raison lisible à leur place | fermable par le code |
| T6-2 | **moyen (bloque)** | 69 et 71 : la prochaine action est « Renseigner le dossier réseau — À faire par le responsable du chantier. », sans bouton, même pour le Responsable. Le champ existe, mais tout en bas : « Tout le détail » › Aperçu › « Dossier réglementaire (loi 82-21) » | un bouton doré qui ouvre ce champ (le bouton doré de la maquette manque ici) | fermable par le code |
| T6-5 | **moyen (bloque)** | À 390, le menu « … » s'ouvre hors de l'écran à gauche sur 76, 78, 79, 81 et 82 : de −164 à 60 px, il ne reste que « du ». « Annuler ce chantier… » s'y trouve, illisible. Correct sur les 9 autres | menu entier dans l'écran | fermable par le code |
| T6-4 | **moyen (bloque)** | Technicien, 73 : la réserve « Onduleur à refixer, retenue de 900 DH » devient « [montant réservé au bureau] » en entier (fil, Jalons, historique, aperçu de l'acte). Elle est confiée à son équipe, « à lever pour le 15 janv. », et il ne peut pas savoir quoi faire | cacher le seul montant : « Onduleur à refixer, retenue de [montant…] » | fermable par le code |
| T6-3 | mineur | 82 : la carte dit « Client sans nouvelle depuis 9 jours » ; le bandeau de la fiche dit seulement « Acompte attendu » | la même alerte sur la fiche | fermable par le code |
| T6-6 | mineur | La miniature du fil ne s'ouvre pas au clic ; il faut passer par « Photos » | la photo en grand | fermable par le code |
| F-10 | mineur | Fenêtre « Replanifier » à 1440 : « Technicien / Garder le technicien actuel », et la journée déplacée n'est pas nommée. À 390 elle est juste | les mots de 390 | fermable par le code |
| F-12 | mineur | 80 : « Planifié » reste sans mention ; de même les étapes à venir de 78, 81, 82 | une mention, ou « à fixer » | fermable par le code |
| Fil | mineur | Le même passage est écrit deux fois : « Chantier passé à Planifié, date de pose à fixer » et « Le chantier passe de « Matériel commandé » à « Planifié » » (69 à 77), et « date de pose à fixer » reste sur des chantiers datés | une ligne | fermable par le code |
| D-1 | mineur | « Industriel / Commercial » sur la fiche, « Professionnel » sur la carte (72, 73, 77, 79) ; « Agricole (pompage) » contre « Pompage agricole » (74, 80) | un seul mot | **décision de Reda** |

Preuves : T6-1 `Fiche-responsable-81-1440`, `Fiche-adminventes-81-1440`, `Fiche-admin-81-1440` ; T6-2 `Fiche-responsable-69-1440`, `Fiche-responsable-69-390`, `Fiche-admin-69-apercu-1440` ; T6-5 `Fiche-directeur-82-menu-390`, `Fiche-responsable-81-menu-390`, à comparer à `Fiche-responsable-69-menu-390` ; T6-4 `Fiche-technicien-73-1440`, `Fiche-technicien-73-t-Jalons-1440`, `Fiche-technicien-73-apercu-acte1-1440` ; T6-3 `Fiche-responsable-82-1440` ; T6-6 `Fiche-directeur-78-vignette-clic-1440` ; F-10 `Fiche-admin-73-replanifier-1440` ; F-12 `Fiche-admin-80-390`.

## Les 16 points du tour 5 : 12 RÉGLÉ, 2 PARTIEL, 2 NON FAIT, 0 RÉGRESSION

| Point | Sort | Vu à l'écran |
|---|---|---|
| F-1 fil pendant le chargement | RÉGLÉ | « Chargement du fil… » ; erreur simulée : « Le fil n'a pas pu être chargé. » et « Réessayer », qui le ramène |
| F-2 « Acompte reçu » | RÉGLÉ | 75 : 24 300 DH (encaissé 56 700). 76 : 21 000 DH (encaissé 49 000). Même chiffre pour le Responsable et l'Admin Ventes sur 75 |
| F-3 « Replanifier la pose » à 390 | RÉGLÉ | Dans « … » sur 72 et 73 ; journée nommée, date préremplie |
| F-4 bandeau = carte | RÉGLÉ | 69, 73, 75, 80. Un cas neuf manque : T6-3 |
| F-5 réceptionner avec réserves | RÉGLÉ | Les 2 réserves nommées dans la fenêtre ; non confirmé |
| F-6 réserves nommées dans Jalons | RÉGLÉ | Bloc en tête à 1440 et 390, moins d'une seconde après l'ouverture |
| F-7 pied à 390 | RÉGLÉ | « Mettre à jour » et « Fermer » |
| F-8 Article 33 | RÉGLÉ | Case toujours là ; zone tactile non remesurée ce tour |
| F-9 « Émettre » du Technicien | RÉGLÉ | Un seul bouton (Livraison), à 1440 et 390. La Réception n'a que l'aperçu ; la raison n'est pas écrite |
| F-10 fenêtre Replanifier à 1440 | PARTIEL | Date préremplie ; mots et journée non repris |
| F-11 frise à 390 | RÉGLÉ | Liste compacte de 7 lignes |
| F-12 80 | NON FAIT | Voir plus haut |
| N-1 coche verte du dossier réseau | RÉGLÉ | « à renseigner », anneau ambre |
| N-2 « Photos 0 » avec des photos | RÉGLÉ | 73 : « Photos 4 » avec 3 photos client à relire ; sans photo, pas de nombre |
| D-1 vocabulaire | NON FAIT | Attend Reda |
| Phrases du fil | PARTIEL | L'invite n'est plus coupée à 390 (« Écrire une note… ») ; le doublon reste |

## Contre-vérifications demandées
- Fil jamais « Rien dans le fil » en chargement : TENU. « Acompte reçu » : TENU. « Replanifier la pose » à 390 sur 72 et 73 : TENU.
- « Émettre » du Technicien, un seul, acte sans montant : TENU. Les deux aperçus lus : aucun prix, « PROJET — DOCUMENT NON ÉMIS ». Rien n'a été émis.
- « Supprimer » une intervention, Directeur : TENU (P45-03). La confirmation nomme type, date et état ; arrêté là, refermé par « Garder », 4 lignes toujours présentes.
- État de chaque intervention et confirmation d'annulation : TENU (P45-05). Colonne « État » ; type, date et état nommés, motif obligatoire ; non confirmé.
- « Ouvrir le planning » absent chez le Technicien : TENU sur ses trois chantiers (69, 70, 73). Absent aussi chez l'Admin Ventes sur 11 chantiers (P45-07, côté fiche).
- Texte libre avec montant chez le Technicien (P45-01) : montant caché, mais trop (T6-4).
- Photo non permise à l'Admin Ventes (P45-06) : TENU, « Photo non accessible » au lieu d'une image cassée (73, 78).
- 81 sans lien de contact : **NON TENU** (T6-1).
- 82, « la carte doit le dire » : TENU sur la carte ; la fiche ne le dit pas (T6-3).

## Tâche de fidélité ACHT1401 : TENUE À L'ÉCRAN
- « à facturer » est un lien : il ouvre la vente, sur la ligne encadrée du bon devis, avec « Facturer… » (`Fiche-responsable-69-facturer-lien-1440`).
- Déposer une photo : contour pointillé au survol, dépôt réussi, ligne « 1 photo ajoutée », toujours là après relecture (`Fiche-directeur-78-survol-1440`, `-78-relu-1440`).
- Vignettes : 44×44 mesurés.
- « Le client a confirmé — en attente — Noter l'appel » : présent ; fenêtre claire, non confirmée.
- Bandeau « En cours » (72, 73) : bloc bleu nuit « Terminer la pose — À faire sur place, par l'équipe de pose. ».

## Forme au gabarit
- 69 à 1440 : textes communs à 1,6 px, largeurs à 2,5 px. Non comptés : pastilles « Matériel » (+27,9 px) et « Photos » (+13,3 px), compteurs plus courts ; « en attente » (−86 px), « Noter l'appel » est à côté. Le bouton doré manque : T6-2.
- Aucun débordement horizontal à 1440 ni à 390, hors le menu de T6-5.

## Ce qui est bon, à ne pas casser
- Chargement, erreur et « Réessayer » du fil ; dépôt de photo ; « Photo non accessible ».
- Fenêtres de suppression, d'annulation et de réception ; bloc « Réserves ouvertes » ; « Replanifier » à 390.
- Le lien « à facturer » jusqu'à la bonne ligne.
- Le cloisonnement : Technicien sans aucun montant ; chantiers des autres « introuvable » (Technicien, Technicien 2, Commercial).

## Non essayé, ou à vérifier
- Émettre, signer, confirmer « Réceptionné », noter l'appel, enregistrer une date, supprimer ou annuler : interdit ou base partagée.
- 81 chez le Technicien : chantier introuvable pour lui, donc non vu.
- Commercial et Technicien 2 : aucun chantier à eux parmi ceux essayés (69, 81 ; 69, 73, 74, 75, 81) ; seul le refus est vu.
- P45-02 (Planning) et P45-04 (article 4 de l'acte de livraison, version du Directeur) : non rejoués ici.
- À vérifier : l'écran Réception de 73 (Technicien) dit « Dossier réglementaire loi 82-21 : non concerné » quand la fiche dit « à renseigner ».

## Données
- **Changé par moi** : une photo d'essai, `essai-relecteur-t6.png`, ajoutée au chantier 78 (Directeur), avec sa ligne au fil. Non retirée. Plus les journaux automatiques de connexion.
- Toute autre écriture était bloquée dans mon navigateur ; aucune n'a été tentée.
- Pas de moi : dates de pose de 72, réserves, photos et checklist de 73, réserve ajoutée puis retirée sur 75, étapes avancées puis reculées sur 78.
