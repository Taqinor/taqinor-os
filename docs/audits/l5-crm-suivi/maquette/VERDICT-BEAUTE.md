# La maquette redessinée est-elle belle ?

Jugement du 27/12/2026 sur `maquette-suivi.html` (version du commit `cffbb68368`), par quelqu'un qui ne l'a ni dessinée ni
critiquée avant. La maquette n'a pas été modifiée.

**Réponse courte.** Oui, elle est maintenant de la même famille que Chantiers et la fiche. Le mur de boutons a disparu, et
l'œil sait où aller. Elle est propre, pas encore très belle. Quatre choses la retiennent : un petit graphique qui montre des
longueurs fausses, des vides mal placés, des informations dites deux ou trois fois, et des finitions inégales dans les
panneaux et les états.

**Captures.** Toutes dans `C:\Users\kasri\AppData\Local\Temp\claude\s\878786406850\scratchpad\beaute\juge\`. C'est un
dossier temporaire. Sauf mention, elles sont en 1440 × 900, thème clair.

## 1. Verdict par vue

| Vue | Verdict | Pourquoi | Capture |
|---|---|---|---|
| Avant / après | EN DESSOUS | Les deux écrans sont des schémas gris, et la « nouvelle ligne » montrée n'est pas celle de la file à 1440. | `v-avant-clair.png` |
| 1. File du jour | PROCHE | La meilleure vue. Il reste les creux entre les gestes, la coupe nette en bas et des traits trop forts en sombre. | `v-file-clair.png` |
| 2. La ligne | EN DESSOUS | « 60 pixels de haut » est écrit partout, et la ligne « ordinaire » est dessinée en ligne marquée. | `v-ligne-clair.png` |
| 3. Noter | AU NIVEAU | Un geste, un message clair, « Annuler » visible. | `v-noter-clair.png` |
| 4. L'appel | AU NIVEAU | Questions à gauche, issues à droite avec leur signe : c'est l'écran le plus abouti. | `v-appel-clair.png` |
| 5. Reporter | EN DESSOUS | Cinq textes empilés, l'heure demandée avant le jour, « Fermer » décalé, le bas coupé. | `v-reporter-clair.png` |
| 6. Passage d'étape | PROCHE | Bon message, mais il couvre le pied de la liste, et sur téléphone un bout de carte dépasse dessous. | `v-etape-clair.png`, `x-etape-tel.png` |
| 7. Contrôle | PROCHE | Beaux chiffres, mais des barres fausses et trois cartes creuses. | `v-controle-clair.png` |
| 8. Équipe | PROCHE | Le tableau est clair ; la colonne de droite s'arrête à mi-hauteur et les champs sont ceux du navigateur. | `v-equipe-clair.png` |
| 9. Les états | PROCHE | « Tout est fait » est réussi ; « pas arrivée » et « chargement » se contredisent. | `g-etat-pascharge-clair.png` |
| 10. Téléphone | PROCHE | La carte bleu nuit marche bien, mais il y a quatre étages avant le premier client. | `t-file-clair.png` |

Compte : 2 au niveau, 6 proches, 3 en dessous.

## 2. Les défauts qui restent, du plus coûteux au moins coûteux

### Deux défauts de vérité, à corriger avant la beauté

| N° | Où | Ce qu'on voit | Correction |
|---|---|---|---|
| 1 | Contrôle, bloc bleu nuit. `v-controle-clair.png`, `w1280-controle-clair.png` | **Les barres ne disent pas les nombres.** À 1280, les comptes à 4, 9, 0, 4 et 1 retards ont tous une barre de 60 px. À 1440 : 72, 82, 65, 72 et 66 px. Le compte à 9 devrait être neuf fois plus long que celui à 1. Cause : `.barres>*{flex:var(--n) 1 64px}` donne 64 px à chacun avant de partager. | Cinq colonnes égales pour les textes. Dans chacune, une piste grise de 6 px à 100 %, et dessus une barre de largeur `n / 9 × 100 %` (9 = le plus grand). Zéro retard : piste seule. |
| 2 | États « la file n'est pas arrivée » et « chargement ». `g-etat-pascharge-clair.png`, `g-etat-chargement-clair.png` | L'écran dit que la file n'est pas arrivée, et en même temps « 17 relances à faire », « Tout 17 », « 4 faites sur 21 » et « À jour, 10 h 42 » en vert. | Titre « Relances » seul, pastilles sans nombre, pas de barre d'avancement ni de phrase d'ordre. À la place du vert : « pas à jour » en `#4a5072`. |

