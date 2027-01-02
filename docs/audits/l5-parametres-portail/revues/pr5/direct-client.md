# Revue en direct « client » (PR 5) : Portail client, Documents, Tâches

Instrument `http://127.0.0.1:5261` (code `code-969b76c9d`), date du serveur 02/01/2027. Captures : `captures-client/`.

Verdict : l'entrée légère du client (`client.html`) tient sur tout ce qui a été joué. Aucun bloquant prouvé.
Deux trous côté signature (introuvable au bureau, et la page publique charge l'application de bureau) et une date périmée montrée au client.
Dépôt multiple, recherche, agenda (étirer, « Toute la journée » en Semaine, passage de minuit, téléphone) fonctionnent.

Aucun correctif à contre-vérifier ne m'a été donné.

## Constats

| N° | Gravité | Tâche | Rôle | Taille | Geste | Vu (et attendu) | Capture |
|---|---|---|---|---|---|---|---|
| C1 | à corriger | Documents, circuit de signature | directeur | 1440x900 | /ged : menu d'une pièce, Détails, menu du module, Ctrl+K « signature » | Aucune entrée « Faire signer » ni « Signatures ». La palette ne propose que de chercher dans les tâches. Seule l'adresse tapée `/ged/approbation` y mène. Attendu : un accès depuis la pièce. Peut relever d'un écran masqué volontairement (D-PP-13) : à trancher. « Cycle de vie… » n'a pas été ouvert. | doc-menu-1440, doc-details-1440, doc-palette-signature-1440 |
| C2 | à corriger | Signature, page publique | client sans séance | 390x844 | Ouvrir le lien de signature, observer le réseau | La page charge l'application de bureau : 122 fichiers JS, dont index, authSlice, crmSlice, ventesSlice, stockSlice. Attendu : l'entrée légère, comme les autres liens client. L'écran lui-même est propre. | sig-public-390 (liste réseau : relevé du script) |
| C3 | à corriger | Portail, suivi | client | 390x844 | Ouvrir le lien de suivi (FR puis `?langue=ar`) | Le 02/01/2027 : « Votre équipe est en route » et « Mise en service, prévue le 28 décembre », date passée depuis 5 jours. Attendu : la phrase neutre, déjà en place pour la date de pose. Les données d'essai sont anciennes, mais un client réel verrait la même chose. | portail-suivi-sansseance-390, portail-suivi-ar-390 |
| D1 | détail | Signature, demande | directeur | 1440x900 | /ged/approbation, demander sans e-mail | L'e-mail est exigé (refus au clic) sans être marqué obligatoire. Impossible pour un client qui n'a que WhatsApp. | sig-sans-email-1440 |
| D2 | détail | Documents, dépôt multiple | directeur | 1440x900 | Téléverser 6 fichiers dont un doublon | « Déjà là : … sur dossier essai-l5-client » (attendu : « dans le dossier »). La zone dit « Glissez un fichier ici » alors qu'elle en accepte plusieurs. | doc-depot-fin-1440, doc-depot-encours-1440 |
| D3 | détail | Documents, téléphone | directeur | 390x844 | Ouvrir /ged | Le titre de la barre du haut est coupé (« Docu… »). Filtres Client, Type, Date hauts de 32 px. | doc-tel-390 |

## Rejoué et bon (à ne pas casser)

- Lien client sans séance à 390 px : seuls des fichiers `client-*` et des morceaux de page, aucun morceau de bureau, seule l'API publique est appelée. Pas de débordement, grands boutons (suivi).
- Même lien avec une séance de bureau ouverte : même page.
- Lien abîmé ou tronqué (`/suivi`, `/dossier`) : « Ce lien n'est plus valide » et « Demander un nouveau lien », sans boucle ; la demande répond « Merci… » et arrive en tâche au bureau.
- `/chantiers` et `/crm/leads` sans séance : renvoi à `/login`.
- Arabe (suivi et dossier) : mise en page de droite à gauche correcte, retour « Français » présent.
- « Signaler un problème » : ouvre texte, photo, Envoyer, Annuler (non envoyé).
- Fiche client : « Créer le lien » avec avertissement sur qui peut voir, puis « Fermer le lien » ; l'ancienne adresse est alors refusée.
- Dossier client : facture 20 580,00 MAD, « Virement en vérification », « Rien pour le moment », liste des documents.
- Documents : 6 fichiers en un dépôt, refus clairs en français (.exe, vide, 57,2 Mo pour 10 Mo au plus), doublon signalé avec deux choix.
- Recherche : « releve ete » et « RELEVÉ » trouvent « Relevé été » ; « 02/01/2027 » et « janvier 2027 » trouvent ; sans résultat, message d'aide.
- Arbre au clavier : flèches, Début, Fin, Entrée.
- Signature publique : bouton inactif tant que nom et consentement manquent ; merci au retour ; « Signée » au bureau.
- Tâches : saisie « … aujourd'hui 10h » et « 23h30 pendant 2h » ; étirer par le bas (10:00 à 11:30) ; glisser vers « Toute la journée » en Semaine (« Placée sam. 2 », Annuler) ; le lendemain montre « jusqu'à 01:30 ».
- Téléphone : jour lisible sans débordement ; toucher une tâche puis un créneau (« Placée à 09:00 », Annuler) ; appui long sur un bloc (« Touche un créneau pour déplacer ») et sur une tâche sans heure (menu) ; suppression confirmée avec Annuler.

## À vérifier (non prouvé)

- Vue Jour au bureau : glisser un bloc sur le bandeau « Jour non travaillé » ne fait rien (un seul essai). La vue Jour n'affiche « Toute la journée » que si elle contient déjà quelque chose, semble-t-il.
- Lien avec un segment en trop (`/intervention/<jeton>/abc`) : sur l'instrument, arrivée sur `/login` du bureau. L'instrument n'est pas nginx ; à rejouer en préproduction, aussi pour `/suivi` et `/dossier`.
- L'adresse du lien « Votre dossier » affichée au bureau commence par `http://127.0.0.1:8051` (réglage de la pile, probablement).
- Signature publique : plusieurs secondes sur « Signature… », et un rechargement à 7 s montrait encore le formulaire. La pile est lente (appels de 4 à 7 s).
- La touche Tab depuis l'arbre semble perdre le focus.

## Pas joué

- Refus du lien « Votre dossier » pour un rôle sans droit : le client d'essai n'apparaît pas dans la liste du commercial.
- Technicien, responsable, administrateur des ventes ; Documents et Tâches avec un rôle qui n'a pas le droit ; Annuler après suppression (vu, non cliqué).
- Envoi réel du signalement de panne ; page de paiement, acte, pré-visite, rendez-vous, invitation.
- Comparaison systématique avec les maquettes.

## État laissé

- Tâches `essai-l5-client` : les deux supprimées depuis l'écran.
- Dossier `essai-l5-client` (sous « Documents clients ») et ses fichiers d'essai : **laissés**, à retirer.
- Une demande de signature signée sur `essai-l5-client-facture.pdf` : laissée.
- Lien « Votre dossier » de `essai-l5-etape0` (client d'essai d'un autre relecteur) : fermé.
- Sur ce client, une annonce de virement (facture FAC-202701-0001) et une demande de nouveau lien sont en tâches au bureau. La demande vient de moi ; l'origine de l'annonce de virement est incertaine (présente avant, ou envoyée par un de mes scripts interrompu).
- Budget d'appels d'outils légèrement dépassé (environ 75 pour 60) pour finir l'agenda et nettoyer.
