# Pourquoi la maquette du suivi n'est pas belle, et comment elle peut le devenir

Critique à l'œil, le 27/12/2026, sur `maquette-suivi.html`. Rien n'a été modifié dans la maquette.

**Où sont les captures.** Toutes les captures citées « nous/… » sont dans
`C:\Users\kasri\AppData\Local\Temp\claude\s\878786406850\scratchpad\beaute\nous\`. Celles du style maison citées
« maison/… » sont dans `C:\Users\kasri\AppData\Local\Temp\claude\s\878786406850\scratchpad\beaute\maison\`, sauf
`Chantiers.png` et `Fiche.png`, qui sont dans `C:\Users\kasri\AppData\Local\Temp\claude\s\878786406850\scratchpad\maison\`.
Ce sont des dossiers temporaires : un nettoyage peut les vider.

**Le niveau visé.** Le style que le fondateur a approuvé pour l'atelier Calepinage et pour Chantiers. Ses valeurs
viennent de `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md` et de
`frontend/src/styles/chantiers/60-jetons-v2.css`, lus sur `origin/main`. Plus bas, `--ch-…` désigne un de ces jetons.

## 1. La première impression

1. On voit d'abord deux bandes bleu nuit, en haut et en bas : c'est l'outil de démonstration qui se voit le plus, pas l'écran.
2. Ensuite, on voit un mur de rectangles vides à droite : cinq boutons bordés par ligne, tous pareils, comme un formulaire à remplir.
3. Les noms des clients, qui sont le vrai sujet, arrivent en troisième, avec la même graisse que les boutons.
4. Tout est tracé au trait fin sur un fond gris-bleu froid : rien n'a d'épaisseur, rien ne flotte, rien n'est chaud.
5. C'est propre et lisible, mais cela ressemble à un plan de l'écran plutôt qu'à l'écran fini.

## 2. Les défauts, du plus coûteux au moins coûteux pour l'œil

### Ce qui fait l'essentiel de la laideur

| N° | Capture et endroit | Ce qu'on voit | Correction précise |
|---|---|---|---|
| 1 | nous/file-1440-clair.png, moitié droite ; nous/zoom-boutons-clair.png | Cinq boîtes bordées par ligne, 35 à l'écran pour 7 lignes entières. Même trait `#adb5cd`, même graisse 600, même bleu nuit. L'œil lit une grille, pas des clients. | Un seul bouton plein par ligne, le premier : fond `--ch-fond` `#f5f4f0`, sans bord, rayon 11. Les trois autres sont fantômes : ni fond ni bord, texte `--ch-texte-2` `#4a5072`, 13 px, graisse 500. Fond `#f5f4f0` et texte `#0c1335` au survol et au focus. Ils restent écrits en permanence : le clavier et le téléphone ne perdent rien. |
| 2 | nous/file-1440-clair.png, haut et bas | Le bandeau de démonstration prend 80 px en haut et 72 px environ en bas, soit 17 % de la hauteur, dans la couleur la plus forte de la page. Il coupe en deux la ligne d'Abdelilah Sefrioui. | Une seule barre de 40 px en haut, fond `#ebe9e2`, texte `#4a5072` 12 px, sans bleu nuit. Le bas est fermé par défaut, derrière un petit bouton « Essayer » de 40 px à droite. Le bleu nuit redevient libre pour l'ERP. |
| 3 | nous/file-1440-clair.png, fond | Fond `#f6f8fc`, traits `#dde3f0`, texte `#5a6488` : trois gris-bleus froids. Le doré est la seule chose chaude, il paraît posé là par erreur. | Fond papier `#f5f4f0`, pièces `#ffffff`, second niveau `#ebe9e2`. Le doré `#e2b54a` et le papier sont alors de la même famille. |
| 4 | nous/zoom-groupe-ligne-clair.png | Chaque groupe est un cadre de 1 px à coins de 10. Aucune ombre dans la page : tout est au même niveau. | Supprimer le cadre. Pièce blanche, rayon 22, ombre `0 8px 24px rgba(12,19,53,.07), 0 1px 2px rgba(12,19,53,.06)`. Entre les lignes, un filet `rgba(12,19,53,.08)` qui commence sous le nom, pas au bord. |
| 5 | nous/file-1440-sombre.png ; nous/zoom-boutons-sombre.png | Les traits `#5a6488` ressortent plus que les surfaces. Carte et fond sont presque de la même teinte (1,06 pour 1). Résultat : un dessin au fil de fer sur du noir. | Fond `#0a0f2a`, pièce `#121a3f`, second niveau `#1a2350`, filets `rgba(255,255,255,.08)`. Aucun trait autour des boutons. |
| 6 | nous/zoom-boutons-clair.png, deuxième colonne | « Pas joint » flotte dans une boîte de 152 px, plus large que le geste principal « Appeler » (114). La taille dit le contraire de l'importance. | Largeurs au contenu, en colonnes fixes : 108, 96, 88, 70, 34, écart 4, soit 412 px au lieu de 516. « Envoyé sans réponse » devient « Sans réponse » et « Pas encore ouvert » devient « Pas ouvert ». |
| 7 | nous/zoom-tete-clair.png | Avant la liste, quatre lignes de texte de 13 à 14 px, presque pareilles : date, contrôle, équipe, ordre. Aucune ne domine, on ne sait pas laquelle lire. | Titre 24, ligne d'ordre 13 px en `#656b8c`, contrôle et équipe sortis de cette pile (section 4, points 6 et 7). |
| 8 | nous/appel-1440-clair.png ; nous/zoom-appel-clair.png | La ligne ouverte teinte en bleu pâle une surface de 1 320 × 530 px, avec une vingtaine de rectangles bordés dedans et 250 px vides en bas à gauche. | Fond blanc, pas de teinte. Seule la zone de réponse prend le fond `#f5f4f0`, rayon 16, 16 px de marge intérieure. Les choix sont des pastilles blanches de 36 px, bleu nuit une fois choisies. |