### Ce qui se voit au premier regard

| N° | Où | Ce qu'on voit | Correction |
|---|---|---|---|
| 3 | Contrôle, rangée du haut. `v-controle-clair.png` | Trois cartes creuses : le libellé est en haut, le chiffre commence 80 px plus bas. Le « 18 » est entre 228 et 284 px, les autres entre 302 et 342 : rien n'est sur la même ligne. | Chiffre 8 px sous le libellé, explication au pied. Même ligne de base pour 18, 3, 1 et 3. Rangée ramenée de 214 à 176 px. |
| 4 | Contrôle, bords des pièces. Même capture | En haut, les coupures sont à 549, 841 et 1132 px. En bas, à 908. Aucun bord ne tombe sur un autre. | Une grille de 12 colonnes, écart 16 : en haut 6 + 2 + 2 + 2, en bas 6 + 6. La coupure du milieu tombe au même pixel. |
| 5 | File, colonnes des gestes. `z-ligne-clair.png` | « Pas joint » finit à 759 et « Il a répondu » commence à 808 : un trou de 49 px. Puis 19 px, puis 18. Avec « Confier / Classer », les trous sont de 55 et 44 px. La rangée boite. | La colonne est large à cause de « Sans réponse » (78 px). Écrire « Sans rép. » et ramener le pas de 98 à 74 px : le trou tombe à 25 px environ. Autre voie : afficher les trois gestes gris au survol, au focus et sur la ligne marquée seulement (comme Things) ; c'est à trancher par le fondateur. |
| 6 | File, traits en sombre. `v-file-sombre.png` | Les traits entre les lignes sont ce qui ressort le plus : contraste 2,32 pour 1, alors que le bord des pièces fait 1,63 au plus. En clair, 1,34 dans la file contre 1,15 dans Contrôle et Équipe. | Le choix est voulu (exigence EX-66). En sombre, `rgba(255,255,255,.16)` au lieu de `.26`. En clair, la même valeur `.14` dans les trois écrans. **À vérifier contre le seuil d'EX-66 avant d'appliquer.** |
| 7 | File, bas de la pièce. `v-file-clair.png` | 7 lignes entières visibles sur 17. La suivante est coupée net : on voit un morceau de pastille et de bouton. | Fondu de 32 px, du blanc transparent au blanc, juste au-dessus du pied. Pied de 44 à 36 px. |
| 8 | Colonne de droite. `v-file-clair.png`, `v-equipe-clair.png`, `g-etat-fini-clair.png` | Elle finit 74 px avant la liste dans la file, 370 px avant dans Équipe, et 422 px avant dans « tout est fait », « aucun résultat » et « pas arrivée ». | File : la dernière pièce s'étire jusqu'en bas. Équipe : « Déclarer une absence » passe à droite, sous la permanence. États : « Demain, mardi 29 : 16 étapes » en pièce à droite. |
| 9 | Panneau et ligne marquée. `v-file-clair.png` | Le même client est écrit deux fois : nom, phrase, alerte rouge et quatre gestes. Le panneau n'ajoute que le numéro et « Copier ». **C'est du bruit pour la phrase et l'alerte ; c'est utile pour le geste doré.** | Garder le panneau. Y remplacer la phrase répétée par ce que la ligne ne dit pas : « Devis 84 000 et 118 000 DH TTC, reporté 2 fois ». Ne pas répéter l'alerte. |
| 10 | Reporter. `v-reporter-clair.png` | 561 px de haut, cinq textes, bas coupé par le pied. L'heure est demandée avant le jour. La zone de note a un trait foncé, seul de la page, et s'arrête 72 px avant le bord. | Ordre : jour, heure, note, suite. Une seule phrase d'aide, au pied, 12 px. Zone de note : fond blanc, sans trait, 40 px de haut, pleine largeur. But : 320 px. |
| 11 | « Fermer ». `g-reporter-clair.png`, `g-repondu-clair.png` | Le mot commence à 156 px, tout le reste à 142. | `margin-left:-14px`. |

### Les phrases, les titres, les répétitions

