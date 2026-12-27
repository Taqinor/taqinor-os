# B1 — La beauté : les écrans ont été regardés

Lecture et captures le 27/12/2026. 8 recherches web. Une quarantaine d'images et de pages publiques regardées ou lues
(budget de 40 atteint, à une ou deux unités près), plus des pages ouvertes par script seulement pour trouver les adresses
des images. Fait suite à R7 et Z5, sans les refaire.

**Preuves.** « regardée » = image ouverte et vue dans cette session. « texte » = lu, pas vu. Les tailles sont **estimées à
l'œil sur les images** (échelle supposée 2× sur les captures haute définition) ; seules les valeurs dites « CSS » sont lues.
Images gardées sous `%TEMP%\claude\s\878786406850\scratchpad\beaute\ref\` (`ref\` ci-dessous) : dossier temporaire, il peut
disparaître au redémarrage. Les captures d'éditeur sont des images choisies pour vendre : données courtes, écran rangé.

## 0. Ce que cela dit de notre maquette
Vue à 1440 × 900, clair et sombre (`beaute\nous\file.png`, `file-sombre.png`, `tel.png`, `equipe.png` ; regardées).
- Sur un seul écran : **environ 40 boutons à contour** (8 lignes × 5), tous du même poids. L'œil voit une grille de cases,
  pas une liste de clients.
- La zone des boutons prend **à peu près 40 % de la largeur** de la ligne ; la phrase utile a la même force que le reste.
- Cadres emboîtés : carte autour du groupe, trait entre les lignes, contour autour de chaque bouton.
- En sombre, le contour des boutons (`#5a6488`) est plus visible que les surfaces : l'effet « grille » augmente.
- Avant la première ligne : titre, contrôle, équipe, ordre, en-tête de groupe, soit cinq étages de texte (première ligne
  vers 220 px sous la barre de la maquette).
- La hauteur de ligne (57 px), elle, est déjà bonne. Le problème n'est plus la densité, c'est le **dessin**.
- Aucune des 10 références regardées ne montre une rangée de boutons à contour répétée sur chaque ligne.

## 1. Les produits regardés
Choisis parce qu'ils ont une liste, une boîte ou une file de suivi souvent citée pour son dessin, et des images publiques.

### 1.1 Missive (boîte d'équipe) — le plus proche de notre besoin
https://missiveapp.com/ — 3 images regardées : `ref\missive\taskview.png`, `shared.png`, `dark-light.png`.
- Liste de tâches par personne : lignes d'environ **44 px**, **aucun trait, aucun cadre**. Groupes = avatar rond, nom,
  compte dans une petite pastille grise, puis beaucoup d'air (environ 40 px) avant le groupe suivant.
- Une seule taille (environ 15 px) : nom en gras, point médian, objet en normal. La hiérarchie vient de la graisse.
- À droite, des **pastilles sans contour**, pleines et très pâles (hauteur 24, forme pilule) : avatar, date, équipe, lien.
- Couleur = date seulement : « Today » ambre sur crème, « Yesterday » rouge sur rose, « Tomorrow » gris. Rien d'autre.
- Ligne choisie : fond bleu très pâle, coins d'environ 10 px. Barre latérale gris très pâle, contenu blanc.
- Aucun bouton d'action sur les lignes : une case à cocher à gauche, une flèche à droite.
- Sombre (menu seulement) : anthracite neutre (environ `#232428`), pas bleu nuit ; libellés gris clair ; pas de traits.

### 1.2 Linear (boîte et listes)
https://linear.app/now/how-we-redesigned-the-linear-ui (`ref\linear\after-2024.png`, `themes-2024.png`),
https://linear.app/now/behind-the-latest-design-refresh (`borders-2026.png`), https://linear.app/ (`home.png`) — regardées.
- Boîte : lignes d'environ **45 px** sur deux lignes, avatar de 20 px à gauche, état et âge alignés à droite l'un sous
  l'autre. Trait très pâle, en retrait. Lu = gris, pas de gras criard.