### La hiérarchie et le texte

| N° | Capture et endroit | Ce qu'on voit | Correction précise |
|---|---|---|---|
| 9 | nous/zoom-groupe-ligne-clair.png, « Le client nous attend » | Le titre du groupe (14,5 px) est plus petit que le nom du client (15 px) : l'ordre est à l'envers. | Titre de groupe : Archivo 600, 18 px, -0,01 em. Compte à côté : 13 px, `#656b8c`. Nom : 15 px, graisse 600. |
| 10 | Toute la page | Huit tailles voisines : 22, 15, 14,5, 14, 13,5, 13, 12,5, 11,5. L'œil sent un flou sans pouvoir le nommer. | Cinq tailles : 24, 18, 15, 13, 12. Rien sous 12. Trois graisses : 400, 500, 600 ; 700 seulement pour les chiffres et le bouton doré. |
| 11 | nous/zoom-tete-clair.png, titre ; nous/file-tel-clair.png | Les mots se collent : « Suividesrelances ». Mesuré : l'espace d'Archivo fait 4,3 px à 22 px, contre 5,7 px pour Hanken Grotesk, et le resserrement de -0,02 em l'écrase encore. | `letter-spacing: -.01em` et `word-spacing: .06em` sur tous les titres Archivo. |
| 12 | nous/file-1440-clair.png, colonne du milieu | La date flotte à 717 px, loin du nom et loin des boutons. Elle est vide dans deux lignes sur trois du premier groupe, et mélange trois genres d'information. | La mettre sur la ligne du nom, alignée à droite de la colonne de texte. 13 px, chiffres alignés. Rouge `#c2410c` seulement si c'est dépassé. |
| 13 | nous/controle-1440-clair.png ; nous/zoom-controle-haut-clair.png | « En retard : 18 étapes » est un titre de 16 px. Le chiffre qui compte est noyé dans une phrase. | Chiffre Archivo 700, 38 px, -0,025 em ; unité « étapes » 14 px `#656b8c` sur la même ligne de base ; libellé 13 px au-dessus. |
| 14 | nous/appel-1440-clair.png, ligne « Devis : … Report : … » | Cinq faits en gras à la suite : tout crie, rien ne ressort. | Le montant et l'étape en 600, le reste en 400 `#4a5072`. Une grille de trois colonnes, libellé 12 px au-dessus de la valeur 14 px. |
| 15 | nous/zoom-groupe-ligne-clair.png, nom arabe | Le nom arabe paraît plus noir que les noms latins et touche presque la phrase dessous. | Graisse 600, 14 px, interligne 22 px, et 2 px d'air avant la phrase. |
| 16 | nous/ligne-1440-clair.png | « 57 pixels de haut » est répété sept fois et les légendes en gras rivalisent avec les lignes. | Légendes en 13 px, 400, `#656b8c`. La mesure est dite une fois, sous le titre. |