| N° | Où | Ce qu'on voit | Correction |
|---|---|---|---|
| 12 | File à 1280 et 1366. `w1280-file-clair.png` | 15 lignes sur 17 passent sur deux lignes de phrase à 1280, 12 à 1366 ; à 1440, seulement 2, avec un reste orphelin (« à 11 h 30. »). Hauteur tenue (64 px), mais le rythme change selon l'écran. | Sous 1400 px, prendre la disposition de 1100 (liste pleine largeur, ligne marquée bleu nuit) : mesurée là, aucune phrase ne passe sur deux lignes, et le premier client reste à 296 px. À 1440, raccourcir les deux phrases : « Arrivée samedi. Appel annoncé ce matin. » |
| 13 | Contrôle, titre. `v-controle-clair.png` | « 18 étapes en retard, 3 fiches sans suite, 1 décision » est écrit dans le sous-titre, dans les cartes, puis dans les titres des pièces. « Repère : 0. » n'est pas du français de tous les jours. | Supprimer le sous-titre. Remplacer « Repère : 0. » par « Le bon nombre est 0. » |
| 14 | Équipe, tableau. `z-eq-clair.png` | Les retards sont collés à droite dans leur case grise de 44 px. La case « Jointes » de « Sans responsable » est vide. | Nombre centré dans la case. Un « 0 » gris si c'est zéro, un tiret si la mesure n'existe pas. |
| 15 | Équipe, absence. `v-equipe-clair.png` | Dates et liste ont l'apparence du navigateur, avec un trait foncé. La pièce touche le bas de l'écran. | Fond `#f5f4f0`, sans trait, 44 px, rayon 11, comme les autres boutons. 16 px de marge en bas. |
| 16 | La ligne. `v-ligne-clair.png`, `x-ligne-tel.png` | « pixels de haut » est écrit 10 fois. La première légende dit « ligne ordinaire » sur une ligne bleu nuit à bouton doré. | La mesure une fois, sous le titre. Première ligne sans marque ; la ligne marquée a sa propre légende. |
| 17 | Avant / après. `v-avant-clair.png` | La nouvelle ligne est bleu nuit avec un rond « KL ». Dans la file, à 1280 et 1440, la ligne marquée est grise, sans rond. Même écart dans la vue « La ligne ». | Montrer exactement la ligne de la file à 1440. Remplacer les deux schémas par deux vraies vignettes de 420 px. |

### Les états et les messages

| N° | Où | Ce qu'on voit | Correction |
|---|---|---|---|
| 18 | Bandeau d'avis (mise à jour ratée, rappel dû, nouvelles demandes). `g-etat-maj-clair.png`, `g-etat-du-clair.png` | Il est à 4 px du haut de la pièce, et son bouton blanc à 2 px de son bord : l'ensemble paraît coincé. | 12 px au-dessus. Bouton de 32 px dans un bandeau de 48, soit 8 px de marge tout autour. |
| 19 | Enregistrement raté. `g-etat-rate-clair.png` | « promis au client, 9 h 30 » perd son triangle rouge dans la ligne et devient un anneau ambre dans le panneau. Le même rappel change de gravité. | Garder le triangle rouge aux deux endroits. |
| 20 | Message d'annulation. `g-pasjoint-clair.png`, `x-etape-tel.png` | Il cache la légende du pied et arrive à 2 px du bouton de la dernière ligne. Sur téléphone, 8 px de carte bleu nuit dépassent sous lui. | Ordinateur : 16 px au-dessus du pied. Téléphone : collé à la barre du bas, ou un fondu sous lui. |
| 21 | Menu « Plus ». `g-menu-clair.png`, `t-plus-clair.png` | Huit choix du même poids. « Arrêter le suivi » ressemble à « WhatsApp ». Sur téléphone, la touche « P » est affichée, sans clavier. | Un filet avant « Classer la fiche » et « Arrêter le suivi ». Pas de lettre sur téléphone. Sur téléphone, une feuille qui monte du bas. |
| 22 | Fiche à côté. `g-fiche-clair.png` | La pastille « Équipe » passe sur deux lignes alors que 260 px restent libres. | Retirer la largeur maximale du texte (environ 362 px). |

### Le téléphone

| N° | Où | Ce qu'on voit | Correction |
|---|---|---|---|
| 23 | Haut de la file. `t-file-clair.png` | Titre, deux pastilles, filtres, trois lignes d'ordre : le premier client est à 290 px. | Phrase d'ordre retirée du téléphone, ou « Du plus urgent au moins urgent ». Gain : 32 px. |
| 24 | Filtre vide. `x-filtre-tel.png` | Le filtre choisi, « E-mails », est hors de l'écran : il va de 401 à 487 px pour un cadre de 390. Rien ne montre ce qui est filtré. | Faire défiler la rangée jusqu'au filtre choisi, avec 16 px de marge. |
| 25 | Gestes. `t-file-clair.png` | « Répondu » commence à 226, 241 ou 235 px selon la ligne. Les « … » sont environ 5 px plus bas que le nom. | Premier bouton à 106 px partout, puis trois colonnes fixes. « … » sur la ligne de base du nom. |
| 26 | Carte marquée. Même capture | La carte bleu nuit est posée dans une pièce blanche, avec 6 px de blanc autour : une boîte dans une boîte. | La carte va jusqu'aux bords de la pièce, avec le même rayon. |

