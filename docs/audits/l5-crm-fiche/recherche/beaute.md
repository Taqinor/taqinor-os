# Lane « beauté » — écrans regardés et mesurés (27/12/2026)

**Question** : à quoi ressemblent précisément les plus belles fiches et listes d'outils de travail denses, et qu'est-ce
qui les rend belles sans les ralentir ? Étiquette de tous les constats : **B** (B,U quand l'usage est en jeu).

**Fait** : 16 écrans retenus et réellement affichés (8 fiches, 8 listes, dont 4 sur téléphone), 5 autres vus en
complément ; 8 recherches web ; 4 pages de texte lues pour les contre-arguments. Toutes les pages ont été ouvertes le
27/12/2026.

## 0. Comment lire les mesures

- **[CSS]** = tailles, graisses, couleurs et hauteurs lues dans la page affichée (valeurs exactes en px). Attention : sur
  leurs pages d'accueil, Attio, Folk, Twenty et Linear montrent une **reconstitution** de leur écran faite par l'éditeur.
  La mesure est exacte pour cette reconstitution, pas garantie pour le produit réel.
- **[IMG]** = mesuré sur la capture, **échelle inconnue**. Seuls les rapports comptent. Le corps du texte est déduit de
  la hauteur d'une capitale (× 1,38 environ, hypothèse pour une police proche d'Inter) : à prendre à ± 10 %.
- **Contraste** : calculé avec la formule WCAG sur le pixel le plus éloigné du fond. Pour un texte très petit, l'anticrénelage
  peut faire paraître le contraste plus bas qu'il n'est. Les valeurs [CSS] n'ont pas ce défaut.
- **Hauteur de ligne ÷ corps** : 36 px de ligne pour un texte de 14 px = 2,6.
- **Pixels colorés** : part des pixels dont l'écart entre canaux dépasse 40, sur la capture entière.
- Les données sont de démonstration : noms courts, champs remplis. Nos vraies fiches seront plus trouées (§ 6).

## 1. Fiches

**BEA-1 · Attio, fiche entreprise, onglet Activity** — https://attio.com/changelog/2026/record-page-redesign (déjà décrite
en CG-44 ; ici mesurée) [IMG]
- Texte : 3 tailles (nom ; courant ; petits libellés et compteurs), 2 graisses. Ligne d'attribut ÷ corps ≈ 2,3.
- Couleur : 0,8 % de pixels colorés, photos et logos compris. Bleu = lien et seul bouton plein (« Join meeting ») ;
  orange = échéance ; vert = filet de réunion ; violet, bleu et vert pâles = étiquettes.
- Partage : colonne d'identité 29 %, journal 71 %. Séparation par filets gris clair, aucun aplat.
- Vide : « No values » en gris, à la place exacte de la valeur, contraste **2,6**. Dates **3,3**, orange **3,1** : sous 4,5.
- Accent unique : le bouton bleu. Ambiance : clair, posé, exact, aéré.
- **À garder** : libellé gris (5,7) contre valeur presque noire (17,8) ; changements en série repliés en une ligne.
- **À éviter** : huit onglets ; rangée d'icônes sans mot ; dates trop pâles.

**BEA-2 · Attio, fiche personne** — https://attio.com/ (section « Live from day one ») [CSS]
- Texte : **exactement 3 tailles** dans la colonne d'identité : 18 px/600 (nom), 14 px/500 (valeur), 12 px/500 (libellé).
  Lignes de 32 à 35 px.