### Les alignements et l'espace

| N° | Capture et endroit | Ce qu'on voit | Correction précise |
|---|---|---|---|
| 17 | nous/file-1440-clair.png, bord gauche | Quatre débuts de ligne : titre à 96, groupe à 108, « En retard » à 130 à cause du chevron, nom à 141. | Deux débuts : le bord intérieur de la pièce (22 px), et le nom après le signe (22 + 26 px). Le chevron passe à droite du compte. |
| 18 | nous/file-1920-clair.png | Sur grand écran, le contenu s'arrête à 1 320 px, collé à gauche, avec 500 px vides à droite, tandis que « Compte A, 10 h 42 » part au bout. | Pièces sur toute la largeur jusqu'à 1 600 px, puis centrées avec le bandeau. Le surplus va au panneau de droite (300 px à 1440, 400 à 1920). |
| 19 | nous/equipe-1440-clair.png ; nous/zoom-equipe-tableau-clair.png | Le tableau est étiré sur 1 286 px : on perd la ligne entre « Compte B » et « 9 ». Colonnes de largeurs inégales, traits partout. | Tableau de 870 px au plus. Nom 260, puis cinq colonnes égales de 110. Lignes de 56 px, filets à 8 %. |
| 20 | nous/zoom-equipe-tableau-clair.png, colonne « En retard » | Les nombres soulignés sont plus gras et posés 1 à 2 px plus haut que leurs voisins. | Même ligne de base pour toute la rangée. Archivo 600, 15 px, `#c2410c` dès qu'il y a un retard. Souligné au survol et au focus. |
| 21 | nous/zoom-appel-clair.png, colonne des issues | « Pas de réponse » est centrée dans sa boîte, les autres commencent en haut. Bonnes et mauvaises issues ont la même tête. | Tout aligné en haut, 12 px de marge. Un signe devant : point vert pour « Client joint » et « Visite acceptée », anneau ambre pour « À rappeler », triangle rouge pour « Client refuse ». |
| 22 | nous/controle-1440-clair.png, « Sans suite » | Trois boutons égaux par fiche, qui flottent face à un texte de deux ou trois lignes. | « Poser une suite » plein `#f5f4f0`, « Classer » et « Attribuer » fantômes, alignés sur la ligne du nom. |
| 23 | nous/reporter-1440-clair.png ; nous/appel-1440-clair.png | « Fermer » et « Fermer sans noter » sont décalés de 13 px : ce sont des boutons sans bord dont on voit la marge. | Marge gauche de -13 px, ou un bouton `#f5f4f0` visible. |

### Les couleurs qui se contredisent

