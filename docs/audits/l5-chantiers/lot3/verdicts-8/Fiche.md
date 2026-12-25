# Fiche du chantier — verdict du tour 8 : PROCHE

Pile http://127.0.0.1:5261, tête servie `6fbe5d202ab05b569549017781d5c5ab90ddc97e`, base neuve, horloge figée au jeudi 24/12/2026 10:30, 1440×900 puis 390×844. Profils demo_admin, rev_directeur, rev_responsable, rev_technicien, rev_technicien2, rev_commercial, rev_adminventes. Chantiers 69 à 82. Captures : `../preuve-8/Fiche-*.png`.

**En trois lignes.** Les deux points majeurs du tour 7 sont réglés : personne ne peut plus appeler depuis la fiche le client qui a refusé (81), et le Technicien ne lit plus « 900 DH » dans les consignes d'accès.
Deux points moyens bloquent encore : le masquage laisse passer des sommes écrites sans « DH » et cache des quantités ; et la phrase montrée à l'Admin Ventes l'envoie vers une fiche client qui ne dit rien du refus et propose le numéro à cliquer.
Aucun majeur, aucune régression. Tout est fermable par le code.

Des commits postérieurs à la tête servie visent T7-2, T7-4, T7-5 et T7-6. Ils ne sont pas dans cette pile : non jugés.

## Ce qui sépare de FIDÈLE

Seuls les deux premiers points bloquent le verdict ; les mineurs sont listés pour être complets.

| Id | Gravité | Ce qu'on voit | Attendu | Qui ferme |
|---|---|---|---|---|
| T7-2 | **moyen (bloque)** | 73, Technicien, 1440 et 390, consignes d'accès (essai). Lisibles : « Le client paie 12 000 en espèces. Il doit encore 3 200. Le client doit 5 600. Il reste 8 300 sur la facture. » Cachés à tort : « Il faut avoir [montant réservé au bureau] câbles », « Remise des [montant…] clés », « Acompte reçu le [montant…] décembre » | sommes cachées ; quantités et dates lisibles | fermable par le code |
| T8-1 (nouveau) | **moyen (bloque)** | Admin Ventes, tous les chantiers : « Vérification du contact impossible avec votre profil : passez par la fiche commerciale du client, elle dit s'il accepte d'être contacté. » Faux sur le chemin proposé : 81, Tout le détail, « Voir le client » ouvre « Fiche client — Opposée — test Villa », sans un mot du refus, avec le numéro en lien d'appel. Le refus ne se lit que dans l'historique du lead (« Ne plus contacter : Non → Oui »), où le bouton WhatsApp reste vert | dire le refus sur la fiche du chantier, comme aux autres profils ; ou n'envoyer que vers un écran qui le dit | fermable par le code |
| T6-3 | mineur | La carte porte deux alertes, la fiche une seule. 82 : « Client sans nouvelle depuis 9 jours » absent du bandeau ; 75 : « 2 réserves ouvertes » absent aussi | les mêmes alertes | fermable par le code |
| F-10 | mineur | « Replanifier » à 1440 (72, 73) : « Technicien / Garder le technicien actuel », journée non nommée. À 390 : « Journée à faire : dimanche 27 décembre » | les mots de 390 | fermable par le code |
| Fil | mineur | Passage à « Planifié » écrit deux fois (de 69 à 77) : « Chantier passé à Planifié, date de pose à fixer » et « Le chantier passe de « Matériel commandé » à « Planifié » », même quand la date est fixée | une ligne, sans « à fixer » si la date existe | fermable par le code |
| T7-4 | mineur | 69 et 71 : « Ouvrir le dossier réseau » mène à « Régime : Non concerné », « Statut du dossier : Non concerné » quand la fiche dit « à renseigner » ; la Réception de 73 dit aussi « non concerné ». Et « Joignez les pièces du dossier dans « Photos & fichiers » ci-dessous » : c'est un autre onglet | « À renseigner » partout ; renvoi vers l'onglet Photos | fermable par le code |
| T7-5 | mineur | 81 et 82, sans liste de matériel : coche verte « Matériel complet » ; la carte dit « Matériel à renseigner » | « à renseigner », anneau ambre | fermable par le code |
| T7-6 | mineur | 390, onglet Interventions de 73 : « Éditer », « Annuler », « Supprimer » hors de vue de la date et de l'état ; il faut glisser de côté | une ligne lisible sans glisser | fermable par le code |

Aucun point ne demande une décision de Reda.

Preuves : T7-2 `Fiche-technicien-73-consignes-phrases-1440`, `-390` ; T8-1 `Fiche-adminventes-81-client-1440`, `-81-fiche-commerciale-1440`, `-81-lead-ouvert-1440` ; T6-3 `Fiche-directeur-cartes-1440`, `Fiche-admin-82-1440`, `Fiche-admin-75-1440` ; F-10 `Fiche-admin-73-replanifier-1440`, `Fiche-admin-72-replanifier-390` ; Fil `Fiche-admin-69-1440` ; T7-4 `Fiche-responsable-69-dossier-ouvert-1440`, `-390` ; T7-5 `Fiche-admin-82-1440`, `Fiche-admin-81-1440` ; T7-6 `Fiche-admin-73-interventions-390`.

## Rejoué en premier

