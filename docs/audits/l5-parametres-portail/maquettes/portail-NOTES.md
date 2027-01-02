# Portail client : notes des maquettes

Direction : des messages qui donnent des nouvelles, chacun ouvre une page pour un acte, sur téléphone, plus un petit espace durable pour les papiers (`recherche/portail-SYNTHESE.md`). Données d'exemple inventées. La page de proposition appartient à Ventes et n'est pas redessinée.

Six sources `sources/Portail-*.html`, construites et contrôlées le même jour : `dehors: []`, `coupe: []`, `petits: []`, `dores: 1`, `cibles: []` sur les six. L'outil rend `police: false` sur la page arabe : elle n'emploie pas la police de titre contrôlée, c'est voulu.

Écart entre l'existant et le dessin : une page de suivi client existe déjà pour les chantiers (`/intervention/:jeton`, composant `features/installations/client/SuiviClient.jsx`, maquette `docs/audits/l5-chantiers/maquettes/TelClient.dc.html`). Les écrans « étape » la reprennent et la complètent ; ils ne la refont pas.

## 1. Portail-TelEtape : la page ouverte depuis un message (téléphone)

- Exigences : POR-R01, R07, R08, R20, R24, R28, R30.
- Constats résolus : PP-E0-15 (« où en est mon projet » sans réponse), PP-E0-01 (tient en 390 px).
- Écran actuel à côté : `etape0/portail/captures/tel-client-chantiers-20.png`, `tel-client-suivi-1.png`.
- Ce qui change : la réponse est en haut, sans défiler. Une seule action demandée (confirmer la date). Nouveau : la ligne « Prochaine nouvelle ».
- Déjà dans le code : les 7 étapes, la fenêtre d'arrivée, la confirmation de date, le conseiller, WhatsApp et Appeler.
- Nos choix, à confirmer : « Prochaine nouvelle : lundi 11 janvier » (aucun champ aujourd'hui ; D-CHL5-24 interdit de promettre un message que personne n'envoie, donc la ligne ne s'affiche que si une personne a saisi la date) ; « Répond sous un jour ouvré » (délai non décidé).

## 2. Portail-TelEtapeArabe : la même page en arabe

- Exigences : POR-R26, R27.
- Constats résolus : PP-E0-17, PP-E0-18 (pour cette page).
- Écran actuel à côté : `tel-client-ar-accueil-1.png`.
- Ce qui change : tout le contenu est en arabe, de droite à gauche, étapes comprises ; chiffres 0-9, mois marocains (يناير). La page `/intervention` n'existe qu'en français aujourd'hui.
- Non vérifié : les textes arabes n'ont pas été relus par une personne arabophone.

## 3. Portail-TelPayer : la facture et le virement (téléphone)

- Exigences : POR-R13, R17, R18, R19, R20, R31 (au-dessus de 20 000 DH seulement, donc rien à afficher ici).
- Constats résolus : PP-E0-13, PP-E0-14.
- Écran actuel à côté : `tel-client-payer-1.png`, `tel-client-factures-20.png` ; page par lien `/payer/:jeton` (`PagePaiementPublic.jsx` : montant, RIB, référence ; ni titulaire, ni « Copier », ni PDF).
- Ce qui change : reste à payer, PDF, quatre champs à copier, « J'ai fait le virement ». La facture devient « En vérification », jamais « Payée ».
- Après l'appui (non dessiné) : date du jour et montant déjà remplis, photo du reçu facultative, « Envoyer ».
- Le RIB montré est un faux évident (des zéros).

## 4. Portail-TelLienExpire : le lien mort (téléphone)

- Exigences : POR-R02, R33 (aucun numéro saisi dans la page).
- Décision respectée : D-CHL5-16, page neutre, sans la marque de la société.
- Écran actuel : page neutre qui renvoie au message, sans bouton (`InterventionSuiviPublicPage.jsx`) ; `/payer` écrit « introuvable ou a expiré ».
- Ce qui change : un bouton envoie la demande à la personne qui suit le dossier. La page ne dit pas si le dossier est reconnu.
- Non dessiné : l'écran après l'appui (« Demande envoyée »).

## 5. Portail-TelPapiers : le petit espace durable (téléphone, client connecté)

- Exigences : POR-R10, R21, R22, R24, R25.
- Constats résolus : PP-E0-01, PP-E0-16 (lignes entières cliquables).
- Écran actuel à côté : `tel-client-accueil-20.png`, `tel-client-documents-20.png`, `tel-client-largeur-1.png`.
- Ce qui change : 11 onglets deviennent 3 (Accueil, Papiers, Aide). L'accueil montre ce qui est en cours puis les papiers. Les papiers avec montants ne sont visibles qu'ici, avec compte (D-CHL5-47).
- Le contact (POR-R20) est rangé dans « Aide » (non dessiné). L'entrée dans l'espace (POR-R05) n'est pas dessinée : elle dépend d'une décision.

## 6. Portail-BureauEnvois : ce que chaque client a reçu et ouvert (ordinateur)

- Exigences : POR-R02 (côté bureau), R03, R06.
- Constats résolus : PP-E0-02 en partie (on peut renvoyer un lien ; l’état de l’invitation n’est pas dessiné), PP-E0-06 et PP-E0-19 (couper demande une confirmation), PP-E0-07 (phrases simples).
- Écran actuel à côté : `bureau-directeur-admin-onglet1.png`, `bureau-directeur-inviter-4.png`.
- Ce qui change : aujourd'hui aucun écran ne liste les liens d'un client. L'ouverture est suivie pour les liens de devis et de facture ; elle ne l'est pas pour le lien de suivi de chantier ni pour le lien de paiement.
- « Préparé » n'est enregistré nulle part aujourd'hui : à construire. L'envoi lui-même ne sera jamais constaté.
- Non dessiné : onglets « Demandes » et « Comptes ».

## Coûts visés (référence : `etape0/portail/cout.md`)

| Tâche | Aujourd'hui | Visé |
|---|---|---|
| Où en est mon projet | 2 touches, 2 écrans, pas de réponse | 1 touche (le lien), 1 écran, réponse sans défiler |
| Confirmer la date de pose | non mesuré | 2 touches (lien, bouton) |
| Comment payer | 2 gestes, 1 écran, échec | 1 touche (le lien), puis 1 par champ copié |
| Déclarer un virement | impossible | 2 touches, 2 champs déjà remplis |
| PDF de la facture | impossible | 2 touches (lien, « Voir la facture ») |
| Retrouver un papier au téléphone | impossible | 1 touche pour la liste (déjà connecté), 2 pour l'ouvrir |
| Changer de langue au téléphone | impossible | 1 touche |
| Mot de passe oublié | impossible seul | aucun pour lire une page par lien ; espace : selon la décision |
| Équipe : renvoyer un accès | environ 4 gestes, 2 saisies, 2 écrans | 2 touches, 0 saisie, 1 écran, puis l'envoi dans WhatsApp |
| Équipe : inviter un client | 5 gestes depuis le menu | « Envois », le client (s’il a déjà un lien), « Inviter » : 3 gestes |

Les cibles sont comptées sur les maquettes, pas mesurées sur un écran construit.