| N° | Capture et endroit | Ce qu'on voit | Correction précise |
|---|---|---|---|
| 24 | nous/reporter-1440-clair.png | Quatre façons de dire « choisi » dans le même panneau : doré plein (« Demain »), anneau bleu (« 11 h »), case bleue, anneau bleu (« Reporter »). Et deux boutons dorés à la fois. | Choisi = bleu nuit `#0c1335`, texte blanc, partout. Le doré ne reste que sur le bouton qui valide. |
| 25 | nous/zoom-tete-clair.png, ligne « Équipe » | Un point vert devant « Compte D sans activité depuis 12 jours… permanence à nommer ». Le vert dit « tout va bien », le texte dit le contraire. | Anneau ambre `#c99a2b`, 12 px, trait de 2,5. |
| 26 | nous/zoom-groupe-ligne-clair.png, bord gauche | La barre bleue de la ligne marquée suit l'arrondi du cadre et fait un crochet. Avec le fond bleu, l'or et le rouge, c'est la ligne la plus chargée. | Retirer la barre. Fond `#f5f4f0`, rayon 14, débordant de 12 px de chaque côté du texte. |
| 27 | nous/file-1440-sombre.png, bouton « Appeler » | En sombre, l'or devient un jaune crème délavé. | Le même or qu'en clair : `#e2b54a`, texte `#0c1335` (9,4 pour 1, mesuré). |
| 28 | nous/etape-1440-clair.png et nous/etape-1440-sombre.png | Le message d'annulation cache des boutons (« Confier » se lit « er »). En clair, il se confond avec la bande bleu nuit placée juste dessous. | Le poser 16 px au-dessus du bas, à droite du rail, rayon 16. Laisser 88 px vides au bas de la liste. |
| 29 | nous/avant-1440-clair.png, schéma | Un grand rectangle doré plat est l'objet le plus fort de la vue. Et la phrase de la nouvelle ligne y est coupée (« il veut p… »), dans la vue faite pour la montrer. | Vraies vignettes des deux écrans, 420 px de large. Nouvelle ligne sur toute la largeur, sous l'ancienne. |

### Les détails de main

| N° | Capture et endroit | Ce qu'on voit | Correction précise |
|---|---|---|---|
| 30 | nous/zoom-survol-bouton-clair.png | Au survol, un bouton se souligne au lieu de changer de fond : on dirait un vieux lien. | Fond `#ebe9e2` en 120 ms, sans soulignement. |
| 31 | nous/zoom-boutons-clair.png | Le mot est 1 à 2 px plus haut que son icône. | Interligne de 20 px, icône de 16 px, `align-items: center`, sans `line-height: 1.15`. |
| 32 | nous/zoom-focus-clair.png | Les lettres A, I et R portent un trait épais et décollé : on dirait une faute ou une saleté. | Trait de 1 px à 3 px de la lettre, à 45 % d'opacité. Seulement quand le clavier sert. |
| 33 | nous/file-1440-clair.png, début de ligne et bouton | Le téléphone est dessiné deux fois par ligne, à gauche et dans « Appeler ». | Garder celui du bouton. À gauche, le signe d'état : triangle, anneau ou point, 12 px. |
| 34 | nous/file-1440-clair.png, menu et fil d'Ariane | « Relances », puis « Suivi des relances », puis encore « Suivi des relances » en 100 px. Icônes de 16 px fines et anonymes. | Supprimer le fil d'Ariane. Icônes de 20 px, trait de 1,8. |
| 35 | nous/etat-fini-clair.png | « C'est fait pour aujourd'hui » est une grande boîte vide. Le meilleur moment de la journée est le plus triste. | Pièce sans bord. « 21 » en Archivo 700, 58 px, puis « étapes faites », coche verte `#1e7a57`, et demain en une ligne. |
| 36 | nous/etat-chargement-clair.png | Huit lignes avec cinq pavés gris chacune : même l'attente ressemble à une grille. | Deux barres et un seul pavé par ligne, `#ebe9e2`, trois lignes, qui s'effacent vers le bas. |
| 37 | nous/etat-rate-clair.png | Trois lignes de suite en rouge gras : beaucoup de peur pour une saisie qui est gardée. | Triangle rouge de 12 px, « Non enregistré » en `#c2410c` 600, et « votre saisie est gardée » en `#4a5072` 400. |

### Le téléphone

| N° | Capture et endroit | Ce qu'on voit | Correction précise |
|---|---|---|---|
| 38 | nous/file-tel-clair.png, boutons | « Il a / répondu » et « Envoyé sans / réponse » passent sur deux lignes à 12,5 px. Cinq boîtes par client, tassées. | Premier geste plein, 104 px, avec icône. Puis « Sans réponse », « Répondu », « Reporter » en 13 px sur une ligne, fantômes, 44 px de haut. Marge de 14 px, et 4 px entre eux. |
| 39 | nous/file-tel-clair.png, haut | Le titre est écrit deux fois en 50 px. Puis onglets, contrôle, équipe et ordre : six étages séparés par des traits avant le premier client, à 377 px. | Un seul titre de 22 px avec la date. Contrôle et équipe en deux pastilles de 44 px sur la même rangée. Premier client visé vers 260 px. |
| 40 | nous/file-tel-clair.png, bord gauche | Le nom commence à 12 px du bord, le titre du groupe à 16 : un décalage de 4 px qui fait négligé. | 16 px de marge d'écran et 14 px dans la pièce, partout. |
| 41 | nous/appel-tel-clair.png | Seize boîtes au même trait. « Fermer » est aussi fort que « Client joint ». | « Fermer » devient une croix dans un rond `#f5f4f0` de 44 px. Les choix sont des pastilles pleines. Les issues sont une liste à lignes de 60 px, avec un signe. |

