# Fiche du chantier — verdict du tour 7 : PROCHE

Pile http://127.0.0.1:5261, tête servie `ff56ad77f1`, base neuve, horloge figée au jeudi 24/12/2026 10:30, 1440×900 puis 390×844. Profils demo_admin, rev_directeur, rev_responsable, rev_technicien, rev_technicien2, rev_commercial, rev_adminventes. Chantiers 69 à 82. Captures : `../preuve-7/Fiche-*.png`.

**En trois lignes.** La forme tient au gabarit et les trois gestes manquants du tour 6 sont là : bouton du dossier réseau, menu « … » dans l'écran au téléphone, photo en grand.
Deux points majeurs bloquent : l'Admin Ventes peut encore appeler le client qui a refusé tout contact (81), et le Technicien lit « 900 DH » dans les consignes d'accès.
Deux points moyens bloquent aussi : le masquage des montants laisse passer des sommes et cache des quantités, et l'onglet Photos ment à l'Admin Ventes. Tout est fermable par le code.

## Ce qui sépare de FIDÈLE (liste exacte)

| Id | Gravité | Ce qu'on voit | Attendu | Qui ferme |
|---|---|---|---|---|
| T6-1 (reste) | **majeur (bloque)** | 81, Admin Ventes, à 1440 et 390 : « Appeler » (tel:) et « WhatsApp » (wa.me) actifs, sans motif, dans tous les onglets. Réglé pour les autres profils | les deux boutons éteints avec le motif, comme pour le Responsable | fermable par le code |
| T7-1 (reste de P46-02) | **majeur (bloque)** | 73, Technicien, 1440 et 390 : la carte client dit « badge chez le gardien, retenue de 900 DH, avance DH 900, reste 4 500 à encaisser … gardien 900 DH » (consignes et horaires d'accès) | la consigne sans le montant, comme dans le fil | fermable par le code |
| T7-2 (reste de P46-03) | **moyen (bloque)** | 73, Technicien, fil. Sommes sans « DH » lisibles : « Le client paie 12 000 en espèces », « Il doit encore 3 200 », « Le client doit 5 600 », « Il reste 8 300 sur la facture ». Et des quantités et dates cachées à tort : « Il faut avoir [montant réservé au bureau] câbles », « Remise des [montant…] clés », « Acompte reçu le [montant…] décembre » | les sommes cachées ; quantités et dates lisibles | fermable par le code |
| T7-3 (P46-05) | **moyen (bloque)** | Admin Ventes, onglet Photos (69, 73, 74, 75) : « Accès réservé aux rôles du module. » à chaque ouverture, et « 0 photo · Aucun fichier. À compléter » alors que 75 a une photo (« Photos 1 ») | dire que les photos ne sont pas ouvertes à ce profil ; pas de faux zéro | fermable par le code |
| T6-4 (reste) | mineur | Technicien, aperçu de l'acte de réception de 73 : la réserve entière est remplacée par « Mention portant un montant : non reproduite dans cette version. » | la réserve, montant seul caché, comme sur la fiche | fermable par le code |
| T6-3 | mineur | La carte porte deux alertes, la fiche une seule. 82 : « Client sans nouvelle depuis 9 jours » absent du bandeau ; 73 et 75 : « 2 réserves ouvertes » absent aussi | les mêmes alertes | fermable par le code |
| F-10 | mineur | Fenêtre « Replanifier » à 1440 (72, 73) : « Technicien / Garder le technicien actuel », journée déplacée non nommée. À 390 : « Journée à faire : dimanche 27 décembre » | les mots de 390 | fermable par le code |
| Fil | mineur | De 69 à 77, le passage à « Planifié » est écrit deux fois : « Chantier passé à Planifié, date de pose à fixer » puis « Le chantier passe de « Matériel commandé » à « Planifié » », même quand la date est fixée | une ligne, sans « à fixer » si la date existe | fermable par le code |
| T7-4 | mineur | Le bouton « Ouvrir le dossier réseau » mène à « Régime : Non concerné », « Statut du dossier : Non concerné », comme déjà répondu, quand la fiche dit « à renseigner » ; l'écran Réception de 73 dit aussi « non concerné ». Et « Joignez les pièces dans « Photos & fichiers » ci-dessous » : rien en dessous, c'est un autre onglet | « À renseigner » partout ; renvoi vers l'onglet Photos | fermable par le code |
| T7-5 | mineur | 81 et 82, sans liste de matériel : coche verte « Matériel complet » dans « Prêt à poser ? », mais « Matériel incomplet — Nomenclature vide » dans Aperçu et « Matériel à renseigner » sur la carte | « à renseigner », anneau ambre | fermable par le code |
| T7-6 | mineur | 390, onglet Interventions de 73 : le compte rendu, dans une colonne étroite hors de l'écran, étire sa ligne sur environ 400 px de blanc ; « Éditer » et « Supprimer » sont hors de vue de la date et de l'état | une ligne lisible sans glisser de côté | fermable par le code |

Aucun point ne demande une décision de Reda.

Preuves : T6-1 `Fiche-adminventes-81-client-1440`, `-390`, à comparer à `Fiche-responsable-81-client-1440` ; T7-1 et T7-2 `Fiche-technicien-73-1440` (à 390 et pour les phrases de T7-2 : lu dans le texte de la page) ; Fil `Fiche-admin-69-noter-appel-1440` ; T7-3 `Fiche-adminventes-75-avphotos-1440`, `-73-`, `-74-` ; T6-4 `Fiche-technicien-73-apercu-acte1-1440` et texte du PDF, page 1 ; T6-3 `Fiche-directeur-cartes-1440`, `Fiche-responsable-82-client-1440` ; F-10 `Fiche-admin-73-replanifier-1440`, `-390` ; T7-4 `Fiche-responsable-69-dossier-ouvert-1440`, `-390` ; T7-5 `Fiche-responsable-81-client-1440`, `Fiche-responsable-81-t-Aperu-1440` ; T7-6 `Fiche-technicien-73-t-Intervention-390`, `Fiche-admin-73-interventions-390`.

Cause vue pour T6-1 : dans `useContactClient.js`, un profil sans droit de modifier est pris pour quelqu'un du terrain et reçoit les liens sans vérification ; l'Admin Ventes est dans ce cas.
Des commits postérieurs à la tête servie touchent T7-1, T7-2 et T7-3. Ils ne sont pas dans cette pile : non jugés.
Les textes d'essai « T7-… » de 73 ont été posés par un autre relecteur.

## Les 10 points du tour 6 : 5 RÉGLÉ, 3 NON FAIT, 2 PARTIEL, 0 RÉGRESSION

| Point | Sort | Vu à l'écran |
|---|---|---|
| T6-1 contact refusé (81) | PARTIEL, reste majeur | Directeur et Responsable (1440, 390), admin (1440) : boutons éteints, « Contact refusé : la personne a demandé à ne plus être contactée », aucun lien tel: ni wa.me sur la fiche. Admin Ventes : rien n'a changé |
| T6-2 bouton du dossier réseau | RÉGLÉ | 69 et 71, bouton doré pour Responsable et Directeur ; ouvre Aperçu et place le curseur sur « Statut du dossier » |
| T6-5 menu « … » à 390 | RÉGLÉ | Entier dans l'écran sur les 14 chantiers |
| T6-4 réserve lisible du Technicien | PARTIEL, reste mineur | Fil, Jalons, historique, Réception : travail lisible, montant caché. Reste l'acte |
| T6-3 bandeau = carte (82) | NON FAIT | Voir plus haut |
| T6-6 photo en grand | RÉGLÉ | La vignette du fil ouvre la photo entière dans un nouvel onglet |
| F-10 Replanifier à 1440 | NON FAIT | Voir plus haut |
| F-12 mention des étapes | RÉGLÉ | 80 : « à venir » ; 78, 79, 81, 82 : « date à fixer » |
| Doublon du fil | NON FAIT | Voir plus haut |
| D-1 vocabulaire | RÉGLÉ | « Industriel / Commercial » et « Agricole (pompage) » sur la carte et la fiche |

## Contre-vérifications du tour 7
- 81 sans contact : TENU pour Directeur et Responsable ; **NON TENU** pour l'Admin Ventes.
- « Renseigner le dossier réseau » a un bouton (69, 71) : TENU. Admin Ventes et Technicien lisent « À faire par le responsable du chantier. », sans bouton.
- Menu « … » dans l'écran à 390 : TENU.
- Admin Ventes, onglet Photos : **NON TENU** (T7-3).

## Tâche de fidélité ACHT1401 : TENUE À L'ÉCRAN
- « à facturer » ouvre la vente, sur la ligne encadrée du bon devis (DEV-L5-01), avec « Facturer… ».
- Dépôt d'une photo : contour pointillé au survol, ligne « 1 photo ajoutée », toujours là après relecture. Vignette de 44×44.
- « Le client a confirmé — en attente — Noter l'appel » : présent, fenêtre claire, non confirmée.
- Bloc bleu nuit « Terminer la pose — À faire sur place, par l'équipe de pose. » sur 72 et 73.

## Forme au gabarit : TENUE
- 69 à 1440 : textes communs à 1,6 px, largeurs à 2,5 px. Non comptés : pastilles « Matériel » (+27,9 px) et « Photos » (+13,3 px), compteurs plus courts ; « en attente » (−86 px), « Noter l'appel » est à côté.
- Aucun débordement horizontal de la page : 14 fiches à 1440, 10 à 390.

## Ce qui est bon, à ne pas casser
- Fil : « Chargement du fil… », erreur en clair et « Réessayer » qui marche.
- « Acompte reçu » juste : 75 24 300 DH (encaissé 56 700), 76 21 000 DH, 74 45 000 DH.
- Confirmations qui nomment type, date et état (annuler, supprimer) ; « Réceptionné » nomme les réserves ouvertes.
- Technicien : un seul « Émettre » (Livraison), contrat et quitus cachés avec la raison, actes sans prix et marqués PROJET.
- « Ouvrir le planning » absent chez le Technicien (69, 70, 73) et l'Admin Ventes (69, 73, 74, 75).
- Cloisonnement : chantiers des autres introuvables pour Technicien, Technicien 2 et Commercial.
- « Photo non accessible » au lieu d'une image cassée (Admin Ventes, 75).

## Non essayé, ou à vérifier
- Émettre, signer, réceptionner, noter l'appel, enregistrer une date ou le dossier réseau, annuler, supprimer : arrêtés à la fenêtre. Donc non vu : si l'action disparaît une fois le dossier réseau rempli.
- 81 chez le Technicien : introuvable pour lui. Commercial et Technicien 2 : aucun chantier à eux parmi ceux essayés.
- À vérifier : « Signé — à renseigner » sur la frise de chantiers bien plus avancés ; peut venir des données semées.
- Lenteur (10 à 14 s par fiche) : pile partagée par plusieurs relecteurs, non comptée.

## Données
- **Changé par moi** : une photo d'essai, `essai-relecteur-t7.png`, ajoutée au chantier 78 (Directeur), avec sa ligne au fil. Non retirée. Plus les journaux automatiques de connexion.
- Toute autre écriture était bloquée dans mon navigateur ; aucune n'a été tentée.
- Pas de moi : textes « T7-… », réserves et checklist de 73, réserve et photo de 75, date de pose de 71, étapes avancées puis reculées sur 78.