- Couleur : dans cette colonne, une seule teinte de texte, le bleu du lien (#266df0, 4,6). Libellés #737373 (4,7).
- Arrondis de 5 à 8 px ; filets #eeeff1. « Highlights » : cinq petites cartes, une donnée chacune ; l'avancement de la
  séquence est une barre de segments, un seul vert.
- Accent unique : le nom et sa photo. Ambiance : net, calme, léger, professionnel.
- **À garder** : la recette 18 / 14 / 12 ; « View all values » plutôt qu'une longue fiche.
- **À éviter** : la grille de cartes si elle affiche des cartes vides.

**BEA-3 · Folk, fiche personne** — https://www.folk.app/ (section « Enriching ») [CSS]
- Texte : 4 tailles (20/500, 15/500, 13, 12), **2 graisses seulement (400 et 500), aucun gras**.
- Partage : menu 17 %, centre 51 %, détails 32 %. Pas de 32 px pour les détails, 34 px pour le journal.
- Couleur : quasi nulle. Statut = pastille vert pâle, texte vert très foncé ; combiné rose et étincelle violette.
- Journal sur **une ligne** : icône, titre, extrait gris tronqué, heure à droite. Séparateurs : l'espace seul.
- Accent unique : la photo ronde. Ambiance : éditorial, doux, silencieux, humain.
- **À garder** : personne et journal au centre, champs à droite ; une ligne = une interaction.
- **À éviter** : heures en #8c8c8c (3,4).

**BEA-4 · Intercom, ticket + colonne « Details »** — https://www.intercom.com/ [IMG]
- Environ 3 tailles, 2 graisses ; libellé 3,1, valeur 9,7. Lignes d'attributs serrées, sans filet entre elles ; filet seulement entre groupes.
  Groupes en petites capitales grasses, repliables.
- Couleur : 0,4 % de pixels colorés ; un bleu lavande tient l'état et **nos** messages ; ceux du client sont gris.
- Accent unique : l'état « Submitted » en haut à droite. Ambiance : dense, doux, conversationnel, ordonné.
- **À garder** : qui parle se lit par le fond et le côté ; « See all » au bout d'un groupe court.
- **À éviter** : quatre groupes ouverts d'office ; emoji comme icône de valeur.

**BEA-5 · ServiceTitan, panneau d'un lead** — https://help.servicetitan.com/v1/docs/manage-leads-in-crm (déjà vu en CS-54 ;
ici mesuré) [IMG]
- 3 tailles : nom gras, valeur, libellé en petites capitales espacées (6,6). Valeurs 19,3.
- Couleur : 1,1 % de pixels colorés, liste assombrie comprise. Ambre = priorité ; bleu = étape en cours, étiquette, liens.
- Étapes : bande de trois chevrons **gris**, le seul **bleu** est l'étape en cours, avec « 1 DAY » dessous.
- Champs vides : tiret. Champs par rangées de 2 à 4, libellé au-dessus.
- Accent unique : l'étape en cours. Ambiance : guidé, franc, lisible, rassurant.
- **À garder** : l'étape et sa durée, le téléphone en lien dès la première rangée.
- **À éviter** : libellé au-dessus de la valeur partout (environ deux fois plus haut) ; anglais tout en capitales.

**BEA-6 · Linear, page projet (sombre)** — https://linear.app/ [CSS]
- Texte : 5 tailles (24, 19, 15, 13, 12), graisses 400 / 510 / 590 ; 13 px domine. Lignes de menu de 28 px.
- Contraste : le plus faible mesuré est **5,7** ; principal 17,9. C'est le seul écran dont **tous** les textes ont été mesurés et passent 4,5.
- Couleur : icône de projet turquoise, étoile jaune ; le reste gris. Panneaux séparés par 3 à 5 points de clarté.
- Partage : navigation 22 %. Accent unique : le titre blanc. Ambiance : concentré, feutré, technique, précis.
- **À garder** : navigation plus pâle que le contenu ; propriétés sur une seule rangée sous le titre.
- **À éviter** : tout en pastilles arrondies (115 éléments) : les commandes finissent par se ressembler.

**BEA-7 · Folk sur iPhone, fiche et « Past interactions »** — https://apps.apple.com/us/iphone/search?term=folk%20crm [IMG]
(fiche en partie masquée par un encart publicitaire ; interactions nettes)
- Fiche : photo, grand nom, société, puis **cinq boutons ronds identiques** (appel, e-mail, message, LinkedIn, WhatsApp).
- Interactions : 2 lignes par entrée, icône du canal à gauche (WhatsApp vert, appel gris), date à droite (4,8), filets.
- 0,4 % de pixels colorés : la couleur ne vient que des canaux. Ambiance : léger, direct, personnel.
- **À garder** : canaux sous le nom, sous le pouce ; canal reconnu à son logo. **À éviter** : cinq boutons de même poids.