## 3. Ce qui est réussi et ne doit pas bouger

- Les phrases qui disent pourquoi la ligne est là et quoi demander. C'est le vrai luxe de cet écran.
- L'ordre des groupes, écrit en clair, et un seul geste doré à la fois dans la file.
- Un seul signal rouge par ligne ; aucun reproche dans les textes.
- Les gestes toujours au même endroit d'une ligne à l'autre.
- Le grand numéro de téléphone dans l'appel, et chaque issue qui dit ce qu'elle va poser.
- Le message avec « Annuler » : clair, court, placé au centre du regard (seule sa place en bas est à revoir).
- Les deux polices, le bleu nuit et l'or : ce sont déjà ceux de la maison.
- La variante « Deux gestes » : elle est nettement plus calme que « Quatre » (nous/file-deux-1440-clair.png). Elle prouve que les boîtes sont bien le premier problème.

## 4. Notre maquette posée à côté du style maison

Regardé : maison/Main.png, Materiel.png, Planning.png, TelJournee.png, TelIntervention.png, Chantiers.png et Fiche.png.
La vue la plus proche de la nôtre est « À régler maintenant » (Main.png) : même objet, une liste de clients avec la
raison et le geste. Là-bas : un seul bouton par ligne, sans bord, et une seule ligne dorée.