- **81, client qui a refusé tout contact : TENU.** Admin, Directeur, Responsable et Admin Ventes, 1440 et 390, par l'adresse et depuis la liste : « Appeler » et « WhatsApp » éteints avec le motif, au plus tard 0,8 s après l'apparition de la carte client. Ils n'ont été actifs à aucun instant. Aucun lien `tel:` ni `wa.me` dans la page, les 7 onglets compris. Motif : « Contact refusé : la personne a demandé à ne plus être contactée » ; celui de l'Admin Ventes est l'objet de T8-1. Commercial : « Chantier introuvable — Ce chantier n'est pas dans vos chantiers. », aucun lien. Témoin : sur 69, les boutons du Responsable marchent.
- **Onglet Photos de l'Admin Ventes : TENU.** 69, 73, 74, 75 à 1440, 73 à 390 : « Les photos du chantier sont réservées à l'équipe du chantier et au Directeur : demandez-les au responsable du chantier. » Plus de « 0 photo ».
- **Consignes et horaires de 73 : TENU pour le texte demandé.** Écrit par le Responsable : « gardien 900 DH, reste 4 500 à encaisser ». Le Technicien lit « gardien [montant réservé au bureau], reste [montant réservé au bureau] à encaisser », sur la carte, dans Aperçu et dans les réponses du serveur, 1440 et 390. D'autres tournures passent encore : T7-2.

## Les points du tour 7

| Point | Sort | Vu à l'écran |
|---|---|---|
| T6-1 contact refusé (81) | RÉGLÉ | Ci-dessus. Reste la phrase de l'Admin Ventes, T8-1 |
| T7-1 « 900 DH » dans les consignes | RÉGLÉ | Ci-dessus |
| T7-2 masquage des sommes | NON FAIT, moyen | Ci-dessus |
| T7-3 onglet Photos, Admin Ventes | RÉGLÉ | Ci-dessus |
| T6-4 réserve dans l'acte du Technicien | NON REJOUABLE | 73 n'a plus de réserve dans la base neuve ; à vérifier |
| T6-3, F-10, Fil, T7-4, T7-5 | NON FAIT, mineurs | Tableau ci-dessus |
| T7-6 interventions à 390 | NON FAIT, mineur | La ligne étirée ne se voit plus, mais aucun compte rendu n'existe dans la base neuve |
| T6-2, T6-5, T6-6, F-12, D-1 (réglés avant) | TENUS | Bouton du dossier réseau sur 69 et 71 ; menu « … » entier dans l'écran sur les 14 chantiers à 390 ; vignettes du bloc « Photos pour le client » de 73 liées à un nouvel onglet (lien vérifié, non ouvert) ; 80 « à venir », 78, 79, 81, 82 « date à fixer » ; « Industriel / Commercial », « Agricole (pompage) » sur la carte et la fiche |

Compte des 11 points ouverts : 3 réglés, 7 non faits, 1 non rejouable. Aucune régression.

## Tâche de fidélité ACHT1401 : TENUE À L'ÉCRAN
- « à facturer » ouvre la vente sur la ligne encadrée du bon devis (DEV-L5-01), avec « Facturer… » (`Fiche-responsable-69-facturer-lien-1440`).
- Note du fil : contour pointillé au survol d'un fichier (`Fiche-responsable-78-survol-depot-1440`). Dépôt non fait, pour ne rien ajouter à la base.
- « Le client a confirmé — en attente — Noter l'appel » : la fenêtre dit « Vous notez que le client est d'accord pour la pose du lundi 28 décembre. Aucun message ne lui est envoyé. » Non confirmée.
- Bloc bleu nuit « Terminer la pose — À faire sur place, par l'équipe de pose. » sur 72 et 73.

## Forme au gabarit : TENUE
- 69 à 1440, à côté de la maquette : textes communs à 1,6 px, largeurs à 2,5 px. Non comptés : pastilles « Matériel » (+27,9 px) et « Photos » (+13,3 px), compteurs plus courts ; « en attente » (−86 px), « Noter l'appel » est à côté.
- Aucun débordement horizontal de la page : 14 fiches à 1440, 10 à 390.

## Ce qui est bon, à ne pas casser
- Contact éteint dès le premier affichage, pour tous les profils.
- Refus de l'onglet Photos dit en clair, avec qui demander.
- Fil : « Chargement du fil… », erreur en clair et « Réessayer » qui marche.
- Confirmations d'annulation et de suppression qui nomment le type, la date et l'état ; « Réceptionné » nomme les 2 réserves ouvertes de 75.
- « Acompte reçu » juste : 69 18 600 DH, 75 24 300 DH, 73 294 000 DH.
- Technicien : un seul « Émettre » (Livraison), contrat et quitus cachés avec la raison, actes sans prix et marqués PROJET, pas de « Ouvrir le planning ».
- Coût prévu visible du seul Directeur et de l'administrateur.
- Cloisonnement : chantiers des autres introuvables pour Technicien 2 et Commercial.

## Non essayé, ou à vérifier
- Émettre, signer, réceptionner, noter l'appel, enregistrer une date ou le dossier réseau, annuler, supprimer, déposer une photo : arrêtés à la fenêtre ou au survol.
- T6-4 : je n'ai pas ajouté de réserve à 73, il aurait fallu la supprimer ensuite.
- T7-2 dans le fil : lu seulement dans les consignes et horaires.
- À vérifier, peut venir des données semées : « Signé — à renseigner » sur des chantiers bien plus avancés ; 75, « Date de pose réelle : jeudi 24 décembre » dans le fil quand la fiche et les Jalons disent 16 décembre.
- À signaler hors de cet écran : sur la fiche client et le lead du CRM, un client qui refuse le contact garde un numéro cliquable et un bouton WhatsApp vert.

## Données
- **Changé par moi** : consignes et horaires d'accès de 73, écrits deux fois en Responsable, puis remis à vide (relu : vides, comme avant). Plus les journaux automatiques de connexion.
- Toute autre écriture était bloquée dans mon navigateur.
- Pas de moi : notes « Relecture T8, essai… », coches « Coffret DC » et 2 photos « à relire » de 73.