**BEA-8 · Attio sur iPhone, carte de modification** — même recherche avec « attio » [IMG] (carte coupée à gauche)
- Une taille, 2 couleurs de texte ; libellé à gauche, valeur alignée à droite, chevron ; filets pleine largeur.
- Un seul bouton plein, bleu, qui **compte** : « Update (9) ». Ambiance : natif, clair, sûr.
- **À garder** : liste libellé / valeur sur une ligne ; bouton qui dit combien de champs changent. **À éviter** : identifiant
  technique affiché parmi les vraies données.

## 2. Listes

**BEA-9 · Attio, liste** — https://attio.com/help/reference/managing-your-data/views/create-and-manage-table-views [IMG] et
https://attio.com/ [CSS]
- **Une seule taille et une seule graisse (14 px/500)** pour tout le tableau, en-têtes compris. Ligne 36 px = 2,6.
- Trois traitements selon le sens : catégorie = pastille pâle à texte foncé (5,4) ; **étape = point de couleur + texte
  noir** ; date = texte nu. Nom souligné d'un filet gris (il s'ouvre).
- 4,3 % de pixels colorés : la plus colorée des listes. Le tableau commence à 20 % de la hauteur, 14 lignes visibles.
- Accent unique : « Add Person », bleu. Ambiance : net, vif, tableur élégant, frais.
- **À garder** : point + mot pour l'étape ; barre du haut sur deux rangées. **À éviter** : trois colonnes de pastilles côte
  à côte ; six couleurs de métiers sans signification.

**BEA-10 · Twenty, liste « Companies »** — https://twenty.com/ [CSS]
- 13 px/400 (187 textes sur 240), 13/500, 11/600, 10/500. Ligne 32-33 px = 2,5.
- Noms et relations sur puce grise à coins de 4 px ; icônes de couleur dans le menu seulement ; un seul bouton bleu.
- En-têtes de colonne #999 : **2,8** ; titres de menu : **2,0**. Ambiance : compact, neutre, ordonné, un peu fade.
- **À garder** : densité lisible sans gras. **À éviter** : contour ou puce autour de chaque valeur ; gris illisibles.

**BEA-11 · Notion, « Issue Tracking »** — https://www.notion.com/product/projects [IMG]
- 3 tailles (titre, courant, étiquette), 2 graisses ; **seul le nom est appuyé**. Ligne ÷ corps ≈ 2,6.
- 0,4 % de pixels colorés. Statut = pastille **ronde avec point** ; type = étiquette **carrée sans point** : deux formes
  pour deux sens. Commandes réduites à six icônes grises et un bouton bleu. En-têtes 4,6 ; « New page » 2,4.
- Filets horizontaux et verticaux très pâles. Ambiance : papier, sobre, familier, tranquille.
- **À garder** : la forme distingue le statut de l'étiquette. **À éviter** : six icônes sans mot ni infobulle visible.

**BEA-12 · Superhuman, boîte de réception** — https://superhuman.com/products/mail [IMG]
- 2 tailles, 1 graisse visible. Ligne ÷ corps ≈ 2,8. **Aucun filet, aucune zébrure** : l'alignement suffit.
- Ligne choisie = fond gris à peine visible + **barre violette de 3 px environ** à gauche.
- Objet noir, début du message gris (3,9) sur la même ligne. Étiquettes en texte blanc sur rose : **1,8**, illisible.
- Accent unique : la ligne choisie. Ambiance : épuré, rapide, tendu, luxueux.
- **À garder** : nom puis dernière phrase sur une ligne ; ligne active très nette. **À éviter** : texte blanc sur pastel.

**BEA-13 · Linear, vue enregistrée (sombre)** — https://linear.app/docs/custom-views [IMG]
- 2 tailles, 2 graisses. Ligne ÷ corps ≈ 3,2. Groupes par état : bandeau légèrement teinté, icône d'état, **nombre**.
- État = petit camembert qui se remplit (forme et couleur) ; priorité forte = carré orange, sans priorité = trois tirets gris.
- Identifiant et date 7,3 et 7,2 ; titre 18,7. Filtres écrits en phrase : « Status · is any of · 3 statuses ».
- Accent unique : « Save ». Ambiance : technique, dense, maîtrisé, nocturne.
- **À garder** : filtre qui se lit comme une phrase ; urgence voyante, absence d'urgence presque muette.
- **À éviter** : étiquettes empilées et tronquées jusqu'à ne plus se lire.