| N° | Le style maison | Chez nous | Comment le reprendre |
|---|---|---|---|
| 1 | **Bandeau flottant** : 56 px, à 16 px des bords, blanc, rayon 16, `--ch-ombre-posee`. Titre Archivo 600 16 px, date 13 px, recherche à droite. | Barre plate de 44 px collée aux bords, avec fil d'Ariane. | « Relances », la date, puis « à jour 10 h 42 » en vert `--ch-ok` 12 px, et « Clavier ? ». Sans bouton « Nouveau » : la file n'en a pas besoin. |
| 2 | **Rail flottant** : 76 px, rayon 20, tuiles de 64 × 64 rayon 14, écart 6, libellé 12 px. | Colonne de 72 px collée au bord, libellés de 11,5 px. | Quatre tuiles : Relances, Contrôle, Équipe, Leads. Pastille rouge `--ch-refus` « 3 » sur Contrôle quand il y a des points à voir. |
| 3 | **Papier chaud et pièces blanches** : fond `#f5f4f0`, pièces `#ffffff` sans cadre, écart de 16 px entre elles. | Gris-bleu, cadres au trait. | La file est une pièce. Chaque bloc du contrôle est une pièce. Le tableau d'équipe est une pièce. |
| 4 | **Ombre teintée** bleu nuit à 7 % et 6 %. Filets de 8 à 14 %. | Aucune ombre, des traits partout. | `--ch-ombre-posee` sous les pièces, `--ch-filet` entre les lignes, rien autour des boutons. |
| 5 | **Rayons qui s'emboîtent** : carte 22, rail 20, bandeau 16, tuile 14, bouton 11, puce 10. | Neuf rayons ou plus, sans règle. | File, contrôle, équipe : 22. Ligne marquée : 14. Boutons : 11. Pastilles de filtre : 22 (44 de haut). |
| 6 | **Bleu nuit = ce qui est actif** (`--ch-actif`, pictogramme `#e2b54a`, ombre `0 6px 14px rgba(12,19,53,.28)`). | Actif = bleu pâle ou anneau bleu. | Tuile du rail, filtre choisi, heure choisie, jour choisi : tous en bleu nuit. |
| 7 | **Un seul aplat doré par écran**, 52 px, rayon 13 à 14, ombre `--ch-action-ombre`. | Un doré de 36 px sans relief, parfois deux. | File : « Appeler » de la prochaine action. Contrôle : « Répondre » à la décision attendue. Équipe : « Confier ses fiches » de Compte D. |
| 8 | **Archivo pour titres et chiffres**, Hanken Grotesk pour le reste. Chiffre 38 ou 52-58, unité au tiers, en gris. | Chiffres en Hanken, de la taille du texte. | Contrôle : « 18 étapes », « 3 fiches », « 1 décision » en 38 px, dans trois pièces de 176 px de haut, comme « Équipes sorties ». Équipe : « 39 restantes » dans le bloc bleu nuit. |
| 9 | **Pastilles de filtre** : 44 px, rayon 22, blanches et ombrées ; la choisie en bleu nuit, compte en Archivo 700 doré. | Mots gris sans compte, le choisi dans un carré bleu pâle. | « Tout 17 », « Appels », « Messages », « Tâches », « E-mails », avec leur compte, à droite du titre. |
| 10 | **Trois signes** : triangle rouge « à régler », anneau ambre « à surveiller », point vert « tout va bien », avec légende en bas. | Losange, rond, et texte rouge sans signe. | Un signe de 12 px en tête de ligne : triangle si le rappel promis ou l'étape est dépassé, anneau si c'est à faire aujourd'hui, rien sinon. Un point partout deviendrait du bruit. Même signe dans le contrôle et l'équipe. |
| 11 | **Panneau bleu nuit « Prochaine action »** : surtitre doré 12 px en capitales, titre Archivo 600 18 px, raison 13 px `#c7cce3`, bouton doré de 52 px. | N'existe pas. L'action suivante est perdue parmi 35 boîtes. | Le client marqué s'y affiche : « Rappeler Karim Lahlou », la phrase, le numéro en Archivo 24 px, puis « Appeler » en doré. Équipe : « Compte D ne travaille plus la file ». |
| 12 | **Boutons secondaires pleins et sans bord** : `#f5f4f0`, 44 px, 14 px, graisse 600. | Bordés, 36 px. | Le premier geste de chaque ligne. Hauteur 40 pour tenir la ligne sous 64 px. |
| 13 | **Personnes en rond** : rond bleu nuit de 24 à 34 px, initiale dorée ; pointillé quand il n'y a personne. | Texte seul. | Équipe : un rond devant chaque compte, pointillé pour « Sans responsable ». Dans la file, seulement si l'on regarde les lignes de plusieurs comptes. |
| 14 | **Pied de pièce** : une phrase grise de 13 px sous un filet. | Explications posées au-dessus et à droite des titres. | « D'après ce que vous notez : l'ERP ne lit pas WhatsApp » va au pied de la file. |
| 15 | **Téléphone** : carte bleu nuit en tête, listes blanches de 60 px par ligne, zone dorée au pouce, onglet choisi en pastille bleu nuit. | Bandes pleine largeur séparées par des traits. | La ligne marquée devient la carte bleu nuit ; les autres vont dans des pièces de rayon 18, à 16 px du bord. |

**Quatre pièges en reprenant ce style**

- `--ch-texte-3` ne doit pas être posé sur `--ch-surface-2` : 4,28 pour 1 en clair, 4,25 en sombre (mesuré). Y mettre `--ch-texte-2` (6,45 et 6,62).
- En sombre, `--ch-navy` s'inverse et devient presque blanc. Le panneau « Prochaine action » serait un pavé éblouissant. Je propose, en sombre seulement, `#1a2350`, filet `rgba(255,255,255,.16)`, texte `#f3f5fb`, bouton doré inchangé.
- Le brief de la maquette demandait les couleurs de `tokens.css` et la ligne des Tâches. Adopter le style maison change cette règle : il faut l'écrire dans `CHOIX-PRIS.md`.
- Le même brief met le contrôle et l'équipe en une ligne chacun, au-dessus de la file. Les sortir dans la colonne de droite s'en écarte : c'est à trancher (repli décrit dans la direction 1).