### Le thème sombre

Les trois niveaux se distinguent, mais de peu : fond et pièce 1,16 pour 1, pièce et panneau 1,12, pièce et ligne marquée 1,24.
Le panneau se détache surtout par son bord et son bouton doré (`v-file-sombre.png`). Correction : panneau `#222d66` au lieu
de `#1a2350`. Le rond de Compte D disparaît presque (1,12 pour 1, `z-eq-sombre.png`) : fond `#2a3778`. Dans « Avant / après »,
le bloc blanc de la ligne d'aujourd'hui éblouit (`v-avant-sombre.png`) : le poser sur `#ebe9e2`.

## 3. Cohérence avec la maquette voisine (la fiche)

Capture : `voisine.png`. Même papier, mêmes pièces, même panneau à surtitre doré, mêmes polices : la famille se reconnaît.
Ce qui diffère à l'œil :

| Élément | La fiche | Le suivi |
|---|---|---|
| Menu de gauche | Ma file, Leads, Cockpit, Devis | Relances, Contrôle, Équipe, Leads. **Les deux écrans ne peuvent pas avoir deux menus.** |
| Icône active du menu | dorée | blanche |
| Nombre dans la pastille choisie | doré | lavande |
| Gestes du panneau | Appeler, WhatsApp, Message, puis Fait, Reporter, Sauter, Script | Appeler, puis Pas joint, Il a répondu, Reporter. **Deux vocabulaires pour le même acte.** |
| Boutons secondaires du panneau | bordés | pleins |
| Titre du panneau | 18 px environ | 24 px |
| Décor du panneau | arcs dorés fins | une lueur brune, plus terne que dans `Main.png` |
| Étapes du dossier | 5 barres, « Froid » en pointillé, « à part du parcours » | 6 barres égales, « Froid » après « Signé » |
| Monnaie | MAD | DH |
| Barre de démonstration | blanche, boutons bordés | beige, liste déroulante |

À aligner d'abord : le menu, les gestes, « Froid » et la monnaie.

## 4. Ce qui était tenu l'est-il encore ? (mesuré ici)

