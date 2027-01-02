# Documents : notes des maquettes (L5, 01/01/2027)

Direction (`recherche/documents-SYNTHESE.md`) : une vue « Pièces » sur la fiche client, lead et chantier, qui lit la GED et les
pièces jointes sans rien déplacer ; le partage d'abord réparé ; le menu réduit. Les ids `R..` sont ceux de la synthèse
(`DOC-R..`), les ids `D..`, `C..` ceux de `etape0/documents/constats.md`. Captures « actuel » : `etape0/documents/captures/`.
Données d'exemple inventées pour la maquette (celles du brief) ; les adresses `erp.exemple.ma` sont fictives.

Contrôle `capturer.cjs` sur les six écrans : `dehors`, `coupe`, `petits`, `cibles` vides, `dores` 1, `police` vrai.

Les coûts « avant » viennent de `etape0/documents/cout.md` (mesurés à l'écran). Les coûts « visé » sont **notre objectif**,
comptés sur la maquette : rien n'est construit, rien n'est mesuré.

## 1. Documents-FichePieces (bureau, Reda) : le volet « Pièces » d'un client

- **Exigences** : R01, R02, R16, R17, R21, R25, R26, R27, R33.
- **Constats résolus** : D4 (Partager et Lier à portée), D8 (la pièce jointe et le document au même endroit), D9 (« Pièces » est un
  onglet en haut), D10 (nom entier, une ligne), D11 (lier par le nom, plus de numéro).
- **Ce qui change** : aujourd'hui les documents de la bibliothèque n'apparaissent pas sur la fiche et l'onglet « Pièces » du lead est
  en bas (`tel-com-lead-3-fiche.png`, `bur-dir-lien-8-lead-pieces.png`). Ici une seule liste, chaque ligne dit d'où vient la pièce
  (devis, fiche client, prospect, chantier, bibliothèque). Deux actions visibles, le reste sous « … ». À droite, ce qui manque avant
  la pose et le lien ouvert.
- **Notre choix** : les filtres « Tout / Devis et factures / Photos / Autres documents » ; la colonne de droite. La liste des six
  pièces attendues est un **exemple** : la vraie liste est à donner par Reda (décision 3). Le « 6 » de l'onglet (lignes du volet) et
  le « 4 sur 6 » (pièces attendues) sont deux comptes différents ; à séparer plus nettement si la liste réelle prête à confusion.
- **Coût visé** : tâche 5 (lier un document à un client) 5 clics, 2 écrans, un numéro à trouver → 2 à 3 clics (« Lier un document
  existant », nom, choisir), 1 écran, 0 numéro. Tâche 3 (joindre un fichier) 3 clics → 3 clics, sans défilement.

## 2. Documents-Partage (bureau, Salma) : la fenêtre « Partager »

- **Exigences** : R21, R22, R25.
- **Constats résolus** : D12 (adresse entière, « Copier », échéance), D4.
- **Ce qui change** : aujourd'hui le partage est sous « Rétention & archivage », l'adresse est `/ged/partage/...` sans nom de site,
  sans « Copier », « Jamais » par défaut (`bur-dir-partage-4-liste.png`). Ici il part du document, en une fenêtre.
- **L'état dessiné** est celui d'après le clic « Créer et copier le lien ». Avant ce clic, la même fenêtre montre les puces de durée
  et ce bouton doré : **notre choix** de ne pas créer un lien public à la seule ouverture de la fenêtre. Gestes : « Partager » puis
  « Créer et copier » = 2 (R21 demande 3 au plus).
- La « dernière fois » d'ouverture demande un champ qui n'existe pas (le modèle `PartageGed` ne garde qu'un compteur
  `telechargements`). Le mot de passe existe déjà côté serveur.
- La durée de 30 jours présélectionnée est la recommandation de la décision 4, pas une règle prise.
- **Coût visé** : tâche 6, 4 clics + choix du document + recopie à la main, 2 écrans → 2 clics, 1 écran, 0 saisie.

## 3. Documents-Liens (bureau, Reda) : « Liens ouverts »

- **Exigences** : R22, R26, R39.
- **Constats résolus** : D14 (les liens de dépôt sont listés, datés, coupables), D12.
- **Ce qui change** : aucun écran ne liste aujourd'hui les liens de dépôt ; les partages sont sous « Rétention & archivage »
  (`bur-com-depotlien-2-toast.png`, `bur-dir-partage-4-liste.png`). Menu proposé : Documents, Liens ouverts, Corbeille, Réglages
  (aujourd'hui 12 écrans sous Documents pour la direction, étape 0 ; le menu se voit sur `bur-dir-apercu-2-menu-ligne.png`).
- La ligne « Sans date de fin » montre comment un lien ancien serait signalé (0 lien de dépôt en production d'après
  `usage-prod.md` : la ligne est illustrative).
- La note du bas reprend la règle déjà en place pour les partages : l'adresse n'est montrée qu'à son auteur et à la direction.
- **Coût visé** : tâche 7 (retrouver et couper un lien) 4 clics → 2 clics (« Liens ouverts », « Couper ») plus la confirmation.

## 4. Documents-Accueil (bureau, Reda) : la bibliothèque réduite

- **Exigences** : R03, R04, R05, R17, R39.
- **Constats résolus** : D3 (« benn » trouve Bennani), D6 (une ligne par nom, type, client, auteur, date), D8 (les pièces jointes
  sortent dans la recherche).
- **Ce qui change** : la recherche actuelle exige le mot entier et ignore les pièces jointes (`bur-com-recherche-3-5-Benzorgati.png`,
  `bur-com-pj-1-recherche-biblio.png`). L'arbre des dossiers reste (R04), les dossiers du fondateur ne bougent pas (R03). À droite
  « Récents » et « Par client ».
- **Notre choix** : la colonne de droite et ses libellés d'état (« Facture à solder », « Pièces demandées : 1 sur 3 »).
- **Coût visé** : tâche 2b, mot entier obligatoire → un morceau de mot, 1 clic pour ouvrir. Tâche 4 (retrouver une pièce jointe
  depuis la bibliothèque) impossible → 1 recherche. Tâche 1 (déposer) 4 clics → 3. Tâche 8 (voir un PDF au bureau) 2 → 1 (D1, écran
  d'aperçu non dessiné).

## 5. Documents-TelChantier (téléphone, technicien) : ajouter des photos

- **Exigences** : R08, R09, R10, R11, R13, R18, R20, R27.
- **Constats résolus** : D9 (onglet « Pièces » en haut), D19 (visionneuse) et D21 (retirer sa propre
  photo) ne sont **pas** dessinés.
- **Ce qui change** : aujourd'hui « Photos & fichiers » par phases, ajout en 3 touchers (`tel-tech-chantier-3-photos.png`). Ici
  deux boutons « Photo » et « Fichier » en bas, un état par fichier, « Réessayer » sur l'envoi raté, « Gardez cette page ouverte »,
  les pièces manquantes nommées.
- **Notre choix** : les photos montrées avec auteur et date sous chaque vignette. La grille avant / pendant / après n'est pas
  redessinée : elle reste telle quelle dans la recommandation de la décision 6.
- **Coût visé** : tâche 9, 3 touchers + appareil photo → 2 (« Photo » depuis l'onglet « Pièces ») + appareil photo, une fois le
  chantier ouvert. « Photo ou PDF, 10 Mo au plus » reprend la limite annoncée aujourd'hui.

## 6. Documents-TelClient (téléphone, client, en arabe) : la page publique d'un partage

- **Exigences** : R07, R37.
- **Constats résolus** : D13 (société, nom du document), C1 (une panne n'est plus annoncée comme un lien mort, « Réessayer »),
  C2 (rien ne recouvre la page).
- **Ce qui change** : aujourd'hui la page est remplacée par le PDF brut, et une panne réseau dit « introuvable »
  (`tel-public-partage-valide-1.png`, `tel-public-depot-valide-coupe.png`). La page actuelle télécharge le fichier directement : il
  faudra un point public qui rend le nom de la société, le nom du document et la date de fin **avant** le fichier.
- Le texte arabe est à relire par une personne qui lit l'arabe avant tout usage.
- État dessiné : échec du chargement. L'état normal (document et « Télécharger ») garde le même cadre ; il n'est pas dessiné.

## Non dessiné

- États « aucun résultat » (R06), chargement, vide, erreur et « pas le droit » de la bibliothèque (R07).
- Aperçu à côté de la liste, suivant / précédent (R19) ; visionneuse de photo au téléphone (D19).
- Dossier de remise (R28), plusieurs pièces dans un lien (R24), « À classer » (R36), page de dépôt (R13, D15).
- Corbeille et confirmation de suppression (D22), « Réglages ».
