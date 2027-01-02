# Revue en direct PR 3 : portail client et Documents (relecteur portail-documents)
Pile 127.0.0.1:5261, heure de la pile 01/01/2027. Captures dans captures-portail-documents/.

## Constats
1. à corriger | Partage (D-PP-20) | technicien, commercial | 1440 et 390 | Ouvrir un document déposé par le Directeur, « Partager », « Créer et copier le lien » : un lien client public est créé par le technicien. Attendu (D-PP-20) : seuls les responsables et le Directeur partagent avec le client (la décision peut viser un lot ultérieur : aucun rapport l3-l5 présent). | j6-partager-technicien-pc.png, j6-partager-commercial-tel.png, j7-1-tech-lien-cree.png
2. à corriger | Partage / couper un lien | technicien | 390 | Dans la fenêtre « Partager » d'un document du Directeur, toucher « Couper » sur le lien du Directeur : coupé en un seul toucher, sans confirmation ni « Annuler » ; le client voit ensuite « introuvable ou a été révoqué ». L'écran « Liens ouverts » demande, lui, « Couper ce lien ? ». Attendu : la même confirmation ici (et pas de coupe du lien d'un autre par un technicien). | j6-partager-technicien-tel.png, j7-2-tech-couper.png, j7-9-lien-coupe.png, j8-10-couper-liens.png
3. à corriger | Dépôt client | directeur | 1440 et 390 | Lien de dépôt, dépôt anonyme d'un fichier (nom saisi « essai-l5 client »), puis ouverture du dossier : créateur « — » (rien au téléphone), le nom saisi n'apparaît ni dans la liste ni dans Détails ; deux fichiers de même nom sont indiscernables. Attendu : « Déposé par essai-l5 client (lien) ». | j8-3-dir-liste.png, j8-4-details.png
4. détail | Détails du document | directeur | 390/1440 | La chronologie affiche le code technique « nouvelle_version ». Attendu : « Nouvelle version ». | j8-4-details.png
5. détail | Corbeille | commercial | 390 | La date est le gros titre de chaque carte, plus grande que le nom du document ; on cherche le nom. | j1-corb-commercial-tel.png
6. détail | Corbeille / Annuler | technicien | 390 | « Restaurer » est une icône 32x32 sans libellé ; « Annuler » du message de corbeille fait environ 58x24. Attendu : cibles d'environ 44 px. | j7-4-corbeille-toast.png
7. à corriger | Portail administration (confirmations) | directeur | 1440 et 390 | Un seul toucher envoie la demande, sans question ni « Annuler », sur « Rapprocher » (marque un paiement Payé : 20 580,00 MAD), « Supprimer » un jalon (suppression, jalon vu par le client), « Marquer atteint », « Marquer traité » et « Provisionner l'accès » (envoie un mot de passe au client). Prouvé écritures bloquées dans mon navigateur : POST rapprocher/, DELETE jalons-chantier-portail/18/, marquer_atteint/, marquer_traite/, provisionner-acces/ partent au toucher (les messages « ... impossible » viennent de mon blocage). « Révoquer », « Régénérer », « Renvoyer » demandent bien confirmation. Attendu : la même confirmation, au moins pour Rapprocher et Supprimer. | j10-tel-rapprocher.png, j10-tel-supprimer.png, j10-pc-provisionner.png, j10-tel-revoquer.png
8. à corriger | Portail administration, comptes | directeur | 1440 | Le tableau déborde (1293 px dans 1126) : la colonne d'actions est coupée (« Ren », « Cop », « Rég ») ; en faisant défiler, la colonne Client disparaît et on agit sur une ligne sans voir le nom. Attendu : actions entières et nom visible. | j9-3-admin-pc.png, j10-pc-provisionner.png
9. à corriger | Pièces jointes (fiche client et lead) | directeur | 390 (et lead 1440) | Fiche client, « Éditer », Pièces jointes : le nom du fichier est réduit à « e... » (illisible, on supprime à l'aveugle) ; sur la fiche lead au PC il est coupé à « essai-l5-p... ». Attendu : nom sur sa propre ligne, taille et auteur dessous. | j18-client-pj.png, j12-dirpc-ajoute.png

## Ce qui fonctionne (rejoué)
- DT menu : trois entrées (Documents, Liens ouverts, Corbeille), directeur, commercial, technicien, PC et 390 ; aucun débordement horizontal sur /ged, /ged/liens, /ged/corbeille.
- /ged/regles-acl et /portail/administration en commercial : page 403 en français clair ; responsable, adminventes, directeur ouvrent l'administration.
- Partage : 7 / 30 jours (défaut) / Autre date, date affichée juste (31/01/2027), lien copié, « Déjà envoyé pour ce fichier ».
- Pages publiques partage et dépôt (390 et PC) : téléchargement réel, dépôt réel « Merci ! » ; lien faux ou coupé : « introuvable ou a été révoqué ».
- Lien de suivi invalide : « Demander un nouveau lien » puis « Demande envoyée » (jeton factice seulement).
- Corbeille GED : « Annuler » à l'unité (technicien, 390) et en lot (directeur) ; « Restaurer » (technicien, directeur).
- Liens ouverts : « Couper » confirme, « Changer la date » / « Donner une date » s'ouvrent.
- « Documents clients » en commercial : ni Renommer ni Déplacer.
- Pièces jointes lead (PC) et client (PC, 390) : confirmation, « 30 jours dans la corbeille », « Annuler » rejoué au PC ; lead fermé au technicien en français clair.
- Portail administration : « Révoquer », « Régénérer », « Renvoyer » confirment en nommant la personne ; « Refuser » demande un motif.

## Non rejoué
- Portail à onglets au téléphone (PT-01 à 04, PT-20 côté client) et confirmation de résiliation (PT-22) : aucun compte client disponible (les rev_* sont redirigés ; le mot de passe part par e-mail).
- Vrai lien de suivi expiré et réception de la demande au bureau.
- Lien de paiement (PT-18, déclaré non fait).
- Pièces comptables (DT-07), DT-10, photos ou fichiers ajoutés par le technicien sur un chantier (seul l'écran avec « Ajouter » a été vu).
- Confirmations du portail : jamais validées (écritures bloquées dans mon navigateur pour le constat 7).

## État laissé
Armoire « essai-l5-pdoc » et dossier « essai-l5-pdoc-dossier » vides ; mes 3 documents dans la corbeille GED ; mes 2 liens coupés ; essai-l5-pdoc-pj.pdf retiré du lead Bouazza Hamid et du client Aït Lahcen (corbeille 30 jours) ; une « Demande d'un nouveau lien » envoyée avec un jeton factice.