**Et la page Tâches ?** Ses maquettes (nous/reference-taches-ecran-aujourdhui-matin-light.png) disent la même chose :
aucun cadre autour des lignes, titre de 28 px, texte principal en graisse 400, actions cachées au repos mais rendues au
focus. Les deux écrans soignés de la maison se ressemblent ; c'est le nôtre qui est à part.

## 5. Trois directions, toutes dans le style maison

### Direction 1 : la maison, fidèlement (recommandée)

1. **Idée.** La file à gauche, la prochaine action à droite. L'œil a un seul point fort, et la liste redevient une liste.
2. **Coque.** Fond `#f5f4f0`, marge 16. Bandeau 56, rayon 16. Rail 76, rayon 20, de sous le bandeau jusqu'au bas.
3. **Rangée de titre** (44 px) : « 17 relances à faire » en Archivo 600 24 px, « 4 faites » en 14 px, puis les pastilles de filtre avec leur compte.
4. **La file.** Une seule pièce blanche de 1 000 px, rayon 22, marges 22. Les groupes sont séparés par 24 px et un titre Archivo 18 px. La phrase d'ordre est écrite une fois, en 13 px, en haut de la pièce.
5. **La ligne** (58 à 60 px). Signe 12 px, écart 14. Nom 15 px 600, date à droite sur la même ligne. Phrase 13 px 400 `#4a5072`. Puis les gestes : 412 px.
6. **Les gestes.** Le premier plein, `#f5f4f0`, 40 px, rayon 11, avec son icône. Trois fantômes en 500 `#4a5072`, puis « ⋯ ». Survol et focus : fond `#ebe9e2`, texte `#0c1335`. Focus au clavier : contour de 2 px `#0c1335`, décalé de 2.
7. **La ligne marquée.** Fond `#f5f4f0`, rayon 14 ; son premier geste devient blanc. Pas de doré ici : il est dans le panneau.
8. **Colonne de droite** (300 px). Panneau bleu nuit rayon 22, lueur dorée en haut à droite : surtitre « Prochaine action », client, raison, numéro 24 px, « Appeler » doré de 52 px. Dessous, deux pièces : « Contrôle », chiffre 38 px et trois lignes à signe ; « Équipe », quatre ronds et leur compte de retards.
9. **Ligne ouverte.** Elle s'ouvre sur place, blanche. Questions à gauche avec pastilles juste après la question, issues à droite sur fond `#f5f4f0`. Le panneau de droite garde le numéro.
10. **Contrôle.** Rangée haute : bloc bleu nuit « 18 étapes en retard » en 52 px avec la barre par compte, puis deux ou trois chiffres de 38 px. Rangée basse : « Sans suite » et « Décisions attendues ».
11. **Équipe.** Même rangée haute, tableau à ronds dans une pièce de 870 px ; à droite, « Compte D ne travaille plus la file » en panneau bleu nuit.
12. **Téléphone.** Titre 22 px, une rangée de deux pastilles (contrôle, équipe), puis la ligne marquée en carte bleu nuit, 138 px au plus : marges 12, nom 22, phrase 2 × 19, écart 10, boutons 44. Les autres lignes dans une pièce blanche de rayon 18.
13. **Règles tenues, par calcul.** Première ligne vers 230 px pour 320 permis. Ligne de 60 pour 64. Un seul rouge et deux fonds par ligne. A, I et R restent.
14. **Risques.** La place est juste : la phrase la plus longue fait 490 px (mesurée en 13 px) pour environ 500 disponibles à 1440. Sous 1 360 px de large, le panneau doit passer au-dessus de la file, en bande de 88 px. Deux « Appeler » se voient pour le même client. Un nom très long (398 px, mesuré dans la vue « La ligne ») oblige à raccourcir la date en « promis 15 h ».
15. **Repli** si le contrôle et l'équipe doivent rester au-dessus de la file : deux pastilles sur la rangée de titre, « ▲ Contrôle 3 » et « ○ Équipe 2 ». La colonne de droite ne garde que le panneau bleu nuit.

### Direction 2 : une pièce par groupe, et la ligne marquée en bleu nuit