**BEA-14 · ServiceTitan, liste des leads** — même page que BEA-5 [IMG]
- 4 tailles au moins, 2 graisses, deux polices. Ligne ÷ corps ≈ 4,3 (adresse sur deux lignes).
- Quatre chiffres géants, une rangée de filtres, une bande violette d'aide : la première ligne utile arrive après
  **environ sept hauteurs de ligne de chrome**. Statut et priorité en pastilles discrètes.
- Ambiance : officiel, ample, lourd en haut. **À garder** : nom en gras, téléphone en deuxième colonne, filtres nommés.
- **À éviter** : indicateurs de direction au-dessus de l'outil de travail ; bande d'aide permanente.

**BEA-15 · Folk sur iPhone, « Contacts »** — même page que BEA-7 [IMG]
- 3 tailles, 2 graisses ; deux lignes par personne, **sans filet** ; photo à gauche, dernier canal à droite.
- Environ 80 points par ligne si l'écran fait 393 points de large (hypothèse). Société 4,8 ; recherche 4,0.
- Vide = silhouette dans un cercle pâle. Ambiance : aimable, aéré, immédiat.
- **À garder** : canal habituel visible d'un coup d'œil. **À éviter** : ni étape ni échéance ; photos que nous n'avons pas.

**BEA-16 · Solteo sur iPhone, « Vos projets »** — https://apps.apple.com/lt/app/solteo/id6476686625 (décrit en CS-49 ;
ici mesuré, **en français**, métier solaire) [IMG]
- 3 tailles, 2 graisses. 0,2 % de pixels colorés : bleu « En cours » (5,9), orange « À faire » (4,3), rien d'autre.
- Carte d'environ 150 points : à peine quatre par écran. Bouton noir fixe en bas, bandeau noir en haut.
- Accent unique : le bouton. Ambiance : solide, franc, contrasté, chantier.
- **À garder** : nom, adresse, pastille, âge, dans cet ordre. **À éviter** : nom répété quand il est identique ; cartes trop
  hautes pour une liste d'appels.