- Actions (« Snooze », « Unsubscribe ») **une seule fois**, en tête du panneau de droite, pour l'élément ouvert.
- Trois zones par la seule nuance de fond ; la navigation est la plus effacée.
- CSS public du site (texte, pas l'application) : fonds sombres `#08090a` / `#0f1011` / `#141516` / `#191a1b` ; texte
  `#f7f8f8`, `#b4bcd0`, `#8a8f98`, `#62666d` ; clair `#282a30`, `#3c4149`, `#6f6e77` ; traits `#e9e8ea` / `#23252a`
  (ou blanc à 8 %) ; tailles 12 / 13 / 14 / 15 / 17 ; graisses 400 / 510 / 590 ; rayons 4 / 6 / 8 / 12.
- Téléphone, sombre (https://apps.apple.com/us/app/linear-mobile/id1645587184, `ref\mobile\linear-inbox.png`,
  `linear-issues.png`) : lignes d'environ 70 pt, avatar 40 pt, **aucun bouton, aucun trait** ; un glissement découvre
  l'action en aplat de couleur ; barre du bas flottante, arrondie.

### 1.3 Things 3 (liste du jour)
https://culturedcode.com/things/ et https://culturedcode.com/things/features/ — `ref\things\today-mac.png`,
`today-iphone.png`, `whatsnew.jpg`, regardées.
- Titre « Today » très grand (environ 24 px gras) avec une étoile ; large marge autour d'une colonne étroite.
- Deux niveaux par ligne : titre 15 px presque noir, contexte 13 px gris clair. Pas de trait entre les lignes (environ
  38 px sur ordinateur, 44 pt sur téléphone).
- Une case carrée arrondie à gauche est le seul geste visible.
- Couleur : un seul drapeau rouge-rose « today », à droite, sur l'échéance ; le reste est neutre.
- « This Evening » : en-tête avec icône, trait fin, espace : la journée se découpe sans boîte.
- Fin de journée (montre) : anneau coché et « All Done, 12 to-dos completed ». Seul état vide vu dans cette recherche.

### 1.4 Attio (CRM, tâches)
https://attio.com/help/reference/productivity-collaborating/tasks — `ref\attio\home-tasks.png`, `filter-tasks.png`,
`record-tasks.png`, regardées (détails d'écran, pas l'écran entier).
- Ligne simple : rond à cocher, phrase, date alignée à droite. 33 à 52 px selon la vue.
- Survol : un fond gris pâle arrondi sur la ligne, pas de bouton qui apparaît sur l'image.
- « Today » en ambre, en retard en rouge (le texte de la date seulement), futur en gris. Fait = titre grisé, rond bleu.
- En-tête de groupe « Today 3 » : bande gris très pâle, compte en petite pastille.
- Traits d'un pixel très clairs ; filtres en pastilles à contour fin ; un seul bouton (« Add task »), blanc, ombre douce.

### 1.5 Folk (CRM de relation)
https://www.folk.app/ — `ref\folk\home.png`, regardée. Le site bloque trois robots de référencement, pas les lecteurs IA.
- En tête de la fiche, une bande bleu très pâle : **une phrase** (« 7 jours depuis le dernier contact… ») et **un seul
  bouton** « Follow-up » à contour. C'est notre « pourquoi et quoi faire ».
- Retard : petit point rouge + mot gris « Overdue » au-dessus de l'action en noir ; « Today » avec point orange.
- Historique : icône, titre 13 px, extrait gris coupé, âge aligné à droite ; aucun trait.
- Étapes en pastilles pastel ; montants en chasse fixe ; noir et blanc partout ailleurs.

### 1.6 Superhuman (courrier)
https://superhuman.com/products/mail (`ref\superhuman\split.png`, `snooze.png`) et
https://apps.apple.com/us/app/superhuman-mail/id1120837655 (`ref\mobile\superhuman-3.png`) — regardées, images de vitrine.
- Deux colonnes fixes (nom, puis objet et aperçu gris) : tout s'aligne. Environ 46 px par ligne, sans trait ni avatar.
- Ligne choisie : barre violette de 3 px à gauche et fond à peine gris.
- Onglets en texte avec compte gris ; l'onglet actif seul est coloré.
- Reporter : une grande pastille « Remind me » où l'on lit « in 2 days », les autres choix estompés au-dessus et dessous.
- L'aide (help.superhuman.com) a refusé la lecture (403) : non lue, non contournée.

### 1.7 Vercel (tableau de bord)
https://vercel.com/docs/deployments — `ref\vercel\deploy.png`, regardée.
- Fond `#fafafa` estimé, blocs blancs à bord d'un pixel, coins d'environ 8 px, sans ombre.
- Lignes d'environ 41 px **sans trait** entre elles ; survol gris pâle arrondi.
- Toutes les actions d'une ligne derrière « … » ; la valeur grise, alignée en colonnes à droite.
- Une seule ombre à l'écran : le menu qui flotte. Filtres en contrôle segmenté.

### 1.8 Close (CRM de vente, boîte)
https://help.close.com/docs/inbox — `ref\close\tasks.webp`, `inbox.webp`, `inbox-full.gif`, regardées.
- Lignes d'environ 39 px, traits fins, case à cocher et icône de type ronde ; noms en bleu lien ; aucune action à contour.
- Onglets avec compte en pastille. Barre sombre : gris neutre, badge bleu unique.
- Fiche : un seul bouton plein, « Done », bleu, en haut de l'élément à traiter.
- Utile et net, mais c'est la moins belle du lot : bleu partout sur les noms, tout au même gris.

### 1.9 Amie (notes et calendrier)
https://amie.so/ — `ref\amie\hero.png`, regardée. Pas une file de relances : gardée pour le calme.
- Colonne de texte centrée (environ la moitié de la largeur), titres de section gris, air généreux.
- Liste latérale sans trait, groupée par période, compte en gris très clair à droite.
- Bleu réservé aux deux seuls boutons d'envoi.

### 1.10 Front (boîte partagée) — vu en partie
https://front.com/ (`ref\front\collab.png`, `overview.png`) et fil
https://community.front.com/product-updates/boost-productivity-and-focus-with-a-new-reimagined-inbox-2812 — regardées, mais
la liste des conversations y est masquée ou hors champ.
- Un seul bouton plein (« Send as Resolved ») ; le reste en icônes grises sans contour ; accent violet rare.
- Menu sombre : gris neutre, groupes séparés par un trait très discret (`ref\front\forum-550ff274.webp`).

## 2. Ce que les plus beaux ont en commun
« Vu dans N » = nombre de produits parmi les 10 où je l'ai **vu**. Une image fixe ne montre pas les actions au survol.

| # | Règle | Vu dans |
|---|---|---|
| 1 | Pas de rangée de boutons à contour sur les lignes ; au plus une case à gauche, une icône ou « … » à droite | 9 (tous sauf Front, liste masquée) |
| 2 | Deux ou trois gris : le secondaire est nettement plus pâle que le nom | 9 (Linear, Missive, Things, Attio, Folk, Superhuman, Vercel, Close, Amie) |
| 3 | La couleur dit un état (date, étape, choix), jamais la décoration ; l'écran reste neutre à plus de 90 % (estimé) | 9 (les mêmes) |
| 4 | Traits absents ou très pâles (contraste d'environ 1,1 à 1,3 pour 1, estimé) ; jamais de trait foncé | 9 (les mêmes) |
| 5 | Aucune ombre sur les lignes ; l'ombre est pour ce qui flotte | 9 (les mêmes ; Folk en a une très faible sur ses cartes) |
| 6 | Ligne choisie ou survolée = **fond** pâle arrondi (6 à 12 px), pas un contour | 7 (Linear, Missive, Superhuman, Attio, Vercel, Close, Amie) |
| 7 | La liste est posée sur la page, sans carte autour de chaque groupe | 7 (Linear, Missive, Things, Superhuman, Attio, Close, Amie) |
| 8 | Hauteur de ligne de 33 à 52 px sur ordinateur, même à deux lignes de texte | 7 (Linear, Missive, Things, Attio, Superhuman, Vercel, Close) |
| 9 | Deux tailles seulement dans la liste (14–15 et 12–13 px) ; la graisse fait le reste | 7 (Linear, Missive, Things, Attio, Folk, Superhuman, Vercel) |
| 10 | En-tête de groupe : mot en demi-gras, compte en gris ou petite pastille, air au-dessus | 7 (Linear, Missive, Things, Attio, Folk, Vercel, Superhuman en onglets) |
| 11 | Au plus un ou deux boutons pleins par écran | 6 (Missive, Things, Amie, Front, Close, Linear) |
| 12 | Une colonne d'alignement à droite pour la date ou l'âge, collée au même bord sur toutes les lignes | 6 (Linear, Missive, Attio, Folk, Close, Vercel) |
| 13 | Retard = la date ou un point en couleur, avec un mot ; jamais la ligne teintée | 4 (Missive, Attio, Things, Folk) |
| 14 | Sombre : gris neutre presque noir, 2 à 4 niveaux de surface, traits à peine visibles | 4 (Linear, Missive, Close, Front ; menus et barres surtout) |
| 15 | Téléphone : aucun bouton sur la ligne ; glisser, cocher ou ouvrir ; action principale flottante en bas | 2 (Linear, Things) |

Non jugeables sur image fixe : mouvement, chiffres tabulaires, survol. État vide : un seul vu (Things).

## 3. Ce qui les distingue : trois directions
**A. « Le carnet » (Things, Attio, Amie).** Blanc, colonne étroite et centrée, grand titre, aucune boîte, rond à cocher,
une seule couleur sur l'échéance. Très calme. Limite : montre peu de choses par ligne et peu de gestes.

**B. « La salle de contrôle discrète » (Linear, Vercel, Missive tâches).** Pleine largeur, colonnes alignées, pastilles pâles,
états en petites icônes, barre latérale plus grise, clavier. Très net, beau aussi en sombre. Limite : froid, et les icônes
seules demandent de l'habitude.

**C. « La conversation » (Folk, Missive boîte, Superhuman).** Initiales ou avatar, une phrase de contexte, extrait gris,
étiquettes pastel, panneau à côté avec « voici pourquoi, un bouton ». Chaleureux, parle de personnes. Limite : lignes plus
hautes (jusqu'à 80 px chez Missive), couleur à tenir en laisse.

**Pour notre file (proposition, goût) :** la structure de A (pas de boîtes), l'alignement de B, la phrase et les initiales
de C. Concrètement, à essayer sur la maquette :
1. Retirer les cartes de groupe ; trait à peine visible entre les lignes ; 24 à 32 px d'air avant un groupe.
2. Garder les quatre gestes **visibles** (R7-20 : les cacher a fâché les utilisateurs de Front) mais **sans contour ni
   fond** : texte ou icône + mot en gris, fond pâle au survol. Aucune référence regardée ne fait exactement cela : à tester.
3. Un seul bouton plein or, sur la ligne marquée. Sur les autres, le premier geste est un fond très pâle sans contour.
4. Ramener la zone des gestes à un quart de la largeur, ou borner la liste à environ 1 100 px.
5. Initiales dans un rond de 28 à 32 px, teinte douce : repère humain, sans photo.
6. La date ou le retard dans une colonne unique, en pastille pâle (ambre aujourd'hui, rouge en retard, gris sinon).
7. Contrôle et équipe sur une seule ligne grise au-dessus de la liste ; la phrase « Ordre : … » dans une infobulle.
8. Sombre : essayer un gris presque neutre (niveaux proches de `#0f1011` / `#161718`), traits blancs à 8 %, plus aucun
   contour `#5a6488` sur les boutons.
9. Téléphone : par ligne, le geste principal seul en bouton ; les autres en ouvrant la ligne ou en glissant.

## 4. Trois contre-exemples
1. **SAP GUI, écran d'accueil** — `ref\contre\sap-75ccbb.webp`, regardée ;
   https://eursap.eu/blog/why-some-users-hate-their-sap-user-interface-user-experience-and-how-to-fix-it (19/05/2020, un
   cabinet qui vend du conseil, texte : interface datée, écrans surchargés de champs). Vu : deux rangées d'une vingtaine de
   petites icônes multicolores, bandeaux roses, dossiers jaunes, image décorative sur plus de la moitié de l'écran. Rien ne
   domine.
2. **SuiteCRM 7.9.7** — **texte seulement** (résultat de recherche ; site non joint, nom non résolu) :
   https://community.suitecrm.com/t/upgraded-to-7-9-7-and-i-hate-it-any-options-available-and-why-is-gray-on-gray-the-color-choices/51452
   — plainte : gris sur gris, sombre sur sombre ; d'autres fils : liste tassée, lignes dures à suivre. Leçon : tout gris et
   sans hiérarchie fatigue autant que trop de couleurs.
3. **Front, refonte 2025** — **texte seulement** (R7-20, lu au round 1, non relu) : actions rangées dans des menus, gestes en
   plus, contraste faible. Une boîte « plus propre » peut être jugée plus fatigante. Borne la règle 1 : épurer le dessin, pas
   retirer les gestes.

## 5. Ce que je n'ai pas pu regarder
- **Stripe Dashboard** : la documentation lue ne montre pas de liste ; la page de vente (`ref\stripe\payments.png`) montre un
  paiement, pas le tableau de bord. Aucune règle ne s'appuie sur Stripe.
- **Refus, non contournés** : help.superhuman.com (403), developer.salesforce.com (403).
- **Non joints (nom non résolu ou pas de réponse)** : help.front.com, community.suitecrm.com, docs.suitecrm.com,
  blog.superhuman.com, todoist.com, height.app. Recherche d'images Wikimedia : service « trop occupé ».
- **Non essayés** : Raycast, Arc, Notion Calendar.
- **Jira** : images téléchargées hors sujet ; plaintes lues en résumé de recherche seulement, non utilisées.
- **Vue d'équipe en tableau** : aucun beau tableau de responsable commercial vu. Pour ce point, les règles 2, 4, 8 et 12
  sont une transposition, pas une observation. Notre tableau (`beaute\nous\equipe.png`) est déjà sobre.
- **Écran entier en sombre avec une liste dense sur ordinateur** : pas vu ; les valeurs sombres viennent du téléphone de
  Linear, de barres latérales, de menus et du CSS.
- Aucun texte adressé à un agent IA n'a été rencontré dans ce que j'ai lu ou regardé (R7 en signalait un chez Linear ; je
  n'ai tiré de cette page que les adresses d'images).