1. **Idée.** Même coque, mêmes jetons, sans colonne de droite : la prochaine action est dans la liste même.
2. **Palette.** Papier, blanc, bleu nuit. Le doré est uniquement sur la ligne marquée.
3. **Typographie.** Comme la direction 1 ; titre de groupe 18 px en tête de chaque pièce, compte en Archivo 700.
4. **La file.** Quatre pièces blanches de 1 316 px, rayon 22, écart 16. On voit les quatre paquets de la journée d'un coup d'œil.
5. **La ligne marquée** devient une tuile bleu nuit `#0c1335`, rayon 14 : nom blanc, phrase `#c7cce3`, rouge clair `#f26b5b`, « Appeler » doré.
6. **Les boutons.** Fantômes partout. Au repos, le premier geste garde son icône et le texte `#0c1335` ; les autres sont en `#4a5072`.
7. **Contrôle et équipe.** Deux lignes de 44 px dans une première pièce, avec leur signe : la règle « une ligne chacun » est tenue telle quelle.
8. **Téléphone.** C'est la plus naturelle : les pièces s'empilent, la carte bleu nuit descend de client en client.
9. **Ce que ça risque.** La tuile bleue change de place à chaque geste : c'est utile, mais remuant. Et 1 316 px laissent un vide entre la phrase et les gestes.
10. **En sombre**, la tuile a besoin de la même exception de couleur que le panneau de la direction 1.

### Direction 3 : une seule pièce, gestes en pastilles

1. **Idée.** La plus proche de la maquette d'aujourd'hui : on garde les quatre gestes bien visibles, mais on les adoucit.
2. **Palette.** Celle de la maison. Les gestes sont sur `#f5f4f0`, dans la pièce blanche.
3. **Typographie.** Comme la direction 1, avec les gestes en 13 px, graisse 500.
4. **La file.** Une pièce de 1 316 px, groupes séparés par un titre et un filet.
5. **Les gestes.** Quatre pastilles sans bord, 36 px, rayon 18, écart 6. La première a l'icône et le texte en 600.
6. **La ligne marquée.** Fond `#f5f4f0`, pastilles blanches, la première dorée.
7. **Au-dessus.** Une bande bleu nuit de 88 px, rayon 22 : « 17 à faire », barre d'avancement, contrôle et équipe à droite.
8. **Téléphone.** Les pastilles passent à 44 px et tiennent sur une rangée avec les libellés courts.
9. **Ce que ça risque.** C'est la moins belle des trois : 35 pastilles pâles restent 35 objets. L'effet de grille baisse sans disparaître.
10. **Son avantage.** Le moins de travail, et aucune habitude changée.

**Mon choix : la direction 1.** Elle supprime le mur de boutons, elle reprend le panneau que le fondateur a approuvé dans
Chantiers, et elle remplit les grands écrans. Si elle est jugée trop lourde à construire, prendre la direction 2.
Si une seule chose doit être faite, ce sont les défauts 1 à 5 : à eux seuls, ils changent l'impression.

## 6. Ce que je n'ai pas pu voir

- **Les trois directions ne sont pas dessinées.** Leurs hauteurs et largeurs sont calculées, sauf les textes (mesurés dans la vraie police) et les contrastes cités avec leur chiffre.
- **L'ERP lui-même.** Je n'ai pas ouvert les pages Tâches et Chantiers réelles : seulement leurs maquettes et leur code. Aucune capture du style maison en sombre : je n'en ai lu que les jetons.
- **Le grand chiffre du bloc bleu nuit** : 58 px dans le langage, 52 px dans le code. J'ai pris 52.
- **Le mouvement.** Des images fixes ne disent rien des transitions.
- **Un vrai téléphone.** Seulement le cadre de 390 px, dans Edge.
- **Des états non regardés** : menu « Plus », panneaux latéraux du contrôle, message du matin, heure promise due, nouvelles demandes, chargement raté, mise à jour ratée. Et les états « tout est fait », chargement, enregistrement raté et filtre vide en sombre.
- **Les chemins donnés pour les Tâches** n'existent pas tels quels : j'ai lu `frontend/src/design/tokens.css`, `frontend/src/features/taches/ui/LigneTache.jsx` et `frontend/src/styles/taches/base.css`.