**Vus en complément** : Stripe, liste « Open rentals » (https://docs.stripe.com/stripe-apps/design) : deux lignes par
personne, date 4,8, **une** pastille à droite, filet fin, titres nets ; très lisible. Folk, tableau de contacts [CSS] :
13 px, ligne de 46 px (3,5), vu à travers un voile. Folk et Attio, tableaux par étapes : échéance en pied de carte (point
rouge « Overdue », orange « Today ») chez Folk. Close, fiche : cinq actions de même poids ; ABOUT sur bandeau gris. Airtable,
liste + fiche (https://www.airtable.com/platform/interface-designer) : quatre valeurs clés dans un bandeau gris pâle ;
« Completed » blanc sur vert vif = 2,1, à éviter.

## 3. Ce que les écrans les plus réussis ont en commun

Mes préférés : BEA-2, BEA-3, BEA-11, BEA-9, puis BEA-5 pour l'étape et BEA-12 pour la ligne active. C'est un jugement ; les
règles ci-dessous, elles, se vérifient à l'écran.

| N° | Règle observable | Vu dans |
|---|---|---|
| R1 | Au plus **3 tailles** dans un tableau ou une colonne de champs ; 4 sur une fiche entière. Repère : 18-20 / 13-14 / 12 px. | BEA-1, 2, 3, 9, 11 |
| R2 | Au plus **2 graisses**. En liste, seul le nom peut être appuyé. | BEA-3, 9, 11 |
| R3 | Hiérarchie par le **gris** avant la taille : valeur ≥ 12:1, libellé entre 4,5 et 7:1. | BEA-1, 2, 5, 13 |
| R4 | **Un seul bouton plein** par écran ; le reste en contour ou en texte. | BEA-1, 8, 9, 10, 11, 13 |
| R5 | La couleur **veut toujours dire quelque chose** : étape, échéance, canal, lien. Repère : moins de 2 % de pixels colorés en fiche, 5 % en liste. | toutes sauf BEA-12 (décor) |
| R6 | Étape = **point ou icône + mot** en noir, ou pastille pâle à texte foncé. Jamais de blanc sur pastel ou couleur vive. | BEA-9, 11, 13 |
| R7 | Une forme par sens : l'étape ne ressemble pas à une étiquette. | BEA-9, 11 |
| R8 | Ligne de liste = **2,5 à 2,8 fois** le corps (texte 14 px → 36 px environ) sur une ligne ; 32 à 36 px pour un champ de fiche. | BEA-2, 3, 9, 10, 11, 12 |
| R9 | Un seul séparateur à la fois : filet très pâle **ou** espace. Aucune zébrure vue dans les seize écrans. | toutes |
| R10 | Le vide est **discret et à sa place**, au plus un mot ou un tiret ; les champs rarement remplis sont derrière « Tout voir ». | BEA-1, 2, 4, 5 |
| R11 | Navigation et commandes plus pâles que le contenu ; première ligne utile avant 25 % de la hauteur. | BEA-6, 9, 11 |
| R12 | Heures et dates alignées à droite, même colonne, sur toute la page. | BEA-1, 3, 7, 12 |

**Contre-constat important** : les beaux écrans **trichent sur le contraste** des textes secondaires. Sous 4,5:1 :
dates d'Attio (3,3) et de Folk (3,4), en-têtes de Twenty (2,8), aperçu de Superhuman (3,9), vides d'Attio et invites de
Notion (2,6 et 2,4). Libellés d'Intercom : 3,1 (petit texte, valeur prudente). Seul
BEA-6 est mesuré en entier sans défaut ; BEA-5 et BEA-13 n'en montrent aucun sur les textes échantillonnés.
Copier le gris des autres serait copier leur défaut : garder l'écart entre
libellé et valeur, mais arrêter le gris à 4,5:1 (soit #767676 sur blanc).

## 4. Trois directions possibles

**A. « Papier clair »** — fond blanc, filets pâles, presque pas de couleur, noms et notes au premier plan.
Références : BEA-2, BEA-3, BEA-11, BEA-9. Risques : fade si tout est gris ; gris trop pâles ; élégant avec des fiches
remplies, creux avec des fiches trouées ; ressemblance avec tous les outils récents.

**B. « Atelier sombre »** — fond presque noir, texte clair, état par petites icônes.
Références : BEA-6, BEA-13. Risques : lecture moins bonne en moyenne (§ 6) ; pénible près d'une fenêtre ou dehors ; étrange à
côté de WhatsApp, des PDF et du reste de l'ERP s'ils sont clairs ; deux thèmes à entretenir si l'on veut aussi le clair.

**C. « Guichet franc »** — contrastes forts, étape très visible, gros boutons, vocabulaire du métier.
Références : BEA-5, BEA-16, Stripe (complément). Risques : chaque élément se met à crier ; hauteur perdue (libellés
au-dessus, cartes hautes, chiffres géants de BEA-14) ; vieillit vite.

## 5. Recommandation

**Direction A, avec deux emprunts à C** : la bande d'étapes grise où seule l'étape en cours est colorée, avec sa durée
(BEA-5) ; la carte de téléphone nom / lieu / étape / âge (BEA-16), mais plus basse et avec l'appel et WhatsApp (BEA-7).

Pourquoi, au regard de l'usage réel (`comprendre/prod-usage.md`) :
1. La note libre fait 45 % des gestes : il faut un fond calme où **le texte écrit** est l'élément le plus contrasté. C'est ce
   que font BEA-3 et BEA-1.
2. Le changement d'étape est le premier champ modifié : c'est donc lui, et lui seul, qui mérite l'accent de couleur.
3. Une vingtaine de champs servent : la colonne 18 / 14 / 12 avec lignes de 32 à 35 px en montre une douzaine sans défiler.
4. Appels et WhatsApp sont le travail : un seul bouton plein, « Appeler » ; WhatsApp juste à côté, en contour, logo vert.
5. Clair par défaut : c'est le choix le mieux appuyé par les études lues.

Réglages de départ proposés pour la maquette (à juger à l'écran, pas des vérités) : nom 20 px/600, texte 14 px/400-500,
libellé 12-13 px/500 ; ligne de liste 36 px à la souris, au moins 44 px au doigt ; arrondi 6-8 px ; filet #e8e9ec environ ;
texte secondaire jamais plus pâle que #6b6b6b (5,3:1 sur blanc) ; une couleur d'action et trois couleurs de sens (en retard,
aujourd'hui, gagné). La teinte d'accent doit venir de l'identité TAQINOR : je ne l'ai pas examinée.

## 6. Contre-arguments

- **Beau ne veut pas dire plus rapide.** Étude en laboratoire, 80 participants, quatre versions d'une boutique : la beauté n'a
  pas changé la facilité d'usage perçue, et c'est la mauvaise facilité d'usage qui a fait baisser la note de beauté
  (https://www.research.google/blog/is-beautiful-usable-what-is-the-influence-of-beauty-and-usability-on-reactions-to-a-product/,
  page lue, 2012, boutique en ligne et non outil de travail). Une expérience plus large (Thielsch et al., 2019, 331
  personnes) ne trouverait pas d'effet sur la vitesse : **extrait seulement**, page bloquée, ne fonde rien.
- **Clair contre sombre.** NN/g (https://www.nngroup.com/articles/dark-mode/, page lue) rapporte une étude de 2013 où le
  clair l'emporte en acuité et en relecture, à 18-33 ans comme à 60-85 ans, avec un écart qui grandit quand le texte
  rapetisse. Contre : pas de différence de fatigue mesurée ; certaines personnes malvoyantes lisent mieux en sombre. NN/g
  conseille le clair par défaut et le sombre en option. Donc B perd comme défaut, pas comme réglage futur.
- **Densité.** Le rapport de 2,5 à 2,8 est une habitude d'éditeurs, pas un résultat d'étude (ETU-23 n'en a trouvé aucune).
- **Discret peut vouloir dire introuvable.** Icônes sans mot (BEA-1, 10, 11), actions pâles : pour deux personnes qui
  travaillent au téléphone, garder les mots sur les gestes quotidiens, même si c'est moins pur.
- **« Un seul accent » contre deux canaux.** Le journal compte 11 % d'appels et 8 % de WhatsApp : proches. Donner tout le poids à
  « Appeler » est un choix ; variante à essayer : les deux en contour, l'accent restant à l'étape.
- **Beau avec des données de vitrine.** 43 % de nos fiches n'ont pas de responsable, 45 % pas de canal. Une maquette doit être
  jugée sur une fiche creuse et un nom long, jamais seulement sur une fiche parfaite.
- **Arabe et droite à gauche.** Apple
  (https://developer.apple.com/design/human-interface-guidelines/right-to-left.md, page lue) : l'arabe paraît trop petit à
  côté de capitales latines, augmenter d'« about 2 points » ; ne jamais inverser les chiffres d'un numéro ; inverser les
  contrôles de progression (donc une bande d'étapes) ; dans une liste, garder un seul alignement même si les écritures se
  mélangent ; aligner un paragraphe selon sa langue. Wikimedia Codex
  (https://doc.wikimedia.org/codex/latest/style-guide/bidirectionality.html, page lue) : ne pas inverser téléphones, adresses
  web ni icônes d'heure. Conséquences : pas de libellés tout en capitales (l'arabe n'en a pas), et une note en arabe doit
  s'aligner à droite dans une interface française. Aucun des seize écrans n'était en arabe : **non vérifié à l'œil**.

## 7. Limites et comptes

- **Bloqués ou illisibles, laissés** : aide OpenSolar (403), aide Superhuman (pas de réponse), PeerJ et DOAJ (403), PMC
  (contrôle anti-robot), Reonic (capture sans réponse), aide mobile d'Attio et de Close (adresses 404).
- **Non vus** : liste clients et fiche client de Stripe (aucune capture trouvée ; seul un exemple d'application l'a été) ;
  Height (non essayé) ; Front et Pipedrive (images trop partielles ou trop petites pour être mesurées) ; composants rendus de
  Carbon, Polaris et Primer (pages ouvertes ou téléchargées, composant pas regardé) ; mouvement et survol (images fixes).
- Toutes les captures viennent des éditeurs : ils montrent leur meilleur jour. Aucune fiche d'un client réel n'a été vue.
- Aucun compte créé, aucun formulaire rempli, aucun texte de page adressé au lecteur automatique remarqué.
- Constats : **B = 16 écrans + 12 règles** ; F = 0 ; U = les contre-arguments du § 6. Neuf par rapport aux rounds précédents :
  mesures exactes de quatre reconstitutions, contrastes chiffrés, Folk (fiche et téléphone), Intercom, Notion, Superhuman,
  liste Linear, liste ServiceTitan. Confirmés et précisés : BEA-1, 5, 16.