| Règle | Résultat | Mesure |
|---|---|---|
| Ligne de 64 px au plus | TENU | 60 à 64 px à 1100, 1280, 1366, 1440 et 1920, dans les deux thèmes |
| Ligne de 140 px au plus sur téléphone | TENU | 110 à 120 px à 390 et 430 ; jusqu'à 140 à 360 |
| Première ligne avant 320 px | TENU | 240 px ; 296 à 1100 |
| Première ligne avant 420 px sur téléphone | TENU | 290 px |
| Contraste 4,5 | TENU | 11 940 textes mesurés sur l'image rendue : 11 vues et 18 états ou panneaux, deux thèmes, deux écrans. Le plus bas des textes visibles est 4,51 (file, sombre). Huit relevés plus bas viennent de textes cachés ou coupés au bord : hors écran, sous la barre du bas ou sous le pied. |
| Cibles de 44 px sur téléphone | TENU | aucune plus petite, sur 29 vues, états et panneaux |
| Aucune touche qui détruit | TENU | lettres, chiffres, Suppr et Retour arrière, avec et sans ligne choisie au clavier (76 essais, 1,3 s d'attente chacun) : rien n'est écrit |
| Nombres cohérents | TENU | 17 = 10 + 6 + 1 + 0. 18 retards dans la file, le contrôle et l'équipe. Après « Pas joint » sur un retard : 17 partout. Après « Annuler » : retour exact. |
| Erreur de script | TENU | 0 |
| Appel réseau | TENU | 0 |
| Débordement horizontal, 360 à 1920 px | **UN ÉCART** | La page ne déborde jamais (924 largeurs essayées). Mais entre 700 et 710 px, la pastille « E-mails » est coupée de 2 à 12 px. Passer au téléphone dès 720 px suffit. |

Nouveaux défauts apportés par le dessin : les barres fausses (n° 1) et le filtre choisi hors écran sur téléphone (n° 24). Je
n'ai pas vérifié si la version d'avant avait déjà les nombres contradictoires du n° 2.

## 5. Les 41 défauts de la critique

30 réglés, 9 en partie, 2 non.

| État | Numéros |
|---|---|
| Réglés (30) | 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 17, 18, 21, 22, 24, 25, 26, 27, 30, 31, 32, 33, 34, 35, 36, 38, 41 |
| En partie (9) | 5, 15, 19, 20, 28, 29, 37, 39, 40 |
| Non (2) | 16, 23 |

| N° | Ce qui manque |
|---|---|
| 5 | Plus de fil de fer autour des boutons, mais en sombre les traits entre les lignes restent plus forts que les pièces. |
| 15 | Bonne graisse, mais le nom arabe touche encore presque la phrase dessous (`g-ouverte-sombre.png`). |
| 16 | La hauteur en pixels est toujours répétée, 10 fois. |
| 19 | Mieux à 1440 ; à 1920 la pièce fait 1 140 px pour 870 demandés. |
| 20 | Même ligne de base, mais le nombre est décentré dans sa case. |
| 23 | « Fermer » est toujours décalé, de 14 px. |
| 28 | Le message ne cache plus de bouton, mais il cache la légende et touche presque le dernier bouton. |
| 29 | L'aplat doré est parti et la phrase est entière ; les vignettes restent des schémas. |
| 37 | Le rouge est réduit au mot utile, mais la même phrase revient trois fois. |
| 39 | Un seul titre, mais encore quatre étages et 290 px pour 260 visés. |
| 40 | Titre à 16 px du bord, ordre et groupes à 18, note du pied à 34. |

## 6. Les 12 retouches qui la feraient passer de « propre » à « très beau »

1. **Barres du contrôle justes** : largeur `n / max`, piste grise de 6 px, colonnes égales.
2. **Cartes du contrôle** : chiffre 8 px sous le libellé, une seule ligne de base, rangée de 176 px.
3. **Une seule grille dans le contrôle** : 6 + 2 + 2 + 2 en haut, 6 + 6 en bas, écart 16.
4. **États vides et ratés honnêtes** : aucun nombre tant que la file n'est pas là, et un signe de 56 px au centre, comme la coche de « Tout est fait ».
5. **Gestes de la file** : le trou de 49 px ramené à 25 environ (pas de colonne de 98 à 74 px, « Sans rép. »).
6. **Panneau « Prochaine action »** : devis et reports à la place de la phrase répétée ; lueur `rgba(226,181,74,.22)` au lieu de `.10`.
7. **Bas de la liste** : fondu de 32 px, pied de 36 px.
8. **Colonne de droite pleine** : elle finit au même pixel que la liste, dans la file, l'équipe et les états.
9. **Reporter** : 320 px au lieu de 561, jour avant heure, note sans trait, « Fermer » aligné à 142 px.
10. **Sombre** : traits à `.16` (sous réserve d'EX-66), panneau `#222d66`.
11. **L'or de la maison** : icône active du menu et nombre de la pastille choisie en `#e2b54a`, comme la fiche et Chantiers.
12. **Téléphone** : phrase d'ordre courte, premier client à 258 px, colonnes de gestes fixes, carte marquée jusqu'aux bords.

Les n° 1 et 4 sont des corrections de vérité : à faire quoi qu'il arrive. Avec 2, 5, 6 et 8, l'impression change déjà.

## Facultatif (du goût, pas des défauts)

- Le bouton « Essayer » en pointillé serait mieux dans la barre de démonstration que dans le menu du produit. Il reste aussi clair par-dessus le voile des panneaux.
- Titres de groupe : le nombre dans une petite pastille grise plutôt que « · 3 ».
- La pastille rouge « 3 » couvre une partie de l'icône Contrôle : la décaler de 4 px vers le haut et la droite.
- « Voir tout le script » et « Ouvrir la fiche à côté » en pastilles, comme les réponses juste au-dessus.
- « Pas ouvert » est le seul mot souligné en pointillé : un petit « ? » dirait mieux qu'il y a une explication.

## Ce que je n'ai pas vu

- Un vrai téléphone, un autre navigateur qu'Edge, et le mouvement : je n'ai regardé que des images fixes.
- Les corrections proposées ne sont pas dessinées : leurs valeurs sont calculées, pas essayées. Leur contraste est à remesurer.
- Le seuil exact d'EX-66 après changement des traits.
