# Documents, étape 0 : constats (instrument 127.0.0.1:5261, 01/01/2027)

(Écrit au fil de l'eau. La première passe, bloquée à la connexion, est remplacée.)

## Ce que chaque rôle voit

- Directeur et responsable : 12 entrées sous Documents, tous les écrans s'ouvrent.
- Commercial et technicien : la seule entrée « Documents (GED) » ; les 11 autres adresses renvoient « Accès refusé (403) ».

## Constats prouvés

### D1 (grave) : « Aperçu » d'un PDF montre un cadre bloqué

- Gestes : `/ged`, dossier, ligne d'un PDF, « Aperçu » (Edge sans tête, qui a un lecteur PDF ; `scripts/18-pdf.mjs`).
- Capture : `captures/bur-dir-apercu-4-pdf-chrome-complet.png` (icône « bloqué »), `bur-dir-apercu-5-pdf-onglet.png`.
- Ce qui se passe : le cadre reste vide. Console : refus d'affichage en cadre, `X-Frame-Options: deny`
  (en-tête de `/api/django/ged/versions/<id>/apercu/`, réponse 200). « Ouvrir dans un onglet » fonctionne.
- Attendu : le PDF lisible dans la fenêtre d'aperçu. Les images s'affichent bien. Production non vérifiée.

### D2 (grave) : au téléphone, la page déborde et les boutons sortent de l'écran

- Gestes : 390×844, `/ged`, toucher un dossier (`scripts/16-tel-dossier.mjs`, commercial et technicien).
- Captures : `captures/tel-com-tel-1-ged-avant.png`, `tel-com-tel-2-dossier-ouvert.png`, `tel-tech-depot-2-liste.png`.
- Ce qui se passe : contenu large de 450 px avant tout geste, 678 px dossier ouvert. « Téléverser », « Lien de dépôt »,
  « Importer », « Aperçu » sont hors écran ; après un dépôt la vue reste décalée sur une page presque blanche.
- Attendu : tout tient dans la largeur, actions visibles sans glisser de côté.

### D3 (grave) : la recherche ne trouve pas un document par un mot de son nom de fichier

- Gestes : `/ged`, champ de recherche, Entrée (`scripts/19-recherche.mjs`, `21-noms.mjs`), les 4 rôles.
- Documents présents : `essai-l5-etape0_facture_Benzorgati_2027.pdf`, « essai-l5-etape0 Attestation Zorglubex Casablanca ».
- Captures : `captures/bur-com-recherche-3-5-Benzorgati.png`, `bur-dir-recherche-1-essai-l5-etape0-dir.png`.
- Ce qui se passe : « Benzorgati », « facture », « Zorglub », « essai », « essai-l5-etape0-dir » : « Aucun résultat ».
  « Zorglubex » et « essai-l5-etape0-dir.pdf » (nom complet) trouvent.
- Attendu : un morceau du nom suffit (nom de client dans « facture_Nom_2027.pdf »).

### D11 (grave) : lier un document à un client demande un numéro interne, et la fiche ne le montre pas

- Gestes (directeur) : `/ged/tags`, onglet « Liens transverses », « Nouveau lien », document, type « Lead (CRM) »,
  « Identifiant de l'objet » = champ numérique vide ; `/ged/tags` est le seul chemin trouvé (`scripts/32-lien-creer.mjs`).
  Puis fiche du lead, onglet « Pièces » (`33-lead-dir.mjs`).
- Captures : `captures/bur-dir-lien-5-rempli.png`, `bur-dir-lien-6-liste.png`, `bur-dir-lien-8-lead-pieces.png`.
- Ce qui se passe : aucun choix par nom ; le numéro n'est affiché ni sur la fiche ni dans la liste. Avec le bon numéro
  (connu par l'API) le lien se crée, mais la fiche ne montre pas le document. Commercial et technicien n'ont pas l'écran.
- Attendu : chercher le client par son nom, depuis le document, et voir le document sur la fiche.

### D12 (grave) : le lien de partage n'est pas une adresse et ne se copie pas

- Gestes (directeur) : le document n'a pas de « Partager » ; `/ged/retention`, onglet « Partages », « Nouveau partage »,
  document, « Créer le lien » (`scripts/35-partage-creer.mjs`).
- Capture : `captures/bur-dir-partage-4-liste.png`.
- Ce qui se passe : la colonne « Lien public » montre `/ged/partage/<jeton>` sans nom de site ; aucun bouton « Copier »
  (menu de ligne : « Révoquer » seul), pas de lien cliquable. Collé dans WhatsApp, cela ne s'ouvre pas.
  Le partage est rangé sous « Rétention & archivage ». Par défaut il n'expire « Jamais ».
- Attendu : « Partager » sur le document, adresse complète et bouton « Copier ».

### D14 (grave) : « Lien de dépôt » crée en un clic un accès public sans fin, que personne ne peut retirer

- Gestes : `/ged`, dossier, « Lien de dépôt » (commercial et directeur ; `scripts/38-depot-lien.mjs`, `39-depot-public.mjs`).
- Capture : `captures/bur-com-depotlien-2-toast.png`.
- Ce qui se passe : aucune question (durée, nombre de fichiers) ; une notification « créé et copié ». Chaque clic crée
  un nouveau lien, sans expiration ni limite. Sans connexion, on y dépose un fichier. Aucun des 12 écrans vus ne liste
  ces liens ; l'onglet « Partages » ne montre que les partages.
- Attendu : choisir la durée avant, voir la liste des liens ouverts et les retirer.

### D16 (grave) : quand la liste ne se charge pas, l'écran dit que le dossier est vide

- Gestes : `/ged`, faire répondre 500 à `/api/django/ged/documents/**` (routage Playwright), toucher un dossier qui a
  7 documents (`scripts/40-panne.mjs`).
- Capture : `captures/bur-com-panne-2-documents-500.png`.
- Ce qui se passe : « 0 document », « Ce dossier ne contient aucun document. Téléversez-en un » ; seule une
  notification passagère signale l'erreur. On croit les fichiers perdus ou on les dépose une seconde fois.
- Attendu : « Chargement impossible » avec « Réessayer ».

### D19 (grave) Fiche chantier : toucher une photo n'affiche rien (la visionneuse s'ouvre hors écran)
Gestes (rev_technicien) : `/chantiers`, carte du chantier CHT-202612-0006, tuile « Photos », toucher une vignette.
Constaté : au téléphone, rien ne change à l'écran ; au bureau, seule une bande sombre avec le nom du fichier apparaît en haut, sans image. La fenêtre de la visionneuse est placée au-dessus de l'écran (y = -2934 px au téléphone, -687 px au bureau, mesuré dans la page). Rejoué avec ma photo et avec une photo déjà présente (ZH-photo-un.jpg). La touche Échap ferme alors toute la fiche chantier et renvoie à la liste.
Attendu : la photo en grand, avec une croix pour la refermer.
Captures : captures/tel-tech-chantier-7-galerie-ouverte.png, captures/bur-tech-chantier-8-visionneuse.png, captures/tel-tech-chantier-9-apres-echap.png. Sur la fiche lead, la même image s'ouvre bien (nouvel onglet).

### D22 (grave) Un seul clic met un document à la corbeille, sans confirmation ; le commercial ne peut pas le reprendre
Gestes : rev_commercial, `/ged`, dossier, icône corbeille sur la ligne d'un document (à côté de « Extraire » et « Verrouiller »).
Constaté : le document disparaît aussitôt, message « Document mis en corbeille. », sans question ni « Annuler » ; `/ged/corbeille` répond « Accès refusé (403) » à ce rôle. Retirer une pièce jointe ou délier un document demande au contraire une confirmation.
Attendu : une confirmation ou un « Annuler » sur le message, et un moyen de reprendre son erreur.
Captures : captures/bur-com-corbeille-2-apres-un-clic.png, captures/bur-com-corbeille-3-page.png.

### D4 (gênant) : sur un document, ni « Partager », ni « Télécharger », ni « Lier à un client »

- Gestes : `/ged`, dossier, regarder la ligne et ouvrir son menu « ⋮ ».
- Capture : `captures/bur-dir-apercu-2-menu-ligne.png`.
- Ce qui se passe : Aperçu, Détails, Extraire, corbeille, Modifier, Nouvelle version, Extraire l'OCR, Verrouiller
  (avertissement), Cycle de vie, Ouvrir dans l'éditeur. Les trois gestes courants manquent.
- Attendu : Télécharger, Partager, Lier depuis la ligne. « Extraire » (réserver), « Extraire l'OCR » (lire le texte)
  et « Verrouiller (avertissement) » se confondent.

### D5 (gênant) : commercial et technicien créent des dossiers dans « Documents clients »

- Gestes : `/ged`, « Créer un dossier », nom, « Valider » (`scripts/12-creation.mjs`).
- Captures : `captures/bur-com-creer-1-dialogue-dossier.png`, `bur-com-creer-2-apres-envoi.png`,
  `tel-tech-creer-2-apres-envoi.png`.
- Ce qui se passe : « Dossier créé. » pour les deux. Aucun bouton pour supprimer un dossier ensuite (Renommer,
  Déplacer seulement). « Nouvelle armoire » leur est aussi montré (non essayé).
- Attendu : armoire tenue par l'ERP (règle fondateur) non modifiable par ces rôles, ou dossier supprimable.

### D8 (gênant) : une pièce jointe sur une fiche est introuvable dans la bibliothèque

- Gestes : fiche du lead `essai-l5-etape0-lead`, onglet « Pièces », déposer un fichier ; puis `/ged`, recherche du nom
  exact (`scripts/27-lead-depot.mjs`, `28-biblio-cherche.mjs`, commercial et directeur).
- Captures : `captures/bur-com-lead-5-depose.png`, `bur-com-pj-1-recherche-biblio.png`.
- Ce qui se passe : « Aucun résultat » ; la bibliothèque ne liste que ses propres documents. Aucun écran ne le dit.
- Attendu : le fichier d'un client se retrouve au même endroit, ou l'écran dit où chercher.

### D9 (gênant) : au téléphone, « Pièces » est tout en bas de la fiche lead

- Gestes : 390×844, ouvrir le lead (`scripts/29-lead-tel-temps.mjs`).
- Captures : `captures/tel-com-lead-3-fiche.png`, `tel-com-lead-5-depose.png`, `tel-com-lead-7-note.png`.
- Ce qui se passe : l'onglet « Pièces » est à environ 6 100 px (9 écrans de glissement). La barre du bas propose
  Appeler, WhatsApp, Note, pas Photo. Détour non dit : toucher « Note » amène juste sous les onglets.
- Attendu : « Photo » ou « Pièces » accessible dès l'ouverture.

### D13 (gênant) : le client reçoit un PDF nu, sans nom de société

- Gestes : ouvrir le lien (adresse complétée à la main) sans session, bureau et téléphone (`scripts/36-public.mjs`).
- Captures : `captures/bur-public-partage-valide-1.png`, `tel-public-partage-valide-1.png`.
- Ce qui se passe : la page est remplacée par le fichier brut (adresse `blob:…`) : ni société, ni nom du document,
  ni bouton « Télécharger ».
- Attendu : une page au nom de la société avec le nom du document et « Télécharger ».

### D15 (gênant) : la page publique de dépôt ne dit ni qui demande, ni quels fichiers

- Gestes : ouvrir le lien au téléphone sans connexion ; déposer un `.docx` (`scripts/39-depot-public.mjs`).
- Captures : `captures/tel-public-depot-valide-1.png`, `tel-public-depot-valide-3-docx.png`.
- Ce qui se passe : « Déposer un document », sans société ni message ; formats et taille non annoncés ; l'erreur
  « Format non supporté » apparaît trois fois (dont « File : … ») avec « Veuillez patienter avant de réessayer ».
- Attendu : nom de la société, formats acceptés avant l'envoi, une seule erreur en français.

### D17 (gênant) : « Réessayer » ne fait rien

- Gestes : faire répondre 500 à `/api/django/ged/cabinets/**`, ouvrir `/ged`, rétablir, « Réessayer » (même script).
- Capture : `captures/bur-com-panne-5-apres-reessayer.png`.
- Ce qui se passe : aucune requête ne part, l'erreur reste ; « Actualiser » est grisé. Il faut recharger la page.
- Attendu : le bouton recharge. (Le « Réessayer » de la panne des dossiers n'a pas été essayé.)

### D21 (gênant) Celui qui ajoute une photo ne peut pas la retirer (technicien sur le chantier, commercial sur le lead)
Gestes : rev_technicien ajoute une photo au chantier CHT-202612-0006 ; rev_commercial joint un fichier à son lead.
Constaté : aucun bouton pour retirer ; la vignette du technicien n'offre que « Déplacer vers une autre phase », les lignes de pièces du commercial n'ont aucune action. La direction, elle, a « Retirer » sur la même photo. Aucun message ne dit à qui demander.
Attendu : pouvoir annuler sa propre erreur (photo ratée, mauvais fichier), ou voir qui peut le faire.
Captures : captures/tel-tech-chantier-7-galerie-ouverte.png, captures/tel-com-lead-9-visionneuse.png.

### C1 (gênant) Pages publiques : une panne réseau s'annonce comme un lien mort (rejoué)
Gestes : sans session, ouvrir `/ged/depot/<jeton valide>`, `/ged/partage/<jeton>` ou `/ged/signature/<jeton>` pendant que `/api/django/ged/**` est coupé (bureau et téléphone).
Constaté : bandeau rouge « Ce lien de dépôt est introuvable ou a expiré. » sur un lien pourtant valide (partage : « introuvable ou n'est plus disponible ») ; la vraie cause n'apparaît que dans un message passager ; aucun bouton « Réessayer ». Le client croit son lien mort et rappelle.
Attendu : « Connexion impossible » à la place du bandeau, avec « Réessayer ».
Captures : captures/bur-public-depot-valide-coupe.png, captures/tel-public-depot-valide-coupe.png (témoin : captures/bur-public-depot-valide-ok.png).

### D6 (mineur) : au bureau, la liste des documents est écrasée

- Capture : `captures/bur-dir-apercu-2-menu-ligne.png` (1440×900).
- Ce qui se passe : le nom du fichier passe sur 3 lignes, auteur et date se touchent, ni taille ni type.
- Attendu : le nom sur une ligne, colonnes séparées.

### D7 (mineur) : code technique et anglais dans « Détails »

- Gestes : ligne d'un document, « Détails ». Capture : `captures/bur-dir-apercu-3-details.png`.
- Ce qui se passe : pastille « nouvelle_version », onglet « Timeline ».
- Attendu : « Nouvelle version », « Historique ».

### D10 (mineur) : noms de pièces coupés et limite de fichier écrite trois fois

- Captures : `captures/bur-com-lead-5-depose.png`, `tel-com-lead-5-depose.png`.
- Ce qui se passe : « essai-l5-etap… » pour tous les fichiers (on ne les distingue pas) ; « PDF · PNG · JPEG · WEBP —
  max 10,0 Mo · PDF/PNG/JPEG/WebP — 10 Mo max » puis une troisième fois dessous.
- Attendu : nom lisible (2 lignes), limite dite une fois.

### D18 (mineur) : l'adresse `/ged?document=<id>` n'ouvre rien

- Gestes : ouvrir `/ged?document=2` (document existant), session commercial (`scripts/41-adresse.mjs`).
- Capture : `captures/bur-com-adresse-1-document.png`.
- Ce qui se passe : bibliothèque vide de sélection, « Aucun dossier sélectionné », aucun appel pour ce document ;
  ouvrir un document ne change pas non plus l'adresse. On ne peut pas envoyer à un collègue « ce document-là ».
- Attendu : le dossier ouvert et l'aperçu du document. (Quel écran fabrique de tels liens : non vu.)

### D20 (mineur) Fiche chantier : compteurs des phases contradictoires et étiquettes coupées
Gestes : même vue « Photos & fichiers ».
Constaté : « Pendant (3) » avec 3 vignettes porte le badge « À compléter », et l'en-tête dit « 0 photo du chantier · 10 photos des interventions · 0/3 phase couverte » ; les étiquettes sous les vignettes sont coupées (« Pose — 28/ »), la liste de phase affiche « Avar » au bureau.
Attendu : une phase qui montre des photos ne se dit pas à compléter (ou dit pourquoi) ; étiquettes lisibles.
Captures : captures/tel-tech-chantier-3-photos.png, captures/bur-tech-chantier-8-visionneuse.png.

### C2 (mineur) Pages publiques au téléphone : le message passager recouvre la page (rejoué)
Gestes : même panne à 390 × 844 ; ou envoyer un fichier refusé sur la page de dépôt.
Constaté : le message couvre le titre et le bandeau (ou le libellé « Fichier ») ; sa croix est un ovale étroit à cheval sur le coin.
Attendu : le message ne cache pas le contenu ; une croix ronde de taille touchable.
Captures : captures/tel-public-depot-valide-coupe.png, captures/tel-public-depot-valide-3-docx.png.

## Bon, à ne pas casser

- Dépôt d'un fichier : 4 clics, 0,9 à 1,9 s, formats et taille annoncés (PDF, PNG, JPEG, WEBP, 10 Mo), nom prérempli,
  « Document téléversé. » ; dialogue net au téléphone.
- Dossier vide : message clair et bouton « Téléverser un document ».
- Aperçu d'une image ; « Ouvrir dans un onglet » ; recherche rapide (moins de 0,2 s), un résultat ouvre l'aperçu.
- Écrans réservés : page « Accès refusé (403) » nette.
- Pièces jointes de la fiche : plusieurs fichiers à la fois, envoi 0,6 s au téléphone, compteur à jour.
- Lien transverse : un numéro faux est refusé (« Cible introuvable. »), la liste affiche le nom du lead.
- Révocation : confirmation claire nommant le document ; le lien révoqué dit « introuvable ou a été révoqué ».
- Lien de dépôt : adresse complète copiée d'office ; dépôt public confirmé par « Merci ! Votre fichier a bien été déposé. »
- Chargement : lignes grisées ; recherche en panne : « La recherche a échoué. Réessayez. » ; armoires et dossiers en panne : message et bouton.
- Photo au chantier (technicien, téléphone) : 3 touchers, envoi 0,3 s, compteur mis à jour et ligne « 1 photo ajoutée » au fil ; le retrait (direction) demande confirmation et annonce la corbeille de 30 jours.

## À vérifier (pas prouvé à l'écran)
- D1 en production : le refus d'affichage en cadre vient des réponses de cette pile de revue ; à rejouer sur l'instance réelle.
- D22 : que le commercial puisse aussi mettre à la corbeille les documents des autres (joué sur le sien seulement) ; le technicien n'a pas été essayé.
- Chantier au téléphone : la fiche montre « Documents 2 » (devis et reçu « accès réservé » pour le technicien) ; pas joué au-delà.
- Pages publiques : sur une erreur 500, le bandeau reprend le message du serveur trois fois (essayé avec une réponse simulée seulement).

## Non essayé
- Appareil photo réel du téléphone (navigateur sans tête : un fichier a été choisi à la place).
- Aperçu d'un PDF sur un vrai téléphone (le navigateur sans tête n'a pas de lecteur PDF).
- Lead, client et chantier pour le commercial : les données de démonstration ne lui en donnent aucun ; j'ai créé un lead d'essai. Fiche client : aucune pièce jointe ajoutée.
- « Nouvelle armoire », Renommer, Déplacer, Importer (CSV), OCR, Scinder, Caviarder, signature avec un jeton valide, Corbeille (restauration).
- Liens et partages avec le responsable.

## Objets d'essai laissés sur la pile de revue
- Retirés : 9 documents (mis à la corbeille, récupérables), le lien transverse, 3 pièces du lead, la photo du chantier CHT-202612-0006 (corbeille 30 jours ; le fil du chantier garde la trace de l'ajout et du retrait).
- Lead 2402 `essai-l5-etape0-lead` : archivé (la fiche n'offre pas de suppression).
- Dossiers `essai-l5-etape0-com` et `essai-l5-etape0-tech` dans « Documents clients » : aucun bouton de suppression.
- Liens de dépôt publics 1, 2, 3 sur le premier de ces dossiers : toujours actifs, sans expiration, aucun écran pour les retirer.
- Partage 1 : révoqué (n'apparaît plus après mise à la corbeille de son document).
- Le client « essai-l5-etape0 » (n° 2644) n'est pas de moi : non touché.
